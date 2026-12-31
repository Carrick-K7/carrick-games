import assert from 'node:assert/strict'
import {mock} from 'node:test'
import {readFileSync} from 'node:fs'
import {resolveObjectURL} from 'node:buffer'
import {setImmediate as drain} from 'node:timers/promises'
import {detailFor,once,prepare} from '../dist/preparation.js?v=2.22.51'
import {AudioEngine} from '../dist/sound.js?v=2.22.51'

// Exercise the packaged bytes through the real stream reader and model decoder.
// Advance a deterministic clock instead of waiting out real network stalls.
const originalFetch=globalThis.fetch,originalImage=globalThis.Image
const streams=new Map(),signals=new Map(),urls=[]
mock.timers.enable({apis:['setTimeout']})
try{
 const requests=[]
 const serve=async(path,{signal,priority},streaming=true)=>{
  const file=path.split('?')[0],data=readFileSync(new URL('../dist/'+file,import.meta.url))
  const type=file.endsWith('.bin')?'application/octet-stream':file.endsWith('.jpg')?'image/jpeg':'image/webp'
  requests.push({file,priority})
  signals.set(file,signal)
  const slow=streaming&&(file.endsWith('.bin')||file.endsWith('.mp3')||file==='art/airframe.webp')
  const body=slow?new ReadableStream({start(controller){
   streams.set(file,{controller,data})
   signal.addEventListener('abort',()=>controller.error(signal.reason),{once:true})
  }}):data
  return new Response(body,{headers:{'Content-Type':type}})
 }
 globalThis.fetch=serve
 globalThis.Image=class{
  async decode(){
   const blob=resolveObjectURL(this.src)
   assert.match(blob.type,/^image\//)
   assert.ok(blob.size>0)
   urls.push(this.src)
  }
 }
 const job=prepare('play',[0,1])
 await drain()
 assert.equal(streams.size,7)
 assert.ok(requests.slice(0,6).every(r=>r.file.endsWith('.bin')&&r.priority==='high'))
 assert.ok(requests.slice(6).every(r=>r.priority==='low'&&!r.file.includes('portrait')))
 for(let part=0;part<4;part++){
  // A slow first byte, followed by a queue longer than a model's idle timeout.
  mock.timers.tick(part===0?22000:9000)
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

 // Healthy audio downloads can run longer than the former 75s deadline.
 // Decoding takes ownership of the buffer and must not break the cache.
 const audio=new AudioEngine({},true).preload()
 await drain()
 const bank='art/field-bank.mp3'
 assert.equal(requests.find(r=>r.file===bank).priority,'low')
 const cue=streams.get(bank)
 for(let i=0;i<4;i++){
  mock.timers.tick(30000)
  assert.equal(signals.get(bank).aborted,false)
  cue.controller.enqueue(cue.data.subarray(Math.floor(i*cue.data.length/4),Math.floor((i+1)*cue.data.length/4)))
  await drain()
 }
 cue.controller.close()
 const bytes=await audio
 assert.equal(bytes.byteLength,cue.data.length)
 structuredClone(bytes,{transfer:[bytes]})
 const secondBank=await new AudioEngine({},true).preload()
 assert(Buffer.from(secondBank).equals(cue.data))
 assert.equal(requests.filter(r=>r.file===bank).length,1)
 const offline=new AudioEngine({})
 const silent=offline.preload()
 await drain()
 mock.timers.tick(46000)
 assert.equal(await silent,null)
 assert.equal(signals.get('art/harbor.mp3').aborted,true)

 // A fresh page starts a preload, then a match joins while field-kit.bin retries.
 // A 503, a broken stream and a stalled transfer all recover in the same launch.
 const {prepare:load}=await import('../dist/preparation.js?v=2.22.51#retry')
 const attempts=new Map(),events=[]
 globalThis.fetch=async(path,options)=>{
  const file=path.split('?')[0],n=(attempts.get(file)||0)+1
  attempts.set(file,n)
  if(file==='art/field-kit.bin'&&n===1)return new Response(null,{status:503})
  return serve(path,options,(file==='art/field-kit.bin'&&n===2)||(file==='art/recon.bin'&&n===1))
 }
 const background=load('play',[0])
 await drain()
 const match=load('play',[0],(pending,total,retry)=>events.push({pending,total,retry}))
 assert.equal(events[0].retry,'field-kit.bin')
 const stalledModel=signals.get('art/recon.bin')
 mock.timers.tick(500);await drain()
 const cut=streams.get('art/field-kit.bin')
 cut.controller.enqueue(cut.data.subarray(0,512))
 await drain()
 cut.controller.error(new TypeError('connection lost'))
 await drain()
 mock.timers.tick(1000);await drain()
 assert.equal(attempts.get('art/field-kit.bin'),3)
 mock.timers.tick(40000);await drain()
 assert.equal(stalledModel.aborted,false)
 mock.timers.tick(6000);await drain()
 assert.equal(stalledModel.aborted,true)
 mock.timers.tick(500);await drain()
 const [preloaded,loaded]=await Promise.all([background,match])
 assert.equal(preloaded,loaded)
 assert.ok(loaded.meshes.recon2?.length)
 assert.ok(events.some(e=>e.retry==='recon.bin'))
 assert.deepEqual(events.at(-1),{pending:[],total:4,retry:undefined})
 for(const [file,n] of attempts)assert.equal(n,file==='art/field-kit.bin'?3:file==='art/recon.bin'?2:1,file)

 // Missing models fail immediately. Temporary failures get two retries, and a
 // later manual launch reuses all the other assets, including the rack close-up.
 const {prepare:rack}=await import('../dist/preparation.js?v=2.22.51#rack')
 attempts.clear()
 let status=404
 globalThis.fetch=async(path,options)=>{
  const file=path.split('?')[0]
  attempts.set(file,(attempts.get(file)||0)+1)
  if(file==='art/arms.bin'&&status)return new Response(null,{status})
  return serve(path,options,false)
 }
 await assert.rejects(rack('rack',[0]),/arms.bin.*404/)
 assert.equal(attempts.get('art/arms.bin'),1)
 status=503
 const exhausted=assert.rejects(rack('rack',[0]),/arms.bin.*503/)
 await drain()
 mock.timers.tick(500);await drain()
 mock.timers.tick(1000);await exhausted
 assert.equal(attempts.get('art/arms.bin'),4)
 status=0
 assert.ok((await rack('rack',[0])).meshes.gear0_2?.length)
 assert.equal(attempts.get('art/portrait0.bin'),1)
 for(const [file,n] of attempts)assert.equal(n,file==='art/arms.bin'?5:1,file)

 // A slow first round defers large textures until the portrait has finished
 // or timed out. Simulate the exact idle boundary instead of racing the GPU.
 const opening=await import('../dist/preparation.js?v=2.22.51#opening-timeout')
 globalThis.fetch=(path,opts)=>serve(path,opts,path.startsWith('art/portrait0.bin?'))
 const weak=await opening.prepare('field',[],undefined,{opening:true})
 const small=weak['ak47-base']
 requests.length=0
 const portrait=opening.detailFor(0),finish=opening.propDetail(0),world=opening.refineField(0)
 await drain()
 const selected=signals.get('art/portrait0.bin')
 mock.timers.tick(12999);await drain()
 assert(!selected.aborted)
 assert.deepEqual(requests.map(r=>r.file),['art/portrait0.bin'])
 mock.timers.tick(1);await drain()
 assert(selected.aborted)
 assert.equal(await portrait,null)
 await Promise.all([world,finish])
 assert.equal(requests[1].file,'art/ak47-base.jpg')
 assert.notEqual(weak['ak47-base'],small)
 assert(weak['ak47-n']&&weak['ak47-orm'])
 assert.equal(requests.length,20)

 // A slow first WebGL presentation can exceed the entire first-byte
 // allowance. Preserve the request across it, without extending a stall
 // once a byte has been seen. The rack and other requests get no grace.
 const prevFrame=globalThis.requestAnimationFrame,prevCancel=globalThis.cancelAnimationFrame
 const frames=new Map()
 let slot=0
 globalThis.requestAnimationFrame=cb=>{frames.set(++slot,cb);return slot}
 globalThis.cancelAnimationFrame=id=>frames.delete(id)
 try{
  globalThis.fetch=serve
  const field=await import('../dist/preparation.js?v=2.22.51#first-draw')
  const first={firstDraw:true},file='art/portrait14.bin'
  requests.length=0
  const held=field.detailFor(14,first),duplicate=field.detailFor(14)
  await drain()
  assert.deepEqual(requests.map(r=>r.file),[file])
  assert.equal(frames.size,1)
  // A suspended tab gets at most one extra window even if rAF never runs.
  const delayed=frames.get(slot)
  mock.timers.tick(13000);await drain()
  assert(!signals.get(file).aborted)
  assert.equal(frames.size,0)
  mock.timers.tick(12999);delayed()
  assert(!signals.get(file).aborted)
  mock.timers.tick(1);await drain()
  assert(signals.get(file).aborted)
  assert.equal(await held,null)
  assert.equal(await duplicate,null)

  const receiving=field.detailFor(14,first)
  await drain()
  const bytes=streams.get(file),late=frames.get(slot)
  bytes.controller.enqueue(bytes.data.subarray(0,12))
  await drain()
  assert.equal(frames.size,0)
  mock.timers.tick(12999);late()
  assert(!signals.get(file).aborted)
  mock.timers.tick(1);await drain()
  assert.equal(await receiving,null)
  assert(signals.get(file).aborted)

  const selected=field.detailFor(14,first)
  await drain()
  mock.timers.tick(11600)
  frames.get(slot)()
  assert.equal(frames.size,0)
  mock.timers.tick(3500)
  const ok=streams.get(file)
  ok.controller.enqueue(ok.data);ok.controller.close()
  assert(await selected)
  assert(!signals.get(file).aborted)
  assert.equal(requests.filter(r=>r.file===file).length,3)
  const missing=field.detailFor(18,first)
  await drain()
  streams.get('art/portrait18.bin').controller.error(new TypeError('connection lost'))
  assert.equal(await missing,null)
  assert.equal(frames.size,0)
 }finally{
  if(prevFrame===undefined)delete globalThis.requestAnimationFrame
  else globalThis.requestAnimationFrame=prevFrame
  if(prevCancel===undefined)delete globalThis.cancelAnimationFrame
  else globalThis.cancelAnimationFrame=prevCancel
 }

 // The total deadline also covers the delay between attempts.
 let tries=0
 const deadline=assert.rejects(once('backoff',()=>{tries++;throw Error('offline')},100,250,()=>{}),/资源超时/)
 await drain()
 mock.timers.tick(250);await deadline
 mock.timers.tick(1000);await drain()
 assert.equal(tries,1)
}finally{
 mock.timers.reset()
 globalThis.fetch=originalFetch
 if(originalImage===undefined)delete globalThis.Image
 else globalThis.Image=originalImage
}
console.log('Streaming models and textures, idle abort, total deadline, isolated retries and object URL cleanup passed.')
