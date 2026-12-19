// Optional offline mix regression. Run with node-web-audio-api 2.3.0 (test only).
// Decode the shipped resources and exercise the exact Web Audio graph used in play.
import {OfflineAudioContext} from 'node-web-audio-api'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {AudioEngine} from '../dist/sound.js'
import {scoreScene} from '../dist/score.js'
const sr=44100, bytes=n=>fs.readFileSync(new URL('../dist/art/'+n+'.mp3',import.meta.url))
const context=new OfflineAudioContext(2,1,sr)
const bank=await context.decodeAudioData(Uint8Array.from(bytes('harbor')).buffer)
const theme=await context.decodeAudioData(Uint8Array.from(bytes('tide')).buffer)
assert.equal(theme.numberOfChannels,2)
assert(Math.abs(theme.duration-120)<.1)
console.log('Decoded SFX, theme (s)',bank.duration,theme.duration)
const fmt=x=>Math.round(x*100)/100
const db=v=>20*Math.log10(v||.00000001)
function stats(a,from,end){
 let lo=Math.round(from*sr),hi=Math.round(end*sr),p=0,s=0
 for(let i=lo;i<hi;i++){s+=a[i]**2;p=Math.max(p,Math.abs(a[i]))}
 return [fmt(db(Math.sqrt(s/(hi-lo)))),fmt(db(p))]
}
const left=theme.getChannelData(0),right=theme.getChannelData(1)
console.log('Loop L/R and seam differences',stats(left,0,120),stats(right,0,120),[left,right].map(c=>fmt(c[0]-c[120*sr-1])))
globalThis.fetch=async url=>{const track=/^art\/(mist|tide|surge)\.mp3/.exec(url);assert(track);return {ok:true,arrayBuffer:async()=>Uint8Array.from(bytes(track[1])).buffer}}
let sc={p:{hp:100},time:2,phaseTime:0,left:538,phase:0,zones:Array(6),tickets:100}
assert.equal(scoreScene(sc),'opening')
sc.time=18;assert.equal(scoreScene(sc),'field')
sc.left=51;assert.equal(scoreScene(sc),'charge')
sc.p.hp=0;assert.equal(scoreScene(sc),'deploy')
async function render(name,arr,opts={}){
 let seed=7809
 Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32)
 const ctx=new OfflineAudioContext(2,5*sr,sr)
 const s=new AudioEngine({music:60,volume:68,feedback:80,mute:false,...opts})
 s.init(ctx,bank);assert(s.ctx)
 s.music('charge')
 for(let i=0;s.score.loading&&i<600;i++)await new Promise(resolve=>setTimeout(resolve,10))
 if(s.cfg.music){assert(s.score.source&&!s.score.source.loop);assert(Math.abs(s.score.source.loopEnd-115.2)<.05)}
 for(let [time,rm] of arr){
  if(typeof rm==='number')s.direct(rm,null,time)
  else s.confirm({kill:rm!=='hit',head:rm==='head'},time)
 }
 const x=await ctx.startRendering(),a=x.getChannelData(0),b=x.getChannelData(1)
 const st=stats(a,0,5)
 console.log(name,'RMS,peak dBFS',st,'hit',stats(a,1,1.16),'kill',stats(a,2,2.16),'burst',stats(a,3,3.6))
 assert(st[1]<=-.4);assert(stats(b,0,5)[1]<=-.4)
 return a
}
const clicks=[[1,'hit'],[2,'down'],[3,'down'],[3.122,'head'],[3.39,'down']]
const sfx=await render('sfx',clicks,{music:0})
assert(stats(sfx,2,2.16)[0]>stats(sfx,1,1.16)[0]+2)
const silent=await render('nofeedback',clicks,{music:0,feedback:0})
assert(Math.max(...silent.subarray(44100,55000))<.00001)
const battle=[[1,5],[1.02,'hit'],[2,0],[2.02,'down'],[3,1],[3.022,'down'],[3.085,1],[3.165,1],[3.18,'head'],[3.24,1],[3.3,1],[3.32,'down'],[3.39,1]]
await render('battle',battle)
await render('maximum',battle,{music:100,volume:100,feedback:100})

