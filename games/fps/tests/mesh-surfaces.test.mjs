import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {unpack} from '../dist/collection.js?v=2.22.25'
import {chartAudit} from '../tools/chart-audit.mjs'
import {matchSurfaces,traceSurfaces} from '../tools/mesh-corners.mjs'
import {relaxPanel} from '../tools/panel-uv.mjs'
import {fittingViews} from '../tools/study-views.mjs'
import {pickAttachment,installed,validMask} from '../dist/attachments.js?v=2.22.25'

// Uniform, recovery, airframe and the two GLB families retain their
// photographic islands. Unit is untextured. Check each repeatable finish
// separately so a healthy large sleeve cannot conceal a stretched seam.
const trace=traceSurfaces()
assert.equal(trace.removed,0)
assert(trace.active>1000000)
assert(Object.keys(trace.skins).length>=19)
const other=structuredClone(trace)
const key=Object.keys(trace.parts)[0]
other.parts[key].uv='test'
assert.deepEqual(matchSurfaces(trace,other).uv,[key])
other.skins['recon2/cloth'].geometry='tampered'
assert.throws(()=>matchSurfaces(trace,other),/visible geometry/)
const read=name=>unpack(Uint8Array.from(gunzipSync(readFileSync(new URL('../dist/art/'+name+'.bin',import.meta.url)))).buffer)
let count=0
for(const pack of ['arms','addons','recon','field-gear','field-units']){
 for(const [name,meshes] of Object.entries(read(pack))){
  if(!/^(?:addon_|hands|tideBall|recon|patrol)/.test(name))continue
  for(const row of meshes){
   if(['uniform','unit'].includes(row.material))continue
   const audit=chartAudit([row]),label=name+'/'+row.part+'/'+row.material
   assert.equal(audit.collapsed,0,label)
   assert.equal(audit.unmapped,0,label)
   assert.equal(audit.overTwoAreaFraction,0,label)
   assert(audit.worstMappedRatio<=2.000001,label)
   count+=audit.triangles
  }
 }
}
const points=[[0,0,0],[1,0,0],[1,1,0],[0,1,0]],faces=[[0,1,2],[0,2,3]]
const seed=points.map(p=>p.slice(0,2))
const sheet=relaxPanel(points,faces,seed)
assert.deepEqual(sheet,seed)
assert.throws(()=>relaxPanel(points,faces,seed,2),/panel row/)
assert.throws(()=>relaxPanel(points,faces,seed.map(()=>[0,0])),/fabric UV/)
const fittings=fittingViews()
assert.equal(new Set(fittings.map(v=>v.name)).size,fittings.length)
assert.equal(new Set(fittings.map(v=>v.fitting)).size,33)
assert.equal(fittings.filter(v=>v.action==='aim').length,9)
for(const {gun,socket,fitting} of fittings){
 const mask=pickAttachment(gun,0,socket,fitting)
 assert(mask&&validMask(gun,mask))
 assert.deepEqual(installed(gun,mask).map(p=>p.key),[fitting])
}
console.log(trace.active,'nondegenerate faces,',count,'textured faces across packaging levels,',fittings.length,'catalogue views')
