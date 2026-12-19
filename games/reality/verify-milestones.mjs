import {readFileSync as read,writeFileSync,existsSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {gunzipSync} from 'node:zlib'
const json=f=>JSON.parse(read(f,'utf8'))
const date=process.env.REVIEW_DATE||new Date(Date.now()+8*3600000).toISOString().slice(0,10)
const source=read('MILESTONES.md','utf8').split('## 分区索引')[0]
const root='dist/validation/',accept=json('qa/acceptance.json'),r=json(root+'record.json'),c=json(root+'counts.json')
const items=[],stages=[]
for(const line of source.split('\n')){
 const group=line.match(/^## (\d\d)\s+(.+)$/u)
 if(group)stages.push(group[2])
 const m=line.match(/^\| M(\d{3}) \| ([^|]+) \| (.+) \|$/)
 if(!m)continue
 const [,id,label,criteria]=m
 assert.equal(+id,items.length+1)
 let [status,summary,command,...refs]=accept.items[id]||['待核','','']
 if(+id>=15&&+id<=29){
  const todo=c.reviewStops.find(([key])=>label.startsWith(key))
  if(todo&&!summary){
   status='已复现';summary='还需复核 '+todo[2]+' 次停靠，当前最大偏移 '+todo[3]+' 米。';command='node audit-island.mjs';refs=['network']
  }
 }
 assert(['通过','已修待验','已复现','资料不足','待核'].includes(status))
 if(status==='通过')assert(command&&summary&&refs.length,'No evidence M'+id)
 for(let k of refs)assert(accept.sources[k]?.date&&accept.sources[k].url,'Missing source '+k)
 items.push({id:'M'+id,label,criteria,stage:stages.length-1,status,summary,command,refs})
}
assert.equal(stages.length,19);assert.equal(items.length,188)
assert.equal(r.version,accept.build)
assert.equal(Object.keys(r.cameras).length,1022);assert.deepEqual(r.errors,[])
for(const [id,cam] of Object.entries(r.cameras))if(cam[5]===0){
 const alt=cam.slice();alt[5]=2
 assert.deepEqual(r.cameras['night-'+id],alt)
}
assert.equal(r.trips[179].turns+r.trips[199].turns,83)
const loops=json(root+'loop.json').runs
assert.equal(new Set(loops.map(r=>r.auto+'/'+r.night)).size,4)
for(const round of loops){
 assert.deepEqual(round.calls.map(c=>c.id),r.trips[179].records.filter(k=>k.stop).map(k=>k.stop))
 assert.deepEqual(round.blocked,[]);assert.deepEqual(round.fail,[])
 assert(round.maxDev<1.9&&round.maxStep<.55&&round.samples>235000&&round.calls.every(k=>k.offset<1))
 assert(Math.abs(round.wheel-r.trips[179].metres)<6)
 if(round.auto)assert(Math.abs(round.seconds-2494.6)<1)
}
for(const n of 'ble bl3 ew27e lwArc lwEnt lwstop lwSide lwCross lwNight b7 b17 dep rev arr'.split(' ')){
 const img=read(root+'journey/'+n+'.jpg')
 assert(img.length>4096&&img[0]===255&&img[1]===216)
}
for(const [id,cam]of Object.entries(r.cameras)){
 const frame=read(root+'frames/'+id+'.webp')
 assert.equal(frame.toString('ascii',8,12),'WEBP')
 assert(frame.length>=900&&cam.length===8&&cam.every(Number.isFinite),id)
}
assert.equal(r.trips[179].stops,24);assert.equal(r.trips[199].stops,27)
assert.equal(r.interchange.corrected.length,20)
for(const [key,n] of Object.entries({walks:100,steps:151689,swept:107910,doors:34,alights:29,eastIn:9,eastOut:12,eastPending:0})){
 assert.equal(r.interchange[key],n,key)
}
for(const [id,t]of Object.entries(r.trips)){
 assert.equal(t.runs.length,t.stops-1)
 assert.equal(t.records.filter(k=>k.kind==='inside').length,t.turns)
 assert.equal(t.records.filter(k=>k.kind==='straight').length,Math.ceil(t.metres/100))
 assert.equal(t.records.filter(k=>k.stop).length,t.stops)
 for(let row of t.records)assert(existsSync(root+'frames/'+row.id))
}
assert.equal(c.reviewStops.reduce((a,t)=>a+t[2],0),109)
const roads=JSON.parse(gunzipSync(read(root+'roads.json.gz'))),bus=JSON.parse(gunzipSync(read(root+'bus.json.gz')))
assert.equal(roads.roadIds.length,c.roadSegments);assert.equal(roads.entries.length,c.entries)
assert.equal(roads.ends.length,c.deadEnds);assert.equal(bus.records.length,c.directions)
assert.equal(bus.atRisk.length,c.given-c.identified)
assert.equal(c.areas,55);assert.equal(c.zones,332)
for(let no of ['160','170','170X','950'])assert.deepEqual(c.domesticTerminals.filter(q=>q.no===no).map(q=>q.stop).sort(),['46101','46109'])
for(const [id,n]of [['51011',14],['07551',7]]){
 const s=bus.remaining.find(r=>r.id===id)
 assert.equal(s.visits.length,n)
 assert(s.platform?.type==='estimate'&&s.platform.boardingOffset<5&&s.platform.originalOffset>42)
}
for(const f of ['sh','th','fs','side','t5','fu']){
 const photo=read(root+'kerbs/'+f+'.jpg')
 assert(photo.length>4096&&photo[0]===255&&photo[1]===216)
}
for(const [no,tt]of [['169A',[412,419]],['169B',[449,462]]]){
 const rec=bus.records.find(r=>r.no===no&&r.d===0)
 assert(rec.operatorSource&&rec.photoSource&&rec.fleetSource)
 assert.deepEqual(rec.days[0].departures.map(d=>d[0]),tt)
 for(const m of tt){
  const departure=rec.days[0].departures.find(d=>d[0]===m)
  if(departure[1]==='trip'){assert(departure[2]&&rec.tripSource,'Provide M090 per-trip evidence before counting a model')}
  else assert(bus.atRisk.some(r=>r[0]===no+'/0'&&r[2]===m),'Unverified departure must stay in issues')
 }
}
const alerts=[]
if(date>=accept.sources.future179.date&&accept.snapshot<accept.sources.future179.date){
 alerts.push('179、179A、179B 新站 27111 已到计划启用日，先核验站序和现场，再复跑受影响的记录。')
 for(const i of items)if(['M003','M006','M014','M091'].includes(i.id))i.status='待核'
}
const tally=Object.fromEntries(['通过','已修待验','已复现','资料不足','待核'].map(s=>[s,items.filter(q=>q.status===s).length]))
const result={version:accept.build,asOf:accept.snapshot,tally,alerts,stages,items,sources:accept.sources}
const output=JSON.stringify(result,null,1)+'\n'
if(process.argv.includes('--check')) assert.equal(read(root+'milestones.json','utf8'),output,'Regenerate and review the release milestones')
else writeFileSync(root+'milestones.json',output)
console.log(accept.build,stages.length,'phases',items.length,'milestones',tally,alerts)
if(process.argv.includes('--all')&&(tally['通过']!==188||alerts.length))process.exitCode=2
