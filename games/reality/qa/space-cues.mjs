// Exercise the actual browser delay lines and mix even on a headless
// machine. Waveform measurements are distinct from a listening session.
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {writeFileSync} from 'node:fs'
import {build} from 'esbuild'
import {chromium} from 'playwright'
const resolveDir=fileURLToPath(new URL('../dist/',import.meta.url))
const src=(await build({stdin:{contents:`
 export {acoustics,reflections} from './sg-acoustics.js'
 export {createVehicleMix} from './sg-sound.js'
`,resolveDir},bundle:true,format:'esm',write:false})).outputFiles[0].text
const browser=await chromium.launch({args:['--disable-webgl']})
try{
 const page=await browser.newPage()
 await page.context().setOffline(true)
 const measurements=await page.evaluate(async source=>{
  const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}))
  const {acoustics,reflections,createVehicleMix}=await import(url)
  URL.revokeObjectURL(url)
  const rate=24000,make=()=>new OfflineAudioContext(2,rate,rate)
  const rms=(data,from=0,to=1)=>Math.sqrt(data.slice(from*rate,to*rate).reduce((s,k)=>s+k*k,0)/((to-from)*rate))
  const table=[]
  for(const [space,room] of Object.entries(acoustics)){
   const ctx=make(),fx=reflections(ctx,ctx.destination)
   fx.move(space,false)
   const tick=ctx.createBufferSource()
   tick.buffer=ctx.createBuffer(1,rate,rate)
   tick.buffer.getChannelData(0)[0]=1
   tick.connect(fx.source);tick.start()
   const impulse=await ctx.startRendering(),L=impulse.getChannelData(0),R=impulse.getChannelData(1)
   const first=L.findIndex((v,i)=>i>0&&Math.abs(v)>.00001)
   const stereo=rms(L.map((v,i)=>v-R[i]))
   const mix=[]
   for(const scenario of ['driving','walking','rain','muted']){
    const device=make(),player=createVehicleMix(device)
    player.update({spec:'bus',model:'A22',v:9,throttle:.64},false,{space,wet:scenario==='rain'?.9:0,walking:scenario!=='driving'})
    player.volume(scenario==='muted'?0:.8)
    const sound=await device.startRendering()
    mix.push(rms(sound.getChannelData(0),.3))
   }
   table.push({space,first,expected:Math.floor(rate*room.first/343),ms:first*1000/rate,
    stereo,decay:rms(L,.12,.36),mix})
  }
  return table
 },src)
 console.log(JSON.stringify(measurements,null,1))
 for(const q of measurements){
  const [drive,walk,wet,mute]=q.mix
  assert(Math.abs(q.expected-q.first)<=1&&q.stereo>0)
  assert(drive>.007&&drive<.45&&walk>.0001&&drive>walk*2&&wet>walk*1.5&&wet<.25&&mute===0)
 }
 assert.equal(new Set(measurements.map(q=>q.first)).size,4)
 const by=Object.fromEntries(measurements.map(q=>[q.space,q]))
 assert(by.tunnel.decay>by.hall.decay&&by.hall.decay>by.garage.decay&&by.garage.decay>by.street.decay)
 if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(measurements,null,1)+'\n')
}finally{await browser.close()}
