import assert from 'node:assert/strict'
import {db,busPose,busTick,readSingapore} from './qa/service-check.mjs'
import {busTrip,point,distTo,worldStop,nearRoad} from './dist/sg-net.js'
import {boardingChoice,boardingRun,datedLine,exception,eventCode} from './dist/sg-detour.js'
import {prepareDispatch,pace,dayMS,timetable,serviceOffsets} from './dist/sg-dispatch.js'
import {saveSingapore} from './dist/sg-journey.js'

prepareDispatch(db)
const day=Date.UTC(2026,11,24),start=day+18*3600000
const match=new Map()
for(const [id,list]of [
 ['09047','36 36B 77 124 143 167 174 190 518 972 972A 972M'],
 ['09048','7 7B 14 16 65 106 111 123 175 502'],
 ['13191','14 16 65 175']
])for(const n of list.split(' '))match.set(n,[...(match.get(n)||[]),id])
let count=0,samples=0,closed=0,seconds=0
for(const line of db.lines){
 const [no,dir,,ids]=line
 const expected=match.get(no)?.filter(id=>ids.includes(id))
 const run={day,ts:start}
 const changed=datedLine(line,run)
 if(!expected?.length){assert.equal(changed,line);continue}
 count++
 assert.deepEqual([...exception(line,run).skip].sort(),expected.toSorted())
 const skip=ids.findIndex(id=>expected.includes(id)),row=timetable(no,dir)
 const threshold=start-serviceOffsets(row)[skip+expected.length-1]*1000
 assert.equal(datedLine(line,{day,ts:threshold-1}),line)
 assert.equal(datedLine(line,{day,ts:threshold}),changed)
 for(const t of [day-dayMS,day+dayMS,day+7*dayMS,Date.UTC(2027,11,24)])assert.equal(datedLine(line,{day:t,ts:t+18*3600000}),line)
 const t=busTrip(changed),regular=busTrip(line),plan=pace(t)
 assert.equal(t.detour,eventCode)
 assert.equal(t.unmatched,0)
 assert.deepEqual(t.list.map(p=>p.id),ids.filter(id=>!expected.includes(id)))
 assert.equal(t.list.length,plan.length)
 assert.equal(t.list.length+expected.length,regular.list.length)
 for(const id of expected){
  const i=ids.indexOf(id)
  const pick=boardingChoice(regular,i,start)
  assert(pick.closed)
  const next=boardingRun(line,start,i)
  assert(!next||next.day>day)
  closed++
 }
 const before=t.list[skip-1],after=t.list[skip],roads=new Set()
 let roadGap=0
 for(let at=before.d;at<=after.d;at+=.5){
  const p=point(t.seg,at)
  for(const id of expected)assert(distTo(p,worldStop(id))>45,no+' too close to '+id)
  const r=nearRoad(p.x,p.z,1,true)
  if(r)roads.add(r.name)
  roadGap=Math.max(roadGap,r?.d??Infinity)
  samples++
 }
 assert(roads.has('Grange Road')&&roads.has('Orchard Link'),no+': '+Array.from(roads))
 assert(roadGap<14,no+' road gap '+roadGap)
 // Actually leave the preceding stop, pass the closure and call at
 // the correct following platform. Resume from the middle of the detour.
 Object.assign(t,{at:before.d,index:skip-1,wait:1,auto:true,runTime:plan[skip-1]-1,plan})
 let car={...busPose(t,t.at,'A95'),spec:'bus',model:'A95',route:no,v:0,travel:0,door:1,open:true,steer:0}
 let resumed=false,arrived=0,b=t
 for(let k=0;k<20000&&!arrived;k++){
  car.door+=Math.max(-.081,Math.min(.081,(car.open?1:0)-car.door))
  busTick(car,b,.05,()=>arrived++)
  seconds+=.05
  assert(Number.isFinite(car.x+car.z+car.elev+car.v))
  if(!resumed&&b.at>(before.d+after.d)/2){
   let serial
   saveSingapore({write:data=>{serial=data;return true}},{car,bus:b,virtualTime:start+50000})
   const q=readSingapore({read:()=>serial})
   assert.equal(q.bus.detour,eventCode)
   assert.equal(q.bus.index,skip)
   assert.equal(q.bus.list[skip].id,after.id)
   assert.equal(q.bus.at,b.at)
   assert(distTo(q.car,car)<.01)
   b=q.bus;car=q.car;resumed=true
  }
 }
 assert(resumed);assert.equal(arrived,1);assert.equal(b.index,skip);assert.equal(b.at,after.d)
}
assert.equal(count,22)
assert.equal(closed,26)
console.log('Orchard Road dated exceptions:',count,'services,',closed,'calls skipped,',samples,'samples,',Math.round(seconds),'s of simulation and',count,'restores')
