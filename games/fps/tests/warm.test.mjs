import assert from 'node:assert/strict'
import * as T from '../dist/vendor/three.module.js'
import {Display} from '../dist/render.js?v=2.22.34'
import {infantry} from '../dist/collection.js?v=2.22.34'
import {squadArms} from '../dist/squad.js?v=2.22.34'
import {loadArt} from '../tools/framebench.cjs'

const art=await loadArt(),m={assets:art.meshes}
for(const {material} of Object.values(m.assets).flat())m[material]??=new T.MeshStandardMaterial({name:material})
const pending=[],linked=[],ready=[],queried=[]
const programs=Array.from({length:3},(_,i)=>({
 isReady(){queried.push(i);return i!==1}
}))
let materialIndex=0
let lost=false,parallel=true
const gl={
 extensions:{has:k=>parallel&&k==='KHR_parallel_shader_compile'},
 getContext:()=>({isContextLost:()=>lost}),
 properties:{get:material=>{
  assert(material.alphaHash)
  return {currentProgram:programs[materialIndex++%3]}
 }},
 compile:(mesh,cam,scene)=>linked.push({mesh,cam,scene})
}
function screen(soft=false){
 const s=new T.Scene()
 return Object.assign(Object.create(Display.prototype),{soft,s,gl,materials:m,
  issued:squadArms(s,m,soft),rocketry:{mount:new T.Group()},
  vm:new T.Scene(),cam:new T.PerspectiveCamera(),lens:new T.PerspectiveCamera(),
  guns:new Map(),mods:{},cfg:{quality:2},finishes:new Set(),triedDetail:new Set(),
  contacts:{stamps:{},batch:{metal:[{}]}},flare:{},frags:[{}],army:infantry(s,m,soft)
 })
}
function advance(v,frames,breakthrough=false){
 for(let i=0;i<frames;i++){
  v.frame=(v.frame||0)+1
  v.prepareShaders(11,breakthrough)
 }
}
function idle(ms){
 assert.equal(pending.length,1)
 const checks=queried.length,n=linked.length+checks
 const before=new Set(v.s.children)
 pending.shift()({timeRemaining:()=>ms})
 assert(linked.length+queried.length<=n+1)
 if(queried.length===checks)return
 const samples=v.s.children.filter(mesh=>!before.has(mesh)&&mesh.material?.alphaHash)
 assert(samples.length<=1)
 for(const sample of samples){
  const original=linked.find(e=>e.mesh.material===sample.material)
  assert(original&&original.mesh!==sample)
  assert.equal(original.mesh.geometry,sample.geometry)
  assert.equal(original.mesh.skeleton,sample.skeleton)
  assert(!sample.castShadow&&sample.visible&&!sample.frustumCulled)
  // A zero linear part gives every vertex the same projected position.
  assert(sample.matrix.elements.slice(0,12).every(n=>n===0))
  assert(!original.mesh.scale.equals(sample.scale))
  ready.push(queried.at(-1))
  sample.onAfterRender()
  assert(!sample.parent)
 }

}
globalThis.document={hidden:false}
advance(screen(),60) // requestIdleCallback unavailable
globalThis.requestIdleCallback=(fn,options)=>{assert(options.timeout<=100);pending.push(fn)}
advance(screen(true),60)
parallel=false;advance(screen(),60);parallel=true
const v=screen()
advance(v,1)
assert.equal(pending.length,0)
advance(v,13)
assert.equal(linked.length,0)
idle(0)
assert.equal(linked.length,0)
lost=true;advance(v,12);idle(20);lost=false
document.hidden=true;advance(v,12);idle(20);document.hidden=false
assert.equal(linked.length,0)
advance(v,12);idle(0)
assert.equal(linked.length,1)
for(let i=0;i<64;i++){
 advance(v,10)
 if(!pending.length)break
 idle(20)
}
advance(v,90)
assert.equal(pending.length,0)
assert(!v.combatShaders&&!v.linkQueued)
assert(materialIndex>programs.length)
assert.deepEqual(queried,[0,1,2])
assert.deepEqual(ready,[0,2])
// A later switch into Breakthrough warms the held and world variants
// without ever creating a second held model or rebuilding the scene.
assert(!v.launcherPrepared)
const n=linked.length
for(let i=0;i<6;i++){
 advance(v,10,true)
 if(pending.length)idle(20)
}
assert(v.launcherPrepared&&!v.combatShaders)
assert.deepEqual(linked.slice(n),[
 {mesh:v.rocketry.mount,cam:v.lens,scene:v.vm},
 {mesh:v.rocketry.mount,cam:v.cam,scene:v.s}
])
const knife=v.equip(11)
assert.equal(v.guns.size,1)
assert(knife.userData.melee&&!knife.visible&&!knife.userData.ball.visible)
assert(!v.finishes.size&&!v.triedDetail.size)
for(const mesh of [knife,v.flare])assert(linked.some(p=>p.mesh===mesh&&p.scene===v.vm&&p.cam===v.lens))
for(const mesh of [v.contacts.stamps,v.contacts.batch.metal[0],v.frags[0]])assert(linked.some(p=>p.mesh===mesh&&p.scene===v.s&&p.cam===v.cam))
for(const mesh of v.issued.reserve()){
 assert(linked.some(p=>p.mesh===mesh&&p.cam===v.cam&&p.scene===v.s))
}
const [batch,near]=v.issued.reserve()
const glass=v.issued.reserveLens()
assert.equal(glass,v.issued.reserveLens())
assert(!glass.visible&&glass.name==='gear20_1')
assert.equal(v.s.children.filter(o=>o.name==='gear20_1').length,1)
assert(batch.isInstancedMesh&&batch.count===0&&!near.visible)
assert(near.name==='gear5_1')
assert.equal(v.s.children.filter(o=>o.name==='gear5_1').length,1)
const fading=linked.filter(p=>p.mesh.material?.alphaHash)
assert(fading.some(p=>p.mesh.isSkinnedMesh)&&fading.some(p=>!p.mesh.isSkinnedMesh))
const reserved=v.s.children.filter(o=>o.name==='Fallen')
assert.equal(reserved.length,2)
assert(reserved.every(o=>!o.visible))
const reused=[...v.army.reserveFallen()]
assert.deepEqual(reused.map(o=>o.uuid),fading.map(p=>p.mesh.uuid))
assert.equal(v.s.children.filter(o=>o.name==='Fallen').length,2)
assert(!m.uniform.alphaHash&&!m.rubber.alphaHash)
// Explicit high quality can use a full 1440p buffer. Adaptive quality must
// keep its original ceiling, and extremely large displays stay bounded.
for(const [quality,width,height,expected] of [
 [2,2560,1440,[2560,1440]],[2,3840,2160,[2560,1440]],[1,2560,1440,[1794,1009]]
]){
 Object.assign(globalThis,{innerWidth:width,innerHeight:height})
 const screen=Object.assign(Object.create(Display.prototype),{
  cfg:{quality},resolution:{reset(){}},gl:{shadowMap:{},setSize:(w,h)=>assert.deepEqual([w,h],expected)},
  cam:new T.PerspectiveCamera(),lens:new T.PerspectiveCamera()
 })
 screen.resize()
 assert.equal(screen.cam.aspect,width/height)
}
console.log('Idle combat shader work is bounded, optional and reuses invisible field rigs.')
