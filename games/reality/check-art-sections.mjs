import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {verify} from './qa/production/inspection.mjs'
import {verify as verifyBoard} from './qa/production/bench.mjs'
console.log('CAD detail sections',verify())
console.log('Blender assembly',verifyBoard())
const original=JSON.parse(readFileSync(new URL('./qa/production/bench.json',import.meta.url)))
for(const f of [
 b=>b.pair.reverse().pop(),b=>b.data.nodes--,b=>b.data.meshes['hub.body'].splits=0,
 b=>b.data.meshes['nut.body'].material=b.data.meshes['hub.body'].material,
 b=>b.data.meshes['hinge.pin'].facesHash=b.data.meshes['hinge.lower'].facesHash
]){
 const bad=structuredClone(original)
 f(bad)
 assert.throws(()=>verifyBoard(bad),assert.AssertionError)
}
