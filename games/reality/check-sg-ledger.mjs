// M081–M089. Compare public, independently collected tables with the
// actual game. The archive and the generated ledger must agree byte-for-byte
// on replays. Only --write refreshes the latter, never during a test.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import {db} from './qa/service-check.mjs'
import {busTrip} from './dist/sg-net.js'
import {assignments} from './dist/sg-assignments.js'
import {calendar,vehicle,fullRosters,dayType,dayMS,timetable,prepareDispatch,runsOn,serviceBoard,dispatchAtStop,
  selectedRun,nextRun,runKey,serviceWindows,partialTimes,hm,serviceOffsets} from './dist/sg-dispatch.js'

const load=f=>JSON.parse(gunzipSync(readFileSync(f)))
const sources=load('qa/sg-duties.json.gz')
const output='dist/validation/service-ledger.json.gz'
prepareDispatch(db)
const dates=[Date.UTC(2026,11,21),Date.UTC(2026,11,26),Date.UTC(2026,11,20)]
const publicHoliday=Date.UTC(2026,11,25),term=Date.UTC(2027,0,11)
const iso=d=>new Date(d).toISOString().slice(0,10)
const numbers=new Set(db.lines.map(l=>l[0]))
const numeric=[...numbers].filter(s=>/^\d+$/.test(s))
const suffixes=[...numbers].filter(s=>!numeric.includes(s))
const trunks=new Set([...numbers].map(n=>n.replace(/\D+$/,'')))
assert.deepEqual([numbers.size,numeric.length,suffixes.length,trunks.size],[605,373,232,378])
assert.equal(Object.keys(sources.lta).length,numbers.size)
const firstWave='647 649 667 668 670 676 680 681 684 174e 196e'.split(' ')
const candidates='651 657 661 673 675 677 678 683 963e 646 652 666 30e 660'.split(' ')
const origins={
 '43581':'Blk 347','46449':'Blk 875','44589':'Opp Blk 489A','17201':'Blk 308','54469':'Opp Blk 649',
 '59219':'Opp Blk 288','64409':'Blk 477A','66601':'Blk 991A','44889':'Opp Blk 816A','22009':'Boon Lay Interchange',
 '93049':'Lagoon View','03222':'Hub Synergy Pt','03539':'Marina Bay Stn','02149':'Suntec Twr Three',
 '02151':'Suntec Convention Ctr','08041':'YMCA','50119':'St. Joseph Instn Jnr','10499':'Kampong Bahru Terminal',
 '52009':'Toa Payoh Interchange','45321':'Yew Tee Stn','22609':'Soon Lee Depot','47009':'Woodlands Temporary Interchange',
 '44551':'Opp Blk 486','46009':'Woodlands Interchange','02101':'Marina Centre Terminal',
 '59009':'Yishun Interchange','05012':"Pearl's Hill"
}
const labels=[['Weekdays','Weekdays(except School Holidays)'],['Saturdays','Weekends & Public Holidays'],
 ['Sundays & Public Holidays','Weekends & Public Holidays']]
