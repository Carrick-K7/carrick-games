import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {loadArt} from '../tools/framebench.cjs'
import {viewmodel} from '../dist/models.js?v=2.22.58'
import {paint} from '../dist/geo.js?v=2.22.58'
import {dress} from '../dist/collection.js?v=2.22.58'
import {galleryItems,blades} from '../dist/loadout.js?v=2.22.58'
import {finish} from '../dist/finish.js?v=2.22.58'

globalThis.document={createElement:()=>createCanvas(1,1)}
const art=await loadArt(),fallback=dress(paint(art),art),gpu=dress(paint(art),art)
finish(gpu)
const roles=(id,m,level)=>{
 const root=viewmodel(id,m,false,level)
 const out=new Map()
 root.traverse(o=>{
  const mat=o.material
  if(!mat?.userData.surface)return
  const {surface}=mat.userData
  const name=mat.userData.enamel?'enamel':surface==='satin'&&mat.name==='edge'?'ring':surface
  if(out.has(name))assert.equal(mat.roughnessMap,out.get(name).roughnessMap)
  out.set(name,mat)
 })
 return out
}
const seen=new Map()
for(const id of [...galleryItems,...blades])for(const level of [1,2]){
 const cpu=roles(id,fallback,level),active=roles(id,gpu,level)
 assert.deepEqual([...cpu.keys()],[...active.keys()])
 for(const [name,mat] of active){
  const other=cpu.get(name)
  assert.equal(mat.roughness,other.roughness)
  assert.deepEqual(mat.userData.phase,other.userData.phase)
  if(name==='enamel'){
   assert.equal(mat.normalMap,gpu.shellac.normalMap)
   assert.equal(mat.map,gpu.shellac.map)
   assert(mat.normalScale.x>gpu.shellac.normalScale.x*1.6)
   assert(mat.metalness>gpu.shellac.metalness)
  }
  if(seen.has(name)){
   assert.equal(mat.roughnessMap,seen.get(name))
   continue
  }
  seen.set(name,mat.roughnessMap)
  const a=other.roughnessMap.image,b=mat.roughnessMap.image
  assert.equal(a.width,32,name)
  assert.equal(b.width,256,name)
  assert.equal(b.height,256,name)
  // The secondary response must not just replicate the original 32² map.
  const read=im=>im.data.filter((v,i)=>i%4===1)
  const original=read(a),actual=read(b)
  const colours=new Set(actual)
  assert(colours.size>35,name)
  assert(Math.min(...colours)*mat.roughness/255>.09,name)
  assert(Math.max(...colours)*mat.roughness/255<.72,name)
  const mean=array=>array.reduce((s,p)=>s+p,0)/array.length
  assert(Math.abs(mean(original)-mean(actual))<.25,name)
  let sum=0,varU=0,varV=0,edgeU=0,edgeV=0
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){
   const v=actual[y*256+x]
   const u=v-actual[y*256+(x+1)%256],t=v-actual[((y+1)%256)*256+x]
   varU+=Math.abs(u);varV+=Math.abs(t)
   if(x===255)edgeU+=Math.abs(u)
   if(y===255)edgeV+=Math.abs(t)
   sum+=Math.abs(u+t)
  }
  assert(edgeU*256<varU*1.2&&edgeV*256<varV*1.2,name)
  assert(sum>actual.length*2,name)
 }
}
assert.deepEqual([...seen.keys()].sort(),['bevel','blue','enamel','grain','handle','mould','oxide','ring','satin'])
console.log('Nine surface combinations, calibrated response, cached layers and software profile passed')
