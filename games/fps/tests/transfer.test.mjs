import assert from 'node:assert/strict'
import {mock} from 'node:test'
import {readFileSync} from 'node:fs'
import {resolveObjectURL} from 'node:buffer'
import {setImmediate as drain} from 'node:timers/promises'
import {detailFor,once,prepare} from '../dist/preparation.js?v=2.9.1'

// Exercise the packaged bytes through the real stream reader and model decoder.
// Advance a deterministic clock instead of keeping the suite idle for 16 seconds.
const originalFetch=globalThis.fetch,originalImage=globalThis.Image
const streams=new Map(),signals=new Map(),urls=[]
mock.timers.enable({apis:['setTimeout']})
try{
 globalThis.fetch=async(path,{signal})=>{
  const file=path.split('?')[0],data=readFileSync(new URL('../dist/'+file,import.meta.url))
  const type=file.endsWith('.bin')?'application/octet-stream':file.endsWith('.jpg')?'image/jpeg':'image/webp'
  signals.set(file,signal)
  const slow=file.endsWith('.bin')||file==='art/airframe.webp'
  const body=slow?new ReadableStream({start(controller){
   streams.set(file,{controller,data})
   signal.addEventListener('abort',()=>controller.error(signal.reason),{once:true})
  }}):data
  return new Response(body,{headers:{'Content-Type':type}})
 }
 globalThis.Image=class{
  async decode(){
   const blob=resolveObjectURL(this.src)
   assert.match(blob.type,/^image\//)
   assert.ok(blob.size>0)
   urls.push(this.src)
  }
 }
 const job=prepare('play')
 await drain()
 assert.equal(streams.size,7)
 for(let part=0;part<4;part++){
  mock.timers.tick(4000)
  for(const [file,{controller,data}] of streams){
   assert.equal(signals.get(file).aborted,false,file)
   // This request waits in the browser queue for the first three intervals.
   if(file==='art/flight.bin'){
    if(part===3){controller.enqueue(data);controller.close()}
    continue
   }
   controller.enqueue(data.subarray(Math.floor(data.length*part/4),Math.floor(data.length*(part+1)/4)))
   if(part===3)controller.close()
  }
  await drain()
 }
 const art=await job
 assert.ok(Object.keys(art.meshes).length>0)
 assert.ok(art.airframe instanceof Image)
 assert.ok(urls.length>1&&urls.every(url=>resolveObjectURL(url)===undefined))

 // Keep two portrait downloads open. Progress on the second must not mask
 // a real stall on the first after both have delivered their first bytes.
 const broken=detailFor(0),healthy=detailFor(1)
 await drain()
 const a=streams.get('art/portrait0.bin'),b=streams.get('art/portrait1.bin')
 a.controller.enqueue(a.data.subarray(0,10))
 b.controller.enqueue(b.data.subarray(0,10))
 await drain()
 mock.timers.tick(9000)
 b.controller.enqueue(b.data.subarray(10,20))
 await drain()
 mock.timers.tick(5000)
 assert.equal(await broken,null)
 assert.equal(signals.get('art/portrait0.bin').aborted,true)
 assert.equal(signals.get('art/portrait1.bin').aborted,false)
 b.controller.enqueue(b.data.subarray(20))
 b.controller.close()
 assert.ok(await healthy)
 const retry=detailFor(0)
 await drain()
 const recovered=streams.get('art/portrait0.bin')
 recovered.controller.enqueue(recovered.data)
 recovered.controller.close()
 assert.ok(await retry)

 let stalled,active,renew
 const pending=(signal,progress)=>{active=signal;renew=progress;return new Promise(()=>{})}
 const first=once('stall',signal=>{stalled=signal;return new Promise(()=>{})},10)
 const second=once('trickle',pending,10,25)
 const rejected=[first,second].map(p=>assert.rejects(p,/资源超时/))
 await drain()
 for(let n=0;n<3;n++){mock.timers.tick(8);renew()}
 assert.equal(stalled.aborted,true)
 assert.equal(active.aborted,false)
 mock.timers.tick(1)
 assert.equal(active.aborted,true)
 await Promise.all(rejected)
 assert.equal(await once('stall',()=>1),1)
 assert.equal(await once('trickle',()=>2),2)
}finally{
 mock.timers.reset()
 globalThis.fetch=originalFetch
 if(originalImage===undefined)delete globalThis.Image
 else globalThis.Image=originalImage
}
console.log('Streaming models and textures, idle abort, total deadline, isolated retries and object URL cleanup passed.')
