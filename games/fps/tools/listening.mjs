// Optional offline listening pass. Requires node-web-audio-api like checkmix.mjs.
import {OfflineAudioContext} from 'node-web-audio-api'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {AudioEngine,layers,shotTail} from '../dist/sound.js'
import {galleryItems,kits} from '../dist/world.js'
import {cues} from '../dist/cues.js'
const R=48000,context=new OfflineAudioContext(2,1,R)
const bytes=Uint8Array.from(fs.readFileSync(new URL('../dist/art/harbor.mp3',import.meta.url)))
const bank=await context.decodeAudioData(bytes.buffer)
const db=x=>20*Math.log10(Math.max(1e-7,x))
const fmt=x=>db(x).toFixed(2)
let state=289
Math.random=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/2**32)
function inspect(x){
 let peak=0,ss=0,a=x.getChannelData(0),b=x.getChannelData(1),front=0,tail=0
 for(let i=0;i<a.length;i++){
  assert.ok(Number.isFinite(a[i]+b[i]))
  peak=Math.max(peak,Math.abs(a[i]),Math.abs(b[i]))
  const e=(a[i]*a[i]+b[i]*b[i])*.5
  ss+=e
  if(i<.145*R)front+=e
  if(i>.36*R)tail+=e
 }
 return {peak,rms:Math.sqrt(ss/a.length),front:Math.sqrt(front/(R*.145)),tail:Math.sqrt(tail/(a.length-.36*R))}
}
const modes=['fire','room','far'],bus=[],count=[]
assert.equal(new Set(galleryItems.map(i=>layers[i])).size,9)
for(const id of galleryItems){
 const entries=cues.entries['fire'+layers[id]],tails=cues.entries[shotTail(id)]
 assert.ok(entries.length>=4&&tails.length===2)
 const sig=[]
 for(const [pos,d]of entries){
  const x=bank.getChannelData(0).slice(Math.round(pos*R),Math.round((pos+d)*R))
  const first=x.findIndex(v=>Math.abs(v)>.058)
  assert(first>=0&&first<=R*.024,'Late or missing attack '+kits[id].name+' '+first)
  sig.push(x.slice(first,first+960))
 }
 for(let i=0;i<sig.length;i++)for(let j=0;j<i;j++)assert.ok(sig[i].some((s,n)=>Math.abs(sig[j][n]-s)>.01))
 const values=[]
 for(const mode of modes){
  const ctx=new OfflineAudioContext(2,2*R,R)
  const s=new AudioEngine({music:0,volume:82,feedback:80,mute:false})
  s.init(ctx,bank)
  assert.equal(await s.audition(id,mode),'playing')
  const samples=await ctx.startRendering()
  const v=inspect(samples)
  assert(v.peak<.985&&v.rms>.001)
  values.push(v)
  if(process.argv[2]){
   const y=new Float32Array(samples.length*2)
   for(let c=0;c<2;c++){
    const b=samples.getChannelData(c)
    for(let i=0;i<b.length;i++)y[i*2+c]=b[i]
   }
   bus.push(Buffer.from(y.buffer))
  }
 }
 const [out,inside,far]=values
 assert(far.rms<out.rms*.69&&far.peak<out.peak&&Math.abs(out.rms-inside.rms)>.00002)
 console.log(kits[id].name,entries.length,'peak/early/late',fmt(out.peak),fmt(out.front),fmt(out.tail),'rms outdoor/indoor/far',...values.map(v=>fmt(v.rms)))
 count.push(entries.length)
}
console.log('Validated',count.reduce((a,b)=>a+b),'dry checks and',count.length*modes.length,'renders')
if(process.argv[2])fs.writeFileSync(process.argv[2],Buffer.concat(bus))
// Exercise the playback used by player stride events on all three materials.
const ctx=new OfflineAudioContext(2,6*R,R)
const s=new AudioEngine({music:0,volume:82,feedback:80,mute:false})
s.init(ctx,bank)
const r={p:{hp:100,x:0,z:0,prone:0,duck:0},sprint:.14}
let at=.01
Object.defineProperty(s,'now',{get:()=>at})
for(const surface of ['hard','gravel','metal'])for(const side of ['L','R','L','R']){
 s.event('stride',{a:r.p,side,power:1.15,kind:'footstep-'+surface+'-'+side},r)
 at+=.50
}
const walking=await ctx.startRendering()
for(let i=0;i<12;i++){
 const y=walking.getChannelData(0).subarray(i*R/2,(i+1)*R/2)
 const peak=y.reduce((m,t)=>Math.max(m,Math.abs(t)),0)
 assert(peak>.005&&peak<.9,'Inaudible or clipped footfall '+i)
}
if(process.argv[2]){
 const arr=new Float32Array(walking.length*2)
 for(let c=0;c<2;c++){const data=walking.getChannelData(c);for(let i=0;i<walking.length;i++)arr[i*2+c]=data[i]}
 fs.writeFileSync(process.argv[2]+'.steps',Buffer.from(arr.buffer))
}
console.log('12 alternating placements on 3 surfaces passed')
