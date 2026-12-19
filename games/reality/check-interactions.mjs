import './load-groceries.mjs'
import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {updateControls} from './dist/controls.js'
import {segments} from './dist/geometry.js'
global.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {driveStep,resetChassis}=await import('./dist/dynamics.js')
const {fleet}=await import('./dist/motors.js')
const {busSpec}=await import('./dist/bus-model.js')
const {markets,marketDoor,shopNearby,entersDoor,pointsAtDoor,prepareNetwork,routes,pose}=await import('./dist/network.js')
const {setCollector}=await import('./dist/render.js')
const {initPaint,nightWindows}=await import('./dist/paint.js')
const {makeCity,footLevel,hits}=await import('./dist/city.js')
const {prepareSignals}=await import('./dist/signals.js')
const {wheelSet,rollTraffic}=await import('./dist/traffic-wheels.js')
setCollector(b=>{b.clear()})
initPaint();nightWindows();makeCity();prepareNetwork();prepareSignals()
for(const [i,m] of markets.entries()){
 const [x,z,a]=marketDoor(i,10),cam=[x,1.635,z,a,-.093,0,1.187]
 assert.equal(shopNearby(x,z),i)
 assert.equal(shopNearby(x,z,7),-1)
 assert(pointsAtDoor(i,cam,0,0,16/9))
 assert(!pointsAtDoor(i,cam,.9,.5,16/9))
 let prev=[x,z],entered=false
 for(let d=10;d>1;d-=.026){
  const [u,v]=marketDoor(i,d),e=footLevel(u,v,0)
  assert(e!=null&&!hits(u,v,.32,e+.47))
  assert(!entersDoor(i,prev[0],prev[1],u,v))
  if(entersDoor(i,u,v,...prev)){assert(d<=1.25);entered=true;break}
  prev=[u,v]
 }
 assert(entered)
 console.log(m.name,'walk, direction, level and glass hit tests OK')
}
for(const bus of [null,busSpec]){
 const axles=wheelSet(bus)
 const q={route:segments([[0,20],[0,0],[20,0]]),axles,at:7,curve:0,angles:[0,0,0,0]}
 rollTraffic(q,axles.m.radius,.03)
 assert.deepEqual(q.angles,[1,1,1,1])
 q.at=20
 rollTraffic(q,0,.15)
 assert.deepEqual(q.angles,[1,1,1,1])
 assert(q.curve>0)
 rollTraffic(q,1,.1)
 assert(q.angles[0]>q.angles[2]&&q.angles[1]>q.angles[3])
 console.log(bus?.short||'car','roll, stop and inside turn radius OK')
}
const [x,z,h]=pose(routes[0],52)
for(const m of [...fleet,busSpec]){
 const c={x,z,h,model:m.id,v:0,steer:0,travel:0}
 resetChassis(c)
 let time=0
 function advance(f,ticks,hand=false){
  for(let j=0;j<ticks;j++){
   const input={f,hand,steer:0}
   assert(!driveStep(c,m,.01,time,input))
   time+=.01
   const p=updateControls(c,.01,input)
   assert(!p.gas||(!p.transfer&&!p.brake))
   assert(!p.brake||(p.transfer===1&&!p.gas))
   assert([p.gas,p.brake,p.transfer].every(v=>v>=0&&v<=1))
  }
  return c.controls
 }
 c.blink=-1
 const p=advance(1,98)
 assert(p.gas>.97&&p.signal===-1&&c.v>0&&p.gear==='D')
 c.blink=0
 advance(-1,24)
 assert(p.brake>.9&&p.signal===0)
 // The Plaid now reaches 40 km/h in this launch. Allow for its full braking distance.
 advance(-1,m.id===1?213:140)
 assert(p.gas>.9&&c.v<0&&p.gear==='R')
 advance(0,25,true)
 assert.equal(p.gas+p.brake,0)
 resetChassis(c);assert.equal(c.controls,null)
 console.log(m.short,'drive, brake, reverse, stalk, release and reset OK')
}
const bus={bus:{frontCmd:true,front:1},v:0,brake:true,load:0}
for(let i=0;i<40;i++)updateControls(bus,.01)
assert(bus.controls.brake>0&&bus.controls.gear==='N')
Object.assign(bus.bus,{frontCmd:false,front:0})
Object.assign(bus,{brake:false,load:1.3,throttle:1,v:1})
for(let i=0;i<20;i++)updateControls(bus,.01)
assert.equal(bus.controls.gas,0)
for(let i=0;i<40;i++)updateControls(bus,.01,{f:1})
assert(bus.controls.gas>.5&&bus.controls.gear==='D')
console.log('Bus door lock, neutral and manual pedal inputs OK')
