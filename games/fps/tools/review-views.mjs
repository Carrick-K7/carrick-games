// The batches here are deterministic review poses. Captures use the actual
// player weapon. They never read a personal loadout or a reference image.
import {deckAt,halls} from '../dist/layout.js'
import {makePort,trace,free} from '../dist/world.js'
import {loadingBays} from '../dist/hardstand.js'
import {galleryItems} from '../dist/loadout.js'
import {sockets,variantsFor,customize,installed,validMask,pickAttachment} from '../dist/attachments.js'
import {trimViews,opticViews,fittingViews} from './study-views.mjs'

const choices=(id,bit)=>variantsFor(id,bit)
 .map(v=>v.key).filter(k=>k!=='iron'&&k!=='factory')

// Allocate the scarce options first. An augmenting path can move a
// previously allocated part, but may not substitute an incompatible slot.
export function inspectionKits(){
 const result=new Map(galleryItems.map(id=>[id,[]]))
 for(const bit of [1,2,4,8,16,32]){
  const guns=galleryItems.filter(id=>sockets[id].some(p=>p.bit===bit))
  const available=new Map(guns.map(id=>[id,choices(id,bit)]))
  const keys=[...new Set([...available.values()].flat())]
  const holders=new Map(keys.map(k=>[k,guns.filter(id=>available.get(id).includes(k))]))
  const mounted=new Map()
  function fit(key,tried){
   for(const gun of holders.get(key)){
    if(tried.has(gun))continue
    tried.add(gun)
    if(!mounted.has(gun)||fit(mounted.get(gun),tried)){
     mounted.set(gun,key)
     return true
    }
   }
   return false
  }
  keys.sort((a,b)=>holders.get(a).length-holders.get(b).length)
  for(const key of keys)if(!fit(key,new Set()))throw Error('No review slot for '+key)
  const use=new Map(keys.map(k=>[k,1]))
  for(const id of guns){
   const key=mounted.get(id)??available.get(id).toSorted((a,b)=>use.get(a)-use.get(b))[0]
   if(!mounted.has(id))use.set(key,use.get(key)+1)
   result.get(id).push([bit,key])
  }
 }
 for(const [id,pair] of result){
  const mask=pair.reduce((v,[bit,key])=>pickAttachment(id,v,bit,key),0)
  const actual=installed(id,mask)
  if(!validMask(id,mask)||pair.length!==sockets[id].length||actual.length!==pair.length||
     pair.some(([bit,key])=>!actual.some(v=>v.bit===bit&&v.key===key)))
   throw Error('Inconsistent review kit '+id)
 }
 return result
}

export function inspectionBuilds(id,pair){
 return [
  ['stock','',[]],
  ['iron','iron',[[1,'iron']]],
  ['vmx','vmx',[[1,'vmx']]],
  ['kit',pair[0][1],pair]
 ].map(([kind,optic,parts])=>{
  const mask=parts.reduce((v,[bit,key])=>pickAttachment(id,v,bit,key),0)
  const gun=customize(id,mask)
  return {kind,optic,mask,parts,zoom:gun.scope?gun.zoom:undefined}
 })
}
export function inspectionViews(){
 const views=[],pose=[-20,54,-20,44,.048]
 for(const [gun,pair] of inspectionKits()){
  for(const {kind,optic,parts,zoom} of inspectionBuilds(gun,pair)){
   for(const [key,action,t] of [['carry','',0],['aim','aim',1],['feed','load',.54],['look','turn',.436]]){
    views.push({name:'inspect-'+gun+'-'+kind+'-'+key,gun,pose,action,t,optic,
     pair:kind==='kit'?parts:undefined,zoom:action==='aim'?zoom:undefined})
   }
  }
 }
 return views
}

// All 39 external meshes, with the 33 selectable parts also examined
// in place. Keep auxiliary animation props distinct from menu options.
export function partViews(){
 return [...trimViews().filter(v=>v.sample),
  ...opticViews().filter(v=>v.name.startsWith('angle-')),
  ...fittingViews().filter(v=>v.name.startsWith('fit-'))]
}

// Present the same opponent at the centre of each lens and again with
// the lane empty. Use the real sight layer and the production FOV.
export function targetViews(){
 const views=[]
 const options=[{gun:14,optic:'iron'},{gun:2,optic:''},{gun:5,optic:''},
  ...fittingViews().filter(v=>v.socket===1&&v.action==='aim')]
 for(const {gun,optic} of options){
  const mask=optic?pickAttachment(gun,0,1,optic):0
  const part=customize(gun,mask)
  for(const [zone,x,z,end] of [['north',0,-142,-177],['sea',-50,-61,-7]]){
   const name=zone+'-'+(optic||'stock'+gun),pose=[x,z,x,end,Math.atan2(-.25,Math.abs(end-z))]
   const view={gun,pose,optic,centre:true,t:1,settle:8}
   if(part.scope)view.zoom=part.zoom
   views.push({...view,name:'empty-'+name,action:''},{...view,name:'pair-'+name,action:'line'})
  }
 }
 return views
}

// Shoot the working edge from street height. Some piers stand within
// a narrow service alley. Search both shoulders when the centre lane
// is occupied. Use the actual depths and visibility of the map.
export function bayViews(){
 const boxes=makePort()
 return loadingBays(boxes,halls).map(({x,z,nx,nz,w,d},i)=>{
  const span=(nx?d:w)/2
  for(const run of [5.6,4.5,3.3,2.5,1.85,1.2]){
   for(const bias of [0,.33,-.33,.66,-.66]){
    const tx=x+bias*nz*span,tz=z-bias*nx*span
    for(const offset of [-1.33,1.33,0,-3,3]){
     const px=tx+nx*run+nz*offset,pz=tz+nz*run-nx*offset
     if(!free(boxes,px,pz,.46,0)||Math.abs(deckAt(px,pz,0))>.05)continue
     if(trace(boxes,px,1.61,pz,tx-px,-1.56,tz-pz,1)<.997)continue
     const pitch=-Math.atan2(1.07,Math.hypot(tx-px,tz-pz))
     return {name:'apron-'+i,gun:14,pose:[px,pz,tx,tz,pitch],action:'',t:0}
    }
   }
  }
  throw Error('No clear apron view '+[i,x,z])
 })
}