const asOf='2026-12-26'
const register='https://sgwiki.com/wiki/Volvo_B9TL_(Wright_Eclipse_Gemini_2)_(Batch_4)'
function typeFor(plate){
 // The three 851e duties are SBS3472C. This registration is in the
 // manufacturer batch table even when absent from a line's main fleet.
 if(plate==='SBS3472C')return ['B9TL',register]
 return sources.types[plate]||[]
}
const countBy={weekday:0,saturday:0,sunday:0,school:0,trip:0,schoolTrip:0}
const roster=new Map(),records=[],seen=new Set(),closed=[],conflicts=[]
let calls=0,weekdays=0,visits=0,passengerStarts=0
for(const line of db.lines){
 const [no,dir,,ids]=line,k=no+'/'+dir,source=sources.lta[no],r=timetable(no,dir)
 assert(!seen.has(k));seen.add(k)
 assert(source.date===asOf&&/^[a-f0-9]{64}$/.test(source.sha))
 const local=source.directions[dir]||source.directions[0],op=sources.operators[k]
 const first=ids[0],last=ids.at(-1),raw=local.ids
 const lo=raw.indexOf(first),end=raw.lastIndexOf(last)
 assert(lo>=0&&end>lo,k)
 assert.deepEqual(ids,raw.slice(lo,end+1),k+' stop order')
 if(lo||end+1!==raw.length){
  assert(['160','170','170X','950'].includes(no))
  assert(dir===0?last==='46101':first==='46109')
  passengerStarts++
 }
 const hours=dir===1&&local.returnHours||local.hours
 assert.deepEqual(r.windows,op?.hours||hours,k+' service day')
 if(op){
  assert.equal(op.date,asOf)
  if(op.bands.length)assert.deepEqual(r.bands,[...op.bands,null])
 }
 const guide=sources.guides[no]
 if(no==='179')assert.deepEqual(r.bands,[...guide.bands.map(v=>v[1]),null])
 const trip=busTrip(line)
 assert.equal(trip.unmatched,0,k+' links')
 assert.equal(trip.list.length,ids.length)
 assert(trip.total>0&&Number.isFinite(trip.total))
 assert.equal(serviceOffsets(r).length,ids.length,k+' clock')
 calls+=ids.length
 const duties=sources.departures[no]||[],starts=[...new Set(duties.map(s=>s[0]))]
 const origin=starts[dir]
 const assignment=assignments[no]
 const slug=assignment.source?.split('#')[0].split('/').at(-1)
 const page=sources.pages[slug]
 const staged=fullRosters.has(no)||['851e','960e'].includes(no)
 if(staged){
  assert(page&&page.edited<=asOf&&page.date===asOf)
  assert(origin&&origins[first]&&origin.includes(origins[first]),k+' '+first+' '+origin)
 }
 const groups=[]
 const set=roster.get(no)||{directions:[],total:0,proven:0,missing:[]}
 const shift=dir===1&&(no==='97e'||no==='960e')?2:0
 const summary={dir,first,last,dayCounts:[]}
 for(let i=0;i<3;i++){
  const stamp=r.term&&i===0?term:dates[i]
  assert.equal(dayType(stamp),i)
  const mins=runsOn(r,stamp),published=duties.find(([from,days])=>from===origin&&labels[i].includes(days))?.[2]||[]
  if(staged)assert.deepEqual(mins,published.map(([m])=>m+shift),k+' '+i)
  if(no==='14e'&&!i)assert.deepEqual(mins,guide.starts[first])
  if(mins.length&&r.times){
   assert.deepEqual(r.windows[i],[mins[0],mins.at(-1)])
   if(!r.term&&!['646','10e'].includes(no))assert.deepEqual(mins,published.map(([m])=>m+shift),k+' '+i)
   if(['646','10e'].includes(no)&&minList(published,shift).join()!==mins.join()){
    conflicts.push({k,kind:i,roster:minList(published,shift),used:mins})
   }
  }
  const row=[]
  for(const m of mins){
   const ts=stamp+m*60000,ride=nextRun(r,stamp,m,i)
   assert.equal(ride.ts,ts)
   assert.equal(ride.m,m)
   const match=published.find(([p])=>p+shift===m)
   const tag=match?.[1]||null,[model,typeSource]=typeFor(tag)
   const v=vehicle(no,m,dir,ts)
   const credited=v.grade==='trip'
   if(credited){
    assert(tag&&/^(?:SG|SBS|SMB)\d{1,4}[A-Z]$/.test(tag),k+' '+hm(m)+' missing registration')
    assert.equal(v.specific,model,k+' '+hm(m)+' '+tag)
    assert.equal(v.model,model)
    assert(typeSource===register||sources.pages[typeSource]?.date===asOf)
    assert.equal(v.review,undefined)
    if(r.term)countBy.schoolTrip++;else countBy.trip++
    set.proven++
   }else{
    assert(!model||v.review,k+' '+hm(m)+' '+tag+' should be checked')
    set.missing.push([dir,i,m,v.review||v.grade])
   }
   if(fullRosters.has(no))assert(credited,k+' '+m)
   if(staged)for(let j=0;j<ids.length;j++){
    const chosen=selectedRun(r,ride,j)
    const at=dispatchAtStop(r,chosen.at,j)
    assert([at,...(at?.also||[])].some(a=>a&&a.ts===ts&&a.exact),k+'/'+j+' '+m)
    visits++
   }
   const label=r.term?'school':['weekday','saturday','sunday'][i]
   countBy[label]++;set.total++
   row.push({minute:m,registerMinute:match?.[0]??null,tag,grade:v.grade,confirmed:credited?model:null,
    typeSource:typeSource||null,issue:v.review||null})
  }
  summary.dayCounts.push([row.filter(q=>q.confirmed).length,row.length])
  groups.push({kind:['weekday','saturday','sunday/PH'][i],windows:serviceWindows(r,stamp),referenceDay:iso(stamp),
   bands:r.bands?.[i]||null,departures:row})
 }
 if(r.times){
  set.directions.push(summary);roster.set(no,set)
  assert.deepEqual(runsOn(r,publicHoliday),runsOn(r,dates[2]))
  if(!r.windows[2])assert.equal(serviceBoard(r,publicHoliday).length,0)
 }
 if([...firstWave,'648'].includes(no)){
  const buses=runsOn(r,dates[0])
  for(let i=0;i<7;i++){
   const day=Date.UTC(2026,11,14+i)
   assert.deepEqual(runsOn(r,day),i<5?buses:[])
   for(let m=0;m<1440;m++){
    const run=dispatchAtStop(r,day+m*60000,0)
    assert.equal(!!run,i<5&&buses.includes(m),k+' '+i+' '+hm(m))
    if(run){assert.equal(runKey(no,dir,run.ts),k+'/'+(day+m*60000));weekdays++}
   }
  }
  closed.push(k)
 }
 const partial=(r.partial||[]).map(part=>({id:part.origin,schedules:part.schedules,
  shortRoster:no==='142A'?sources.departures[no].find(([name])=>name===part.origin)?.[2]:undefined}))
 // A snapshot certifies what was on the source page on a particular
 // date. It cannot certify any unstated future operator expiry. Scope,
 // simulated calendar bounds and the next announced change are distinct.
 const campus=['179','179A','179B'].includes(no)
 const validity={observed:source.date,evidencePeriod:[source.date,source.date],operatorEnd:null,
  calendarPeriod:['2026-01-01',r.term==='NTU'?'2027-08-08':'2027-12-31'],
  supersededOn:campus?'2026-12-27':null}
 const official='https://www.lta.gov.sg/map/busService/bus_route_xml/'+no+'.xml'
 records.push({no,dir,parent:no.replace(/\D+$/,''),kind:/^\d+$/.test(no)?'numeric':'suffix',
  from:first,to:last,stops:ids,metres:Math.round(trip.total),operator:assignment.operator,
  validity,term:r.term||null,calendar:groups,partial,exceptions:r.eve,rosterOrigin:origin,boardingShift:shift,
  publicHours:hours,source:official,sha256:source.sha,serviceSource:op?.ref||official,
  publishedTimes:guide?'https://landtransportguru.net/bus'+no.toLowerCase()+'/':null,
  roster:page?{page:slug,revision:page.revision,edited:page.edited,checked:page.date}:null})
}
function minList(t,delta){return t.map(([m])=>m+delta)}
assert.equal(seen.size,804)
assert.equal(Object.keys(calendar).length,804)
assert.equal(passengerStarts,8)
assert.equal(calls,26960)
assert.equal(closed.length,24)
assert.equal(weekdays,325)
for(const n of firstWave){
 const data=roster.get(n)
 assert.equal(data.directions.length,2)
 assert.equal(data.proven,data.total)
}
const d648=records.find(q=>q.no==='648'&&q.dir===0)
const r648=records.find(q=>q.no==='648'&&q.dir===1)
assert.equal(d648.from,'46449')
assert.equal(d648.roster.revision,757953)
assert.equal(d648.roster.edited,'2026-12-19')
assert.equal(d648.stops.length,19)
assert.deepEqual(d648.calendar[0].departures.map(d=>d.tag),['SG5967R','SG5966T','SMB1553A','SG5812D','SMB1550H'])
assert.equal(d648.calendar[0].departures[2].confirmed,'A22')
assert.deepEqual(r648.stops,'03222 03111 03071 03031 03011 02111 04111 04121 08041 08031 47491 47569 47579 46681 46699 46401 46411 46431 46441'.split(' '))
assert.deepEqual(r648.calendar[0].departures.map(q=>[q.minute,q.confirmed]),[[1095,'A95'],[1110,'A22']])
assert.deepEqual(roster.get('654').missing.map(v=>v[2]),[470,1110,1120])
assert.deepEqual(roster.get('14e').missing.map(v=>v[2]),[445])
assert.deepEqual(roster.get('655').missing.map(v=>v[2]),[460,470])
assert.deepEqual(roster.get('665').missing.map(v=>v[2]),[1095,1110])
assert.deepEqual(roster.get('656').missing.map(v=>v[2]),[460,1090,1105])
assert.deepEqual(roster.get('679').missing.map(v=>v[2]),[445,465,475])
for(const n of candidates.slice(0,9))assert.equal(roster.get(n).missing.length,4)
for(const [n,g,t]of [['960e',36,105],['851e',17,98]]){
 const set=roster.get(n)
 assert.deepEqual([set.proven,set.total],[g,t])
}
assert.deepEqual([countBy.weekday,countBy.saturday,countBy.sunday,countBy.school],[463,89,74,49])
const summary={asOf,lines:numbers.size,numeric:numeric.length,suffixes:suffixes.length,parents:trunks.size,
 directions:records.length,calls,passengerStarts,weekdays,visits,countBy,
 rosterCandidates:[...fullRosters],candidateRanking:candidates.map(n=>[n,roster.get(n).missing.length]).sort((a,b)=>a[1]-b[1])}
