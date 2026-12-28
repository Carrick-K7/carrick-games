import assert from 'node:assert/strict'
import * as T from '../dist/vendor/three.module.js'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Round} from '../dist/sim.js?v=2.22.17'
import {nextSet} from '../dist/matches.js?v=2.22.17'
import {infantry,unpack} from '../dist/collection.js?v=2.22.17'
import {fallState,updateFallen,restTime,fadeTime} from '../dist/fallen.js?v=2.22.17'
import {bind,characterPose} from '../dist/motion.js?v=2.22.17'

const raw=gunzipSync(readFileSync(new URL('../dist/art/recon.bin',import.meta.url)))
const models={assets:unpack(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))}
for(const k of ['unit','uniform','cloth',...Object.values(models.assets).flat().map(m=>m.material)]){
 models[k]??=new T.MeshStandardMaterial({name:k})
}
const make=format=>{
 const events=[]
 const r=new Round({format,team:0,seed:421},(k,e)=>events.push(k))
 r.time=11
 const v=r.units[r.rules.size]
 Object.assign(v,{x:6,y:0,z:8,pitch:0,yaw:0,immune:0})
 Object.assign(r.p,{x:6,y:0,z:4})
 r.damage(v,r.p,175,true)
 assert.equal(r.fallen.length,1)
 assert.equal(v.hp,0)
 assert.equal(r.p.kills,1)
 r.damage(v,r.p,110)
 assert.equal(r.fallen.length,1)
 assert.equal(r.p.kills,1)
 return {r,v,b:r.fallen[0],events}
}
for(const format of [0,1,2]){
 const {r,b,v,events}=make(format)
 const head=age=>{
  const p=fallState(b,b.born+age)
  const j=characterPose(p,p.time,p.angle,p.pitch,p.fall,p.step)
  for(const m of Object.values(j))assert(m.elements.every(Number.isFinite))
  return bind.head.clone().applyMatrix4(j.head)
 }
 assert(head(0).y>1.35)
 assert(head(.48).y<head(0).y)
 assert(head(2).y<.4)
 assert.deepEqual(head(2),head(9))
 assert(!r.units.includes(b.pose)&&b.pose!==v)
 if(format===2){
  assert.equal(v.dead,0)
  r.time+=92;updateFallen(r);assert.equal(r.fallen.length,1)
  r.pauseLeft=.8;updateFallen(r);assert(b.opacity>0&&b.opacity<1)
  nextSet(r,.81);assert.equal(r.fallen.length,0)
 }else{
  for(let i=0;i<52;i++){r.time+=1/60;updateFallen(r)}
  assert.equal(events.filter(k=>k==='landBody').length,1)
  const resting=head(3)
  r.spawn(v)
  v.x+=34;v.z+=16
  assert.deepEqual(head(6),resting)
  assert.equal(b.pose.x,6);assert.equal(b.pose.z,8)
  r.time=b.born+restTime;updateFallen(r);assert.equal(b.opacity,1)
  r.time+=fadeTime*.5;updateFallen(r);assert.equal(b.opacity,.5)
  r.time+=fadeTime*.5;updateFallen(r);assert.equal(r.fallen.length,0)
 }
}
for(const soft of [true,false]){
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(60,1.67,.025,150)
 const draw=infantry(scene,models,soft)
 const {r,b,v}=make(1)
 r.units=[r.p,v]
 const visible=()=>scene.children.filter(o=>o.name==='Fallen'&&o.visible)
 for(const d of [2,6,17,53,93,2]){
  cam.position.set(6+d,1.75,8);cam.lookAt(6,.6,8);cam.updateMatrixWorld()
  for(const t of [0,.26,.58,1,3.4,8,12]){
   r.time=b.born+t;updateFallen(r)
   draw(r,cam,1/60)
   scene.updateMatrixWorld()
   assert.equal(visible().length,1)
   visible()[0].traverse(o=>{
    assert(o.matrixWorld.elements.every(Number.isFinite))
    if(o.isMesh){
     assert.equal(soft?o.userData.coverage:o.material.opacity,b.opacity)
     if(!soft)assert(o.material.alphaHash)
    }
   })
  }
 }
 r.time+=2;updateFallen(r);draw(r,cam)
 assert.equal(visible().length,0)
 for(const src of Object.values(models))if(src.isMaterial)assert.equal(src.opacity,1)
}
console.log('Fall, contact, frozen poses, respawn, three modes, CPU / GPU mesh lifetimes and cleanup passed.')
