import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {calendar} from './dist/sg-dispatch.js'
import {assignments} from './dist/sg-assignments.js'
import {runsOn,specialDay,vehicle,timetable,nextRun,active,dayType,frequency,hm,pace,exactCount,minuteAt,dayMS,fullRosters} from './dist/sg-dispatch.js'
import {indexData,busTrip,tiles,nearRoad} from './dist/sg-net.js'
globalThis.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {busTick,busPose}=await import('./dist/sg-service.js')
const load=k=>JSON.parse(gunzipSync(readFileSync('dist/sg/'+k+'.bin')))
const db=indexData(...['roads','blocks','land','transit','places'].map(load),[],load('streets'),load('volumes'))
db.links=load('links')
const sat=Date.UTC(2026,11,19),mon=sat+2*dayMS
const dates=[Date.UTC(2026,11,25),Date.UTC(2027,1,8),Date.UTC(2027,9,28)]
for(let d of dates)assert.equal(dayType(d),2)
assert.equal(dayType(mon),0);assert.equal(dayType(sat),1)
assert.equal(dayType(sat+dayMS),2)
assert.equal(vehicle('179').model,'B9TL')
assert.equal(vehicle('684',450).model,'LCK6126EVG')
assert.equal(vehicle('660',440).required,'DD')
assert.equal(vehicle('660',450).required,'SD')
assert.deepEqual(timetable('660',0).times,[440,450,460,470,480,490])
assert.deepEqual(timetable('660M',0).times,[445,455,465,475,485])
assert.deepEqual(frequency(timetable('95',0),sat)[2],[16,19])
assert.equal(hm(1460),'00:20')
assert(active(timetable('179',0),mon+12*60000))
assert(!active(timetable('179',0),mon+22*60000))
assert(!active(timetable('660',0),sat+440*60000))
assert(!active(timetable('660',0),mon+441*60000))
assert(!active(timetable('660',0),mon+460*60000,99))
assert.equal(nextRun(timetable('660',0),mon+491*60000).ts,mon+dayMS+440*60000)
assert.equal(nextRun(timetable('660',0),dates[0],440).ts,dates[0]+3*dayMS+440*60000)
let weekend=0,weekendExact=0;const totals={},grades={},lines=new Set(),modelTypes=new Set(),unresolved=new Set(),allDirs=new Set(),pairs=new Set()
let served=0,visits=0,mismatch=0,dated=0,academic=0,unaligned=0,covered=0
for(const route of db.lines){
 const [no,d,,ids]=route,row=timetable(no,d)
 assert(assignments[no].operator)
 if(!row.times)continue
 // Compare the unchanged December baseline and the additional school services
 // on their respective operating days. All 49 term trips get the same tests.
 const mon=row.term?Date.UTC(2027,0,11):Date.UTC(2026,11,21),sat=mon-2*dayMS
 if(row.term)assert.deepEqual(runsOn(row,Date.UTC(2026,11,21)),[])
 assert(row.lta)
 assert.deepEqual(row.windows[0],[row.times[0],row.times.at(-1)])
 for(let day of [sat,sat+dayMS]){
  const runs=runsOn(row,day)
  if(!runs.length){assert.equal(row.windows[dayType(day)],null);continue}
  assert.deepEqual(row.windows[dayType(day)],[runs[0],runs.at(-1)])
  for(let m of runs){
   const ts=day+m*60000
   const next=nextRun(row,day,m,dayType(day))
   assert.equal(next.ts,ts)
   assert(active(row,ts))
   weekend++
   if(vehicle(no,m,d,day).grade==='trip')weekendExact++
  }
 }
 assert.equal(new Set(row.times).size,row.times.length)
 assert.deepEqual(row.times,[...row.times].sort((a,b)=>a-b))
 const trip=busTrip(route)
 assert.equal(trip.list.length,row.offsets.length)
 assert.equal(trip.list.length,ids.length)
 for(let i=1;i<ids.length;i++){
  const key=no+'/'+d+'/'+(i-1)
  if(!db.links[key]&&!db.links[ids[i-1]+'-'+ids[i]])pairs.add(key)
 }
 assert.equal(nextRun(row,sat,null,0).ts,mon+row.times[0]*60000)
 if(row.review)mismatch++
 allDirs.add(no+'/'+d)
 lines.add(no)
 covered+=trip.list.length
 unaligned+=trip.unmatched
 for(const m of row.times){
  const run=nextRun(row,sat,m,0)
  assert(run);assert.equal(run.ts,mon+m*60000)
  assert.equal(minuteAt(run.ts),m)
  assert(active(row,run.ts,0));assert.equal(!!active(row,sat+m*60000),runsOn(row,sat).includes(m))
  const v=vehicle(no,m,d,mon)
  grades[v.grade]=(grades[v.grade]||0)+1
  if(v.grade==='fallback')unresolved.add(no)
  modelTypes.add(v.model)
  if(v.required)assert.equal(v.required,['B9TL','A95','A95-3'].includes(v.model)?'DD':'SD')
  const b={...trip,at:0,index:0,auto:true,plan:pace(trip),wait:6,runTime:-6}
  const c={...busPose(b,0),v:0,steer:0,travel:0,door:1,open:true,spec:'bus',model:v.model}
  for(let step=0;step<121;step++){
   c.door+=Math.min(.081,Math.max(-.081,(c.open?1:0)-c.door))
   busTick(c,b,.05,()=>{})
   if(step<119)assert.equal(c.travel,0)
  }
  assert.equal(b.index,1);assert.equal(c.open,false)
  assert.equal(c.door,0);if(row.term)academic++;else dated++
 }
}
assert(exactCount>=30&&lines.size===exactCount)
assert(fullRosters.size>=15)
for(const n of fullRosters)for(const dir of [0,1]){
 const r=timetable(n,dir)
 if(!db.lines.some(l=>l[0]===n&&l[1]===dir))continue
 assert(r.times&&!r.review)
 assert(r.times.every(m=>vehicle(n,m,dir,r.term?Date.UTC(2027,0,11):mon).grade==='trip'))
}
for(let [no,dir]of db.lines)if(lines.has(no))assert(allDirs.has(no+'/'+dir))
assert.equal(weekend,163);assert.equal(dated,463);assert.equal(academic,49)
assert.equal(unaligned,0)
assert.equal(vehicle('925A',421,0,sat).model,'A22')
assert.equal(vehicle('925A',420,0,mon).model,'Citaro')
assert.equal(vehicle('97e',1085,1,mon).required,'DD')
assert.equal(vehicle('10e',475,0,mon).model,'B9TL')
assert.equal(vehicle('646',443,0,mon).grade,'photo')
for(let date of [24,31]){
 const day=Date.UTC(2026,11,date)
 assert.deepEqual(runsOn(timetable('646',1),day),[795,810])
 assert(active(timetable('646',1),day+795*60000))
 assert(!active(timetable('646',1),day+1095*60000))
 assert.deepEqual(runsOn(timetable('660',1),day),[])
 assert.equal(specialDay(timetable('457',1),day).window[0],750)
}
// M090: operator windows, service-day times and deck are known. A route photo
// must never turn a deck-only entry into a verified departure-level model.
const {passing:nearbyTrip}=await import('./dist/sg-traffic.js')
for(const [no,minutes]of [['169A',[412,419]],['169B',[449,462]]]){
 const row=timetable(no,0)
 assert(!fullRosters.has(no))
 for(let d=0;d<7;d++){
  const day=Date.UTC(2026,11,21+d),running=d<4
  assert.deepEqual(runsOn(row,day),running?minutes:[])
  for(let m=minutes[0]-2;m<=minutes[1]+2;m++){
   const ts=day+m*60000,j=minutes.indexOf(m)
   assert.equal(!!nearbyTrip(row,ts,0),running&&j>=0)
   if(!running||j<0)continue
   const a=nextRun(row,ts,m),v=vehicle(no,m,0,ts)
   assert.equal(a.ts,ts);assert.equal(v.grade,'photo');assert.equal(v.specific,null)
   assert.equal(v.required,j?'DD':'SD');assert.equal(v.model,j?'A95':'A22')
   assert(v.note.includes('车型未核')&&v.photo&&v.operatorSource)
  }
 }
}
console.log('169A/169B: four scheduled trips, 7 calendar dates, trip-level vehicles credited 0')
console.log('weekend',weekend,'trip model',weekendExact,'complete',fullRosters.size)
for(let code of ['65901','65909'])assert.equal(db.stops[code][3],'Sumang Lane')
assert.deepEqual([...db.stopServices.get('65901')].sort(),['104','382A','382G','673'])
assert.deepEqual([...db.stopServices.get('65909')].sort(),['104','382W','673'])
const tags=db.roads.filter(w=>w.sg?.length)
console.log({lines:lines.size,directions:allDirs.size,dated,mismatch,grades,modelTypes,unresolved,covered,unaligned,pairs:[...pairs].slice(0,20)})
console.log({roads:tags.length,limits:tags.filter(w=>w.sg[0]).length,turns:tags.filter(w=>w.sg[1]||w.sg[2]).length,bus:tags.filter(w=>w.sg[3]||w.sg[4]).length,dest:tags.filter(w=>w.sg[5]).length,buildings:db.blocks.filter(b=>b.sg).length})
const standard=[['95',0],['179',0],['123',0],['123',1]]
const network=process.argv.includes('--network')
const sample=process.argv.includes('--all')?[...allDirs].map(key=>{const [n,d]=key.split('/');return [n,+d]}):[['660',0],['660',1],['673',0],['673',1]]
for(let [n,d] of (network?db.lines:[...sample,...standard])){
 const t=busTrip(db.lines.find(r=>r[0]===n&&r[1]===d))
 Object.assign(t,{plan:pace(t),runTime:-6,wait:6,auto:true,index:0,at:0})
 const c={...busPose(t,0),v:0,steer:0,door:1,open:true,travel:0,spec:'bus'}
 let at=0,count=1
 const dt=.16
 while(!t.finished&&at<16000){
  c.door+=Math.min(dt*1.62,Math.max(-dt*1.62,(c.open?1:0)-c.door))
  busTick(c,t,dt,msg=>{if(msg!=='已到终点站')count++})
  at+=dt;assert(Number.isFinite(c.x+c.z+c.v+c.steer+c.elev))
 }
 assert(t.finished);assert.equal(count,t.list.length);assert.equal(t.unmatched,0)
 visits+=count;served++
 console.log(n,d,count,'stops',Math.round(at/60),'min',t.plan?Math.round(t.plan.at(-1)/60):'—','target',t.unmatched,'fallback')
}
if(network){assert.equal(served,804);assert.equal(visits,26960)}
console.log('pass',served,'end-to-end trips',visits,'calls')

