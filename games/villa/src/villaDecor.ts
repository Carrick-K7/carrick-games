import { DECOR_ART, type DecorArtId } from './villaDecorArt.js';
import { decorSupport, type DecorSupport } from './villaDecorLayout.js';

export const DECOR_STORAGE = 'carrick:villa:collection:v1';
export interface DecorPiece {
  site:string;
  art:DecorArtId;
  /** Metres from the centre of the usable patch, and clockwise degrees. */
  u:number;
  v:number;
  turn:number;
}
type Pieces = readonly DecorPiece[];
type Selection = {site:string; index:number};
type Snapshot = Selection & {items:Pieces};
type Editing = Selection & {start:Pieces; history:Snapshot[]};
export interface VillaDecor {
  items:Pieces;
  edit:Editing|null;
  revision:number;
}

const detail=(art:string)=>DECOR_ART.find(a=>a.id===art);
const wrap=(n:number)=>((n%360)+360)%360;
const zero=(n:number)=>Math.round(n*10000)/10000;
const margin=.004; // leave the polished edge and the frame shadow clear

export function decorFootprint(s:DecorSupport,id:DecorArtId,turn:number){
  const art=detail(id);
  if(!art||art.mount!==s.mount||!Number.isInteger(turn)||turn<0||turn>=360)return;
  if(s.mount==='wall'){
    if(turn||art.depth>s.clearance)return;
    return {w:art.width, h:art.height};
  }
  if(art.height>s.clearance)return;
  const a=turn*Math.PI/180, x=Math.abs(Math.cos(a)),y=Math.abs(Math.sin(a));
  return {w:art.width*x+art.depth*y,h:art.depth*x+art.width*y};
}

function bounds(s:DecorSupport,id:DecorArtId,turn:number){
  const shape=decorFootprint(s,id,turn);
  if(!shape)return;
  const u=(s.width-shape.w)/2-margin, v=(s.span-shape.h)/2-margin;
  if(u<0||v<0)return;
  return {u:Math.floor(u*10000)/10000,v:Math.floor(v*10000)/10000,...shape};
}

export function fitsDecor(items:Pieces,p:DecorPiece,replace=-1){
  const s=decorSupport(p.site);
  if(!s||!Number.isFinite(p.u)||!Number.isFinite(p.v))return false;
  const b=bounds(s,p.art,p.turn);
  if(!b||Math.abs(p.u)>b.u||Math.abs(p.v)>b.v)return false;
  return !items.some((other,i)=>{
    if(i===replace||p.site!==other.site)return false;
    const r=decorFootprint(s,other.art,other.turn)!;
    return Math.abs(other.u-p.u)<(b.w+r.w)/2+.007 && Math.abs(other.v-p.v)<(b.h+r.h)/2+.007;
  });
}

const original:Pieces=[
  {site:'mantel-west',art:'quince',u:-.048,v:0,turn:12},
  {site:'mantel-east',art:'portrait-dog',u:-.097,v:.02,turn:10},
  {site:'mantel-east',art:'portrait-cat',u:.099,v:-.01,turn:348},
  {site:'leaf',art:'jade',u:.04,v:0,turn:345},
  {site:'primary',art:'loop',u:.02,v:0,turn:351},
  {site:'guest',art:'cosmos',u:0,v:-.068,turn:6},
  {site:'ensuite',art:'heron',u:0,v:-.06,turn:25},
  {site:'patio',art:'fern',u:0,v:0,turn:6},
  {site:'gallery-w',art:'print-grove',u:0,v:0,turn:0},
  {site:'gallery-mid',art:'print-hills',u:0,v:0,turn:0},
  {site:'gallery-e',art:'print-moon',u:0,v:0,turn:0},
  {site:'living',art:'print-lake',u:0,v:0,turn:0},
];
/** Discard only incompatible records. A home intentionally emptied by the
 * player must stay empty. Never read a URL, a matrix or raw scene data. */
export function createVillaDecor():VillaDecor{
  let source=original;
  try{
    const raw=window.localStorage.getItem(DECOR_STORAGE);
    if(raw&&raw.length<65536){
      const data=JSON.parse(raw);
      if(data?.v===1&&Array.isArray(data.items))source=data.items;
    }
  }catch{ /* No durable store. The collection can still be edited. */ }
  const items:DecorPiece[]=[];
  for(const p of source)if(p&&fitsDecor(items,p)){
    const {site,art,u,v,turn}=p;
    items.push({site,art,u,v,turn});
  }
  return {items,edit:null,revision:0};
}

