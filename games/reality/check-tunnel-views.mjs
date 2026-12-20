import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {summary} from './audit-tunnel-views.mjs'
const record=JSON.parse(readFileSync('dist/validation/tunnel-views.json'))
assert.deepEqual(record.issues,{})
for(const name of ['Central Expressway','Kallang-Paya Lebar Expressway','Marina Coastal Expressway',
 'Hillview Connect','T1 Basement Drive','T3 Basement Drive','Canberra Link','Mandai Lake Road']){
 assert(record.roads.includes(name),name)
}
for(const r of [record.summary,summary]){
 assert(r.ramps>5900&&r.deep>22000&&r.turns>1350)
 assert(r.triangles>2200000&&r.probes>150000)
 assert(r.cameras>160000&&r.cab>0&&r.cab<.02*r.cameras)
 assert.equal(r.views,r.cameras)
 assert.equal(r.failures,0)
}
