import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {gzipSync} from 'node:zlib'
import {db} from './qa/vehicles-scene.mjs'
import {busTrip,distTo} from './dist/sg-net.js'
import {prepareFlow} from './dist/sg-flow.js'
import {coachPlate} from './dist/sg-coaches.js'
import {timetable,nextCall,prepareDispatch,runKey,vehicle,dispatchAtStop} from './dist/sg-dispatch.js'
const {busPose}=await import('./dist/sg-service.js')
const {passing,serviceFleet,streetTraffic}=await import('./dist/sg-traffic.js')
const {max,min,round,abs}=Math
const out=process.argv[2]&&resolve(process.argv[2])
if(out)mkdirSync(out,{recursive:true})
prepareFlow()
prepareDispatch(db)
assert.equal(passing,dispatchAtStop)

// The game clock takes already shifted Singapore wall time. The calls
// are measured from doors opening within sight of the *same* numbered
// pole, not just when a timetabled bus is created elsewhere on its line.
const start=Date.UTC(2026,11,21,8),id='17111',duration=1800
const [x,z,name]=db.stops[id]
const expected=new Map(),p={x,z,y:1.67,h:0}
for(const line of db.lines){
 const [no,dir,,ids]=line
 for(let j=0;j<ids.length-1;j++){
  if(ids[j]!==id)continue
  const row=timetable(no,dir)
  const trip=busTrip(line)
  const q=busPose(trip,trip.list[j].d)
  assert(distTo(q,p)<10)
  if(!p.h)p.h=q.h+Math.PI
  for(let a=nextCall(row,start,j);a&&a.at<start+duration*1000;a=nextCall(row,a.at+10,j)){
   const key=runKey(no,dir,a.ts,a.origin)
   const {model,grade}=vehicle(no,a.minute,dir,a.ts,a.origin)
   assert.equal(passing(row,a.at,j).ts,a.ts)
   assert(!expected.has(key))
   expected.set(key,{no,dir,key,seconds:(a.at-start)/1000,method:a.method,model,grade})
  }
 }
}
assert.equal(expected.size,18)
const calls=[],unique=new Set(),plates=new Set(),seen=new Set(),sameLine=new Set(),idle=new Map(),models=new Set()
let low=Infinity,high=0,still=0,prev=new Map(),maxMotion=0,largest,queued
const dt=out?.025:.1
const hz=4,record=!!out&&process.argv.includes('--record')
const frames=[]
function snapshot(t,coaches,cars){
 if(!out)return
 return {t,p:{...p},coaches:coaches.map(c=>({...c})),cars:cars.map(({id,x,z,elev,h,d,steer,pitch,sweep,frontExtra,brake})=>
  ({id,x,z,elev,h,d,steer,pitch,sweep,frontExtra,brake}))}
}
// Independent four-axis body check, including the longer three-door A95.
let pairChecks=0
const {sin,cos}=Math
function contact(a,b){
 const dx=b.x-a.x,dz=b.z-a.z,bus=b.spec==='bus'
 if(abs(dx)>14||abs(dz)>14||abs(a.elev-b.elev)>2.4)return false
 pairChecks++
 const L=a.model==='A95-3'?6.25:6.06,w=bus?1.29:.97,l=bus?(b.model==='A95-3'?6.25:6.06):2.45
 const s=abs(sin(a.h-b.h)),c=abs(cos(a.h-b.h))
 return abs(dx*cos(a.h)+dz*sin(a.h))<1.29+w*c+l*s&&
  abs(dx*sin(a.h)-dz*cos(a.h))<L+l*c+w*s&&
  abs(dx*cos(b.h)+dz*sin(b.h))<w+1.29*c+L*s&&
  abs(dx*sin(b.h)-dz*cos(b.h))<l+L*c+1.29*s
}
const roundTime=t=>round(t*1000)/1000
for(let k=0;k<=duration/dt;k++){
 const t=k*dt
 const {coaches,cars}=streetTraffic(p,null,t,start+t*1000)
 if(record&&k<duration/dt&&k%Math.round(1/dt/hz)===0){
  frames.push(snapshot(t,coaches,cars))
  if(frames.length===hz*60){
   const index=Math.floor(t/60)
   writeFileSync(out+'/minute-'+index+'.json.gz',gzipSync(JSON.stringify(frames),{level:1}))
   frames.length=0
  }
 }
 const keys=new Set(),lines=new Set(),current=new Map()
 for(const c of coaches){
  const key=c.runKey,line=c.route+'/'+c.dir
  for(const a of cars)assert(!contact(c,a),'contact '+t+' '+key+' x '+a.id)
  for(const a of coaches)if(a.runKey<key)assert(!contact(c,a),'coach overlap '+t+' '+key+' x '+a.runKey)
  assert(!keys.has(key),'two copies of '+key)
  keys.add(key)
  if(lines.has(line)){
   sameLine.add(line)
   queued??=snapshot(t,coaches,cars)
  }
  lines.add(line)
  const was=prev.get(key)
  if(was){
   assert.equal(c,was.c)
   const motion=distTo(c,was)
   assert(motion<dt*40+.12)
   maxMotion=max(maxMotion,motion)
  }
  current.set(key,{x:c.x,z:c.z,c})
  const delay=c.v<.02&&!c.open&&c.route!=='—'?(idle.get(key)||0)+dt:0
  idle.set(key,delay)
  still=max(still,delay)
  unique.add(key)
  models.add(c.model)
  assert.equal(c.plate,coachPlate(c.model,key))
  plates.add(c.plate)
  if(c.nextStop!==id||c.door<.62||abs(c.v)>.01||distTo(c,p)>12||seen.has(key))continue
  const call=expected.get(key)
  assert(call,'unexpected service '+key)
  assert.equal(c.model,call.model)
  assert.equal(c.assignment,call.grade)
  assert.equal(c.method,call.method)
  assert.equal(c.route,call.no)
  assert.equal(c.dir,call.dir)
  const plate=c.plate
  assert(!calls.some(q=>q.plate===plate))
  const observed=roundTime(t)
  calls.push({...call,plate,observed,delta:roundTime(t-call.seconds),around:coaches.length})
  seen.add(key)
  if(out)writeFileSync(out+'/arrival-'+calls.length+'.json',JSON.stringify(snapshot(t,coaches,cars)))
 }
 for(const [key,q] of prev)if(!keys.has(key))assert(distTo(p,q)>380,'vanished '+key)
 if(coaches.length>high){high=coaches.length;largest=snapshot(t,coaches,cars)}
 low=min(low,coaches.length)
 prev=current
}
const order=[...expected.values()].sort((a,b)=>a.seconds-b.seconds)
const report={id,name,day:'2026-12-21',localStart:'08:00:00',duration,dt,hz:record?hz:undefined,low,high,still:roundTime(still),
 maxStep:roundTime(maxMotion),pairChecks,runs:unique.size,registrations:plates.size,models:[...models],sameLine:[...sameLine],
 order:order.map(q=>q.no),calls}