export function beginDecor(d:VillaDecor,site:string){
  if(d.edit||!decorSupport(site))return false;
  d.edit={site,index:d.items.findIndex(p=>p.site===site),start:d.items,history:[]};
  d.revision++;
  return true;
}
export function selectDecorSite(d:VillaDecor,site:string,index=d.items.findIndex(p=>p.site===site)){
  if(!d.edit||!decorSupport(site)||(index!==-1&&d.items[index]?.site!==site))return false;
  Object.assign(d.edit,{site,index});
  d.revision++;
  return true;
}
export function selectedDecor(d:VillaDecor){
  return d.edit?d.items[d.edit.index]:undefined;
}
function write(d:VillaDecor,items:Pieces,index:number,record=true){
  const e=d.edit!;
  if(record){
    e.history.push({items:d.items,site:e.site,index:e.index});
    if(e.history.length>48)e.history.shift();
  }
  d.items=items;e.index=index;d.revision++;
  return true;
}
function put(d:VillaDecor,p:DecorPiece,record=true){
  const i=d.edit!.index;
  if(!fitsDecor(d.items,p,i))return false;
  const items=d.items.slice(),next=i<0?items.length:i;
  items[next]=p;
  return write(d,items,next,record);
}
const clamp=(n:number,b:number)=>zero(Math.max(-b,Math.min(b,n)));

/** Prefer the current point, then test the middle and the available edges
 * of neighbouring footprints. Keep every accepted pose wholly supported. */
export function chooseDecor(d:VillaDecor,art:DecorArtId){
  const e=d.edit;
  if(!e)return false;
  const site=e.site,s=decorSupport(site)!,old=selectedDecor(d);
  for(const turn of new Set([old?.turn??0,0,90])){
    const b=bounds(s,art,turn);if(!b)continue;
    const xs=new Set([clamp(old?.u??0,b.u),0,-b.u,b.u]);
    const ys=new Set([clamp(old?.v??0,b.v),0,-b.v,b.v]);
    for(const p of d.items)if(p!==old&&p.site===site){
      const r=decorFootprint(s,p.art,p.turn)!;
      for(const sign of [-1,1]){
        xs.add(clamp(p.u+sign*((b.w+r.w)/2+.012),b.u));
        ys.add(clamp(p.v+sign*((b.h+r.h)/2+.012),b.v));
      }
    }
    for(const v of ys)for(const u of xs)if(put(d,{site,art,u,v,turn}))return true;
  }
  return false;
}
export function moveDecor(d:VillaDecor,u:number,v:number,record=true){
  const p=selectedDecor(d);if(!p||!Number.isFinite(u)||!Number.isFinite(v))return false;
  const b=bounds(decorSupport(p.site)!,p.art,p.turn)!;
  const next={...p,u:clamp(u,b.u),v:clamp(v,b.v)};
  if(next.u===p.u&&next.v===p.v)return false;
  return put(d,next,record);
}
export function turnDecor(d:VillaDecor,delta:number){
  const p=selectedDecor(d);
  if(!p||!Number.isInteger(delta))return false;
  const s=decorSupport(p.site)!, turn=wrap(p.turn+delta),b=bounds(s,p.art,turn);
  return !!b&&put(d,{...p,turn,u:clamp(p.u,b.u),v:clamp(p.v,b.v)});
}
export function collectDecor(d:VillaDecor){
  const p=selectedDecor(d);if(!p)return false;
  const next=d.items.filter(v=>v!==p);
  return write(d,next,next.findIndex(v=>v.site===p.site));
}
export function undoDecor(d:VillaDecor){
  const old=d.edit?.history.pop();
  if(!old||!d.edit)return false;
  d.edit.site=old.site;
  return write(d,old.items,old.index,false);
}
export function endDecor(d:VillaDecor,save:boolean):boolean{
  const e=d.edit;if(!e)return false;
  d.edit=null;d.revision++;
  if(!save){d.items=e.start;return true;}
  try{
    window.localStorage.setItem(DECOR_STORAGE,JSON.stringify({v:1,items:d.items}));
    return true;
  }catch{return false;} // Changes remain in this session.
}
