// A fresh simulation per profile keeps the CPU renderer, mesh caches and
// measurement grids isolated. The old, smaller survey still runs separately
// in check-decks.mjs and check-tunnels.mjs.
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
if(process.argv.length===2){
 for(const part of ['decks','tunnels']){
  const child=spawnSync(process.execPath,[fileURLToPath(import.meta.url),part],{stdio:'inherit'})
  if(child.error)throw child.error
  assert.equal(child.status,0,part+' cross-section replay')
 }
}else{
 const part=process.argv[2],tube=part==='tunnels'
 assert(tube||part==='decks')
 const {evaluate}=await import('./qa/crossing-drive.mjs')
 const r=evaluate(tube,process.argv[3],true)
 assert.equal(r.crossingsRun,tube?667:1396)
 assert.equal(r.limited,tube?135:5)
 assert(r.frames>(tube?72000:113000)&&r.directions>(tube?4900:6300))
 assert(r.triangles>(tube?850000:1150000)&&r.checks>(tube?6200000:5100000))
 assert(r.lowest>=2.72&&r.peak<.05)
 assert.equal(r.failures,0)
}
