import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {db} from './qa/vehicles-scene.mjs'
import {marks,parking,point,distTo,nearRoad,inBlock} from './dist/sg-net.js'
import {taxiLanding} from './dist/sg-landing.js'
import {applyFare,dropLanding,rearHinge,startTransfer,taxiRider,tickFare} from './dist/sg-hire.js'
import {serviceRoad,drive} from './dist/sg-service.js'
import {readSingapore,saveSingapore} from './dist/sg-journey.js'
const {abs,cos,sin,hypot,min,max}=Math
const now=Date.UTC(2026,11,21,8),results=[]
let samples=0,closest=Infinity,largest=0
const fixed=n=>+n.toFixed(3)
function resume(car,fare){
 let slot=''
 const journey={read:()=>slot,write:s=>{slot=s;return true}}
 assert(saveSingapore(journey,{car,fare,hour:8,virtualTime:now}))
 const next=readSingapore(journey)
 assert(next)
 applyFare(next.car,next.fare)
 for(const prop of ['hired','ride','door','meter','stage','open','x','z']){
  assert.equal(next.car[prop],car[prop],prop)
 }
 assert.equal(next.fare.cash,fare.cash)
 assert.equal(next.fare.boarding,fare.boarding)
 return [next.car,next.fare]
}
function transfer(car,fare,landing,out){
 const x=car.x,z=car.z
 const charge=fare.cash,secs=fare.seconds,distance=fare.distance
 assert(startTransfer(car,fare,landing,out))
 assert.equal(car.hired,true)
 const initial=fare.boarding,dt=.02
 let maxDoor=0,last,restored=false,completed=false
 while(fare.boarding>0){
  const a=rearHinge.angle*car.door
  const p=taxiRider(car)
  assert(p&&car.hired&&car.spec==='taxi')
  assert.equal(car.stage,out?'alighting':'boarding')
  if(last){
   const step=hypot(p.x-last.x,p.z-last.z,p.hip-last.hip)
   largest=max(largest,step)
   assert(step<.067,'passenger jumped')
   if(car.door<.99)assert(step<.01,'walk while door is closing')
  }
  last=p
  for(let i=0;i<=48;i++){
   const d=(rearHinge.edge-rearHinge.z)*i/48
   const dx=p.x-rearHinge.x+sin(a)*d,dz=p.z-rearHinge.z-cos(a)*d
   const gap=hypot(dx,dz)
   closest=min(closest,gap)
   assert(gap>.28,'door sweep intersects rider')
  }
  const px=x+p.x*cos(car.h)-p.z*sin(car.h),pz=z+p.x*sin(car.h)+p.z*cos(car.h)
  if(p.x<-.9)assert(!inBlock(px,pz))
  if(p.x< -fare.left+.005){
   const road=nearRoad(px,pz,1,true)
   assert(road.d>road.w[1]*.05+.24,'passenger left on the carriageway')
  }
  maxDoor=max(maxDoor,car.door)
  drive(car,dt,1,0,true)
  assert.equal(car.v,0)
  assert.equal(car.brake,true)
  completed=tickFare(car,fare,dt)
  assert.equal(fare.cash,charge);assert.equal(fare.distance,distance);assert.equal(fare.seconds,secs)
  assert.equal(car.x,x);assert.equal(car.z,z)
  if(!completed)assert.equal(car.meter,charge)
  if(!restored&&fare.boarding<initial*.6){
   ;[car,fare]=resume(car,fare);restored=true
  }
  samples++
 }
 assert.equal(completed,out);assert.equal(car.door,0);assert(!car.open)
 assert.equal(car.hired,!out);assert.equal(car.meter,out?0:charge)
 assert.equal(car.stage,out?'vacant':'occupied')
 assert.equal(maxDoor,1)
 assert.equal(!!taxiRider(car),!out)
 // A pre-animation save only stored a delay, with no transfer position.
 if(!out){
  const old={...car}
  applyFare(old,{drop:fare.drop,cash:fare.cash,boarding:1.8})
  assert.equal(old.ride,1)
  assert.equal(old.stage,'occupied')
  assert.equal(old.door,0)
 }
 return {car,fare,seconds:fixed(initial)}
}
for(const slug of ['ntu','adm','bl7','gb','gaia']){
 const m=marks.find(q=>q.slug===slug),s=parking(m.x,m.z)
 let car={x:s.x,z:s.z,elev:s.elev+.073,h:s.h,spec:'taxi',v:0,travel:0,steer:0,throttle:0,door:0,gear:1}
 const landing=taxiLanding(car)
 assert(landing,slug)
 let fare=serviceRoad(car,()=>.21,now)
 assert(fare)
 assert.equal(dropLanding(car,fare,now),null)
 assert.equal(startTransfer({...car,v:.18},fare,landing),false)
 const pickup=transfer(car,fare,landing,false)
 ;({car,fare}=pickup)
 const {seg,total,drop,end}=fare
 for(let at=0;at<total;){
  const next=min(at+1.22,total)
  const p=point(seg,next)
  car.v=6.1;car.x=p.x;car.z=p.z;car.h=p.h
  assert(!tickFare(car,fare,(next-at)/car.v))
  assert(car.hired&&car.stage==='occupied'&&car.door===0&&car.meter===fare.cash)
  at=next
 }
 assert(abs(fare.distance-total)<.001)
 assert(abs(fare.cash-(4.4+.26*Math.floor(total/400+total/6.1/92)))<1e-6)
 Object.assign(car,end,{v:0})
 assert.equal(dropLanding({...car,h:car.h+Math.PI},fare,now),null)
 assert.equal(dropLanding({...car,elev:3.6},fare,now),null)
 assert.equal(dropLanding({...car,v:.5},fare,now),null)
 assert.equal(dropLanding({...car,x:car.x+33},fare,now),null)
 const p=dropLanding(car,fare,now)
 assert(p&&distTo(p,fare.landing)<.005)
 const stop=transfer(car,fare,p,true)
 results.push({slug,drop,metres:fixed(total),charge:fare.cash,board:pickup.seconds,alight:stop.seconds})
}
assert.equal(db.names.length>0,true)
const report={results,samples,minDistanceToDoor:fixed(closest),maxPassengerStep:fixed(largest)}
console.log(report)
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(report,null,1)+'\n')
