// Cross-check the final draw optimisations with the earlier image record.
// The comparison includes both cameras, a steep section and a flat section.
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {gunzipSync,gzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {cameras} from './cameras.mjs'

const read=f=>JSON.parse(readFileSync(f))
const load=name=>JSON.parse(gunzipSync(readFileSync(new URL(name+'.json.gz',import.meta.url))))
const sha=b=>createHash('sha256').update(b).digest('hex')
const {pilot,wasm}=load('lobby-211')
const labels=['lane-base','lane-trial','final-gpu','reference-sg','reference-sz','final-sg','final-sz','atlas-base','atlas-trial']
const variantFor=label=>label.endsWith('-base')||label.startsWith('reference-')?'base':'trial'
const [root,dest]=process.argv.slice(2)
// Capture first. On a normal audit, independently require the same code
// and GPU in the driving benchmarks instead of trusting capture filenames.
function server(dir){
 const {hash,digest}=JSON.parse(readFileSync(join(root,dir+'-server.log'),'utf8').split('\n')[0])
 assert.equal(sha(JSON.stringify(hash)),digest)
 return {hash,digest}
}
const {device,files}=root?{
 device:JSON.parse(readFileSync(join(root,'lane-base.log'),'utf8').split('\n')[0]),
 files:{base:server('lane-base'),trial:server('lane-trial')}
}:load('../materials/lobby')
let record
if(root){
 assert(dest&&!existsSync(dest))
 const capture=(label,variant)=>{
  const path=join(root,label)
  const {hash,digest}=server(label)
  assert.deepEqual(files[variant].hash,hash)
  const [hardware,...frames]=readFileSync(path+'.log','utf8').trim().split('\n').map(s=>JSON.parse(s))
  assert.deepEqual(hardware,device)
  assert.equal(frames.length,label.startsWith('atlas-')?0:label.startsWith('lane-')?17:label==='final-gpu'?23:label.endsWith('-sg')?50:30)
  assert(frames.every(f=>f.renderer===hardware.gl&&f.w===1920&&f.h===1080&&!f.err))
  return {hardware,digest,batches:frames.length}
 }
 const shots={}
 for(const label of labels)shots[label]=capture(label,variantFor(label))
 const take=(dir,rows,ext)=>rows.map(({id})=>[id,sha(readFileSync(join(root,dir,id+'.'+ext)))])
 const check=city=>{
  const b=read(join(root,'direct-bank-'+city+'.json'))
  for(const {id,before,after}of b.rows){
   assert.equal(sha(readFileSync(join(root,'reference-'+city,id+'.png'))),before)
   assert.equal(sha(readFileSync(join(root,'final-'+city,id+'.png'))),after)
  }
  return b
 }
 record={
  shots,bank:[check('sg'),check('sz')],
  lobby:take('final-gpu',pilot.hashes.map(([id])=>({id})),'png'),
  software:take('grade-wasm',wasm.rows,'jpg'),
  radar:['base','trial'].map(k=>read(join(root,'atlas-'+k,'readback.json'))),
  native:['base','trial'].map(k=>read(join(root,'atlas-'+k,'radar.json')).images),
  lane:read(join(root,'lane.json.audit'))
 }
}else record=load('traffic-211')
const {shots,bank,lobby,software,radar,lane}=record
for(const [label,info] of Object.entries(shots)){
 assert.deepEqual(info.hardware,device)
 assert.equal(info.digest,files[variantFor(label)].digest)
}
assert.deepEqual(Object.keys(shots),labels)
assert.deepEqual(lobby,pilot.hashes.map(([id,,after])=>[id,after]))
assert.deepEqual(software,wasm.rows.map(({id,after})=>[id,after]))
const valid=h=>/^[0-9a-f]{64}$/.test(h)
assert.deepEqual(radar[0],radar[1])
assert.deepEqual([radar[0].w,radar[0].h],[480,362])
assert.deepEqual(Object.keys(radar[0].images),Object.keys(cameras('radar')))
const maps=Object.values(radar[0].images)
assert(maps.every(valid)&&new Set(maps).size>90)
assert.deepEqual(record.native[0],record.native[1])
assert.deepEqual(Object.keys(record.native[0]),Object.keys(cameras('radar')))
assert(Object.values(record.native[0]).every(valid))
assert.deepEqual(Object.keys(radar[0].operations),Object.keys(cameras('radar')))
assert(Object.values(radar[0].operations).every(([n,h])=>n>100&&valid(h)))
assert.deepEqual(bank.map(b=>b.group),['sg','sz'])
for(const {group,rows,w,h,changed}of [...bank,lane]){
 const poses=cameras(group)
 assert.deepEqual([w,h],[1920,1080])
 assert.deepEqual(rows.map(r=>r.id),Object.keys(poses))
 assert.deepEqual(changed,rows.filter(r=>r.count>0).map(r=>r.id))
 for(const r of rows){
  assert.deepEqual(r.cam,poses[r.id])
  assert(valid(r.before)&&valid(r.after))
  assert.equal(r.before===r.after,r.count===0)
  assert.equal(r.count,r.diff)
 }
 console.log(group,rows.length,'views, changed pixels',rows.reduce((n,r)=>n+r.count,0))
}
assert.equal(lane.group,'lane')
assert.equal(lane.rows.length,68)
assert.equal(lane.changed.length,0)
for(const stop of [0,11])for(const mode of [0,2]){
 const set=lane.rows.filter(r=>r.id.startsWith('lane'+stop+'-')&&r.cam[5]===mode)
 assert.equal(new Set(set.map(r=>r.before)).size,17)
}
console.log('Same pilot images:',lobby.length,'WebGL and',software.length,'WASM, identical maps:',maps.length)
if(dest)writeFileSync(dest,gzipSync(JSON.stringify(record),{level:9}),{flag:'wx'})
