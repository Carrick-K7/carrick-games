import assert from 'node:assert/strict'
import {setImmediate as settle} from 'node:timers/promises'
import {streamMusic} from '../dist/stream.js?v=2.22.16'

const track={file:'tide',bar:3},original=globalThis.fetch
const starts=[],failures=[]
const ctx={
 currentTime:0,
 createGain:()=>({connect(){},disconnect(){},gain:{
  cancelScheduledValues(){},setValueAtTime(){},linearRampToValueAtTime(){}
 }}),
 createBufferSource:()=>({
  connect(){},disconnect(){},start(at,offset,duration){starts.push({at,offset,duration,source:this})},
  stop(at){this.stopAt=at}
 })
}
function request(decode,offset=0){
 const ctrl=new AbortController()
 let output
 const body=new ReadableStream({start(c){output=c}})
 globalThis.fetch=async (url,options)=>{
  assert.match(url,/tide\.mp3\?v=/)
  assert.equal(options.signal,ctrl.signal)
  return new Response(body)
 }
 ctx.decodeAudioData=decode
 const ready=streamMusic(ctx,ctrl,track,offset,false,2.6,(_,e)=>failures.push(e))
 return {ctrl,ready,output}
}
try{
 // A decoder that rejects incomplete MP3 frames must get another chance at EOF.
 const sizes=[]
 const fallback=request(async bytes=>{
  sizes.push(bytes.byteLength)
  if(bytes.byteLength<26000)throw Error('needs complete file')
  return {duration:10}
 })
 fallback.output.enqueue(new Uint8Array(16000))
 await settle()
 fallback.output.enqueue(new Uint8Array(10000))
 fallback.output.close()
 assert.equal((await fallback.ready).complete,true)
 assert.deepEqual(sizes,[16000,26000])

 // A slow transfer is getting ahead of playback again. Use the new data even
 // though we have not yet reached the next geometric decoding threshold.
 const live=request(async b=>({duration:b.byteLength/20000}))
 live.output.enqueue(new Uint8Array(40000))
 const stream=await live.ready
 let finished=0
 stream.start(.02,()=>finished++,()=>{})
 ctx.currentTime=1.6
 live.output.enqueue(new Uint8Array(20000))
 await settle()
 assert.equal(starts.length,2)
 assert.equal(starts[0].offset,0)
 assert(Math.abs(starts[1].offset-(starts[1].at-starts[0].at))<.001)
 assert(starts[0].source.stopAt>starts[1].at)
 starts[0].source.onended()
 assert(!stream.waiting)
 ctx.currentTime=3
 starts[1].source.onended()
 assert.equal(stream.waiting,true)
 ctx.currentTime=11
 live.output.enqueue(new Uint8Array(8000))
 live.output.close()
 await settle()
 assert.equal(starts.length,3)
 assert.equal(starts[2].offset,2.9)
 assert.equal(stream.waiting,false)
 starts[2].source.onended()
 assert.equal(finished,1)
 assert.deepEqual(failures,[])

 // A switch during an asynchronous decode cannot start the obsolete track.
 let resolve
 const obsolete=request(()=>new Promise(ok=>{resolve=ok}))
 obsolete.output.enqueue(new Uint8Array(30000))
 await settle()
 obsolete.ctrl.abort()
 resolve({duration:1.5})
 await assert.rejects(obsolete.ready,{name:'AbortError'})
 assert.equal(starts.length,3)
 assert.deepEqual(failures,[])

 // A late first callback must still start at the selected sample. The length
 // actually heard before a stall is also the offset used when it resumes.
 const delayed=request(async b=>({duration:b.byteLength/20000}))
 delayed.output.enqueue(new Uint8Array(32000))
 const playback=await delayed.ready
 ctx.currentTime=13.006
 playback.start(13.02,()=>{},()=>{})
 const first=starts.at(-1)
 assert.equal(first.offset,0)
 assert.equal(first.duration,1.5)
 ctx.currentTime=15
 first.source.onended()
 const resumeIndex=starts.length
 delayed.output.enqueue(new Uint8Array(64000));delayed.output.close()
 await settle()
 assert.equal(starts[resumeIndex].offset,first.duration)
 // A subsequent, complete decode overlaps at the same point on the timeline.
 const eof=starts[resumeIndex+1]
 assert.ok(Math.abs((eof.offset-first.duration)-(eof.at-starts[resumeIndex].at))<1e-6)
 assert.deepEqual(failures,[])
}finally{globalThis.fetch=original}
