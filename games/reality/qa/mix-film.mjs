// Audio review for render-sg.mjs FILM=. Use the production vehicle mix
// with a scheduled clock, driven by every recorded physics step.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
import {chromium} from 'playwright'

const dir=resolve(process.argv[2])
const {model,dt,audio,frames,fps}=JSON.parse(readFileSync(dir+'/drive.json'))
// Include the same local announcement and drivetrain modules as the game.
// Blob modules cannot resolve relative imports without a real base URL.
const src=(await build({entryPoints:[fileURLToPath(new URL('../dist/sg-sound.js',import.meta.url))],
 bundle:true,format:'esm',write:false})).outputFiles[0].text
const stems=process.argv.includes('--ev-stems')?['motor','approach','regen']:[]
const browser=await chromium.launch({args:['--disable-webgl']})
try{
 const page=await browser.newPage()
 await page.context().setOffline(true)
 const sampleRate=24000,size=Math.round(frames.length/fps*sampleRate)
 const levels=await page.evaluate(async({src,model,dt,audio,size,sampleRate,stems})=>{
  const url=URL.createObjectURL(new Blob([src],{type:'text/javascript'}))
  const {createVehicleMix}=await import(url)
  URL.revokeObjectURL(url)
  const offline=new OfflineAudioContext(1+stems.length,size,sampleRate)
  const mixdown=offline.createChannelMerger(1+stems.length)
  mixdown.connect(offline.destination)
  let t=0
  const ctx=new Proxy(offline,{get(o,k){
   if(k==='currentTime')return t
   if(k==='destination')return mixdown
   const v=o[k]
   return typeof v==='function'?v.bind(o):v
  }})
  const mix=createVehicleMix(ctx,(name,gain)=>{
   if(stems.includes(name))gain.connect(mixdown,0,1+stems.indexOf(name))
  }),car={model,spec:'bus'}
  mix.volume(.78)
  for(let i=0;i<audio.length;i++){
   t=i*dt
   const [v,brake,open,throttle,gear,blink,flash]=audio[i]
   Object.assign(car,{v,brake,open,throttle,gear,blink,flash})
   mix.update(car,true)
  }
  // volume(0) also stops all sources immediately. During offline
  // scheduling that would silence door and brake events before playback.
  const result=await offline.startRendering()
  globalThis.tracks={}
  function encode(name,channel){
   const pcm=result.getChannelData(channel)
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
   tracks[name]=new Uint8Array(samples.buffer)
   return {name,peak,rms}
  }
  return ['bus',...stems].map(encode)
 },{src,model,dt,audio,size,sampleRate,stems})
 for(const {name,peak,rms} of levels){
  const power=rms.slice(0,-1)
  assert(peak>0&&peak<1)
  if(name==='bus')assert(Math.min(...power)>.002)
  const chunks=[]
  for(let i=0;i<size*2;i+=49152){
   const text=await page.evaluate(([name,i])=>btoa(String.fromCharCode(...tracks[name].subarray(i,i+49152))),[name,i])
   chunks.push(Buffer.from(text,'base64'))
  }
  const bytes=Buffer.concat(chunks)
  assert.equal(bytes.length,size*2)
  writeFileSync(dir+'/'+name+'.s16le',bytes)
  console.log({model,name,sampleRate,fps,seconds:size/sampleRate,peak,minRms:Math.min(...power),maxRms:Math.max(...power)})
 }
}finally{await browser.close()}
