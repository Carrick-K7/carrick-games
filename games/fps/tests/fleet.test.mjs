import assert from 'node:assert/strict'
import * as T from '../dist/vendor/three.core.js'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {loadArt} from '../tools/framebench.cjs'
import {Round} from '../dist/sim.js?v=2.22.52'
import {paint} from '../dist/geo.js?v=2.22.52'
import {collect,dress} from '../dist/collection.js?v=2.22.52'
import {trace} from '../dist/world.js?v=2.22.52'
import {parked,rollAtlas,wheelRadius} from '../dist/fleet.js?v=2.22.52'
import {rover,helicopter} from '../dist/models.js?v=2.22.52'
import {advanceRockets,launch} from '../dist/armor.js?v=2.22.52'

Object.assign(globalThis,{Path2D,document:{createElement:()=>createCanvas(1,1)}})
const art=await loadArt(),m=dress(paint(art),art)
const camera=new T.PerspectiveCamera()
const r=new Round({seed:8471,team:0,format:0}),p=r.p
const cars=r.boxes.filter(b=>b.type==='car')
assert.equal(cars.length,15)
assert.equal(cars.filter(b=>b.c).length,6)
let rays=0
const cast=(meshes,origin,dir,length)=>new T.Raycaster(origin,dir,0,length).intersectObjects(meshes,false)[0]
function state(car,b,distance,lod,key){
 camera.position.set(b.x,1.6,b.z+distance);camera.updateMatrixWorld(true)
 car.update(camera,b.armor===0)
 const parts=[]
 car.traverseVisible(o=>{if(o.isMesh)parts.push(o)})
 assert(parts.length>0)
 assert(parts.every(o=>o.parent.name===key+lod),key+lod)
 const bounds=new T.Box3()
 for(const part of parts)bounds.expandByObject(part,true)
 assert(Math.abs(bounds.min.y-b.y)<.001)
 assert(Math.abs(bounds.max.y-b.top)<.001,[key,b.top,bounds.max.y])
 assert(bounds.min.x>=b.minX-.001&&bounds.max.x<=b.maxX+.001)
 assert(bounds.min.z>=b.minZ-.001&&bounds.max.z<=b.maxZ+.001)
 // Cast through wheels and windscreen as well as over the load box.
 // Apply the actual transform for east-west vehicles.
 for(const side of [-1,1])for(const [along,x,z] of [[1,0,0],[0,0,0],[0,0,-1.694],[0,0,1.694]]){
  for(const height of [.41,.98,1.565,b.top+.05]){
   const eye=new T.Vector3(along?x:side*4,height,along?side*4:z).applyMatrix4(car.matrixWorld)
   const dir=new T.Vector3(along?0:-side,0,along?-side:0).transformDirection(car.matrixWorld)
   const wall=trace([b],eye.x,eye.y,eye.z,dir.x,0,dir.z,8)
   const seen=cast(parts,eye,dir,8)
   assert.equal(!!seen,wall<8,[b.x,b.z,key,lod,height,side,z,along,wall].join('/'))
   if(seen)assert(seen.distance-wall<.31,[key,side,along,z,height,seen.distance-wall])
   if(along&&side<0&&key==='courier'&&height===1.565)assert.equal(seen.object.material.name,'glass')
   rays++
  }
 }
}
for(const b of cars){
 const car=parked(m,b,false),key=b.c?'salvage':'courier'
 state(car,b,6,1,key);state(car,b,44,0,key)
 if(b.c)continue
 // Two actual simulation hits. The archived solid must be restorable for
 // a later round without leaving a second visible model or a stale hit box.
 const o={...b}
 const arena=new Round({seed:8471,team:0})
 arena.boxes=[b];arena.units=[];arena.vehicle.x=400
 for(let j=0;j<2;j++){
  launch(arena,arena.p,b.x,1,b.z+9,{x:0,y:0,z:-1})
  for(let f=0;f<15;f++)advanceRockets(arena,1/60)
 }
 assert.equal(b.armor,0)
 assert.equal(b.top,1.63)
 state(car,b,5,1,'salvage');state(car,b,51,0,'salvage')
 Object.assign(b,o);state(car,b,6,1,key)
 assert.equal(car.children.length,2)
}

const v=r.vehicle,atlas=rover(m,false)
assert.equal(atlas.levels.length,3)
const center=new T.Vector3(),out=new T.Vector3()
for(const travel of [0,1.31,-.53,307.42]){
 rollAtlas(atlas,travel)
 for(const {object} of atlas.levels){
  const wheels=Object.entries(object.userData.parts).filter(([key])=>key.startsWith('wheel_'))
  assert.equal(wheels.length,6)
  for(const [key,w] of wheels){
   w.updateMatrix()
   const z=([373,593,739][Number(key.at(-1))]-543.5)*.00915
   center.set(0,.579195,z)
   assert(out.copy(center).applyMatrix4(w.matrix).distanceTo(center)<1e-6)
   assert(Math.abs(w.rotation.x+travel/wheelRadius)<1e-7)
  }
 }
}
r.units=[p]
r.enter();assert(p.ride)
const z0=v.z
for(let i=0;i<30;i++)r.update(1/60,{KeyW:true})
assert(v.travel>0&&Math.abs(v.travel-(z0-v.z))<1e-6)
const past=v.travel
for(let i=0;i<64;i++)r.update(1/60,{KeyS:true})
assert(v.travel<past)
r.enter();assert(!p.ride&&v.v===0)
const hulk=collect(m,'stranded'),box=new T.Box3().setFromObject(hulk)
assert(box.min.y>-.01&&box.min.y<.02&&Math.abs(box.max.y-1.63)<.01)
for(const level of [0,2]){
 const {heli,blades,tail}=helicopter(m,level)
 for(const k of [0,.5,2.3]){
  blades.rotation.y=k;tail.rotation.x=k*1.19;heli.updateMatrixWorld(true)
  const body=heli.userData.parts.body.children
  for(const [hub,axis] of [[blades,new T.Vector3(0,1,0)],[tail,new T.Vector3(1,0,0)]]){
   const v=new T.Vector3(0,1,0).transformDirection(hub.matrix)
   assert(Math.abs(Math.abs(v.dot(axis))-1)<.00001)
   const origin=hub.position.clone().addScaledVector(axis,.121)
   const hit=cast(body,origin,axis.clone().negate(),.15)
   assert(hit&&hit.distance<.124,'disconnected rotor')
  }
 }
}
console.log(rays,'vehicle sight lines, armor destruction and reset, 18 wheel poses and both rotor hubs passed.')
