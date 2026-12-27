// Follow steering and pedals from the real street mouths. No pose resets
// between the marked entrance, the three bays and either exit.
import assert from 'node:assert/strict'
import {db} from './qa/service-check.mjs'
import {inBlock,inside,dry,drivingDeck,lowRoof,floorOf} from './dist/sg-net.js'
import {jm16,jmPoint,jmLocal,jmDoors} from './dist/sg-jm16.js'
import {personalCars,parkingSize} from './dist/sg-cars.js'
import {assess,parkingLots,slot,observe,parkingBeacon} from './dist/parking.js'
const {drive}=await import('./dist/sg-service.js')
const {walkStep}=await import('./dist/sg-walk.js')
const {saveSingapore,readSingapore}=await import('./dist/sg-journey.js')
const {chase}=await import('./dist/sg-chase.js')
const {deckLayout}=await import('./dist/sg-mscp.js')
const {cos,sin,hypot,atan2,abs,PI,min,max,round}=Math
const lot=parkingLots('sg').find(l=>l.id==='JM16')
const b=db.blocks[1670],cut=floorOf(b)
assert(b.jm16)
assert.deepEqual([b.sg.number,b.sg.street,b.hdb.year,b.hdb.floors,b[1]],['659','Jurong West Street 65',1999,5,162])
assert.deepEqual(b[3].map(v=>round(v*10)),[-131604,13994,-131577,14326,-130773,14260,-130800,13929])
assert.equal(cut.ceiling,3.24)
const layout=deckLayout(b)
const gates=layout.edges.flatMap(e=>e.gates)
assert.deepEqual(gates.map(g=>[g.id,g.inbound]),[[143089,false],[143088,true],[143087,false]])
for(const gate of gates){
 const p=jmPoint(gate.x,0)
 const w=db.roads[gate.id],dir=gate.inbound?1:-1
 assert.deepEqual(w.slice(0,4),[6,44,1,1])
 const [,v,,z]=w[5]
 assert((z-v)*dir>0)
 const deck=drivingDeck(p.x,p.z,0,p.h+(dir<0?PI:0))
 assert.equal(deck.s[0],gate.id)
 assert(lowRoof(p.x,p.z,0,1.2))
 for(let d=-2.15;d<2.16;d+=.1)for(let v=-1;v<9.5;v+=.2){
  const q=jmPoint(gate.x+d,v)
  assert(dry(q.x,q.z)&&!inBlock(q.x,q.z))
 }
}
const dt=.02,rad=6.4
let steps=0,runs=0,feet=0
function onFoot(car,side){
 const [west,south]=jmDoors,{u,v}=jmLocal(car.x,car.z)
 const start=[u+1.95,v],path=[start,[start[0],16.6]]
 if(side>0)path.push([29.7,16.6],[30.3,west.v],[west.u+.95,west.v])
 else path.push([south.u,16.6],[south.u,south.v+.95])
 const foot={...jmPoint(...start),y:1.67}
 assert(!inBlock(foot.x,foot.z))
 for(const leg of [path,[...path].reverse()]){
  for(const [u,v]of leg.slice(1)){
   const end=jmPoint(u,v)
   const {x,z}=foot
   const n=Math.ceil(hypot(end.x-x,end.z-z)/.14)
   for(let i=1;i<=n;i++){
    assert(walkStep(foot,x+(end.x-x)*i/n,z+(end.z-z)*i/n))
    assert(abs(foot.y-1.67)<.2)
    feet++
   }
  }
  assert.equal(parkingBeacon('sg',car,foot).code,car.parked)
  if(leg===path)assert(!inside(b[3],foot.x,foot.z))
 }
 assert(inside(b[3],foot.x,foot.z)&&hypot(foot.x-car.x,foot.z-car.z)<2.4)
}
const path=(u,v,h,sign)=>{
 const points=[{u,v}]
 function arc(len,angle=0){
  const n=Math.ceil(len*10),da=angle/n
  for(let i=0;i<n;i++){
   u+=sin(h+da/2)*sign*len/n
   v+=cos(h+da/2)*sign*len/n
   h+=da
   points.push({u,v})
  }
  return api
 }
 const api={points,sign,line:arc,bend:s=>arc(rad*PI/2,s*PI/2)}
 return api
}
function run(car,{points,sign},target){
 const spec=parkingSize(car),goal=points.at(-1)
 const error=()=>JSON.stringify([car.spec,car.parkingAim,jmLocal(car.x,car.z),goal,car.h,car.v])
 let n=0
 for(let count=0;count<4000;count++){
  const {u,v}=jmLocal(car.x,car.z)
  const distance=p=>hypot(p.u-u,p.v-v)
  while(n+1<points.length&&distance(points[n+1])<=distance(points[n]))n++
  const p=points[min(n+22,points.length-1)],delta=car.h-jm16.h
  const k=2*((p.u-u)*cos(delta)-(p.v-v)*sin(delta))/max(.45,distance(p)**2)
  const steer=max(-1,min(1,Math.atan((spec.wheel||2.7)*k)/(spec.turn||.54)))
  const stop=n>=points.length-3||distance(goal)<.18
  const f=stop||abs(car.v)>1.64?0:sign
  const hit=drive(car,dt,f,steer,stop)
  if(hit)assert.fail(hit+' '+error())
  steps++
  observe('sg',car,spec,dt,!f)
  if(target&&!car.parked)assert.equal(car.parkingAim,target)
  for(const l of [-spec.L,spec.L])for(const w of [-spec.W,spec.W]){
   const x=car.x+l*sin(car.h)+w*cos(car.h),z=car.z-l*cos(car.h)+w*sin(car.h)
   if(inBlock(x,z))assert.fail('corner '+error())
  }
  if(count%15===0){
   const [x,y,z]=chase(car,0,0,1,0,false,[])
   if(inBlock(x,z,y))assert.fail('chase '+error())
  }
  if(stop&&!car.v){
   if(distance(goal)>.45)assert.fail('stop '+error())
   return
  }
 }
 assert.fail('timeout '+error())
}
for(const {id} of [...personalCars,{id:'taxi'}])for(const bay of [1,2,3])for(const side of [-1,1]){
 const target=slot(lot,bay),u=(bay-2)*3.25
 const car={spec:id,...lot.approach,elev:.073,v:0,travel:0,steer:0,door:0,parkingAim:target}
 run(car,path(18.81,-5.35,0,1).line(12.85).bend(-1).line(18.81-u-2*rad).bend(1).line(1.7),target)
 assert(assess('sg',car,parkingSize(car)).fits)
 for(let i=0;i<40;i++)observe('sg',car,parkingSize(car),dt,true)
 assert.equal(car.parked,target)
 let data
 const memory={write:s=>{data=s;return true},read:()=>data}
 assert(saveSingapore(memory,{car}))
 const save=readSingapore(memory)
 assert.equal(save.car.parked,target)
 assert.equal(save.car.x,car.x)
 assert.equal(save.car.z,car.z)
 onFoot(car,side)
 car.parked=null;car.released=true
 run(car,path(u,22,0,-1).line(2.7).bend(side))
 const exit=side>0?25.48:-24.58
 run(car,path(u-side*rad,12.9,side*PI/2,1).line(abs(exit-u)).bend(side).line(10.85))
 assert.equal(car.parked,null)
 runs++
}
// Cross the stop line the wrong way, hit the low lintel with the nose
// of an A22 and approach the narrow pedestrian link in a car.
for(const [u,v,h,spec,hit]of [
 [25.48,-.016,0,'taxi','direction'],[18.76,.016,PI,'jazz','direction'],
 [18.76,-6.37,0,'bus','height'],[28.99,jmDoors[0].v,PI/2,'e200','kerb']
]){
 const car={...jmPoint(u,v),h:jm16.h+h,spec,model:'A22',v:2,travel:0,elev:.073,steer:0,door:0}
 const {x,z}=car
 assert.equal(drive(car,dt,1,0,false),hit,spec)
 assert.deepEqual([car.x,car.z,car.v],[x,z,0])
}
console.log('JM16 ground aisle',{runs,steps,feet})
