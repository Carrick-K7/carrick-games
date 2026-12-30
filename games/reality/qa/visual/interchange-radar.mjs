// The 3D scene remains live. Check the minimap separately on its own
// canvas, including navigation changes at a stationary position.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync as read,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {gzipSync,gunzipSync} from 'node:zlib'
import {cameras} from './cameras.mjs'

const [root,out,previous]=process.argv.slice(2)
assert(previous===undefined||previous==='interchange-drive')
const sample=previous||'interchange'
const open=name=>JSON.parse(gunzipSync(read(new URL(name+'.json.gz',import.meta.url))))
const sha=b=>createHash('sha256').update(b).digest('hex')
const box=open('../materials/interchange-box')
const files=root&&!out?null:open('../materials/'+sample)
const source=files?.files??Object.fromEntries(Object.entries(JSON.parse(read(join(root,'source.json'))).hashes)
 .map(([key,hash])=>[key,{hash,digest:sha(JSON.stringify(hash))}]))
const ids=Object.keys(cameras('radar'))
const sides=['base','trial']
assert.equal(ids.length,100)
assert.deepEqual(source.base,box.files.base)
assert.deepEqual(Object.keys(source.trial.hash),Object.keys(box.files.trial.hash))
assert.deepEqual(Object.keys(source.trial.hash).filter(k=>source.trial.hash[k]!==box.files.trial.hash[k]),['sg-map.js'])
for(const {hash,digest}of Object.values(source))assert.equal(sha(JSON.stringify(hash)),digest)
if(files)assert.deepEqual(files.device,box.device)

function collect(variant){
 const load=p=>JSON.parse(read(join(root,p),'utf8'))
 for(const test of ['draw','pose']){
  const prefix=test+'-'+variant
  assert.deepEqual(load(prefix+'-server.log'),{variant,...source[variant]})
  assert.deepEqual(load(prefix+'.log'),box.device)
 }
 const dir='draw-'+variant+'/'
 const sample=id=>{
  const record=load(dir+id+'.json')
  return {...record,png:ids.map(k=>sha(read(join(root,dir+id+'-'+k+'.png'))))}
 }
 return {
  digest:source[variant].digest,device:box.device,
  normal:sample('radar'),readback:sample('readback'),
  pose:load('pose-'+variant+'/stationary.json')
 }
}
const data=root?sides.map(collect):open(sample+'-radar')
assert.equal(data.length,2)
const entries=['JM16',...Array.from({length:8},(_,i)=>'idle-'+(i+1)),'turn','east','north','route','next','change',
 'clear','still','wider','normal','restored','still-restored']
const same=['clear','still','normal','restored','still-restored']
const hex=h=>assert.match(h,/^[a-f0-9]{64}$/)
for(const [i,test] of data.entries()){
 assert.equal(test.digest,source[sides[i]].digest)
 assert.deepEqual(test.device,box.device)
 for(const r of [test.normal,test.readback]){
  assert.deepEqual([r.w,r.h],[480,362])
  assert.deepEqual(Object.keys(r.images),ids)
  assert.equal(r.png.length,ids.length)
  r.png.forEach(hex)
  Object.values(r.images).forEach(hex)
  assert(new Set(Object.values(r.images)).size>75)
 }
 assert.deepEqual(Object.keys(test.readback.operations),ids)
 for(const [n,h]of Object.values(test.readback.operations)){
  assert(n>100&&Number.isInteger(n))
  hex(h)
 }
 const {rows,replaced}=test.pose
 assert.deepEqual(rows.map(r=>r.name),entries)
 const hash=name=>rows.find(r=>r.name===name).hash
 for(const {name,w,h,hash:value,draws}of rows){
  assert.deepEqual([w,h],[name==='wider'?500:480,362])
  hex(value)
  const idle=name.startsWith('idle-')||name.startsWith('still')
  assert.equal(draws,i&&idle?0:1,name)
  if(name.startsWith('idle-'))assert.equal(value,hash('JM16'))
 }
 assert.equal(new Set(['JM16','turn','east','north','route','next','change','wider'].map(hash)).size,8)
 for(const name of same)assert.equal(hash(name),hash('north'))
 assert.equal(replaced,hash('north'))
}
if(previous){
 for(const key of ['readback','normal'])assert.deepEqual(data[0][key],data[1][key])
}else{
 // No point is simplified. Require identical raster output, ring data
 // (including order) and all the commands following the building fill.
 for(const key of ['readback','normal']){
  for(const name of ['images','png'])assert.deepEqual(data[0][key][name],data[1][key][name])
 }
 let closures=0
 const times=[]
 for(const r of data){
  assert.deepEqual(Object.keys(r.normal.cost),ids)
  assert.deepEqual(Object.keys(r.readback.outlines),ids)
  const ms=Object.values(r.normal.cost).toSorted((a,b)=>a-b)
  assert(ms.every(v=>Number.isInteger(v)&&v>=0))
  times.push([ms[49],ms[94]])
 }
 for(const id of ids){
  const [a,b]=data.map(d=>d.readback.outlines[id])
  hex(a.rest);hex(a.coords)
  assert(Number.isSafeInteger(a.rings)&&a.rings>=0)
  assert.equal(a.rings,a.closed)
  assert.deepEqual(b,{...a,closed:0})
  const [base,trial]=data.map(d=>d.readback.operations[id][0])
  assert.equal(base-trial,a.rings)
  closures+=a.rings
 }
 assert(closures>0)
 console.log('Unchanged ordered rings',closures,'CPU submit microseconds median/p95',times)
}
const withoutCounts=record=>record.pose.rows.map(({draws,...rest})=>rest)
assert.deepEqual(withoutCounts(data[0]),withoutCounts(data[1]))
const counts=data.map(d=>d.pose.rows.reduce((n,r)=>n+r.draws,0))
assert.deepEqual(counts,[21,11])
console.log('Radar',ids.length*2,'paired maps,',entries.length+1,'state pairs. Background draws',counts.join(' -> '))
if(out)writeFileSync(out,gzipSync(JSON.stringify(data),{level:9}),{flag:'wx'})
