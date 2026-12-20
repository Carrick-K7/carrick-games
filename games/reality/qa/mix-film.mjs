// Audio review for render-sg.mjs FILM=. Use the production vehicle mix
// with a scheduled clock, driven by every recorded physics step.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {chromium} from 'playwright'

const dir=resolve(process.argv[2])
const {model,dt,audio,frames,fps}=JSON.parse(readFileSync(dir+'/drive.json'))
const src=readFileSync(new URL('../dist/sg-sound.js',import.meta.url),'utf8')
const browser=await chromium.launch({args:['--disable-webgl']})
try{
 const page=await browser.newPage()
 await page.context().setOffline(true)
 const sampleRate=24000,size=Math.round(frames.length/fps*sampleRate)
 const levels=await page.evaluate(async({src,model,dt,audio,size,sampleRate})=>{
  const url=URL.createObjectURL(new Blob([src],{type:'text/javascript'}))
  const {createVehicleMix}=await import(url)
  URL.revokeObjectURL(url)
  const offline=new OfflineAudioContext(1,size,sampleRate)
  let t=0
  const ctx=new Proxy(offline,{get(o,k){
   if(k==='currentTime')return t
   const v=o[k]
   return typeof v==='function'?v.bind(o):v
  }})
  const mix=createVehicleMix(ctx),car={model,spec:'bus'}
  mix.volume(.78)
  for(let i=0;i<audio.length;i++){
   t=i*dt
   const [v,brake,open,throttle]=audio[i]
   Object.assign(car,{v,brake,open,throttle})
   mix.update(car,true)
  }
  // volume(0) also stops all sources immediately. During offline
  // scheduling that would silence door and brake events before playback.
  const pcm=(await offline.startRendering()).getChannelData(0)
  const samples=new Int16Array(size)
  let peak=0
  const rms=[]
  for(let j=0;j<pcm.length;j+=sampleRate){
   const end=Math.min(j+sampleRate,pcm.length)
   let power=0
   for(let i=j;i<end;i++){
    const v=pcm[i]*Math.min(1,(size-i)/(.06*sampleRate))
    peak=Math.max(peak,Math.abs(v))
    power+=v*v
    samples[i]=Math.round(Math.max(-1,Math.min(1,v))*32767)
   }
   rms.push(Math.sqrt(power/(end-j)))
  }
  globalThis.track=new Uint8Array(samples.buffer)
  return {peak,rms}
 },{src,model,dt,audio,size,sampleRate})
 const power=levels.rms.slice(0,-1)
 assert(levels.peak>0&&levels.peak<1)
 assert(Math.min(...power)>.002)
 const chunks=[]
 for(let i=0;i<size*2;i+=49152){
  const text=await page.evaluate(i=>btoa(String.fromCharCode(...track.subarray(i,i+49152))),i)
  chunks.push(Buffer.from(text,'base64'))
 }
 const bytes=Buffer.concat(chunks)
 assert.equal(bytes.length,size*2)
 writeFileSync(dir+'/bus.s16le',bytes)
 console.log({model,sampleRate,fps,seconds:size/sampleRate,peak:levels.peak,minRms:Math.min(...power),maxRms:Math.max(...power)})
}finally{await browser.close()}