import {kits,galleryItems} from '../dist/world.js'
import {loadPlan,cuesForCast} from '../dist/handling.js'
for(const id of galleryItems){
 const plan=loadPlan(id,kits[id]),castAt=1.55+plan.span,seat=1.28+plan.seats.at(-1)*plan.span
 const ctx=new OfflineAudioContext(2,Math.ceil((castAt+1.58)*sr),sr)
 const s=new AudioEngine({music:0,volume:100,feedback:100,mute:false})
 s.init(ctx,bank);assert.ok(s.ctx)
 const k=kits[id],r={activeKit:id,p:{x:0,z:0,yaw:0}}
 let time=0
 Object.defineProperty(s,'now',{get:()=>time})
 for(let i=0;i<(k.interval<.16?4:1);i++)s.direct(id,null,.05+i*k.interval)
 s.confirm({kill:true,head:true},.137)
 time=1.28;s.event('load',{id},r)
 for(const [start,cue]of plan.beats){
  time=1.28+start*plan.span
  s.event(cue==='seat'?'loaded':'hand',{id,cue},r)
 }
 for(const [start,cue]of cuesForCast){
  time=castAt+start
  s.event(cue==='release'?'toss':'hand',{cue},r)
 }
 time=castAt+1.13;s.event('bounce',{material:'stone',x:2,z:-2,power:.92},r)
 const audio=await ctx.startRendering()
 for(let i=0;i<2;i++){
  const a=audio.getChannelData(i),peak=stats(a,0,castAt+1.57)[1],contact=stats(a,seat,seat+.17)[0]
  assert(peak<=-.4&&peak>-12&&contact>-48&&stats(a,castAt+.50,castAt+.66)[0]>-54&&stats(a,castAt+1.14,castAt+1.25)[0]>-58)
  if(!i)console.log(k.name,'peak',peak,'seat RMS',contact,'cast RMS',stats(a,castAt+.50,castAt+.66)[0])
 }
}

// Each first-person prop cue runs through the production bank and limiter.
for(const id of [10,11]){
 for(const [mode,variant] of [['switch',0],['inspect',0],['inspect',1],['inspect',2],['swing',0],['contact',0]]){
  const ctx=new OfflineAudioContext(2,2*sr,sr)
  const s=new AudioEngine({music:0,volume:68,feedback:80,mute:false})
  s.init(ctx,bank);s.bladeCue(mode,id,.05,-1,variant)
  const x=await ctx.startRendering()
  const peak=[0,1].map(i=>stats(x.getChannelData(i),.05,2)[1])
  for(const v of peak)assert(v> -38&&v<=-.4,mode+' peak '+v)
  console.log('Prop',id,mode,variant,'L/R peak',peak)
 }
}

// The result sting must start after clearing combat voices and decay to silence.
for(const id of ['win','loss','draw','roundUp','roundDown']){
 const ctx=new OfflineAudioContext(2,7*sr,sr)
 const s=new AudioEngine({music:0,volume:68,mute:false})
 s.init(ctx,bank)
 const r={team:0,win:id==='win',draw:id==='draw',p:{}}
 if(id.startsWith('round'))s.event('set',{team:id==='roundUp'?0:1},r)
 else{s.event('end',r,r);s.ambient(false);s.outcome(r)}
 const x=await ctx.startRendering()
 for(const ch of [0,1]){
  const a=x.getChannelData(ch),peak=stats(a,0,7)[1]
  assert(peak>-25&&peak<-.4,id+' peak '+peak)
  assert(stats(a,.12,.6)[0]>-48)
  assert(stats(a,6.58,6.9)[1]<-72)
  if(r.win)assert(stats(a,2.45,3.3)[0]>-40)
 }
}
console.log('Victory cadence, alternate results and short round cues passed.')
