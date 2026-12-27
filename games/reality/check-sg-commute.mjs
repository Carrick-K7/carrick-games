import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {createCanvas} from '@napi-rs/canvas'
import {campusDay} from './qa/campus-day.mjs'

globalThis.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {biologyDay}=await import('./dist/sg-biology.js')
const {distTo}=await import('./dist/sg-net.js')
const {walkStep}=await import('./dist/sg-walk.js')
const {parkingSize}=await import('./dist/sg-cars.js')
const {atKerb,atBay,kerb}=await import('./dist/sg-kerbs.js')
const {stepDoors,openLandingDoor}=await import('./dist/sg-doors.js')
const {nearParked}=await import('./dist/sg-garage-walk.js')
const {observe,assess,parkingLots,parkingBeacon}=await import('./dist/parking.js')
const {parkedCar,canEmbark,holdOnReturn}=await import('./dist/sg-connection.js')
const {saveSingapore,readSingapore}=await import('./dist/sg-journey.js')
const {prepareFlow}=await import('./dist/sg-flow.js')
const {masks}=await import('./dist/sg-world.js')
const {streetTraffic,waitingService,embark,disembark}=await import('./dist/sg-traffic.js')
const {drive,busTick}=await import('./dist/sg-service.js')
campusDay(masks,biologyDay)
prepareFlow()

// Mon 28 Dec, Singapore game clock. No map, preset or skip once moving.
const startTime=Date.UTC(2026,11,28,8),dt=.025
let ticks=0,previous=0,raw
const clock=()=>startTime+ticks*25
const journal={write:s=>{raw=s;return true},read:()=>raw}
const segments=[],rides=[],walks=[]
const rounded=n=>Math.round(n*1000)/1000
function tick(player,bus=null){
 assert(++ticks<3600/dt,'commute exceeded one game hour')
 return streetTraffic(player,bus,ticks*dt,clock())
}
function segment(phase,metres){
 const seconds=(ticks-previous)*dt
 segments.push({phase,seconds:rounded(seconds),metres:rounded(metres)})
 previous=ticks
 console.log(phase,rounded(seconds),rounded(metres))
}
const lot=parkingLots('sg').find(l=>l.id==='NTU')
const near=site=>distTo(c,site)
const at=(u,v)=>({x:lot.x+lot.c*u+lot.s*v,z:lot.z+lot.s*u-lot.c*v})
const start=at(23,-17.45)
const c={...start,h:lot.h-Math.PI/2,elev:.073,pitch:0,steer:0,travel:0,v:0,door:0,spec:'jazz',gear:1}
const size=parkingSize(c)
function aim(p){
 const alpha=Math.atan2(p.x-c.x,c.z-p.z)-c.h
 const steer=Math.atan2(2*size.wheel*Math.sin(alpha),near(p))/(size.turn/(1+(c.v/13.4)**2))
 return Math.max(-1,Math.min(1,steer))
}
let length=0,parking=false
for(let i=0;i<1200&&!c.parked;i++){
 const u=(c.x-lot.x)*lot.c+(c.z-lot.z)*lot.s,v=(c.x-lot.x)*lot.s-(c.z-lot.z)*lot.c
 const r=7.3,cv=-17.45+r,theta=Math.max(0,Math.min(Math.PI/2,Math.atan2(r-u,cv-v)))
 const look=2.95
 const d=u>r?r-u:v>cv?Math.PI*r/2+v-cv:theta*r
 const s=d+look
 const p=s<0?at(r-s,-17.45):s>Math.PI*r/2?at(0,Math.min(1.5,s-Math.PI*r/2+cv)):at(r-r*Math.sin(s/r),cv-r*Math.cos(s/r))
 const brake=d>Math.PI*r/2&&-v<.1+c.v*c.v/17.8
 const target=brake?0:v> -6?1.1:2.1
 const gas=target>c.v?(v> -6?.44:1):0
 if(!parking&&v> -9){segment('drive',length);parking=true}
 tick(c)
 const before={...c},hit=drive(c,dt,gas,aim(p),brake||c.v>target+.24)
 length+=near(before)
 assert(!hit&&near(before)<.08)
 observe('sg',c,size,dt,gas===0)
}
assert(assess('sg',c,size).fits&&c.parked==='NTU-02')
assert(Math.abs(length-c.travel)<.001)
segment('park',length-segments[0].metres)
assert(parkedCar(c))
for(const change of [{x:c.x+10},{parked:'NTU-01'},{elev:3.4},{released:true},{spec:'bus'},{v:.08}]){
 assert(!parkedCar({...c,...change}))
}