const expressComparison=[0,1].map(dir=>{
 const line=n=>records.find(t=>t.no===n&&t.dir===dir)
 const trunk=line('14').stops,express=line('14e').stops
 const expressOnly=express.filter(s=>!trunk.includes(s)),trunkOnly=trunk.filter(s=>!express.includes(s))
 assert.deepEqual([trunk.length,express.length],dir?[75,28]:[80,31])
 assert(trunkOnly.length>=40)
 return {dir,common:express.filter(s=>trunk.includes(s)),expressOnly,trunkOnly}
})
const payload={summary,expressComparison,scope:'Singapore segments only. Dates are SGT. An unknown operator expiry is not a guarantee of future service. Simulated calls are excluded from the exact catalogue.',
 evidence:{pages:sources.pages,operators:sources.operators,guides:sources.guides},
 numeric,suffixes,records,byService:Object.fromEntries(roster),conflicts}
assert.equal(countBy.trip,196);assert.equal(countBy.schoolTrip,3)
const json=JSON.stringify(payload)
if(process.argv.includes('--write'))writeFileSync(output,gzipSync(json,{level:9}))
else assert.equal(gunzipSync(readFileSync(output)).toString()===json,true,'Reconcile public datasets and refresh the evidence ledger')
console.log('Singapore timetable:',JSON.stringify(summary))
