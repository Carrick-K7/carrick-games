import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolveObjectURL} from 'node:buffer'
import {setImmediate as drain} from 'node:timers/promises'
import {createCanvas} from '@napi-rs/canvas'
import * as T from '../dist/vendor/three.core.js'
import {equipment,galleryItems} from '../dist/loadout.js?v=2.22.51'
import {loadArt} from '../tools/framebench.cjs'
import {Display} from '../dist/render.js?v=2.22.51'
import {dress} from '../dist/collection.js?v=2.22.51'
import {paint} from '../dist/geo.js?v=2.22.51'
import {fullMask} from '../dist/attachments.js?v=2.22.51'
import {rigState} from '../dist/rig-detail.js?v=2.22.51'

const saved=['fetch','Image','document'].map(k=>[k,globalThis[k]])
const busy=[{ads:.165},{aim:true},{reload:1},{swap:.13},{actionTime:.11},{cycling:true},
 {inspectTime:.4},{throwTime:.38},{cook:.1},{cool:.042},{scopeMix:.81}]
const original=console.warn
try{
 globalThis.document={createElement:()=>createCanvas(1,1)}
 globalThis.Image=class{async decode(){assert(resolveObjectURL(this.src).size>0)}}
 const art=await loadArt()
 let observations=0,released=0,stable=0
 for(const missing of ['arms','addons']){
  const images=[],warnings=[]
  let interrupted=true
  const selected=Promise.withResolvers(),arrived=Promise.withResolvers()
  globalThis.fetch=async(url,options)=>{
   const file=url.slice(4).split('?')[0]
   images.push(file)
   if(file==='portrait14.bin'){arrived.resolve();await selected.promise}
   if(interrupted&&file===missing+'.bin')return new Response(null,{status:404})
   return new Response(readFileSync(new URL('../dist/art/'+file,import.meta.url)))
  }
  console.warn=(...args)=>warnings.push(args)
  const load=await import('../dist/preparation.js?v=2.22.51#'+missing)
  const {meshes}=await load.prepare('field')
  assert.equal(images.length,4)
  assert.equal(rigState(meshes),0)
  const m=dress(paint(art),{...art,meshes})
  const sample=Object.assign(Object.create(Display.prototype),{cfg:{quality:2},soft:false,
   saveData:true,materials:m,vm:new T.Group(),guns:new Map(),upgradeFinish(){assert.fail('Inactive finish download')},
   triedDetail:new Set(),mods:Object.fromEntries(equipment.map(id=>[id,fullMask(id)]))})
  const activate=id=>{
   const gun=sample.equip(id)
   if(sample.held)sample.held.visible=false
   sample.held=gun;gun.visible=true
   return gun
  }
  const first=activate(14)
  assert.equal(first.userData.level,1)
  const portrait=load.detailFor(14)
  await arrived.promise
  const upgrade=load.refineRig(14)
  await drain()
  assert.deepEqual(images.slice(4),['portrait14.bin'])
  selected.resolve()
  assert(await portrait)
  assert.equal(await upgrade,false)
  assert.equal(warnings.length,1)
  assert.equal(rigState(meshes),missing==='arms'?2:1)
  assert.deepEqual(images.slice(5),['arms.bin','addons.bin'])
  const unchanged=(gun,id)=>{
   for(const action of busy){
    assert.equal(sample.equip(id,action),gun)
    assert(gun.visible&&gun.parent===sample.vm)
    observations++
   }
  }
  unchanged(first,14)
  // Install all 17 real portraits while one supporting pack is absent.
  for(const id of galleryItems){
   if(id===14)continue
   const medium=activate(id)
   assert.equal(medium.userData.level,1)
   assert(await load.detailFor(id))
   unchanged(medium,id)
  }
  const partial=new Map()
  for(const id of equipment){
   const gun=activate(id)
   partial.set(id,gun)
   gun.traverse(o=>{
    if(o.userData.flexSleeve)o.geometry.addEventListener('dispose',()=>released++)
   })
  }
  interrupted=false
  assert.equal(await load.refineRig(14),true)
  assert.equal(rigState(meshes),3)
  assert.equal(images.filter(f=>f===missing+'.bin').length,2)
  const count=images.length
  let roots=0
  for(let loop=0;loop<10;loop++){
   for(const id of equipment){
    const old=partial.get(id)
    if(!loop){
     const last=sample.held
     last.visible=false
     sample.held=old;old.visible=true
     unchanged(old,id)
    }
    const gun=activate(id)
    assert.notEqual(gun,old)
    assert.equal(old.parent,null)
    assert.equal(gun.userData.rigStage,3)
    for(const key of ['id','level','cy','L','bore','mask'])assert.equal(gun.userData[key],old.userData[key])
    assert.equal(sample.vm.children.filter(c=>c.visible).length,1)
    assert.equal(sample.vm.children.length,sample.guns.size)
    stable++
   }
   if(!loop)roots=sample.guns.size
   assert.equal(sample.guns.size,roots)
  }
  assert.equal(await load.refineRig(14),true)
  assert.equal(images.length,count)
 }
 assert.equal(released,76)
 console.log({observations,released,stable})
}finally{
 console.warn=original
 for(const [k,value] of saved){
  if(value===undefined)delete globalThis[k]
  else globalThis[k]=value
 }
}
