// Offline, physical service-day replay. Run from the game directory.
// The steps use the game's coach dynamics, station gates and actual
// duty, including weekends, coincident calls and school short starts.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync,gzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {db,busPose,busTick,aligned} from './service-check.mjs'
import {busTrip,distTo} from '../dist/sg-net.js'
import {departureState,prepareDispatch,fullRosters,timetable,serviceBoard,partialTimes,selectedRun,vehicle,
 runKey,dayMS,dayType} from '../dist/sg-dispatch.js'
import {datedLine} from '../dist/sg-detour.js'
import {coachPlate} from '../dist/sg-coaches.js'
import {installRoadProfiles} from '../dist/sg-grade-cache.js'

installRoadProfiles(db.roads,JSON.parse(gunzipSync(readFileSync('dist/sg/profiles.bin'))))
prepareDispatch(db)
const inputs=['sg-service.js','sg-dispatch.js','sg-calendar.js','sg-detour.js','sg-times.js',
 'sg-kerb-links.js','sg-depots.js','sg-net.js','sg-clearance.js','sg-jm16.js','sg-grades.js','sg-coach-grade.js','sg-running.js',
 'sg-assignments.js','sg-coaches.js','sg-grade-cache.js','sg/profiles.bin','sg/transit.bin','sg/links.bin','validation/service-ledger.json.gz']
const files=Object.fromEntries(inputs.map(f=>[f,createHash('sha256').update(readFileSync('dist/'+f)).digest('hex')]))
const out={inputs:files,step:.16,mode:'Scheduled, without ambient traffic, game seconds. Intermediate times simulated.',days:[]}
const days=[21,26,20].map(d=>Date.UTC(2026,11,d))
const week=Date.UTC(2027,0,11)
const stress=['960e','851e']
const examples=[...fullRosters,...stress]
const times=new Set()
let doors=0,trips=0
function enter(job){
 const {line,run}=job,[no,dir]=line
 const t=busTrip(datedLine(line,run)),row=timetable(no,dir),start=run.start||0
 assert(t&&t.unmatched===0&&t.list[start].id===(run.origin||line[3][0]))
 const duty=selectedRun(row,run,start)
 assert.equal(duty.ts,run.ts)
 const selected=vehicle(no,duty.minute,dir,duty.ts,duty.origin)
 if(fullRosters.has(no)&&!job.special){
  assert.equal(selected.grade,'trip',no+'/'+dir+' '+duty.minute)
 }
 Object.assign(t,departureState(t,start,true,duty))
 const car={...busPose(t,t.at,selected.model),v:0,steer:0,travel:0,door:1,open:true,model:selected.model,spec:'bus'}
 const id=runKey(no,dir,run.ts,run.origin),plate=coachPlate(car.model,id)
 assert(plate)
 const initial=t.index
 let maxGap=0,maxStep=0
 const calls=[]
 function record(now){
  const current=t.list[t.index]
  assert.equal(t.index,initial+calls.length,id+' out of order')
  assert(car.open&&car.door>.6&&Math.abs(car.v)<.13,id+' doors')
  assert.equal(t.at,current.d,id+' platform')
  const gap=distTo(car,current.bay)
  assert(gap<.2,id+' platform drift '+current.id+' '+gap)
  assert(aligned(car,current),id+' wrong berth '+current.id)
  maxGap=Math.max(gap,maxGap)
  calls.push([current.id,Math.round(now*100)/100])
 }
 // Keep the depot dispatch and the first passenger door event distinct.
 // Start the autonomous coach at the depot, with the first public stop
 // already selected. The passenger path by itself would omit this leg.
 const empty=initial>start
 if(empty){
  Object.assign(t,{at:0,wait:0,runTime:0})
  Object.assign(car,busPose(t,0,car.model),{door:0,open:false})
 }
 let now=empty?0:-6,at=t.at,next=false,lastAt=now
 if(!empty)record(now)
 while(!t.finished&&now<13500){
  const dt=out.step
  car.door+=Math.max(-dt*1.62,Math.min(dt*1.62,(car.open?1:0)-car.door))
  busTick(car,t,dt,msg=>{if(msg!=='已到终点站')next=true})
  now+=dt
  assert(Number.isFinite(car.x+car.z+car.elev+car.v+car.door))
  if(empty&&t.at<t.list[initial].d-.01)assert(!car.open&&car.door<.01)
  if(next&&car.open&&car.door>.6){
   assert(now>lastAt)
   record(now);lastAt=now;next=false
  }
  assert(t.at>=at-1e-5&&t.at-at<5.7,id+' discontinuity')
  maxStep=Math.max(maxStep,t.at-at)
  at=t.at
 }
 assert(t.finished&&t.at===t.total,id+' incomplete')
 assert.deepEqual(calls.map(c=>c[0]),t.list.slice(initial).map(s=>s.id),id)
 doors+=calls.length;trips++
 const simulation={id,minute:run.minute,origin:run.origin||null,start:initial,exact:run.exact,
  model:selected.model,grade:selected.grade,plate,empty:empty?{id:t.list[start].id,metres:+t.list[initial].d.toFixed(1)}:null,seconds:+now.toFixed(2),metres:+(t.total-t.list[initial].d).toFixed(1),
  maxGap:+maxGap.toFixed(3),maxStep:+maxStep.toFixed(3),calls}
 return simulation
}
for(const no of examples){
 const routes=db.lines.filter(l=>l[0]===no)
 assert(routes.length)
 const dates=no==='983M'?[week,...days]:[...days]
 if(routes.some(l=>timetable(no,l[1]).eve))dates.push(Date.UTC(2026,11,24))
 for(const day of dates){
  const special=day===Date.UTC(2026,11,24)
  const queue=[],services=[]
  for(const line of routes){
   const dir=line[1],row=timetable(no,dir)
   for(const slot of serviceBoard(row,day)){
    queue.push({line,special,run:{day,...slot,m:slot.minute,ts:day+slot.minute*60000}})
   }
   for(const p of row.partial||[])for(const minute of partialTimes(p,day)){
    queue.push({line,special,run:{day,minute,m:minute,start:p.index,origin:p.origin,ts:day+minute*60000,exact:true}})
   }
  }
  queue.sort((a,b)=>a.run.ts-b.run.ts)
  // One monotonic clock and independent vehicle states per departure.
  // Record the actual overlapping intervals for the full operating day.
  const busy=[]
  let peak=0,k=0,now=day
  for(let m=0;m<1440;m++,now+=60000){
   while(busy.length&&busy[0]<=now)busy.shift()
   while(k<queue.length&&queue[k].run.ts<=now){
    const job=queue[k++]
    assert.equal(now,job.run.ts)
    const s=enter(job)
    assert(!times.has(s.id));times.add(s.id)
    busy.push(now+s.seconds*1000)
    busy.sort((a,b)=>a-b)
    peak=Math.max(peak,busy.length)
    services.push(s)
   }
  }
  assert.equal(k,queue.length)
  assert.equal(now,day+dayMS)
  out.days.push({no,date:day,kind:dayType(day),special,peak,services})
 }
 console.log('Simulated',no,'cumulative',trips,doors)
}
const outPath='dist/validation/operating-days.json.gz'
out.stats={lines:examples.length,trips,doors,days:out.days.length}
if(process.argv[2]==='--write')writeFileSync(process.argv[3]||outPath,gzipSync(JSON.stringify(out),{level:9}))
else assert.deepEqual(gzipSync(JSON.stringify(out),{level:9}),readFileSync(outPath))
console.log(out.stats)
