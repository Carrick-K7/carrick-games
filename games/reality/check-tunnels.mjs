import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {summary} from './audit-tunnels.mjs'
const record=JSON.parse(readFileSync('dist/validation/tunnel-probes.json'))
assert.deepEqual(record.issues,{})
for(const r of [summary,record.summary]){
 assert.equal(r.crossingsRun,650)
 assert.equal(r.limited,122)
 assert(r.frames>70000&&r.directions>4700&&r.peak<.05)
 assert(r.strips>11000&&r.triangles>800000&&r.checks>6000000&&r.underpasses>60000)
 assert(r.lowest>=2.72)
 assert.equal(r.failures,0)
}
