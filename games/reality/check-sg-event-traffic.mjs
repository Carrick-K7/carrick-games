// Exercise the actual traffic pool, not only the operator timetable.
import assert from 'node:assert/strict'
import {db} from './qa/service-check.mjs'
import {worldStop,distTo} from './dist/sg-net.js'
import {serviceFleet} from './dist/sg-traffic.js'
import {prepareDispatch,nextCall,timetable,runKey,vehicle} from './dist/sg-dispatch.js'
import {prepareFlow} from './dist/sg-flow.js'
import {exception,eventCode} from './dist/sg-detour.js'
prepareFlow()
prepareDispatch(db)
const day=Date.UTC(2026,11,24),start=day+19*3600000
let queries=0,found=0,closed=0,queued=0
const active=new Set()
for(const line of db.lines){
 const gap=exception(line,{day,ts:start})
 if(!gap)continue
 const [no,dir,,ids]=line
 for(let i=gap.from-1;i<=gap.to+1;i++){
  const run=nextCall(timetable(no,dir),start,i)
  if(run?.day!==day)continue
  const p=worldStop(ids[i])
  Object.assign(p,{y:1.67,h:.9,z:p.z+15})
  // Reset to another observation point. Pre- and post-midnight calls
  // count towards the same operating day.
  const t=1000-++queries,key=runKey(no,dir,run.ts,run.origin)
  const coaches=serviceFleet(p,t,null,run.at)
  const coach=coaches.find(c=>c.runKey===key)
  if(i>=gap.from&&i<=gap.to){
   assert(!coach,no+' spawned at a closed stop '+ids[i])
   closed++
   continue
  }
  assert(coach,no+' absent beside '+ids[i])
  active.add(no)
  found++
  assert.equal(coach.detour,eventCode)
  assert.equal(coach.nextStop,ids[i])
  assert.equal(coach.model,vehicle(no,run.minute,dir,run.ts,run.origin).model)
  if(no==='972A'){
   // The two independently estimated departures coincide. Do not
   // delete the second service or advance it inside the first bus.
   const other=coaches.find(c=>c.route==='972'&&c.nextStop===ids[i])
   assert(other&&other.open&&!coach.open)
   assert(distTo(other,coach)>15)
   let opened=false
   for(let j=1;j<200;j++){
    const next=serviceFleet(p,t+j*.2,null,run.at+j*200)
    const row=next.filter(c=>c.runKey===key)
    assert.equal(row.length,1)
    const front=next.find(c=>c.runKey===other.runKey)
    if(front)assert(distTo(front,row[0])>12.6)
    if(row[0].open&&row[0].nextStop===ids[i]){opened=true;break}
   }
   assert(opened)
   queued++
  }
 }
}
assert.equal(closed,25)
assert.equal(found,42)
assert.equal(active.size,21)
assert.equal(queued,2)
console.log('Dec 24 live traffic',active.size,'active lines',closed,'skipped calls',found,'served neighbours',queued,'972A queued')