let car=c
// The normal right-hand exit places the person 1.95 m from the driver.
const exit={x:c.x+Math.cos(c.h)*1.95,z:c.z+Math.sin(c.h)*1.95,y:c.elev+1.65,h:c.h,ok:true}
let foot={...exit}
assert(nearParked(foot,c))
function resume(bus){
 const before={...car},person=foot&&{...foot}
 assert(saveSingapore(journal,{car,bus,foot,virtualTime:clock(),hour:-1}))
 const saved=readSingapore(journal)
 assert.equal(saved.virtualTime,clock())
 assert.deepEqual(saved.foot,person)
 assert(distTo(before,saved.car)<.001)
 assert.equal(saved.car.runKey,car.runKey)
 assert.equal(saved.car.parked,car.parked)
 car=saved.car;foot=saved.foot
 if(bus){
  assert.equal(saved.bus.parkedCar.parked,c.parked)
  assert.equal(saved.bus.index,bus.index)
  assert.equal(saved.bus.at,bus.at)
  assert.equal(saved.bus.wait,bus.wait)
  assert.equal(saved.bus.parkedCar.travel,c.travel)
  const damaged=JSON.parse(raw)
  damaged.b.parkedCar.x+=30
  assert(!readSingapore({read:()=>JSON.stringify(damaged)}).bus.parkedCar)
 }
 return saved.bus
}
resume(null)
function walk(points,phase){
 let length=0
 for(const point of points){
  let left=distTo(foot,point)
  foot.h=Math.atan2(point.x-foot.x,foot.z-point.z)
  while(left>.0001){
   tick(foot)
   const amount=Math.min(1.65*dt,left)
   const x=foot.x+amount*Math.sin(foot.h),z=foot.z-amount*Math.cos(foot.h)
   assert(walkStep(foot,x,z),phase+' '+[x,z])
   assert(Math.abs(foot.x-x)+Math.abs(foot.z-z)<.0001)
   left=distTo(foot,point);length+=amount
  }
 }
 walks.push(points.map(p=>[rounded(p.x),rounded(p.z)]))
 segment(phase,length)
}
function ride(id,to){
 const k=kerb(id)
 assert.equal(atKerb(foot),k)
 assert(!nearParked(foot,car))
 let service
 for(let n=0;n<1200/dt;n++){
  tick(foot)
  const q=waitingService(k)
  if(q?.b.no==='179'){service=q;break}
 }
 assert(service,'missing 179 at '+id)
 segment('wait '+id,0)
 const {c:coach,b}=service
 const key=coach.runKey,plate=coach.plate
 assert(!canEmbark(k,{...coach,v:.2},b))
 assert(!canEmbark(k,{...coach,open:false},b))
 assert(!canEmbark(k,{...coach,door:.2},b))
 assert(!canEmbark(kerb(to),coach,b))
 const stored=JSON.parse(JSON.stringify(car))
 const passenger=embark(k,car)
 assert.equal(passenger.car,coach)
 assert.equal(passenger.bus,b)
 assert(!waitingService(k))
 car=coach;foot=null
 const start=car.travel,at=b.at,first=b.index
 const last=b.list.findIndex((q,i)=>i>first&&q.id===to)
 assert(last>first)
 let bus=resume(b),still=0,maxWait=0,path=0
 assert(holdOnReturn(car,bus))
 for(const patch of [{auto:false},{live:false},{parkedCar:null},{finished:true},{wait:.85}])
  assert(!holdOnReturn(car,{...bus,...patch}))
 for(const patch of [{v:.2},{open:false},{door:.5},{x:car.x+10}])
  assert(!holdOnReturn({...car,...patch},bus))
 const calls=[id]
 while(bus.index<=last&&!bus.finished){
  const before={...car}
  const {coaches,limit}=tick(car,bus)
  assert(!coaches.some(c=>c.runKey===key))
  stepDoors(car,dt,true)
  busTick(car,bus,dt,()=>calls.push(bus.list[bus.index].id),limit,true)
  assert(distTo(car,before)<.64)
  path+=distTo(car,before)
  still=!car.open&&car.v===0?still+1:0;maxWait=Math.max(still,maxWait)
  assert(still*dt<120,'blocked at '+bus.at)
  if(bus.index===last&&car.open&&car.door>.94)break
 }
 assert.equal(bus.index,last)
 assert.deepEqual(calls,bus.list.slice(first,last+1).map(q=>q.id))
 assert(atBay(car,bus.list[last])&&car.v===0&&car.open)
 const metres=bus.at-at
 assert(Math.abs((car.travel-start)-metres)<.01)
 assert(Math.abs(path/metres-1)<.01)
 segment('179 '+id+' – '+to,metres)
 rides.push({key,plate,calls,metres:rounded(metres),wheel:rounded(car.travel-start),path:rounded(path),maxClosedStop:rounded(maxWait*dt)})
 foot={...kerb(to).exit,ok:true,base:0}
 foot.y??=1.67
 assert(openLandingDoor(car,foot))
 const returned=car
 car=disembark(car,bus)
 assert(parkedCar(car)&&car.parked===c.parked)
 assert.deepEqual(car,stored)
 const fleet=tick(foot).coaches.filter(a=>a.runKey===key)
 assert.equal(fleet.length,1)
 assert.equal(fleet[0],returned)
 assert.equal(returned.plate,plate)
 assert.equal(parkingBeacon('sg',car,foot).code,c.parked)
 resume(null)
}

const path=[[-15233,964],[-15208,991],[-15197,990],[-15180.6,982.8],[-15178,983.3]].map(([x,z])=>({x,z}))
const change=[[-13645.9,1355.2],[-13640.85,1355.2],[-13640.85,1385.4],[-13604.15,1386.9],[-13600.7,1387.8]].map(([x,z])=>({x,z}))
walk([...path,kerb('27251').wait],'campus')
ride('27251','22529')
// Use the mapped crossing of Jurong West Street 63, east of both stairs.
walk([...change,kerb('22521').wait],'Pioneer')
ride('22521','27251')
walk([...path.toReversed(),exit],'return')
assert(nearParked(foot,car)&&car.spec==='jazz'&&car.parked===c.parked)
assert(near(car)<.001&&car.travel===c.travel)
assert.equal(ticks*25,Math.round(segments.reduce((s,p)=>s+p.seconds*1000,0)))
const result={startTime,end:clock(),seconds:ticks*dt,slot:car.parked,segments,rides,walks}
console.log('park and ride',result.slot,ticks,'steps',result.seconds,'s')
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(result,null,1)+'\n')
