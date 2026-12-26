import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
const read=f=>readFileSync('dist/'+f)
const report=JSON.parse(read('validation/areas.json'))
const {areas,zones,outside,total,probes}=report
for(const [file,sha] of Object.entries(report.files)){
 assert.equal(createHash('sha256').update(read(file)).digest('hex'),sha,file)
}
// The materialised survey is bound to its measured data, independent of page releases.
assert.equal(report.version,'2.9.0')
assert.equal(zones.length,332);assert.equal(areas.length,55)
const origins=JSON.parse(gunzipSync(read('validation/lineage.json.gz')))
assert.equal(origins.roads.length,143584)
assert.equal(origins.blocks.length,124293)
assert.equal(origins.heights.length,124293)
assert([...origins.roads,...origins.blocks].every(id=>id&&Number.isSafeInteger(id)))
const keys=Object.keys(total)
const agree=(sum,list)=>{
 for(const key of keys){
  const n=list.reduce((v,r)=>v+r[key],0)
  assert(Math.abs(sum[key]-n)<.0001*list.length,key)
 }
}
assert.equal(new Set(zones.map(r=>r.code)).size,332)
assert.equal(zones.filter(r=>r.metres===0).length,7)
for(const [i,area] of areas.entries()){
 assert.equal(area.id,'M'+(126+i))
 const parts=zones.filter(r=>r.id===area.id)
 assert.equal(parts.length,area.zones)
 assert(parts.length&&parts.every(r=>r.area===area.area))
 agree(area,parts)
}
for(const r of [...zones,outside]){
 assert(keys.every(k=>Number.isFinite(r[k])&&r[k]>=0))
 assert.equal(r.entries,r.unknown+r.walk+r.motor)
 assert.equal(r.buildings,origins.kinds.reduce((n,key)=>n+r[key],r.mixed))
 assert(r.initialEstimated>=r.estimated&&r.partial<=r.estimated)
 assert(r.verified<=r.installed&&r.installed<=r.signs)
 assert.equal(r.clear,r.checked);assert.equal(r.checked,r.metres)
 assert.equal(r.unblocked,r.driven);assert.equal(r.driven,r.open)
 assert(Math.abs(r.open-r.through-r.destination)<.0002)
 const segments=r.circuit+r.roundTrip+r.entryOnly+r.exitOnly+r.unlinked+r.noLane
 assert(Math.abs(r.open-segments)<.0004,r.code)
}
agree(total,[...zones,outside])
assert.equal(total.entries,31539);assert.equal(total.unknown,26242)
assert.equal(total.ends,2522);assert.equal(total.buildings+total.underground,124293)
assert.equal(total.initialEstimated,86194)
assert.equal(total.mixed,42);assert.equal(total.partial,84)
assert.equal(total.signs,184);assert.equal(total.installed,178)
assert.deepEqual(origins.kinds.map(k=>total[k]),[85406,2903,11901,24040])
assert.deepEqual(probes.map(r=>r.model),['e200','carrera','jazz'])
for(const r of probes){
 assert(Math.abs(r.metres-total.metres)<.001)
 assert.equal(r.paths,76099);assert.equal(r.directions,271828)
 assert.equal(r.sections,220021);assert.equal(r.failures,0)
 assert(r.frames>6000000&&r.peakGap<.05)
}
// The 4,613.719 km 19-Dec register is unchanged. Revised bridge seams
// in 2.9.0 merge five internal mesh subdivisions, without dropping a way.
assert(Math.abs(total.metres-4613718.7526)<.001)
assert.equal(zones.filter(r=>r.open===0).length,2)
assert.deepEqual(report.openProbes.map(r=>r.model),['e200','carrera','jazz'])
for(const p of report.openProbes){
 assert(!p.original)
 assert.equal(p.when,Date.UTC(2026,11,21,12))
 assert.equal(p.paths,145266)
 assert.equal(p.sections,449291);assert.equal(p.directions,649172)
 assert.equal(p.failures,0);assert(p.frames>12000000&&p.peakGap<.05)
 assert(Math.abs(p.metres-8118385.0783)<.001)
 for(const [k,v] of [['open',p.metres],['destination',p.local],['through',p.through]])assert(Math.abs(total[k]-v)<.001,k)
 assert(p.holds.every(s=>s.delay>0&&s.delay<12&&(s.gate||s.queue)&&['PGL','BAY'].includes(s.site)))
 assert(p.holds.some(s=>s.queue)&&p.holds.some(s=>s.gate))
}
// Compare with the independent turn-history graph in check-road-components.
assert.deepEqual(report.directions,{open:575486,main:318475,enter:442361,leave:447463})
assert(Math.abs(total.noLane-67.0039)<.0001)
assert.deepEqual(zones.filter(r=>!r.open).map(r=>r.name).sort(),['PULAU SELETAR','TANJONG IRAU'])
console.log('Expanded car test',total.open,'metres, including',total.destination,'metres local only')
console.log('SG coverage',areas.length,'planning areas',zones.length,'subzones',outside.metres,'metres outside the no-sea polygons')
