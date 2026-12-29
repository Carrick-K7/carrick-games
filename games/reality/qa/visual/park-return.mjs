// The parking fix was made after the wheel study and before release.
// Check both signed-off geometries at precisely the same pixel centres.
import assert from 'node:assert/strict'
import {readFileSync as read,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import {gzipSync,gunzipSync} from 'node:zlib'
import {cameras} from './cameras.mjs'

const [root,out]=pathToFileURL(process.argv[1]).href===import.meta.url?process.argv.slice(2):[]
assert.equal(!!root,!!out)
const sha=data=>createHash('sha256').update(data).digest('hex')
const saved=file=>JSON.parse(gunzipSync(read(new URL(file+'.json.gz',import.meta.url))))
const proof=name=>saved('../materials/'+name)
const {files:{trial:before},device}=proof('axle')
assert.equal(before.digest,'64e2c4a338ae12d5bc3b04d967756fbaa50b933d4dfd0fbb8e48a069a9d5b56e')
const key='singapore.js'
assert.equal(before.hash[key],'dccefc34405b4cd08d2f92c97606ba7ce62b3d95ad91ad0476a156c9d71bafff')
export const release={
 hash:{...before.hash,[key]:'0ac777855b3b31346212610a64119164c8c0837ef0fff38bbb6970e977e58040'},
 digest:'0be8ae91e290ddcf25baa3ac945c8b2a882354e4f7dcc6cbb2aa3525ebc7372a'
}
for(const input of [before,release]){
 assert.equal(Object.keys(input.hash).length,241)
 assert.equal(sha(JSON.stringify(input.hash)),input.digest)
}
const groups=['axle','rotation','medicine']
const poses=groups.flatMap(g=>Object.keys(cameras(g)))
const batches=groups.flatMap(g=>Array.from({length:Math.ceil(Object.keys(cameras(g)).length/4)},(_,i)=>[g,4*i]))
assert.equal(poses.length,102)
assert.equal(new Set(poses).size,102)

function record(side){
 const dir=join(root,'axle-'+side+'-gpu')
 const [hardware,...frames]=read(dir+'.log','utf8').trim().split('\n').map(JSON.parse)
 const meta=read(dir+'-server.log','utf8').trim().split('\n')
 assert.equal(meta.length,1)
 const {variant,hash,digest}=JSON.parse(meta[0])
 assert.equal(variant,side)
 assert.deepEqual({hash,digest},side==='trial'?release:before)
 const png=poses.map(name=>{
  const bytes=read(join(dir,name+'.png'))
  assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[1920,1080])
  return [name,sha(bytes)]
 })
 return {hardware,frames,png,digest}
}
const records=root?['base','trial'].map(record):saved('park-return')
assert.equal(records.length,2)
for(const [i,{hardware,frames,png,digest}]of records.entries()){
 assert.deepEqual(hardware,device)
 assert.equal(digest,i?release.digest:before.digest)
 assert.deepEqual(frames.map(r=>[r.group,r.j]),batches)
 for(const r of frames)assert.deepEqual([r.w,r.h,r.msaa,r.samples,r.err,r.renderer],[1920,1080,false,0,0,device.gl])
 assert.deepEqual(png.map(v=>v[0]),poses)
 for(const [,hash]of png)assert.match(hash,/^[0-9a-f]{64}$/)
}
for(const [i,id]of poses.entries())assert.deepEqual(records[0].png[i],records[1].png[i],id)
console.log('Parking state correction',poses.length,'exact PNG pairs at pixel centres')
if(out)writeFileSync(out,gzipSync(JSON.stringify(records),{level:9}),{flag:'wx'})
