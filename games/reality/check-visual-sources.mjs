// Read-only verification. Never let a test write its own expected assets.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inventory} from './qa/visual/inventory.mjs'
const approved=JSON.parse(readFileSync(new URL('qa/visual/sources.json',import.meta.url)))
const actual=await inventory()
const fields=['format','sources','models','prototype','calibration','legacy','world']
assert.deepEqual(Object.keys(actual),fields)
for(const key of fields)assert.deepEqual(actual[key],approved[key],key+' differs from the reviewed production sources')
const {sources,models,legacy}=actual
const images=legacy.rows.flatMap(r=>r.images)
// These are the real offline export receipts. The routine verifier must
// never invoke the authoring tools or replace these expected values.
const receipts=JSON.parse(readFileSync(new URL('qa/visual/exports.json',import.meta.url)))
const catalog=[...sources,...models]
assert.deepEqual(receipts.map(r=>r.id),catalog.map(r=>r.id))
let attempts=0
for(const [i,receipt]of receipts.entries()){
 const row=catalog[i]
 assert.equal(receipt.tool,row.tool.software)
 assert.equal(receipt.version,row.tool.version)
 assert.match(receipt.executable,/^[a-f0-9]{64}$/)
 assert.equal(receipt.source,row.source.sha256)
 assert.equal(receipt.pack,row.pack?.sha256)
 assert.equal(receipt.runs.length,2)
 for(const run of receipt.runs){
  attempts++
  assert.equal(run.sha256,row.result.sha256,receipt.id)
  if(row.exported){
   assert.equal(run.png,row.exported.sha256)
   assert.equal(typeof run.exitResourceNotice,'boolean')
  }
  if(receipt.tool==='Blender'){
   assert.equal(run.numErrors,0)
   assert.equal(run.numWarnings,0)
   assert(Number.isSafeInteger(run.triangles)&&run.triangles>0)
   assert.equal(run.triangles,receipt.runs[0].triangles)
  }
 }
}
console.log('Reality art provenance',sources.length,'node graphs,',models.length,
 'exported mesh families,',images.length,'inherited rasters, one isolated sign prototype,',
 actual.world.sg.length+actual.world.sz.length,'geographic inputs,',attempts,'verified builds')
