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
assert.equal(report.version,'2.7.0')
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
 assert.equal(r.paths,76099);assert.equal(r.directions,271833)
 assert.equal(r.sections,220026);assert.equal(r.failures,0)
 assert(r.frames>6000000&&r.peakGap<.05)
}
console.log('SG coverage',areas.length,'planning areas',zones.length,'subzones',outside.metres,'metres outside the no-sea polygons')
