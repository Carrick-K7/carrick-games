// Render the same Web Audio graph and the same motion events in a headless offline context.
import {OfflineAudioContext} from 'node-web-audio-api'
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const base=process.argv[2]?pathToFileURL(resolve(process.argv[2])+'/'):new URL('../dist/',import.meta.url)
const game=key=>import(new URL(key+'.js',base))
const {AudioEngine}=await game('sound'),{galleryItems,kits,cycleCues}=await game('world')
const {loadPlan}=await game('handling')
const R=48000
const context=new OfflineAudioContext(2,1,R)
const bank=await context.decodeAudioData(Uint8Array.from(readFileSync(new URL('art/harbor.mp3',base))).buffer)
let state=412
Math.random=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/2**32)
const db=x=>+(20*Math.log10(Math.max(1e-8,x))).toFixed(1)
const output=process.argv[3]
async function render(id,mode,stop=null){
 const k=kits[id],cycle=mode==='cycle',length=cycle?k.interval:loadPlan(id,k).span
 const ctx=new OfflineAudioContext(2,Math.round((length+.51)*R),R)
 const s=new AudioEngine({music:0,volume:100,mute:false,feedback:80})
 s.init(ctx,bank)
 let time=.11
 Object.defineProperty(s,'now',{get:()=>time})
 const run=(key,name)=>s.event(key,{id,cue:name,empty:true},{activeKit:id,p:{hp:100}})
 const beats=cycle?cycleCues:loadPlan(id,k).beats.map(([u,name])=>[u*length,name])
 if(stop!=null){
  s.previewHands(id,mode,time);time=stop;s.event('cancelHands',{}, {p:{hp:100},activeKit:id})
 }else{
  if(!cycle)run('load','load')
  for(const [at,name] of beats){
   time=.11+at
   run(cycle?'cycle':name==='seat'?'loaded':'hand',name)
  }
 }
 const result=await ctx.startRendering(),l=result.getChannelData(0),r=result.getChannelData(1)
 const a=new Float32Array(l.length*2)
 let max=0,energy=0
 for(let i=0;i<l.length;i++){
  a[2*i]=l[i];a[2*i+1]=r[i]
  energy+=l[i]*l[i]+r[i]*r[i]
  max=Math.max(max,Math.abs(l[i]),Math.abs(r[i]))
  if(stop!=null&&i>R*(stop+.055))assert.ok(Math.abs(l[i])+Math.abs(r[i])<1e-5,'stale sound after interruption')
 }
 if(stop!=null)return
 const values=beats.map(([at])=>{
  const n=Math.floor((.11+at)*R),b=l.slice(n,n+Math.round(.117*R))
  return db(Math.sqrt(b.reduce((sum,x)=>sum+x*x,0)/b.length))
 })
 console.log(mode,id,'peak',db(max),'rms',db(Math.sqrt(energy/a.length)),'contacts',values.join(' '))
 if(output)writeFileSync(output+mode+id+'.f32',Buffer.from(a.buffer))
 assert(max<.99&&max>.042&&values.every(v=>v>-62))
}
for(const id of galleryItems){
 await render(id,'load')
 if(kits[id].bolt)await render(id,'cycle')
 if(!process.argv[2]){
  await render(id,'load',.47)
  if(kits[id].bolt)await render(id,'cycle',.601)
 }
}
