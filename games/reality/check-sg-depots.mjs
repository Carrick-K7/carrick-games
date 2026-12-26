import assert from 'node:assert/strict'
import {db,busPose,busTick,readSingapore,coachClearance} from './qa/service-check.mjs'
import {busTrip,distTo} from './dist/sg-net.js'
import {prepareDispatch,departureState,firstBoarding,pace,timetable} from './dist/sg-dispatch.js'
import {depot,depotGate,lastPublic} from './dist/sg-depots.js'
prepareDispatch(db)
const depots=new Set(['44989','22609','11379','84299'])
const sweep=coachClearance(),sampled=new Set()
let arrivals=0,starts=0,restores=0,empty=0
const pose=(t,d)=>({...busPose(t,d),v:0,open:false,door:0,steer:0,spec:'bus',route:t.no,model:'B9TL',travel:0})
for(const line of db.lines){
 const [no,dir,,ids]=line
 if(!ids.some(id=>depots.has(id)))continue
 assert(!ids.slice(1,-1).some(depot))
 const t=busTrip(line),last=t.list.length-1
 function load(index,at,auto){
  const car=pose(t,at)
  const b={no,dir,rev:32,index,at,wait:4,stopId:ids[index],auto}
  restores++
  return readSingapore({read:()=>JSON.stringify({b,car,roadRev:29})})
 }
 for(const i of [0,last-1]){
  if(!depot(ids[i])&&!depot(ids[i+1]))continue
  const pair=ids[i]+'-'+ids[i+1]
  if(sampled.has(pair)||pair.startsWith('44989-'))continue
  sampled.add(pair)
  let prev
  for(let d=t.list[i].d;d<t.list[i+1].d;d+=.45){
   const p=busPose(t,d)
   if(prev)assert(Math.acos(Math.cos(p.h-prev.h))/.45<1/8,pair+' turn')
   sweep.sample({...p,travel:d},pair)
   prev=p
  }
 }
 assert.equal(firstBoarding(t),Number(depots.has(ids[0])))
 if(depots.has(ids[0])){
  const q=t.list[1],p=departureState(t,0,true,null),driver=departureState(t,0,false,null)
  const pole={'44989':'44069','22609':'22191','11379':['32','145'].includes(no)?'11189':'11381','84299':'84431'}[ids[0]]
  assert.equal(q.id,pole)
  if(ids[0]==='11379')assert(q.d>245&&q.d<355,no+' empty approach '+q.d)
  assert(p.index===1&&p.at===q.d&&driver.index===1&&driver.at===0)
  assert(!depotGate({...t,...p})&&depotGate({...t,...driver}))
  const older=load(0,0,true)
  assert.equal(older.bus.index,1)
  assert.equal(older.bus.at,q.d)
  assert(distTo(older.car,q.bay)<.35)
  const oldDriver=load(0,0,false)
  assert.equal(oldDriver.bus.index,1)
  assert.equal(oldDriver.bus.at,0)
  assert(!oldDriver.car.open&&!oldDriver.car.door)
  const car=pose(t,0),b={...t,...driver,auto:true}
  let calls=0
  for(let i=0;i<7200&&!calls;i++){
   assert(!car.open)
   busTick(car,b,.1,()=>calls++)
  }
  assert(calls===1&&car.open&&b.index===1&&b.at===q.d)
  empty+=q.d
  if(no==='502A'){
   assert.deepEqual(timetable(no,dir).times,[436,456,476])
   assert.equal(p.plan[1],180)
   assert(Math.abs(b.runTime+b.wait-180)<.11)
  }
  starts++
 }
 if(depots.has(ids.at(-1))){
  const q=t.list[last-1]
  assert(lastPublic(q,t.list[last]))
  assert.equal(q.id,{'22609':'22199','11379':'11389','84299':'84439'}[ids.at(-1)])
  const b={...t,index:last-1,auto:true,at:q.d,wait:1,plan:pace(t)},car=pose(t,q.d)
  busTick(car,b,.16,()=>{},Infinity,true)
  assert(car.open&&b.finished&&b.index===last-1&&b.at===q.d)
  const old=load(last,t.total,true)
  assert(old.bus.finished&&old.bus.index===last-1&&old.bus.at===q.d)
  assert(distTo(old.car,q.bay)<.35)
  // The empty return can finish without an illegal passenger door cycle.
  const manual=pose(t,t.total),back={...t,index:last,at:t.total,auto:false}
  busTick(manual,back,.1,()=>{},Infinity,true)
  assert(back.finished&&!manual.open&&depotGate(back))
  const dispatch=pose(t,t.total-.21),end={...t,index:last,at:t.total-.21,auto:true}
  const calls=[]
  for(let i=0;i<160&&!end.finished;i++){
   busTick(dispatch,end,.1,s=>calls.push(s))
   assert(!dispatch.open&&!dispatch.door)
  }
  assert(end.finished&&end.at===t.total)
  assert.deepEqual(calls,['空车回场完成'])
  arrivals++
 }
}
assert.deepEqual([starts,arrivals],[15,11])
assert.equal(sampled.size,7)
const geometry=sweep.measure()
assert.deepEqual(geometry.contacts.slice(0,3),[])
console.log('Empty bus turns',geometry.samples,'poses',geometry.checked,'triangle checks')
console.log('Non-passenger terminals',starts,'departures',arrivals,'arrivals',restores,'old saves',Math.round(empty),'m outbound')
