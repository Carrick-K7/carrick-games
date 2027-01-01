// Offline check. Keep only the log, hashes, bounds and source records.
// The minimum glTF proof is the exact output plus a full accessor readback.
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {audit} from './exchange.mjs'
import {scene,compare} from './roundtrip.mjs'
import {createCanvas} from '@napi-rs/canvas'

// This model family is the one used by the Bantian GLB exporter.
globalThis.document={getElementById:()=>null,createElement:()=>createCanvas(1,1)}
const {fleet}=await import('../../dist/motors.js')
const indices=fleet.map(({id},index)=>{assert.equal(id,index);return index})

const here=fileURLToPath(new URL('../../',import.meta.url))
export function collect(model){
 const scratch=mkdtempSync(join(tmpdir(),'reality-glb-'))
 const path=join(scratch,'preview.glb')
 try{
  const args=['qa/production/tracked.mjs',path]
  if(model!=='city'){
   assert(indices.includes(model),'Vehicle index outside the Bantian roster')
   args.push(String(model))
  }
  const output=execFileSync(process.execPath,args,{cwd:here,encoding:'utf8'})
  const lines=output.trim().split('\n')
  const {bytes,faces,materials,geometry,issues,codes,tiles}=JSON.parse(lines.at(-2))
  const inputs=JSON.parse(lines.at(-1))
  const raw=readFileSync(path)
  const proof=audit(raw)
  assert.deepEqual([bytes,faces,materials,geometry],[raw.length,proof.faces,proof.materials,proof.geometry])
  assert(!issues.truncated&&!issues.numErrors&&!issues.numWarnings)
  assert.equal(tiles>0,model==='city')
  const pack=compare(scene(raw))
  assert.equal(pack.corners,faces*3)
  assert.equal(pack.parts,proof.parts)
  return {model,bytes,tiles,issues,codes,...proof,pack,inputs}
 }finally{
  rmSync(scratch,{recursive:true,force:true})
 }
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const models=process.argv.slice(2)
 if(!models.length)throw Error('Supply vehicle indices, city or all')
 for(const model of models[0]==='all'?[...indices,'city']:models)
  console.log(JSON.stringify(collect(model==='city'?'city':Number(model))))
}
