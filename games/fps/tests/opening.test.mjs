import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {AudioEngine} from '../dist/sound.js?v=2.22.47'
import {fieldCues} from '../dist/field-cues.js?v=2.22.47'

const combat=readFileSync(new URL('../dist/art/field-fx.mp3',import.meta.url))
const full=readFileSync(new URL('../dist/art/field-bank.mp3',import.meta.url))
const [last,tail]=fieldCues.bladeImpact[0]
const duration=last+tail
assert(Math.abs(combat.length/3000-duration)<.2)
assert(combat.length<full.length/3)
const results=Object.keys(fieldCues).filter(k=>fieldCues[k][0][0]>=duration)
assert.deepEqual(results,['victory','standDown','roundUp','roundDown'])

const real=globalThis.fetch,requests=[]
const small={duration},complete={duration:60.4}
const engine=(decode=async bytes=>bytes.byteLength===combat.length?small:complete)=>{
 const audio=new AudioEngine({volume:60},true,true)
 audio.ctx={decodeAudioData:decode}
 return audio
}
try{
 let missing=true
 globalThis.fetch=(url,{priority})=>{
  const file=url.split('?')[0]
  requests.push([file,priority])
  if(file==='art/field-bank.mp3')return new Response(full)
  assert.equal(file,'art/field-fx.mp3')
  return missing?new Response(null,{status:404}):new Response(combat)
 }
 const muted=engine()
 muted.cfg.mute=true
 muted.prepareEffects()
 assert.equal(requests.length,0)
 const fallback=engine()
 await fallback.prepareEffects()
 assert.equal(fallback.bank,complete)
 assert.deepEqual(requests,[['art/field-fx.mp3','high'],['art/field-bank.mp3','low']])

 missing=false
 const delayed=Promise.withResolvers()
 const audio=engine(bytes=>bytes.byteLength===combat.length?small:delayed.promise)
 await Promise.all([audio.prepareEffects(),audio.prepareEffects()])
 assert.equal(audio.bank,small)
 const wait=audio.effects()
 assert.equal(audio.effects(),wait)
 const plays=[]
 audio.bus={props:{}}
 audio.ctx.createGain=()=>({gain:{},connect(){}})
 audio.ctx.createBufferSource=()=>({playbackRate:{},connect(){},start(at,offset,length){
  assert(offset+length<=this.buffer.duration+.005)
  plays.push([offset,length])
 }})
 for(const name of Object.keys(fieldCues))audio.voice(name,1)
 assert.deepEqual(plays,Object.values(fieldCues).slice(0,-results.length).flat())
 const transient=[...audio.active][0].src
 delayed.resolve(complete)
 await wait
 assert.equal(audio.bank,complete)
 assert.equal(transient.buffer,small)
 for(const name of results)audio.voice(name,1)
 assert.deepEqual(plays,Object.values(fieldCues).flat())

 // WebKit's untrimmed MP3 frames include 1,105 leading source samples.
 // Verify real source.start offsets and lengths on a live switch, including
 // the last combat sound and rejection of cues exclusive to the full bank.
 for(const [seconds,partial,delay] of [[48.31195,true,1105/16000],[60.44399,false,1105/32000],
                                        [48.23218,true,0],[60.40018,false,0]]){
  audio.setBank({duration:seconds},partial)
  plays.length=0
  for(const k of Object.keys(fieldCues))audio.voice(k,1)
  const entries=Object.values(fieldCues).flat()
  assert.deepEqual(plays,entries.slice(0,partial?-results.length:undefined).map(([at,d])=>[at+delay,d]))
 }
 const stereo=new AudioEngine({volume:60})
 stereo.setBank({duration:129.120})
 assert.equal(stereo.cueDelay,1105/48000)
 stereo.setBank({duration:129.095})
 assert.equal(stereo.cueDelay,0)

 // A full decode can win the race when the starter is queued or corrupt.
 const late=Promise.withResolvers()
 const fast=engine(bytes=>bytes.byteLength===combat.length?late.promise:complete)
 const first=fast.prepareEffects()
 await fast.effects()
 late.resolve(small)
 await first
 assert.equal(fast.bank,complete)
 assert(!fast.partial)
 const retry=engine(async bytes=>{
  if(bytes.byteLength===combat.length)return small
  throw Error('decode failed')
 })
 await retry.prepareEffects()
 await retry.effects()
 assert.equal(retry.bank,small)
 retry.ctx.decodeAudioData=async()=>complete
 await retry.effects()
 assert.equal(retry.bank,complete)
 assert.equal(requests.length,3)
}finally{globalThis.fetch=real}
console.log('Early combat audio, active sources, full-bank recovery and late decodes passed.')
