import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {summary} from './audit-decks.mjs'
const record=JSON.parse(readFileSync('dist/validation/deck-probes.json'))
assert.deepEqual(record.issues,{})
for(const r of [summary,record.summary]){
 assert.equal(r.crossingsRun,1383)
 assert.equal(r.limited,5)
 assert(r.frames>100000&&r.directions>5500&&r.peak<.05)
 assert(r.strips>14000&&r.triangles>1000000&&r.checks>4500000&&r.underpasses>400000)
 assert(r.lowest>=2.72)
 assert.equal(r.failures,0)
}
