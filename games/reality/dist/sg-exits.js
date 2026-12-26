// Singapore Traffic Police, Basic Theory of Driving, part B, items 42–43.
// Candidate sites are selected on the actual incoming and outgoing lanes
// by qa/roads-exits.mjs. The register does not contain the printed legends.
import {db,tiles,cell,nearby} from './sg-net.js'
import {box,pole,local} from './geo.js'
import {rect,txt} from './paint.js'
import {exitSites} from './sg-exit-data.js'
const {sin,cos,min,max}=Math
const compact=s=>s?.replace(/\bRoad\b/g,'Rd').replace(/\bStreet\b/g,'St').replace(/\bAvenue\b/g,'Ave')
 .replace(/\bExpressway\b/g,'Expwy').replace(/\bBoulevard\b/g,'Blvd').replace(/\bDrive\b/g,'Dr')
 .replace(/\bUpper\b/g,'Upp').replace(/National University of Singapore/g,'NUS')
function unpack([id,x,z,y,h,r,cx,mount]){
 h*=.000001
 return {x:x*.001,z:z*.001,elev:y*.001,h,u:sin(h),v:-cos(h),r:r*.001,cx:cx*.001,
  w:db.roads[id],mount,tunnel:mount==='tunnel'}
}
export function prepareExits(){
 const result=[]
 for(const tile of tiles.values()){
  tile.exitSigns=[]
  tile.exitMarkers=[]
  tile.exitViews=[]
 }
 for(const [x,z,code,ref,side,exit,lanes,names,distance,site,end]of exitSites){
  const q={...unpack(site),source:[x*.1,z*.1],code,ref,side,exit,lanes,names,distance}
  const marker={...unpack(end),ref,exit}
  tiles.get(cell(q.x,q.z)).exitSigns.push(q)
  tiles.get(cell(marker.x,marker.z)).exitMarkers.push(marker)
  if(!q.tunnel)nearby(q.x,q.z,tile=>tile.exitViews.push(q))
  q.marker=marker
  result.push(q)
 }
 return result
}
// Retain the roadside planting. Prune crowns which grow into the
// sightline from the approach lane, including across tile boundaries.
export function crownHeight(x,z,h){
 const views=tiles.get(cell(x,z))?.exitViews
 if(!views?.length)return h
 for(const q of views){
  const dx=x-q.x,dz=z-q.z,back=-dx*q.u-dz*q.v
  if(back<-.6*h||back>45+.6*h||h<q.elev+1.3)continue
  const offset=Math.abs(dz*q.u-dx*q.v-q.cx)
  const clear=max(0,offset-3.15-.05*max(0,back))
  if(clear>=.6*h)continue
  // The two canopy quads extend at most 60% of the height either
  // side. A tree under the viewing cone can stay below its lower edge.
  h=min(h,max(clear/.6,q.elev+5.28-.107*max(0,back+.6*h),2.15))
 }
 return h
}
// Keep the board above the turning lane even where only the opposite
// verge has room for a support. The beam runs between actual endpoints.
function cantilever(q,width,height,level){
 const {x,z,elev,h,r,cx,mount}=q
 const left=min(r,cx-width*.5),right=max(r,cx+width*.5)
 const large=width>3,y=level+(large?.15:.26)
 local(x,elev,z,h,()=>{
  pole(r,(y+.18)*.5,0,large?.156:.094,y+.18,0x818989,8,.86)
  const base=mount==='parapet'||elev>.6?.43:.63
  box(r,.39,0,base,.84,.67,0x909491,true)
  box((left+right)*.5,y,0,right-left,large?.32:.17,.39,0x879699)
  box(cx,level,.21,width,height,.18,0x636f72,true)
  if(large)for(const a of [-2,-.6,.6,2])box(cx+a,level,.07,.099,height,.17,0x94a2a6)
 })
}
function centre(q,y,gap){
 const {x,z,elev,u,v,cx,h}=q
 return {x:x-v*cx-u*gap,z:z+u*cx-v*gap,h,y:elev+y}
}
export function exitTile(o){
 for(const q of o.exitSigns||[]){
  if(!q.tunnel)cantilever(q,5.72,2.91,7.19)
  const here=q.tunnel?centre(q,4.974,0):centre(q,7.19,.318)
  o.labels.push({...here,name:compact(q.names[0]),sub:compact(q.names[1]),ref:q.ref,express:q.code,
   side:q.side,distance:q.distance,advance:true,tunnel:q.tunnel})
  q.installed=true
 }
 for(const q of o.exitMarkers||[]){
  const {mount,x,z,h,elev,r}=q
  let here
  if(mount==='bore'){
   // A 5.36 m bore leaves 4.705 m of clear headroom below the strip.
   here=centre(q,4.998,0)
  }else if(mount==='over'){
   cantilever(q,2.28,.76,5.5)
   here=centre(q,5.5,.318)
  }else{
   local(x,elev,z,h,()=>pole(r,1.8,0,.068,3.6,0x66757a,6,1))
   here=centre(q,3.47,.09)
  }
  o.labels.push({...here,name:'EXIT  '+q.ref,exit:true,bore:mount==='bore'})
  q.installed=true
 }
}
export function badge(g,ref,x,y){
 rect(g,'#067abc',x,y,132,33)
 g.lineWidth=1.26;g.strokeStyle='#e4f6ff';g.strokeRect(x+1,y+1,130,31)
 txt(g,ref,x+48,y+17,25,'white',83,800)
 g.save();g.translate(x+96,y+2);g.strokeRect(0,1,30,27)
 g.fillStyle='white';g.beginPath()
 for(const p of [[3,24],[11,5],[13,5],[11,24],[3,24],[19,24],[17,5],[19,5],[27,24],[19,24]])g.lineTo(...p)
 g.fill();rect(g,'white',4,9,22,3);g.restore()
}
export function advanceSign(g,s){
 if(s.tunnel){
  rect(g,'#072c2a',0,0,512,128)
  rect(g,'#0b754e',3,5,506,118)
  g.save();g.scale(1,2.16)
  const left=s.side<0,x=left?24:488
  txt(g,s.name,258,s.sub?18:29,s.sub?23:29,'#fff',264,800)
  if(s.sub)txt(g,s.sub,258,42,23,'#fff',264,800)
  const a=left?83:429,b=left?450:62
  rect(g,'#f9faf3',a-40,11,80,37)
  txt(g,'EXIT '+s.ref,a,29,21,'#123c32',76,900)
  txt(g,s.distance+'m',b,29,22,'#f8fffc',98,800)
  g.translate(x,30);if(!left)g.scale(-1,1)
  g.lineWidth=5;g.strokeStyle='#fff';g.beginPath()
  g.moveTo(11,11);g.lineTo(-10,-10);g.lineTo(6,-10)
  g.moveTo(-10,-10);g.lineTo(-10,6);g.stroke();g.restore()
  return
 }
 g.save();g.scale(1,.5)
 rect(g,'#048353',0,0,512,256)
 g.lineWidth=5;g.strokeStyle='white';g.strokeRect(6,6,500,244)
 if(s.express){
  g.save();g.translate(173,17);g.scale(1.2,1.3);badge(g,s.express,0,0);g.restore()
 }
 const left=s.side<0
 const tx=left?305:209
 txt(g,s.name,tx,s.sub?90:106,s.sub?42:49,'#fff',357,700)
 if(s.sub)txt(g,s.sub,tx,139,41,'#fff',355,700)
 txt(g,'EXIT '+s.ref,tx-30,198,52,'#fff',222,800)
 g.strokeStyle='white';g.lineWidth=3;g.strokeRect(384,200,111,41)
 txt(g,s.distance+'m',440,221,31,'white',103,700)
 g.translate(left?66:446,114);if(!left)g.scale(-1,1)
 g.strokeStyle='white';g.lineWidth=15;g.beginPath();g.moveTo(34,42);g.lineTo(-28,-28)
 g.moveTo(-30,11);g.lineTo(-30,-31);g.lineTo(12,-31);g.stroke()
 g.restore()
}
