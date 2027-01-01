// Select exactly two independent completed runs; never update a reference
// during unit tests. The first export may predate the packed pass, so
// require *both* GLBs and *both* RMG runs to agree.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync as read,writeFileSync,realpathSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {worker} from './tracked.mjs'
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const source=name=>read(new URL(name,import.meta.url))
export const programs=['../../export.mjs','frame.mjs','mesh-codec.mjs','roundtrip.mjs','exchange.mjs','batch.mjs','tracked.mjs']
const hashes=()=>Object.fromEntries(programs.map(k=>[k,sha(source(k))]))
const deps=['city','geo','cloud-park','cloud-foyer','cloud-bakehouse','render','cabin','motors','actors','coachwork','paint','retail']
function inputs({env,scene},strict){
 const keys=Object.keys(scene)
 assert.deepEqual(keys,keys.slice().sort())
 for(const k of deps)assert(keys.includes(k+'.js'),k)
 for(const key of keys){
  assert.match(key,/^[a-z0-9-]+\.js$/)
  assert.match(scene[key],/^[a-f0-9]{64}$/)
  if(strict)assert.equal(scene[key],sha(source('../../dist/'+key)),key)
 }
 assert.match(env.node,/^\d+\.\d+\.\d+$/)
 assert.deepEqual(Object.keys(env.fonts),['NotoSansCJK-Regular.ttc','NotoSansCJK-Bold.ttc'])
 for(const v of Object.values(env.fonts))assert.match(v,/^[a-f0-9]{64}$/)
 const versions=JSON.parse(source('../../package.json')).devDependencies
 assert.deepEqual(env.packages,{'@napi-rs/canvas':versions['@napi-rs/canvas'],'gltf-validator':versions['gltf-validator']})
 if(strict)assert.deepEqual(env,worker())
}
const parsed=name=>read(name,'utf8').trim().split('\n').map(JSON.parse)
export function validate(data=JSON.parse(source('exchange.json'))){
 assert.equal(data.version,2)
 assert.equal(data.validator,'2.0.0-dev.3.10')
 assert.deepEqual(data.programs,hashes())
 inputs(data.inputs,process.env.REALITY_EXCHANGE_REPLAY==='1')
 const stamp=sha(JSON.stringify(data.inputs))
 assert.deepEqual(data.rows.map(r=>r.model),[0,1,2,3,4,'city'])
 assert.deepEqual(data.passes,[sha(JSON.stringify(data.rows)),sha(JSON.stringify(data.rows))])
 const names=new Set()
 for(const q of data.rows){
  assert.equal(q.source,stamp)
  const {issues,codes,pack,geometry}=q
  assert.equal(issues.numErrors+issues.numWarnings,0)
  assert.equal(issues.truncated,false)
  assert.equal(issues.numInfos+issues.numHints,Object.values(codes).reduce((a,b)=>a+b,0))
  assert(Object.keys(codes).every(c=>['UNUSED_MESH_TANGENT','UNUSED_OBJECT','IMAGE_NPOT_DIMENSIONS'].includes(c)))
  assert(q.faces>120000&&q.materials>=20&&q.vehicleParts>=12)
  assert(q.error<2e-7&&q.parts>=40&&q.bytes>20000000)
  if(q.model==='city')assert(q.nodes>18000&&q.tiles>38000&&q.faces>3400000)
  else assert.equal(q.tiles,0)
  if(q.model===3)assert(q.vehicleParts>=16)
  assert.equal(pack.parts,q.parts)
  assert.equal(pack.corners,q.faces*3)
  assert.equal(pack.mirrored,geometry.mirrored*3)
  assert(pack.bytes>pack.corners*36&&pack.normal<.01&&pack.tangent<.01)
  assert(pack.maxDot<2e-7&&pack.colour<.000008&&pack.legacy<.000008)
  assert(q.finishes.includes('body-atlas')&&q.finishes.includes('brake'))
  for(const d of [q.sha256,pack.sha256]){
   assert.match(d,/^[a-f0-9]{64}$/)
   assert(!names.has(d));names.add(d)
  }
 }
 const sum=key=>data.rows.reduce((n,r)=>n+r[key],0)
 const worst=key=>Math.max(...data.rows.map(r=>r.pack[key]))
 return {models:data.rows.length,faces:sum('faces'),parts:sum('parts'),normal:worst('normal'),tangent:worst('tangent')}
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const [a,b,out]=process.argv.slice(2)
 if(!a)console.log(validate())
 else{
  assert.notEqual(realpathSync(a),realpathSync(b))
  const one=parsed(a),two=parsed(b)
  assert.deepEqual(one,two)
  const origin=one[0].inputs
  inputs(origin,true)
  const compact=({inputs,...row})=>{
   assert.deepEqual(inputs,origin)
   return {...row,source:sha(JSON.stringify(inputs))}
  }
  const rows=one.map(compact),second=two.map(compact)
  const record={version:2,validator:origin.env.packages['gltf-validator'],
   programs:hashes(),inputs:origin,rows,passes:[rows,second].map(x=>sha(JSON.stringify(x)))}
  console.log(validate(record))
  writeFileSync(out,JSON.stringify(record,null,1)+'\n',{flag:'wx'})
 }
}
