// A segmented road and a misplaced link end used to cut across the median.
import assert from 'node:assert/strict'
import {db,route,round,saveReport,platformCheck,driveCheck,busPose,busTick,readSingapore,coachClearance} from './qa/service-check.mjs'
import {distTo,nearRoad,worldStop,parking} from './dist/sg-net.js'
import {drive,serviceRoad} from './dist/sg-service.js'
import {kerb} from './dist/sg-kerbs.js'
import {cargoStop,cargoZone} from './dist/sg-airline.js'
const sweep=coachClearance(),bays=[],drives=[]
let restores=0,gates=0
for(const [id,n,road,pole,x,z,osm,ox,oz] of [
 ['95061',6,76072,166692,19682.97,-3122.42,410459222,19687.47,-3117.05],
 ['95069',4,76085,166693,19644.58,-3120.21,410459208,19640.9,-3109.59]
]){
 const calls=platformCheck(sweep,id,n),k=kerb(id)
 const distance=round(distTo(k.wait,{x,z}))
 assert(distance<3)
 for(const call of calls){
  const t=route(call.line,call.dir),i=call.i,s=t.list[i],c=busPose(t,s.d)
  const r=nearRoad(c.x,c.z)
  assert.equal(r.w[8],road)
  assert.equal(r.w[3]&17,17)
  assert.equal(r.name,'Airline Road')
  assert(Math.cos(r.h-c.h)>.999&&r.d>3.8&&r.d<4.6&&r.elev===0)
  assert(cargoZone(c.x,c.z)&&cargoZone(k.wait.x,k.wait.z)&&!parking(c.x,c.z))
  assert(!serviceRoad(c))
  call.pinGap=round(distTo(worldStop(id),c))
  if(id==='95061'){
   call.oldPinGap=round(distTo(worldStop(id),{x:19675.01,z:-3248.33}))
   assert.equal(call.oldPinGap,125.96)
   assert(call.pinGap<2)
  }
  for(const auto of [true,false]){
   const b={no:t.no,dir:t.dir,rev:32,index:i,at:s.d+12,auto,wait:auto?5:0,served:auto?null:i,stopId:id}
   const car={...c,x:c.x+3,h:0,spec:'bus',route:t.no,open:true}
   const restored=readSingapore({read:()=>JSON.stringify({car,b,roadRev:29})})
   if(auto){
    assert(!cargoZone(restored.car.x,restored.car.z))
    assert(['95131','95139'].includes(restored.bus.list[restored.bus.index].id))
   }else assert(distTo(c,restored.car)<.01&&restored.bus.at===s.d)
   restores++
  }
 }
 bays.push({id,road,pole,distance,osm,osmDistance:round(distTo(k.wait,{x:ox,z:oz})),calls})
}
for(let [no,dir,,ids] of db.lines){
 if(!ids.some(cargoStop))continue
 const t=route(no,dir),first=ids.indexOf('95131'),last=ids.indexOf('95139')
 const from=Math.max(first,0),through=last===-1?ids.length-1:last
 for(const s of t.list.slice(from,through+1))assert.equal(cargoZone(s.bay.x,s.bay.z),cargoStop(s.id),s.id)
 const expected=ids.slice(from,through+1)
 if(first!==-1){
  const end=t.list[first],c={...busPose(t,end.d),v:0}
  const test={...t,index:first,at:end.d,auto:true,wait:4.6}
  busTick(c,test,.05,()=>{},Infinity,true)
  assert(test.finished&&test.index===first&&c.open)
  gates++
 }
 for(const auto of [false,true]){
  const d=driveCheck(sweep,route(no,dir),from,through,auto,dir===1||no==='19')
  assert.deepEqual(d.calls.map(c=>c.id),expected)
  drives.push(d)
 }
}
for(const spec of ['taxi','carrera','jazz','bus']){
 const c={spec,route:'179',x:19987,z:-3843.75,h:Math.PI,v:4,elev:.073,door:0,steer:0,travel:0}
 assert.equal(drive(c,.05,1,0,false),'pass')
 assert.equal(c.v,0)
 assert(!cargoZone(c.x,c.z))
}
assert.equal(gates,6)
assert.equal(drives.length,14)
const geometry=sweep.measure()
console.log('Airline Road',gates,'gates',drives.length,'drives',restores,'restores',geometry.samples,'samples',geometry.contacts.length,'contacts')
saveReport({bays,gates,drives,restores,geometry})
assert.deepEqual(geometry.contacts,[])
