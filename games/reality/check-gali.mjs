// 44989 is a layover, 44069 and 43991 are the passenger calls.
import assert from 'node:assert/strict'
import {db,route,round,saveReport,platformCheck,driveCheck,busPose,busTick,readSingapore,coachClearance} from './qa/service-check.mjs'
import {distTo,worldStop} from './dist/sg-net.js'
import {kerb} from './dist/sg-kerbs.js'
import {firstBoarding,departureState} from './dist/sg-dispatch.js'
const sweep=coachClearance(),departures=[],drives=[]
assert.deepEqual(db.lines.filter(l=>l[3].includes('44989')).map(l=>l.slice(0,2)),[['75',0],['184',0]])
assert(!kerb('44989'))
const bays=[]
for(const [id,n,pole,osm,x,z]of [
 ['44069',11,167995,410485743,-7003.74,-3972.19],
 ['43991',10,166354,8849737077,-7071.07,-4001.18]
]){
 const calls=platformCheck(sweep,id,n)
 const wait=kerb(id).wait
 const distance=round(distTo(wait,{x,z}))
 assert(distance<10)
 bays.push({id,pole,osm,distance,calls})
}
let migrations=0
for(const no of ['75','184']){
 const b=route(no),first=firstBoarding(b)
 assert.equal(first,1)
 const [depot,stop]=b.list
 assert.equal(depot.id,'44989')
 assert.equal(stop.id,'44069')
 const old=round(distTo(worldStop(depot.id),busPose(b,0)))
 assert(Math.abs(old-61.47)<.05)
 const board=departureState(b,0,true,null),empty=departureState(b,0,false,null)
 assert(board.at===stop.d&&board.index===first&&board.wait>0)
 assert(empty.at===0&&empty.index===first&&!empty.wait)
 assert.equal(departureState(b,2,true,null).at,b.list[2].d)
 const idle={...b,at:0,index:0,wait:5,auto:true}
 const service={...busPose(b,0),open:false,v:0}
 busTick(service,idle,.1,()=>assert.fail('Opened in depot'))
 assert(!service.open)
 for(const auto of [false,true])for(const [index,at]of [[0,0],[1,129.8],[1,stop.d],[2,stop.d+69]]){
  const car={...busPose(b,at),spec:'bus',door:0,open:false}
  const state={no,dir:0,rev:31,index,at,auto,wait:at===stop.d?4:0,stopId:b.list[index].id}
  const restored=readSingapore({read:()=>JSON.stringify({car,b:state,roadRev:29})})
  assert.equal(restored.bus.index,Math.max(1,index))
  if(!auto){
   assert.equal(distTo(restored.car,car),0)
   assert.equal(restored.car.h,car.h)
  }else{
   assert(Math.abs(restored.bus.at-Math.max(at,stop.d))<.3)
   assert(distTo(restored.car,busPose(b,restored.bus.at))<.01)
  }
  migrations++
 }
 for(let d=0;d<stop.d;d+=.35)sweep.sample({...busPose(b,d),travel:d},no+' empty')
 const out=driveCheck(sweep,route(no),0,1,false,no==='184')
 const passenger=driveCheck(sweep,route(no),0,2,true,no==='75')
 const back=route(no,no==='75'?1:0),last=back.list.length-1
 assert.equal(firstBoarding(back),no==='75'?0:1)
 const end=driveCheck(sweep,back,last-1,last)
 assert.deepEqual(out.calls.map(c=>c.id),['44069'])
 assert.deepEqual(passenger.calls.map(c=>c.id),['44069','44059'])
 assert.deepEqual(end.calls.map(c=>c.id),['44051','43991'])
 drives.push(out,passenger,end)
 departures.push({no,id:depot.id,originalGap:old,first:stop.id,last:back.list.at(-1).id,emptyMetres:round(stop.d)})
}
const geometry=sweep.measure()
console.log('Gali Batu',departures.length,'services',drives.length,'drives',migrations,'restores',geometry.samples,'samples',geometry.contacts.length,'collisions')
saveReport({departures,bays,drives,migrations,geometry})
assert(geometry.samples>20000&&geometry.triangles>400000)
assert.deepEqual(geometry.contacts,[])
