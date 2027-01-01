import assert from 'node:assert/strict'
import * as T from '../dist/vendor/three.core.js'
import {readFileSync} from 'node:fs'
import {resolveObjectURL} from 'node:buffer'
import {createCanvas} from '@napi-rs/canvas'
import {loadArt} from '../tools/framebench.cjs'
import {Round} from '../dist/sim.js?v=2.22.59'
import {prepare,refineUnit,unitQueue} from '../dist/preparation.js?v=2.22.59'
import {rover,helicopter} from '../dist/models.js?v=2.22.59'
import {paint} from '../dist/geo.js?v=2.22.59'
import {dress} from '../dist/collection.js?v=2.22.59'
import {fleetLens,parked,wheelRadius} from '../dist/fleet.js?v=2.22.59'

globalThis.document={createElement:()=>createCanvas(1,1)}
const art=await loadArt()
const {fetch:before,Image:old}=globalThis,warn=console.warn
const events=[],errors=[]
let broken=true,views=0,phases=0,swaps=0
const gate=Promise.withResolvers(),waiting=Promise.withResolvers()
const tri=root=>{
 let n=0
 root.traverse(o=>{if(o.isMesh)n+=o.geometry.index.count/3})
 return n
}
try{
 globalThis.Image=class{async decode(){assert(resolveObjectURL(this.src).size>0)}}
 globalThis.fetch=async url=>{
  const file=url.slice(4).split('?')[0]
  events.push(file)
  if(file==='atlas.bin'&&broken)return new Response('',{status:404})
  if(file==='flight.bin'){waiting.resolve();await gate.promise}
  return new Response(readFileSync(new URL('../dist/art/'+file,import.meta.url)))
 }
 console.warn=(...args)=>errors.push(args)
 const field=await prepare('field')
 const m=dress(paint(art),{...art,meshes:field.meshes})
 assert.equal(events.length,4)
 assert.equal(m.assets.kestrel2,m.assets.kestrel0)
 assert.equal(m.assets.atlas1,m.assets.atlas2)
 const c=new T.PerspectiveCamera(66,16/9,.04,450)
 const target=new T.Vector3(),results=[]
 const area=new Round({seed:8471,team:0,format:0})
 const box=area.boxes.find(b=>b.type==='car'&&!b.c)
 for(const soft of [false,true]){
  const pool=fleetLens(m,soft),scene=new T.Scene()
  const car=rover(m,soft),van=parked(m,box,soft)
  const hawks=[0,1].map(()=>helicopter(m,soft?0:2))
  scene.add(car,van,...hawks.map(a=>a.heli))
  const ref=soft?540:1080,travel=3.248
  function at(model,distance,scale=1,fov=66){
   c.fov=fov
   c.updateProjectionMatrix()
   c.position.copy(model.position)
   c.position.z+=distance
   c.lookAt(model.position)
   c.updateMatrixWorld()
   return pool.project(c,ref*scale)
  }
  const apc=(d,scale,fov)=>{
   const lens=at(car,d,scale,fov)
   pool.drive(car,travel)
   assert.equal(car.levels.filter(l=>l.object.visible).length,1)
   return car.getCurrentLevel()
  }
  const truck=(d,scale,fov)=>{
   van.update(at(van,d,scale,fov),false)
   return van.children[0].getCurrentLevel()
  }
  const thresholds=soft?[6,14,12]:[16,44,31]
  for(const [i,d] of thresholds.entries()){
   const draw=i===2?truck:apc,base=+(i===1)
   const check=(factor,lod,scale,fov)=>{
    assert.equal(draw(d*factor,scale,fov),base+lod,[soft,i,d,factor,lod,scale,fov])
    views++
   }
   check(.83,0)
   for(let j=0;j<20;j++){check(.94,0);check(.99,0)}
   check(1.02,1)
   for(let j=0;j<20;j++){check(.94,1);check(.99,1)}
   check(1.1,0,1.32);check(1.1,1);check(1.1,0,1,48);check(1.1,1)
  }
  const close=()=>at(car,3)
  const lens=close()
  pool.drive(car,travel)
  assert(lens.wantsArmour)
  const initial=car.levels[0].object
  assert.equal(tri(initial),tri(car.levels[1].object))
  pool.fly(hawks,3,true)
  const first=hawks.map(a=>a.heli)
  const clock=(n,t,visible=true,sharp=true)=>{
   const {heli}=hawks[n]
   c.position.set(0,2,0)
   c.lookAt(target.copy(heli.position).multiplyScalar(visible?1:-1))
   c.updateMatrixWorld()
   const lens=pool.project(c,ref)
   pool.fly(hawks,t,sharp)
   assert.equal(scene.children.length,4)
   for(const {heli,blades,tail} of hawks){
    assert.equal(heli.parent,scene)
    assert.equal(blades.rotation.y,t*34)
    assert.equal(tail.rotation.x,t*38)
    assert.equal(blades.position.y,2.2)
    assert.deepEqual(tail.position.toArray(),[.28,3.15,9.24])
    phases+=2
   }
   return lens
  }
  assert(clock(0,3).wantsAir)
  results.push({pool,soft,car,travel,initial,apc,close,first,clock,hawks})
 }
 const next=unitQueue()
 const request=t=>next(t,14,true,true,true)
 assert.equal(request(5),undefined)
 await request(7)
 await request(8)
 assert.equal(errors.length,1)
 assert.equal(m.assets.atlas2,m.assets.atlas1)
 assert.equal(request(9),undefined)
 const air=request(10)
 await waiting.promise
 assert.equal(request(33),undefined)
 assert.deepEqual(events.slice(4),['recon.bin','atlas.bin','flight.bin'])
 for(const {clock,hawks,first} of results){
  assert(clock(0,3).wantsAir)
  assert.equal(hawks[0].heli,first[0])
 }
 gate.resolve()
 await air
 broken=false
 assert.equal(request(31),undefined)
 await request(33)
 assert.equal(request(129),undefined)
 assert.notEqual(m.assets.atlas1,m.assets.atlas2)
 assert.notEqual(m.assets.kestrel2,m.assets.kestrel0)
 for(const {pool,soft,car,travel,initial,apc,close,first,clock,hawks} of results){
  const lens=close()
  for(let f=0;f<32;f++){
   pool.drive(car,travel)
   assert.equal(car.levels[0].object,initial)
   assert(!lens.wantsArmour)
   const sky=clock(0,3+f/60)
   assert(!sky.wantsAir)
   assert.equal(hawks[0].heli,first[0])
   close()
  }
  if(soft)apc(12)
  else{
   car.visible=false
   pool.drive(car,travel)
   car.visible=true
  }
  const replacement=car.levels[0].object
  assert.equal(initial.parent,null)
  assert(tri(replacement)>tri(initial))
  assert.equal(apc(3),0)
  assert.equal(car.levels[0].object,replacement)
  assert.equal(car.children.length,3)
  // The vehicle didn't move while the original arrived.
  const wheels=Object.values(replacement.userData.parts).filter(o=>o.name.startsWith('wheel_'))
  assert.equal(wheels.length,6)
  for(const o of wheels)assert.equal(o.rotation.x,-travel/wheelRadius)
  clock(0,4,false)
  assert.equal(first[0].parent,null)
  assert(tri(hawks[0].heli)>tri(first[0]))
  for(let f=0;f<64;f++)clock(0,4+f/60)
  clock(1,5,false)
  assert.equal(first[1].parent,null)
  assert(tri(hawks[1].heli)>tri(first[1]))
  for(const {heli} of hawks)assert(heli.visible)
  if(soft){
   // Switching the quality back and forth never accumulates scene roots
   // or recreates meshes once the two resident tiers have been seen.
   const high=hawks[0].heli
   clock(0,6,false,false)
   const low=hawks[0].heli
   assert(tri(low)<tri(high))
   for(let j=0;j<20;j++){
    clock(0,6,false,true);assert.equal(hawks[0].heli,high)
    clock(0,6,false,false);assert.equal(hawks[0].heli,low)
   }
  }
  swaps+=3
 }
 await Promise.all([refineUnit('atlas',0),refineUnit('flight',5)])
 assert.deepEqual(events.slice(4),['recon.bin','atlas.bin','flight.bin','atlas.bin'])
 const attempts=[]
 const miss=unitQueue(async key=>{attempts.push(key);return false})
 for(let i=0;i<80;i++)await miss(i,14,true,true,true)
 assert.deepEqual(attempts,['recon','atlas','flight','recon','atlas','flight'])
 console.log({views,phases,swaps,attempts:events.slice(4)})
}finally{
 gate.resolve()
 globalThis.fetch=before;console.warn=warn
 if(old===undefined)delete globalThis.Image
 else globalThis.Image=old
}
