// Audit WebGL drawing in a fixed neighbourhood. A sweep keeps the
// simulation clock still and records real requestAnimationFrame intervals.
// This isolates scenery, and does not replace the five live driving runs.
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {cameras} from './cameras.mjs'

const [name,path,before,after,out]=process.argv.slice(2)
assert(/^[a-z0-9-]+$/.test(name))
const load=f=>JSON.parse(gunzipSync(readFileSync(f)))
const {device,files}=load(new URL('../materials/'+name+'.json.gz',import.meta.url))
let data
if(out){
 const read=file=>JSON.parse(readFileSync(file))
 const take=folder=>{
  const {digest,hash}=JSON.parse(readFileSync(folder+'-server.log','utf8').split('\n')[0])
  assert.equal(createHash('sha256').update(JSON.stringify(hash)).digest('hex'),digest)
  const hardware=JSON.parse(readFileSync(folder+'.log','utf8').split('\n')[0])
  return {digest,hardware,frames:[0,2].map(mode=>read(join(folder,path+'-'+mode+'.json')))}
 }
 data={path,base:take(before),trial:take(after)}
}else data=load(new URL(name+'-motion.json.gz',import.meta.url))
for(const variant of ['base','trial']){
 const {hardware,digest,frames}=data[variant]
 assert.deepEqual(hardware,device)
 assert.equal(digest,files[variant].digest)
 assert.deepEqual(frames.map(f=>f.mode),[0,2])
 for(const frame of frames){
  const {subset,group,mode,delta,duration,visible,w,h,err,renderer}=frame
  assert.equal(group,data.path)
  assert.deepEqual(subset,Object.entries(cameras(group)).filter(([,cam])=>cam[5]===mode))
  assert.deepEqual([w,h,visible,renderer,err],[1920,1080,'visible',device.gl,0])
  const sorted=delta.slice().sort((a,b)=>a-b),tail=sorted.slice(-Math.ceil(delta.length*.01))
  assert(sorted[0]>0&&duration>=24000)
  assert(Math.abs(delta.reduce((a,b)=>a+b,0)-duration)<1)
  const median=1000/sorted[Math.ceil(sorted.length*.5)-1]
  const low=1000*tail.length/tail.reduce((a,b)=>a+b)
  assert.equal(median,frame.median)
  assert.equal(low,frame.low)
  console.log(variant,group,mode,delta.length,median.toFixed(1),low.toFixed(1),sorted.at(-1).toFixed(1)+' ms')
  if(median<60||low<30)process.exitCode=1
 }
}
if(out)writeFileSync(out,gzipSync(JSON.stringify(data),{level:9}))
