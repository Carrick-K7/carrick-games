import {readFileSync as read,writeFileSync,existsSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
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
assert.equal(accept.build,json('package.json').version)
assert.equal(r.version,accept.replayBuild)
const archive=read(root+'milestones-2.5.0.json')
assert.equal(createHash('sha256').update(archive).digest('hex'),'9e73e4c18465e87246acd7bf9caf005f7357869c2014efe81f42fcb9e5c90298')
assert.equal(JSON.parse(archive).tally['通过'],14)
const legacy=json(root+'record-2.5.0.json'),digest=createHash('sha256')
assert.equal(legacy.version,'2.5.0')
digest.update(read(root+'record-2.5.0.json')).update(read(root+'loop.json'))
for(const id of Object.keys(legacy.cameras).map(k=>k+'.webp').sort())digest.update(read(root+'frames-2.5.0/'+id))
assert.equal(digest.digest('hex'),'7d557f364564a7878fe9088b8a74390f2dda1fcb82a1e6725c86c9d28b7a4fec')
assert.equal(Object.keys(r.cameras).length,1052);assert.deepEqual(r.errors,[])
for(const [id,cam] of Object.entries(r.cameras))if(cam[5]===0){
 const alt=cam.slice();alt[5]=2
 assert.deepEqual(r.cameras['night-'+id],alt)
}
assert.equal(r.trips[179].turns,43)
assert.equal(r.trips[199].turns,45)
const loops=json(root+'loop-179.json').runs
assert.equal(new Set(loops.map(r=>r.auto+'/'+r.night)).size,4)
for(const round of loops){
 assert.deepEqual(round.calls.map(c=>c.id),r.trips[179].records.filter(k=>k.stop).map(k=>k.stop))
 assert.deepEqual(round.blocked,[]);assert.deepEqual(round.fail,[])
 assert(round.maxDev<1.9&&round.maxStep<.55&&round.samples>235000&&round.calls.every(k=>k.offset<1))
 assert(Math.abs(round.wheel-r.trips[179].metres)<6)
 if(round.auto)assert(Math.abs(round.seconds-2494.6)<1)
}
const photos='ble bl3 ew27e lwArc lwEnt lwstop lwSide lwCross lwNight b7 b17 dep rev arr '+
 'ntu949 ntu1 ntu6 ntu2 ntu1entry ntu2entry a10 a11 a12 a10n a11n a12n ntuMaple ntuGaia ntu4 ntuEW ntuBL ntuAlight '+
 'tapproach taround twalk tshelter fapproach faround froad fshelter fwalk fentr gali galiBack '+
 'cargoGate cargoinbound cargocurb cargooutbound cargoopposite wtplatform wtlink wtMrt wtbay wt950 out925 entry950 out965 '+
 'kt95in kt95 ktExit ktPath ktPark kt95night '+
 'stmApron stm21 stm129 stmNight stmPath stmGate'
for(const n of photos.split(' ')){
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
const pie=json(root+'pie-queue.json').results
assert.equal(new Set(pie.map(q=>q.seed)).size,23)
assert(pie.every(q=>q.metres>2800&&q.worst<110&&q.crossing>0&&q.crossing<180&&q.checked>10000&&!q.incidents.length))
const diversions=json(root+'diversions.json')
const cargo=json(root+'cargo.json')
assert.deepEqual(cargo.bays.map(k=>k.calls.length),[6,4])
assert(cargo.bays[0].calls.every(k=>k.oldPinGap===125.96&&k.pinGap<2))
assert(cargo.bays.every(k=>k.distance<3))
assert(cargo.gates===6&&cargo.restores===20&&cargo.drives.length===14&&cargo.geometry.samples>88000)
assert.deepEqual(cargo.geometry.contacts,[])
for(const [file,n,bays,shifted,drives,walk,pictures] of [
 ['jurong-east',37,11,15,32,6100,'je51 je2 je4 je0 je3 je1'],
 ['bishan',23,6,7,22,2500,'bsh0 bsh1 bsh52 bsh50 bsh2 bsh3'],
]){
 const row=json(root+file+'.json')
 assert.equal(row.calls.length,n)
 assert.equal(row.platforms.length,bays)
 assert.equal(row.shifted.length,shifted)
 if(row.id==='28009'){
  assert(row.pairs>12000&&row.margin>.2)
  assert.equal(row.walks.filter(p=>p.key.startsWith('bridge')&&p.metres>79).length,2)
 }
 assert(row.calls.every(c=>c.level===0&&c.door<2.25))
 assert(row.drives.length===drives&&row.walking>=walk&&row.migrations===n*2)
 assert(row.drives.every(d=>!d.fail.length&&!d.blocked.length&&d.maxStep<.47&&d.maxDev<1.9))
 assert.deepEqual(row.geometry.contacts,[])
 for(const name of pictures.split(' ')){
  const img=read(root+'journey/'+name+'.jpg')
  assert(img.length>4096&&img[0]===255&&img[1]===216)
 }
}
const groundWood=json(root+'wood-temp.json')
const kent=json(root+'kent.json')
const michael=json(root+'michaels.json')
assert(michael.calls.length===15&&michael.originalOffset===58.03&&michael.departures.length===8)
assert(michael.platforms.length===6&&michael.drives.length===26&&michael.walking>1600&&michael.migrations===30)
assert(michael.departures.every(([,s,rev,l])=>s&&rev>24&&l>310&&l<420))
assert.deepEqual(michael.geometry.contacts,[])
assert(kent.calls.length===14&&kent.old===44.41&&kent.originalCalls.length===8)
assert(kent.calls.every(c=>c.pinGap<8&&c.stand==='KRT'))
assert(kent.drives.length===18&&kent.walking>=250&&kent.migrations===28)
assert.deepEqual(kent.geometry.contacts,[])
assert.equal(groundWood.calls.length,16)
assert.equal(groundWood.calls.find(c=>c.no==='950'&&c.dir===1).old,89.69)
assert(groundWood.calls.every(c=>c.level===0&&c.door<2.25))
assert(groundWood.platforms.filter(p=>p.gap<6).length===3)
assert(groundWood.drives.length===14&&groundWood.walking>2400&&groundWood.migrations===32)
assert.deepEqual(groundWood.geometry.contacts,[])
assert.deepEqual(diversions.stops.map(s=>[s.id,s.calls.length,s.traces]),[['51011',14,4],['07551',7,2]])
assert(diversions.stops.every(s=>s.poleGap<4&&s.original>42&&s.metres>20))
assert(diversions.walking>=2700&&diversions.migrations===84)
assert.deepEqual(diversions.geometry.contacts,[])
const gali=json(root+'gali.json')
assert.deepEqual(gali.departures.map(q=>q.no),['75','184'])
assert(gali.departures.every(q=>q.originalGap===61.47&&q.first==='44069'&&q.last==='43991'&&q.emptyMetres>1800))
assert.deepEqual(gali.bays.map(q=>q.calls.length),[11,10])
assert.equal(gali.migrations,16)
assert.equal(gali.drives.length,6)
assert(gali.drives.every(r=>!r.blocked.length&&!r.fail.length&&r.calls.every(s=>s.id!=='44989'&&s.offset<1)))
assert(gali.geometry.samples>=22000)
assert.deepEqual(gali.geometry.contacts,[])
const campus=json(root+'campus.json')
assert.deepEqual(campus.routes.map(k=>k.line),['179','179A','179B'])
assert.deepEqual(campus.routes[0].stops.map(s=>s.id),'27321 27281 27291 27311 27061 27221 27231 27241 27251 27261 27329'.split(' '))
const calls=campus.routes.flatMap(k=>k.stops)
assert.equal(calls.length,29)
assert(calls.every(s=>s.waitToPole<6&&s.gap<.14))
assert.deepEqual(campus.facultiesWalked.map(s=>s.id),['27061','27211','27221'])
assert.equal(campus.walks.length,5)
assert.equal(campus.migrations,24)
assert(campus.adm.pairs>=30000&&campus.adm.margin>.3)
assert(campus.walking>=27000&&campus.approaches>=10000)
assert.deepEqual(campus.geometry.contacts,[])
const relief=json(root+'relief.json'),contact=json(root+'grade-contact.json')
assert.equal(relief.crossings.length,24)
assert.equal(contact.controls,relief.crossings.length)
assert(contact.contact.samples>=143000&&contact.contact.low>0&&contact.contact.high<.04)
assert.deepEqual(contact.contact.gaps,[])
const shelters=json(root+'canopies.json')
assert.equal(shelters.classified,shelters.modelled+shelters.other.length)
assert(shelters.modelled>=680&&shelters.posts>=5700&&shelters.seats>=99)
const pioneer=json(root+'pioneer.json')
assert.deepEqual(pioneer.stops.map(s=>s.id),['22501','22511','22521','22529','22519','22509'])
assert.equal(pioneer.calls,29)
assert.equal(pioneer.turns.length,6)
assert(pioneer.turns.every(t=>t.n>=180&&t.maxOffset<.4&&t.lane===(['179','241'].includes(t.service)?2:1)))
assert.deepEqual(pioneer.walks.map(w=>w.exit),['A','B'])
assert(pioneer.walks.every(w=>w.ltaGap<=3.76))
assert(pioneer.geometry.samples>11000&&pioneer.footSamples>5500)
assert.deepEqual(pioneer.geometry.contacts,[])
const clip=json(root+'pioneer-film.json')
assert.equal(clip.fps,20)
assert.equal(clip.dt,.025)
assert.equal(clip.seconds,clip.count/clip.fps)
assert.deepEqual(clip.doors.map(d=>d.id),['22501','22511','22521'])
assert.deepEqual(clip.samples.map(d=>d.key),['p662','p658','pEW28','pFork','pLanes','pNorth'])
for(let i=0;i<3;i++){
 const s=pioneer.stops[i],d=clip.doors[i],frame=clip.samples[i]
 assert.equal(frame.next,s.id)
 assert(frame.frame<d.frame&&s.metres-frame.metres>15&&s.metres-frame.metres<27)
 assert(Math.abs(s.metres-d.metres)<1)
 assert.equal(d.seconds,d.frame/clip.fps)
}
for(const [i,s] of clip.samples.entries()){
 assert.equal(s.seconds,s.frame/clip.fps)
 assert(s.frame<clip.count&&(!i||s.frame>clip.samples[i-1].frame))
 assert.equal(createHash('sha256').update(read(root+'journey/'+s.key+'.jpg')).digest('hex'),s.sha256)
}
assert(clip.samples[4].metres>1464&&clip.samples[4].metres<1498)
const current=json(root+'coach-179.json'),stress=json(root+'coach-stress.json')
function verifyOriginalStops(current,stress){
 assert.equal(current.runs.length,4)
 assert.equal(new Set(current.runs.map(r=>r.auto+'/'+r.night)).size,4)
 assert.equal(stress.runs.length,8)
 assert.deepEqual(new Set(stress.runs.map(r=>r.date)),new Set([18,19,20,21]))
 assert(stress.runs.some(r=>!r.auto&&r.night&&r.dt===1/60))
 assert(stress.runs.some(r=>r.auto&&!r.night&&r.dt===1/60))
 for(const run of [...current.runs,...stress.runs]){
  assert.deepEqual(run.calls.map(c=>c.id),loops[0].calls.map(c=>c.id))
  assert.deepEqual(run.blocked,[]);assert.deepEqual(run.fail,[]);assert.deepEqual(run.impacts,[])
  assert(run.checks>1000000&&run.cars>100&&run.services.length>2&&run.braking>0)
  assert(run.calls.every(c=>c.offset<1)&&run.maxStep<.55&&Math.abs(run.wheel-r.trips[179].metres)<6)
  assert(run.dt>0&&run.dt<=1/30&&Math.abs(run.steps*run.dt-run.seconds)<.06)
  if(run.auto)assert(run.seconds>=2100&&run.seconds<=2880)
 }
}
verifyOriginalStops(current,stress)
// Exercise the old service day again after the junction changes without
// replacing the 2.7.0 recordings that are still downloadable.
const prior=JSON.parse(gunzipSync(read('qa/traffic-before-27111.json.gz')))
verifyOriginalStops(prior.normal,prior.extra)
const checked=prior.normal.geometry
assert(checked.samples>200000&&checked.triangles>1000000&&checked.checked>1000000)
assert.deepEqual(checked.contacts,[])
for(const run of [...prior.normal.runs,...prior.extra.runs])assert(run.maxDev<1.9)
const geometry=current.geometry
// Retain both older archives and verify every new camera and call against
// the old stop sequence with one explicitly announced insertion.
const updated=json(root+'record-27111.json'),normal=json(root+'coach-27111.json'),extra=json(root+'stress-27111.json')
assert.equal(updated.source,'2026-12-27')
assert.equal(updated.version,accept.activeReplay)
assert.deepEqual(updated.errors,[])
assert.equal(Object.keys(updated.cameras).length,1060)
const stopsOf=t=>t.records.filter(q=>q.stop).map(q=>q.stop)
const stops179=stopsOf(r.trips[179])
stops179.splice(13,0,'27111')
for(const [id,count,turns]of [[179,25,44],[199,27,45]]){
 const t=updated.trips[id]
 assert.equal(t.turns,turns)
 assert.equal(t.stops,count)
 assert.equal(t.runs.length,count-1)
 assert.deepEqual(stopsOf(t),id===179?stops179:stopsOf(r.trips[id]))
 assert.equal(t.records.filter(k=>k.kind==='straight').length,Math.ceil(t.metres/100))
 for(const kind of ['before','inside','after'])assert.equal(t.records.filter(k=>k.kind===kind).length,turns)
 for(const row of t.records){
  const key=row.id.replace(/\.webp$/,'')
  const cam=updated.cameras[key]
  assert(cam.length===8&&cam[5]===0&&cam.every(Number.isFinite))
  const night=cam.slice();night[5]=2
  assert.deepEqual(updated.cameras['night-'+key],night)
  for(const prefix of ['','night-']){
   const bytes=read(root+'frames-27111/'+prefix+row.id)
   assert.equal(bytes.toString('ascii',8,12),'WEBP')
   assert(bytes.length>=900)
  }
 }
}
assert.equal(normal.runs.length,4)
assert.equal(new Set(normal.runs.map(k=>k.auto+'/'+k.night)).size,4)
assert.equal(extra.runs.length,8)
assert.deepEqual(new Set(extra.runs.map(k=>k.serviceDate)),new Set(['2027-01-15','2027-01-16','2027-01-17','2027-01-18']))
assert(extra.runs.some(r=>!r.auto&&r.night&&r.dt===1/60))
assert(extra.runs.some(r=>r.auto&&!r.night&&r.dt===1/60))
for(const run of [...normal.runs,...extra.runs]){
 assert.deepEqual(run.calls.map(k=>k.id),stops179)
 assert.deepEqual(run.blocked,[]);assert.deepEqual(run.fail,[]);assert.deepEqual(run.impacts,[])
 assert(run.calls.every(c=>c.offset<1)&&run.maxStep<.55&&run.maxDev<1.9&&Math.abs(run.wheel-updated.trips[179].metres)<6)
 assert(run.dt>0&&run.dt<=1/30&&Math.abs(run.steps*run.dt-run.seconds)<.06)
 assert(run.checks>1000000&&run.cars>100&&run.services.length>2&&run.braking>0)
 if(run.auto)assert(run.seconds>=2100&&run.seconds<=2880)
}
assert(normal.geometry.samples>200000&&normal.geometry.triangles>1000000&&normal.geometry.checked>1000000)
assert.deepEqual(normal.geometry.contacts,[])
const deckReport=json(root+'deck-probes.json')
assert.equal(deckReport.summary.crossingsRun,1383)
assert.equal(deckReport.summary.limited,5)
assert.equal(deckReport.summary.failures,0)
assert.deepEqual(deckReport.issues,{})
assert(deckReport.summary.frames>100000&&deckReport.summary.triangles>1000000)
const bores=json(root+'tunnel-probes.json'),views=json(root+'tunnel-views.json')
assert.equal(bores.summary.crossingsRun,650)
assert.equal(bores.summary.limited,122)
assert(bores.summary.frames>70000&&bores.summary.checks>6000000)
assert.equal(views.summary.cameras,views.summary.views)
assert(views.summary.views>160000&&views.summary.cab>0)
for(const report of [bores,views]){
 assert.deepEqual(report.issues,{})
 assert.equal(report.summary.failures,0)
}
const platforms=json(root+'grade-stops.json')
assert.equal(platforms.bays.length,10)
assert.equal(platforms.calls,77)
assert.equal(platforms.bays.filter(s=>s.level<0).length,4)
assert(platforms.walking>=7800&&platforms.geometry.samples>=3600)
assert.deepEqual(platforms.geometry.contacts,[])
const gates=json(root+'tunnel-signs/cameras.json').cameras
assert.equal(Object.keys(gates).length,13)
for(const [key,pose] of Object.entries(gates)){
 assert.equal(pose.length,8)
 assert(pose.every(Number.isFinite))
 assert(key==='t58464'?pose[1]>0:pose[1]<0)
 const image=read(root+'tunnel-signs/'+key+'.jpg')
 assert(image.length>4096&&image[0]===255&&image[1]===216)
}
assert(geometry.samples>200000&&geometry.triangles>1000000&&geometry.checked>1000000)
assert.deepEqual(geometry.contacts,[])
const endurance=json(root+'endurance.json')
// The endurance run belongs to the preserved route recording, not the UI release.
assert.equal(endurance.version,accept.replayBuild)
assert(endurance.complete&&endurance.offline&&!endurance.smoke&&endurance.seconds>=5400)
assert(/^[\da-f]{64}$/.test(endurance.sha256))
assert.deepEqual(endurance.errors,[])
assert(endurance.switches>=10&&endurance.resumed.length>=10)
assert(endurance.ride.at(-1).done&&endurance.ride.at(-1).metres>=9598)
assert.deepEqual(endurance.ride.slice(0,24).map(c=>c.stop),loops[0].calls.map(c=>c.id))
for(const city of ['sg','sz']){
 const rows=endurance.memory.filter(c=>c.stage==='parked'&&c.city===city)
 assert(rows.length>=5&&rows.every(c=>c.collected&&c.heap>0&&c.buffers>0))
 const retained=rows.map(c=>c.heap+c.buffers)
 assert(retained.at(-1)<Math.max(...retained.slice(0,2))+32*1048576)
 assert(endurance.resumed.filter(c=>c.city===city).length>=5)
}
const startup=json(root+'startup.json')
assert.equal(startup.mode,'cpu')
assert.equal(startup.runs.length,20)
for(const city of ['singapore','bantian']){
 const rows=startup.runs.filter(r=>r.city===city)
 assert.equal(rows.length,10)
 for(let i=0;i<rows.length;i++){
  const r=rows[i]
  assert.equal(r.warm,Boolean(i%2))
  assert(r.ms>0&&r.resources>=20)
  assert.equal(r.buildings,city==='singapore')
  if(!r.warm)assert(r.transferred>1000000)
  else{
   assert.equal(r.transferred,0)
   assert.equal(r.cached,r.resources)
   assert.equal(r.cached+Number(r.buildings),rows[i-1].resources)
  }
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
