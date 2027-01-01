import assert from 'node:assert/strict'
import * as T from '../dist/vendor/three.core.js'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Round} from '../dist/sim.js?v=2.22.56'
import {infantry,unpack} from '../dist/collection.js?v=2.22.56'
import {bind} from '../dist/motion.js?v=2.22.56'
import {squadArms} from '../dist/squad.js?v=2.22.56'
import {kits} from '../dist/world.js?v=2.22.56'
import {carryFor,supportAt} from '../dist/carry.js?v=2.22.56'
import {galleryItems,groupIndex} from '../dist/loadout.js?v=2.22.56'

const m={assets:{}}
for(const pack of ['kit','addons','arms','recon']){
 const raw=gunzipSync(readFileSync(new URL('../dist/art/'+pack+'.bin',import.meta.url)))
 Object.assign(m.assets,unpack(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength)))
}
for(const k of ['unit','uniform','cloth','rubber','weave',...Object.values(m.assets).flat().map(p=>p.material)]){
 m[k]??=new T.MeshStandardMaterial({name:k})
}
const v=()=>new T.Vector3()
const close=(a,b)=>assert(a.distanceTo(b)<.0001,a.toArray()+' vs '+b.toArray())
for(const software of [false,true]){
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(66,1.7,.04,180)
 const arms=squadArms(scene,m,software),draw=infantry(scene,m,software,arms)
 cam.position.y=1.6;cam.updateMatrixWorld()
 const r=new Round({format:3,seed:197,team:0},()=>{})
 const squad=r.units.slice(1),actors=new Map(squad.map(a=>[a.voice,a]))
 assert.deepEqual(new Set(actors.keys()),new Set(galleryItems))
 r.time=13;r.boxes=[]
 const hands={}
 const field={person(a,j){if(a.hp>0)for(const key of ['arms','hand1','hand-1'])hands[key]=j[key].clone()}}
 const visible=()=>scene.children.filter(o=>o.visible&&/^(gear|Formation )/.test(o.name))
 const frame=(z=-2,fov=66)=>{
  cam.fov=fov;cam.updateProjectionMatrix()
  const a=r.units[1];a.z=z
  const old=[a.ammo,a.spare,a.fire,a.hp,r.time]
  draw(r,cam,1/60,field,software);scene.updateMatrixWorld()
  assert.deepEqual([a.ammo,a.spare,a.fire,a.hp,r.time],old)
  const list=visible()
  assert.equal(list.length,+(a.hp>0))
  if(!list.length)return
  const model=list[0]
  assert.equal(model.name,model.isInstancedMesh?'Formation '+a.voice:'gear'+a.voice+'_1')
  if(model.isInstancedMesh)assert.equal(model.count,1)
  return model
 }
 for(const [id,a] of actors){
  const rig=carryFor(id),slot=groupIndex(id)
  r.time++;r.units=[r.p,a];r.drops=[];r.fallen=[];r.swap=0
  Object.assign(r.p,{x:0,y:0,z:0})
  Object.assign(a,{x:0,y:0,yaw:.3,pitch:.04,team:1,immune:0})
  const model=frame(),d=model.userData
  assert(!model.isInstancedMesh)
  assert.equal(d.id,id)
  const checkHands=t=>{
   close(bind.hand1.clone().applyMatrix4(hands.hand1),rig.right.clone().applyMatrix4(hands.arms))
   close(bind['hand-1'].clone().applyMatrix4(hands['hand-1']),supportAt(rig,t,v()).applyMatrix4(hands.arms))
  }
  checkHands(0)
  const p=v()
  arms.shot(a,p,r.time)
  close(p,v().set(0,rig.spec.bore/1000,-rig.spec.end/1000).applyMatrix4(model.matrixWorld))
  arms.cases.draw(r.time)
  const shell=scene.children.find(o=>o.visible&&o.isInstancedMesh&&o.name==='Spent cases')
  assert.equal(shell.count,1)
  assert(shell.material.vertexColors&&shell.material.metalness>.5)
  assert(shell.geometry.index.count>=18*12*3)
  arms.cases.draw(r.time+.55);assert(!shell.visible)
  a.ammo=0
  for(const t of [.21,.38,.46,.55,.67,.97]){
   a.fire=(1-t)*kits[id].reload;frame()
   checkHands(t)
   if(rig.clip)assert.equal(d.insert.visible,t>.36&&t<.66)
   else assert.equal(d.parts.pack.visible,t<=.39||t>=.53)
   if(d.belt)assert.equal(d.parts.lid.rotation.x<-.5,t<.8)
  }
  a.fire=.54*kits[id].reload;a.spare=0;frame();checkHands(0)
  a.spare=4;r.operator=a;r.channel=2;frame()
  assert(model.visible)
  assert((d.insert?!d.insert.visible:d.parts.pack.visible))
  assert(bind.hand1.clone().applyMatrix4(hands.hand1).distanceTo(rig.right.clone().applyMatrix4(hands.arms))>.22)
  r.operator=null
  for(const distance of [4,12,22,32,58,95,115,28])frame(-distance)
  assert(frame(-38).isInstancedMesh)
  assert(!frame(-18,7).isInstancedMesh)
  frame()
  r.damage(a,r.p,200);frame()
  assert.equal(r.drops.length,0,'Empty weapon must not generate extra rounds')
  r.spawn(a);Object.assign(a,{x:0,y:0,immune:0,team:1});frame()
  const total=r.supply[slot]+r.reserve[slot],same=r.items[slot]===id
  a.ammo=3;r.damage(a,r.p,200);frame()
  assert.equal(r.drops[0].id,id)
  assert(scene.children.some(o=>o.name==='Fallen'&&o.visible))
  const {x,y,z}=r.drops[0]
  Object.assign(r.p,{x,y,z})
  r.pickup()
  assert.equal(r.items[slot],id)
  assert.equal(r.supply[slot]+r.reserve[slot],3+(same?total:0))
 }
}
console.log('17 service weapons on both render paths, grips, feed, cases, scope transitions, operator, death, respawn and recovered rounds passed.')
