import assert from 'node:assert/strict'
import {mock} from 'node:test'
import {setImmediate as settle} from 'node:timers/promises'
import {Score} from '../dist/score.js?v=2.22.34'

// Use the Web Audio fallback with a real-time context's cue timers. Keep starts
// separate from decodes so an obsolete response cannot play even for one frame.
const starts=[],cfg={volume:80,music:60}
const ctx={
 state:'running',currentTime:0,
 createGain:()=>({connect(){},disconnect(){},gain:{
  cancelScheduledValues(){},setValueAtTime(){},linearRampToValueAtTime(){},setTargetAtTime(){}
 }}),
 decodeAudioData:async()=>({duration:130}),
 createBufferSource:()=>({
  loop:false,connect(){},disconnect(){},start(){starts.push(this)},stop(time){this.stopTime=time}
 })
}
function advance(ms){
 ctx.currentTime+=ms/1000
 mock.timers.tick(ms)
}
const original=globalThis.fetch
const ready=()=>new Response(new Uint8Array([1]))
mock.timers.enable({apis:['setTimeout']})
try{
 let release,signal
 // Simulate a request which has already handed bytes to an unabortable decoder.
 globalThis.fetch=async(url,options)=>{
  if(!url.startsWith('art/mist.mp3'))return ready()
  signal=options.signal
  return {ok:true,arrayBuffer:()=>new Promise(resolve=>{release=resolve})}
 }
 const score=new Score(ctx,{},cfg)
 await settle()
 score.next()
 await settle()
 assert.equal(signal.aborted,true)
 assert.equal(score.title,'潮痕')
 assert.equal(score.playing,true)
 release(new ArrayBuffer(1))
 await settle()
 assert.deepEqual(starts,[score.source])
 assert.equal(score.title,'潮痕')

 // Ending the outgoing track while a requested replacement buffers must
 // neither cancel the replacement nor mark the entire lobby complete.
 globalThis.fetch=()=>new Promise(resolve=>{release=resolve})
 score.next()
 score.source.onended()
 release(ready())
 await settle()
 assert.equal(score.title,'破浪')
 assert.equal(score.playing,true)
 assert.equal(score.source.loop,false)
 score.source.onended()
 score.update()
 await settle()
 assert.equal(score.playing,false)
 assert.equal(starts.length,2)

 globalThis.fetch=async()=>ready()
 score.play()
 await settle()
 assert.equal(score.playing,true)
 score.update('loading')
 assert.equal(score.playing,false)
 assert.equal(starts.length,3)
 for(const [scene,title,ms] of [['opening','潮痕',9000],['charge','破浪',12000],['end','潮痕',8000]]){
  const before=starts.length
  score.update(scene)
  await settle()
  const cue=score.source
  assert.equal(cue.loop,false)
  assert.equal(score.title,title)
  advance(ms-1)
  assert.equal(score.playing,true)
  advance(1)
  assert.equal(score.playing,false)
  assert.ok(cue.stopTime>=ctx.currentTime)
  score.update('field')
  score.update(scene)
  await settle()
  assert.equal(starts.length,before+1)
  assert.equal(score.playing,false)
 }

 // A new round resets one-shot cues. Pausing mid-phrase consumes that cue.
 score.update('loading')
 score.update('opening')
 await settle()
 assert.equal(score.playing,true)
 const beforePause=starts.length
 advance(1500)
 score.update('pause')
 score.update('opening')
 await settle()
 assert.equal(score.playing,false)
 assert.equal(starts.length,beforePause)

 // A total outage must not spin through the playlist indefinitely. Once the
 // network returns, retry can recover without recreating the audio context.
 mock.method(console,'warn',()=>{})
 const unavailable=[]
 globalThis.fetch=async url=>{
  unavailable.push(url)
  if(unavailable.length>3)return new Promise(()=>{})
  return new Response(null,{status:503})
 }
 const offline=new Score(ctx,{},cfg)
 await settle()
 assert.equal(offline.playing,false)
 assert.equal(unavailable.length,3)
 assert.equal(new Set(unavailable).size,3)
 globalThis.fetch=async()=>ready()
 offline.retry()
 await settle()
 assert.equal(offline.playing,true)
 assert.equal(offline.title,'雾港')
 offline.update('hidden')
}finally{
 mock.restoreAll()
 mock.timers.reset()
 globalThis.fetch=original
}
console.log('Music request cancellation, natural endings, bounded cues, pause and round reset passed.')
