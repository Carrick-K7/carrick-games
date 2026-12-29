// The production change between the medical school study and the wheel
// study was one F-key handover. Verify this separately from the artwork.
// Generate from both raw sets, replay from SHA-256s without a browser.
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
const {files:{trial:before},device}=saved('../materials/medicine')
const {files:{base:after,trial},device:current}=saved('../materials/axle')
const first=saved('../materials/axle-first')
const second=saved('../materials/axle-berth')
const third=saved('../materials/axle-screen')
assert.deepEqual(third.device,device)
assert.deepEqual(third.files.base,after)
assert.deepEqual(second.device,device)
assert.deepEqual(second.files.base,after)
assert.deepEqual(first.device,device)
assert.deepEqual(current,device)
assert.deepEqual(first.files.base,before)
export {after as release}
const inputs=[before,after]
const groups=['medicine','driveby','deck']
const ids=groups.flatMap(group=>Object.keys(cameras(group)))
assert.equal(ids.length,104)
assert.equal(new Set(ids).size,ids.length)
const frames=groups.flatMap(group=>Array.from({length:Math.ceil(Object.keys(cameras(group)).length/4)},(_,k)=>[group,k*4]))
const key='singapore.js'
assert.equal(before.digest,'634ba95cf36f55e8210aab1a94dc8a74d8be1b35e96ad31ab1469616f3f605cd')
assert.equal(after.digest,'e7329adec10cdef39efb0b3d27002b471e4fff1e2af71854a8b0c25d6b572932')
assert.deepEqual({...before.hash,[key]:after.hash[key]},after.hash)
assert.notEqual(before.hash[key],after.hash[key])
// The rejected measurement and the repeat have the very same art.
assert.equal(first.files.trial.hash[key],before.hash[key])
assert.deepEqual({...first.files.trial.hash,[key]:after.hash[key]},second.files.trial.hash)
function oneChange(previous,next,file){
 assert.notEqual(previous.hash[file],next.hash[file])
 assert.deepEqual({...previous.hash,[file]:next.hash[file]},next.hash)
}
oneChange(second.files.trial,third.files.trial,'sg-fleet.js')
oneChange(third.files.trial,trial,'sg-a22-running.js')
const assembly=saved('axle-assembly')
assert.equal(assembly.before,third.files.trial.digest)
assert.equal(assembly.after,trial.digest)
assert.deepEqual(assembly.timings.map(t=>t.variant),[0,1,1,0,0,1,1,0])
for(const t of assembly.timings)assert(t.all>t.first&&t.first>0)
for(const {hash,digest}of [...inputs,first.files.trial,second.files.trial,third.files.trial,trial])assert.equal(sha(JSON.stringify(hash)),digest)

function capture(side,i){
 const dir=join(root,'medicine-'+side+'-gpu')
 const [hw,...batches]=read(dir+'.log','utf8').trim().split('\n').map(JSON.parse)
 const meta=JSON.parse(read(dir+'-server.log','utf8').split('\n')[0])
 assert.equal(meta.variant,side)
 const {hash,digest}=meta
 assert.deepEqual({hash,digest},inputs[i])
 const png=ids.map(id=>{
  const bytes=read(join(dir,id+'.png'))
  assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[1920,1080])
  return [id,sha(bytes)]
 })
 return {hw,batches,digest,png}
}
const records=root?['base','trial'].map(capture):saved('berth')
assert.equal(records.length,2)
for(const [i,{hw,batches,digest,png}]of records.entries()){
 assert.deepEqual(hw,device)
 assert.equal(digest,inputs[i].digest)
 assert.deepEqual(batches.map(r=>[r.group,r.j]),frames)
 for(const r of batches)assert.deepEqual([r.w,r.h,r.msaa,r.samples,r.err,r.renderer],[1920,1080,false,0,0,device.gl])
 assert.deepEqual(png.map(row=>row[0]),ids)
 for(const [,digest]of png)assert.match(digest,/^[a-f0-9]{64}$/)
}
for(const [i,id]of ids.entries())assert.deepEqual(records[0].png[i],records[1].png[i],id)
console.log('After the platform repair',ids.length,'identical PNG pairs at pixel centres')
if(out)writeFileSync(out,gzipSync(JSON.stringify(records),{level:9}),{flag:'wx'})