console.log('17111',seen.size,'/',expected.size,'calls',low,'to',high,'nearby',unique.size,'runs',plates.size,'plates',
 models.size,'models',sameLine.size,'lines with overlapping runs',roundTime(still),'s max wait')
if(out){
 writeFileSync(out+'/weekday.json',JSON.stringify(report,null,1)+'\n')
 for(const [name,data] of Object.entries({largest,queued}))if(data)writeFileSync(out+'/'+name+'.json',JSON.stringify(data))
}
assert.equal(seen.size,expected.size)
assert(high>=5&&models.size>=5&&sameLine.size>=1&&still<90)
assert.equal(plates.size,unique.size)
assert(new Set(calls.map(c=>c.model)).size>=4)
assert(calls.every(c=>abs(c.delta)<60))
assert.deepEqual(calls.map(q=>q.key),order.map(q=>q.key))

// Select a real trip in the same clock. It must suppress just that run,
// leaving other departure times of the same route eligible. Walking out
// of range and immediately back must not spawn a second copy.
const trip=busTrip(db.lines.find(l=>l[0]==='179'&&!l[1]))
const at=Date.UTC(2026,11,19,12),here={...busPose(trip,0),spec:'bus'}
const initial=serviceFleet(here,0,trip,at)
const other=initial.find(c=>c.route==='199')
assert(other)
assert.equal(other.runKey,runKey('199',0,at))
const asPlayer=serviceFleet({...here,runKey:other.runKey},.25,trip,at+250)
assert(!asPlayer.some(c=>c.runKey===other.runKey))
const selected=asPlayer[0]
assert(selected)
serviceFleet({...p,x:p.x+1600},2.5,null,at+2500)
const back=serviceFleet(here,4.5,trip,at+4500)
assert(!back.some(c=>c.runKey===selected.runKey))
console.log('No duplicate of a claimed departure or immediately re-entered stop')

// At 17:06 the intermediate start of a 179B and a full run have the
// same scheduled time at 27231. Both must board, in distinct bodies.
// The observation point is offset from the lane to let the queue clear.
const clock=Date.UTC(2027,0,11,17,6)
const [sx,sz]=db.stops['27231'],watcher={x:sx+7,z:sz,y:1.67,h:0}
const row=timetable('179B',0),full=dispatchAtStop(row,clock,6)
const partial=full.also.find(q=>q.origin==='27231')
assert(partial&&full.at===partial.at&&full.ts!==partial.ts)
const duties=[full,partial].map(a=>runKey('179B',0,a.ts,a.origin))
const served=new Map()
let both=false,nearest=Infinity
for(let k=0;k<1200;k++){
 const t=k*.05
 const fleet=serviceFleet(watcher,t,null,clock+(t-6)*1e3)
 const list=fleet.filter(c=>duties.includes(c.runKey))
 assert.equal(new Set(list.map(c=>c.runKey)).size,list.length)
 if(list.length===2){
  both=true;nearest=min(nearest,distTo(...list))
  assert.notEqual(list[0].plate,list[1].plate)
 }
 for(const c of list){
  if(c.nextStop!=='27231'||c.door<.62||abs(c.v)>.01)continue
  served.set(c.runKey,c.plate)
 }
}
assert(both&&nearest>12&&duties.every(duty=>served.has(duty)))
const claimed=serviceFleet({...watcher,runKey:duties[0]},0,null,clock-6000)
assert(!claimed.some(c=>c.runKey===duties[0]))
assert(claimed.some(c=>c.runKey===duties[1]))
console.log('179B at 27231',Object.fromEntries(served),'minimum separation',roundTime(nearest))
if(out)writeFileSync(out+'/coincident.json',JSON.stringify({day:'2027-01-11',local:'17:06',stop:'27231',
 duties:Object.fromEntries(served),nearest:roundTime(nearest)},null,1)+'\n')
