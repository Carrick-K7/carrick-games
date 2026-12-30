// Isolate the projection change from the rebuilt station. Use the two
// packaged snapshots with identical roof geometry, without HUD or tracing.
import assert from 'node:assert/strict'
import {readFileSync as read,writeFileSync as write,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {gzipSync,gunzipSync} from 'node:zlib'
import {cameras} from './cameras.mjs'

const [before,after,out]=process.argv.slice(2)
assert.equal(Boolean(before),Boolean(after))
const open=name=>JSON.parse(gunzipSync(read(new URL(name+'.json.gz',import.meta.url))))
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const flights={
 'interchange-trial-gpu':['boon','rail','tailor'],
 'cull-sg':['sg','deck','frontage'],
 'cull-sz':['sz']
}
const load=path=>read(path,'utf8').trim().split('\n')
const manifests=[open('../materials/interchange-roof')]
if(!before||out)manifests.push(open('../materials/interchange-box'))
else{
 const hash=JSON.parse(read(join(after,'source.json'))).hashes.trial
 manifests.push({files:{trial:{hash,digest:sha(JSON.stringify(hash))}},device:manifests[0].device})
}
const sources=manifests.map(m=>m.files.trial)
assert.deepEqual(Object.keys(sources[0].hash),Object.keys(sources[1].hash))
assert.deepEqual(Object.keys(sources[0].hash).filter(k=>sources[0].hash[k]!==sources[1].hash[k]).sort(),
 ['render.js','sg-world.js'])
function capture(root,i){
 const records={}
 for(const [run,groups]of Object.entries(flights)){
  const dir=join(root,run)
  const {variant,hash,digest,localBuild}=JSON.parse(load(dir+'-server.log')[0])
  assert.equal(variant,'trial')
  assert.deepEqual(hash,sources[i].hash)
  assert.equal(digest,sources[i].digest)
  const [hardware,...batches]=load(dir+'.log').map(x=>JSON.parse(x))
  const images={}
  for(const group of groups)for(const name of Object.keys(cameras(group))){
   assert(!Object.hasOwn(images,name))
   const data=read(join(dir,name+'.png'))
   assert.equal(data.toString('hex',0,8),'89504e470d0a1a0a')
   assert.deepEqual([data.readUInt32BE(16),data.readUInt32BE(20)],[1920,1080])
   images[name]=sha(data)
  }
  assert.equal(readdirSync(dir).filter(p=>p.endsWith('.png')).length,Object.keys(images).length)
  records[run]={hardware,localBuild,batches,images}
 }
 return records
}
const runs=before?[capture(before,0),capture(after,1)]:open('interchange-frustum')
assert.equal(runs.length,2)
for(const [i,rows]of runs.entries()){
 const {hash,digest}=sources[i]
 assert.equal(sha(JSON.stringify(hash)),digest)
 assert.deepEqual(Object.keys(rows),Object.keys(flights))
 for(const [run,groups]of Object.entries(flights)){
  const {hardware,localBuild,batches,images}=rows[run]
  assert.deepEqual(hardware,manifests[i].device)
  assert.equal(localBuild.source,digest)
  assert.equal(localBuild.inputs,Object.keys(hash).length)
  assert.equal(localBuild.result.version,'2.16.1')
  assert.deepEqual(localBuild,rows['interchange-trial-gpu'].localBuild)
  const names=groups.flatMap(g=>Object.keys(cameras(g)))
  const expected=groups.flatMap(g=>Array.from({length:Math.ceil(Object.keys(cameras(g)).length/4)},(_,j)=>[g,4*j]))
  assert.deepEqual(batches.map(r=>[r.group,r.j]),expected)
  for(const b of batches)assert.deepEqual([b.w,b.h,b.renderer,b.err,b.msaa,b.samples],[1920,1080,hardware.gl,0,false,0])
  assert.deepEqual(Object.keys(images),names)
  for(const key of names)assert.match(images[key],/^[0-9a-f]{64}$/)
 }
}
let total=0
for(const run of Object.keys(flights)){
 const [a,b]=runs.map(r=>r[run].images)
 const diff=Object.keys(a).filter(k=>a[k]!==b[k])
 const n=Object.keys(a).length
 console.log(run,n,'full PNG pairs, differences',diff.length,diff.slice(0,6))
 assert.deepEqual(diff,[])
 total+=n
}
assert.equal(total,603)
if(out)write(out,gzipSync(JSON.stringify(runs),{level:9}),{flag:'wx'})
