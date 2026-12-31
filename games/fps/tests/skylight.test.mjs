import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import * as T from '../dist/vendor/three.module.js'
import {enclosure,lightHands,orientLights,shadeAt} from '../dist/relight.js?v=2.22.51'
import {skyBelt,paintProbe} from '../dist/daylight.js?v=2.22.51'
import {makePort,trace} from '../dist/world.js?v=2.22.51'
import {lightViews} from '../tools/study-views.mjs'

const views=lightViews(),boxes=makePort(),dir=new T.Vector3(-43,58,-82)
assert.equal(views.length,24)
assert.equal(new Set(views.map(v=>v.name)).size,views.length)
const target=new T.Vector3(24,0,-120)
const current=()=>{
 const view={cam:new T.PerspectiveCamera(),vm:new T.Scene(),gl:{},sun:new T.DirectionalLight(),
  viewKey:new T.DirectionalLight(),ambient:new T.HemisphereLight(),bounce:new T.DirectionalLight()}
 view.sun.position.copy(dir).add(target);view.sun.target.position.copy(target)
 return view
}
const same=(a,b)=>assert(a.distanceTo(b)<1e-9,[a.toArray(),b.toArray()].join(' vs '))
for(const soft of [true,false]){
 const v=current(),q=new T.Quaternion()
 v.soft=soft
 for(let i=0;i<72;i++){
  const yaw=i*Math.PI/36
  v.cam.rotation.set(.93*Math.sin(yaw),yaw,.31*Math.cos(yaw),'YXZ')
  v.cam.updateMatrixWorld()
  orientLights(v,q)
  const world=a=>a.clone().applyQuaternion(v.cam.quaternion)
  same(world(v.viewKey.position),soft?dir.clone().normalize():dir)
  same(world(v.bounce.position),new T.Vector3(30,22,32))
  same(world(v.ambient.position),new T.Vector3(0,1,0))
  const r=v.vm.environmentRotation
  // Three r180 inverts each Euler component for a PMREM sample.
  const ray=new T.Vector3(.31,-.44,.9).normalize()
  same(ray.clone().applyEuler(new T.Euler(-r.x,-r.y,-r.z,r.order)),world(ray))
  if(soft){
   assert.equal(v.gl.viewWorld,v.cam.matrixWorld.elements)
   same(world(v.gl.viewSun),dir.clone().normalize())
  }
 }
}
for(const {name,pose:[x,z,tx,tz,,y=0]} of views){
 const roof=enclosure(x,y+1.61,z,y),shade=shadeAt(boxes,x,y+1.61,z,dir)
 assert(roof>=0&&roof<=1)
 if(name.startsWith('yaw-')){
  const range=trace(boxes,x,y+1.61,z,(tx-x)/14,-.066,(tz-z)/14,9)
  assert.equal(range,9)
  assert.equal(roof,0);assert.equal(shade,0)
 }
 if(name.startsWith('shade-')){assert(roof>.75);assert.equal(shade,1)}
 if(name.startsWith('portal-'))assert(roof>.2&&roof<.45)
 if(name==='under-rail')assert(roof>.5)
 if(name==='over-rail')assert.equal(roof,0)
}
const edge={minX:0,maxX:2,minZ:-1,maxZ:1,y:3,top:4}
assert.equal(shadeAt([edge],0,1.61,0,{x:0,y:58,z:0}),.6)
assert.equal(shadeAt([{...edge,dead:true}],0,1.61,0,{x:0,y:58,z:0}),0)
const enter=hz=>{
 const v=current(),r={boxes,p:{y:0}}
 v.cam.position.set(11,1.61,198);lightHands(v,r,1/hz)
 assert.equal(v.sunBlock,0)
 v.cam.position.set(9,1.61,-3)
 for(let i=0;i<hz/2;i++){
  const was=v.viewKey.intensity
  lightHands(v,r,1/hz)
  assert(v.viewKey.intensity<was&&v.viewKey.intensity>0)
 }
 assert(v.sunBlock>.99&&v.viewKey.color.b>v.viewKey.color.r)
 return v
}
const slow=enter(30),fast=enter(144)
for(const k of ['sunBlock','roof'])assert(Math.abs(slow[k]-fast[k])<1e-9)

// A narrow bright source in an artificial sky must appear exactly once in
// the panorama and at the corresponding bearing in the reflection map.
const prior=globalThis.document
try{
 globalThis.document={createElement:()=>createCanvas(1,1)}
 for(const w of [512,2172]){
  const input=createCanvas(w,256),c=input.getContext('2d')
  c.fillStyle='#183e6d';c.fillRect(0,0,w,256)
  c.fillStyle='#ffea88';c.fillRect(w*.325,91,w*.04,76)
  const sky=skyBelt(input),n=sky.width
  assert.equal(skyBelt(input),sky)
  assert.equal(n,Math.min(4096,w*2))
  const row=sky.getContext('2d').getImageData(0,128,n,1).data
  for(let x=0;x<n;x++){
   assert.equal(row[x*4+3],255)
   if(x>n*.19||x<n*.155)assert(row[x*4]<34)
  }
  const probe=createCanvas(1024,512).getContext('2d')
  paintProbe(probe,sky)
  const at=(x,y)=>probe.getImageData(x,y,1,1).data[0]
  assert(at(177,175)>235&&at(847,175)<40)
  assert(at(177,334)<at(177,175))
  for(const y of [0,61,87,171,238,281,341,511])assert.equal(at(0,y),at(1023,y))
 }
}finally{
 if(prior===undefined)delete globalThis.document
 else globalThis.document=prior
}
console.log('24 field cameras, light transport at 144 poses, partial sun, exposure timing and a single connected sky passed.')
