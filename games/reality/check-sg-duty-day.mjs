// Compare a complete physical simulation with the independently collected
// roster ledger. No regeneration is allowed during this check.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
const read=file=>JSON.parse(gunzipSync(readFileSync(file)))
const result=read('dist/validation/operating-days.json.gz')
const ledger=read('dist/validation/service-ledger.json.gz')
const source=read('qa/sg-duties.json.gz')
const ordinary='647 648 649 667 668 670 676 680 681 684 142A 174e 196e 302A 502A 925A 983M'.split(' ')
const stress=['960e','851e']
for(const name of ['sg-net.js','sg-service.js','sg-clearance.js','sg-jm16.js','sg-grade-cache.js','sg/profiles.bin'])assert(Object.hasOwn(result.inputs,name),name)
for(const [name,hash] of Object.entries(result.inputs)){
 assert.equal(createHash('sha256').update(readFileSync('dist/'+name)).digest('hex'),hash,'Rerun service-day drives after reviewing '+name)
}
assert.deepEqual(ordinary,ledger.summary.rosterCandidates)
const work=Date.UTC(2026,11,21),sat=Date.UTC(2026,11,26),sun=Date.UTC(2026,11,20)
const simulated={670:[800,815],'174e':[771,783,795,807,819,825],'196e':[795,807,819]}
const term=Date.UTC(2027,0,11),eve=Date.UTC(2026,11,24)
let regular=0,doors=0,trips=0,gap=0,parks=0
const previous=new Set(),high={}
for(const no of [...ordinary,...stress]){
 const rows=ledger.records.filter(v=>v.no===no)
 const dates=[work,sat,sun]
 if(no==='983M')dates.push(term)
 if(rows.some(r=>r.exceptions))dates.push(eve)
 const days=result.days.filter(r=>r.no===no)
 assert.deepEqual(days.map(r=>r.date).sort(),dates.sort())
 const stat=high[no]=[0,0]
 for(const {date,kind,special,peak,services} of days){
  assert.equal(kind,date===sun?2:date===sat?1:0)
  assert.equal(special,date===eve)
  const expected=new Map()
  for(const row of rows){
   const group=row.calendar[kind]
   function add(minute,tag,model,origin=null,estimated=false){
    const key=no+'/'+row.dir+'/'+(date+minute*60000)+(origin?'@'+origin:'')
    assert(!expected.has(key))
    expected.set(key,{row,tag,model,origin,minute,estimated})
   }
   if(row.term&&date!==term)continue
   if(special&&row.exceptions){
    if(row.exceptions.exact){
     for(const minute of row.exceptions.exact)add(minute,null,null)
    }else{
     const times=simulated[no]
     assert.deepEqual(row.exceptions.window,[times[0],times.at(-1)])
     for(const minute of times)add(minute,null,null,null,true)
    }
   }else for(const d of group.departures)add(d.minute,d.tag,d.confirmed)
   for(const p of row.partial){
    for(const minute of p.schedules[kind]){
     const tag=p.shortRoster.find(q=>q[0]===minute)[1]
     add(minute,tag,source.types[tag][0],p.id)
    }
   }
  }
  assert.equal(services.length,expected.size)
  let last=-1,overlap=0
  const running=[]
  for(const s of services){
   const {row,tag,model,origin,minute,estimated}=expected.get(s.id)
   assert(!previous.has(s.id))
   previous.add(s.id)
   assert(s.exact===!estimated&&minute===s.minute&&origin===s.origin)
   assert(minute>=last)
   last=minute
   if(model){
    assert.equal(s.grade,'trip')
    assert(tag&&s.model===model)
   }else assert.notEqual(s.grade,'trip')
   if(!special){
    stat[1]++
    if(model)stat[0]++
    if(!stress.includes(no)){assert(model&&tag);regular++}
   }
   const start=origin?row.stops.indexOf(origin):row.from==='22609'?1:0
   assert.equal(s.start,start)
   const stations=row.stops.slice(start)
   assert.deepEqual(s.calls.map(q=>q[0]),stations)
   if(!origin)assert(Math.abs(s.metres+(s.empty?.metres||0)-row.metres)<.6)
   if(no==='502A'){
    assert.equal(s.empty.id,'22609')
    assert(s.empty.metres>80&&s.empty.metres<110)
    assert(s.calls[0][0]==='22191'&&s.calls[0][1]>0&&s.calls[0][1]<180)
   }else assert.equal(s.empty,null)
   assert(s.metres>0&&s.calls.length>1&&s.plate)
   assert(s.maxGap<.2&&s.maxStep>0&&s.maxStep<=5.7)
   assert(s.seconds>0&&s.seconds<13500)
   if(!s.empty)assert.equal(s.calls[0][1],-6)
   assert(s.calls.at(-1)[1]<=s.seconds)
   for(let i=1;i<s.calls.length;i++)assert(s.calls[i][1]>s.calls[i-1][1])
   while(running.length&&running[0]<=minute*60)running.shift()
   running.push(minute*60+s.seconds)
   running.sort((a,b)=>a-b)
   overlap=Math.max(overlap,running.length)
   if(no==='925A'&&date===sat){
    const record={421:['A22','SMB1471C'],438:['Citaro','SMB176L'],458:['A22','SMB1315X']}
    assert.deepEqual([s.model,tag],record[s.minute])
    assert.equal(stations.length,18)
    assert(stations[12]==='49259'&&s.metres>9000&&s.metres<9250)
    parks++
   }
   gap=Math.max(gap,s.maxGap);doors+=s.calls.length;trips++
  }
  assert.equal(peak,overlap)
 }
}
assert.deepEqual(high['960e'],[36,105])
assert.deepEqual(high['851e'],[17,98])
assert.equal(parks,3)
assert.equal(regular,101)
assert.deepEqual([trips,doors],[369,7884])
assert.deepEqual(result.stats,{lines:19,trips,doors,days:70})
console.log('Operating days',result.stats,'verified ordinary and school duties',regular,'max platform drift',gap)
