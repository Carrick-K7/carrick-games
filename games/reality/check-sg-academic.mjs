import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {academicDay,dayType,dayMS,dispatchAtStop,fullRosters,nextCall,nextRun,partialTimes,prepareDispatch,
  runKey,runsOn,selectedRun,serviceBoard,serviceOffsets,timetable,vehicle} from './dist/sg-dispatch.js'
const load=p=>JSON.parse(gunzipSync(readFileSync(p)))
const sources=load('qa/sg-duties.json.gz'),[stops,lines]=load('dist/sg/transit.bin')
prepareDispatch({stops,lines})
const day=s=>Date.parse(s+'T00:00:00Z')
const school=['2026-01-02','2026-03-13','2026-05-29','2026-06-29','2026-09-03','2026-09-14','2026-11-20','2027-01-04','2027-02-10','2027-03-22','2027-09-13','2027-11-19']
const vacation=['2026-03-18','2026-03-23','2026-05-01','2026-06-26','2026-07-06','2026-08-10','2026-09-04','2026-11-23','2026-12-21','2027-01-01','2027-01-02','2027-02-08','2027-02-09','2027-03-19','2027-05-03','2027-07-05','2027-08-10','2027-09-03','2027-11-22']
const row=timetable('983M',0)
assert(fullRosters.has('983M'))
for(const [operates,list]of [[true,school],[false,vacation]])for(const d of list){
 const t=day(d)
 assert.equal(academicDay('MOE',t),operates,d)
 assert.deepEqual(runsOn(row,t),operates?[400,410,420]:[])
 assert.deepEqual(serviceBoard(row,t).map(s=>s.minute),runsOn(row,t))
 for(const m of [400,410,420]){
  const v=vehicle('983M',m,0,t)
  assert.equal(v.grade==='trip',operates)
  if(operates)assert.equal(v.model,'BC12A04')
  assert.equal(!!dispatchAtStop(row,t+m*60000),operates)
 }
}
assert.equal(nextRun(row,day('2026-11-23')).day,day('2027-01-04'))
assert.equal(nextRun(row,day('2027-12-30')),null)
for(const [code,n]of [['179A',19],['179B',27],['983M',3]]){
 const r=timetable(code,0)
 assert.equal(r.times.length,n)
 assert.deepEqual(r.times,sources.guides[code].weekdays[0])
 const times=sources.lta[code].directions[0].firstTimes
 assert.deepEqual(r.offsets,times.map(t=>(t-times[0])*60))
 for(const d of ['2026-10-16','2026-12-22','2027-01-04','2027-01-11','2027-03-01','2027-04-12','2027-05-10']){
  const t=day(d),on=code==='983M'?d!=='2026-12-22':['2026-10-16','2027-01-11','2027-04-12'].includes(d)
  assert.equal(runsOn(r,t).length,on?n:0,code+' '+d)
 }
}
for(const n of ['179A','179B']){
 const row=timetable(n,0)
 assert.equal(nextRun(row,day('2026-12-07')).day,day('2027-01-11'))
 assert.equal(nextRun(row,day('2026-05-11')).day,day('2026-08-11'))
}
let short=0
for(const [no,dir]of [['95',0],['123',1],['179',0],['179B',0],['142A',0]]){
 const row=timetable(no,dir),ids=lines.find(([n,d])=>n===no&&d===dir)[3]
 const offsets=serviceOffsets(row)
 for(const p of row.partial){
  assert.equal(ids[p.index],p.origin)
  const recorded=sources.guides[no]?.starts?.[p.origin]
  const schedule=p.schedules
  if(no==='179B')assert.deepEqual(schedule[0],sources.guides[no].weekdays[1])
  else if(no==='142A')assert.deepEqual(schedule[0],sources.departures['142A'][1][2].map(([m])=>m))
  else if(no==='179'&&p.origin==='27329')assert.deepEqual([schedule[0],schedule[3],schedule[1],schedule[2]].flat(),recorded)
  else if(no==='123')assert.deepEqual([schedule[0][0],schedule[2][0]],recorded)
  else assert.deepEqual(schedule.flat(),recorded)
  for(const date of ['2026-12-21','2026-12-25','2026-12-26','2026-12-27','2027-01-11']){
   const t=day(date)
   for(const m of partialTimes(p,t)){
    const ts=t+m*60000
    const hit=nextCall(row,ts,p.index)
    const run=[hit,...(hit.also||[])].find(r=>r.origin===p.origin)
    assert(run,no+' missing '+p.origin+' '+m)
    assert.equal(run.origin,p.origin,no+' '+date+' '+m)
    assert.equal(run.at,ts)
    assert.equal(run.ts,ts)
    assert.equal(run.exact,true)
    assert.notEqual(runKey(no,dir,run.ts,run.origin),runKey(no,dir,run.ts))
    assert.equal(selectedRun(row,run,p.index-1),null)
    const final=ids.length-1
    const at=ts+Math.round(1000*(offsets[final]-offsets[p.index]))
    assert.equal(selectedRun(row,run,final).at,at)
    const visible=dispatchAtStop(row,ts,p.index)
    assert([visible,...(visible.also||[])].some(r=>r.origin===p.origin&&r.ts===ts))
    const v=vehicle(no,m,dir,ts,p.origin)
    if(no==='142A'){
     assert.equal(v.grade,'trip');assert.equal(v.model,'K230UB')
    }else assert.notEqual(v.grade,'trip')
    short++
   }
  }
 }
}
assert(short>=100)
for(const lookup of [dispatchAtStop,nextCall]){
 const result=lookup(timetable('179B',0),Date.UTC(2027,0,11,17,6),6)
 assert.deepEqual([result,...result.also].map(q=>[q.m,q.origin]),[[1019,undefined],[1026,'27231']])
}
console.log('School and NTU checks: 49 full departures,',short,'dated short starts. No inferred duty counted.')
