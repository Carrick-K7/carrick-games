import assert from 'node:assert/strict'
import {inventory,compareInventory} from '../tools/mesh-inventory.mjs'
const report=await inventory()
for(const name of ['trim.mjs','field_deflate.py','glove-shape.mjs','glove-cuff.mjs','edge-finish.mjs','props/pigment.mjs','atlas-corners.mjs',
 'finish/nubuck.ptex','finish/selvedge.ptex','finish/oxide.ptex','finish/textile.mjs','finish/stock.mjs','finish/yard.mjs',
 'finish/cinder.ptex','finish/flake.ptex','finish/cinder.mjs','finish/runoff.ptex','finish/chips.ptex']){
 assert.match(report.inputs['tools/'+name],/^[a-f0-9]{64}$/,name)
}
for(const name of ['finish','blade-art','geo','demolition-art','rocket-art','port','quays','harbor-water','raster'])
 assert.match(report.inputs['dist/'+name+'.js'],/^[a-f0-9]{64}$/,name)
const rows=Object.entries(report.models)
assert.equal(rows.length,132)
assert.equal(rows.filter(([,m])=>m.field).length,70)
assert.equal(Object.keys(report.packs).length,26)
assert.equal(rows.filter(([,m])=>m.detail.source.original).length,26)
assert.equal(rows.filter(([,m])=>m.detail.source.cad).length,4)
for(const [name,{detail}] of rows){
 const [lo,hi]=detail.bounds
 for(let i=0;i<3;i++)assert(Number.isFinite(lo[i]+hi[i])&&lo[i]<hi[i],name)
 assert(detail.vertices>0&&detail.triangles>0)
 assert(report.inputs['tools/'+detail.source.recipe])
 for(const part of detail.parts){
  assert(part.part&&part.material&&part.count>0)
  assert.match(part.digest,/^[a-f0-9]{64}$/)
 }
}
for(const name of ['ak47','mosin'])for(const kind of ['base','n','orm']){
 const record=report.textures[name+'-'+kind+'.jpg']
 assert.equal(record.group,kind==='base'?'sRGB':'linear')
 assert.equal(record.width,2048);assert.equal(record.height,2048)
}
assert.equal(report.textures['scorch.webp'].width,1024)
assert.equal(report.textures['scorch.webp'].height,512)
const update=structuredClone(report)
update.packs.arms.encoded='repack'
assert.deepEqual(compareInventory(report,update),{
 before:report.version,after:report.version,encoded:['arms'],decoded:[],textures:[],changed:{}
})
update.packs.arms.decoded='changed'
const target=update.models.hands0_2.detail.parts[0]
target.digest='new UV'
delete update.textures['ground.webp']
const delta=compareInventory(report,update)
assert.deepEqual(delta.decoded,['arms'])
assert.deepEqual(delta.textures,['ground.webp'])
assert.deepEqual(delta.changed,{hands0_2:[target.part+'|'+target.material]})
console.log(rows.length,'registered models, 70 opening models and',Object.keys(report.textures).length,'texture sources checked.')
