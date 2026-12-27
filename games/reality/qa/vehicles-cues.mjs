// Local Web Audio audition of the production motor, door and wiper mix.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
import {chromium} from 'playwright'
const output=resolve(process.argv[2])
mkdirSync(output,{recursive:true})
const dir=fileURLToPath(new URL('../dist/',import.meta.url))
const src=(await build({stdin:{contents:`
 export {createVehicleMix} from './sg-sound.js'
 export {setDoors,stepDoors} from './sg-doors.js'
 export {stepWipers} from './sg-wipers.js'
`,resolveDir:dir},bundle:true,format:'esm',write:false})).outputFiles[0].text
const browser=await chromium.launch({args:['--disable-webgl']})
const report=[]
try{
 const page=await browser.newPage()
 await page.context().setOffline(true)
 for(const model of ['BC12A04','LCK6126EVG','A22','taxi']){
  const tracks=await page.evaluate(async({model,src})=>{
   const url=URL.createObjectURL(new Blob([src],{type:'text/javascript'}))
   const {createVehicleMix,setDoors,stepDoors,stepWipers}=await import(url)
   URL.revokeObjectURL(url)
   const names=['full','doorMotor','wiper','linkage','motor']
   const rate=24000,size=rate*10
   const target=new OfflineAudioContext(names.length,size,rate)
   const channels=target.createChannelMerger(names.length)
   channels.connect(target.destination)
   let now=0
   const ctx=new Proxy(target,{get(o,k){
    if(k==='currentTime')return now
    if(k==='destination')return channels
    return typeof o[k]==='function'?o[k].bind(o):o[k]
   }})
   const mix=createVehicleMix(ctx,(name,gain)=>{
    const index=names.indexOf(name)
    if(index>=0)gain.connect(channels,0,index)
   })
   const c={spec:model==='taxi'?'taxi':'bus',model,v:0,gear:1,door:0,open:false}
   mix.volume(.78)
   for(let i=0;i<400;i++){
    now=i/40
    if(c.spec==='bus'){
     if(i===20||i===100)setDoors(c,0)
     if(i===60||i===140)setDoors(c,1)
     stepDoors(c,.025)
    }else c.open=i>=20&&i<140
    if(i>=180){
     c.v=Math.min(9,(i-180)*.05)
     c.throttle=.39
    }
    c.rain=i>=190&&i<330?.92:0
    stepWipers(c,.025)
    mix.update(c,true)
   }
   const result=await target.startRendering()
   globalThis.samples={}
   return names.map((name,i)=>{
    const pcm=result.getChannelData(i),data=new Int16Array(size),rms=[]
    let peak=0
    for(let j=0;j<size;j+=rate/2){
     let power=0
     for(let k=j;k<j+rate/2;k++){
      const v=pcm[k]*Math.min(1,(size-k)/1200)
      power+=v*v
      peak=Math.max(peak,Math.abs(v));data[k]=Math.round(32767*v)
     }
     rms.push(+Math.sqrt(power*2/rate).toFixed(6))
    }
    samples[name]=new Uint8Array(data.buffer)
    return {name,peak:+peak.toFixed(6),rms}
   })
  },{model,src})
  const [full,doors,blade,link,motor]=tracks
  assert(full.peak>.05&&full.peak<1&&full.rms.every(v=>v>0))
  for(const t of [blade,link]){
   assert(t.rms.slice(0,9).every(v=>!v)&&t.rms[11]>.001&&t.rms.at(-1)<.0001)
  }
  const electric=['BC12A04','LCK6126EVG'].includes(model)
  for(const k of [1,3,5,7])assert.equal(doors.rms[k]>.003,electric)
  assert(doors.rms.at(-1)===0)
  assert.equal(motor.peak>0,model!=='A22')
  for(const {name,peak} of tracks){
   if(!peak||name!=='full'&&model!=='BC12A04')continue
   const chunks=[]
   for(let i=0;i<480000;i+=49152){
    const bytes=await page.evaluate(([name,i])=>btoa(String.fromCharCode(...samples[name].subarray(i,i+49152))),[name,i])
    chunks.push(Buffer.from(bytes,'base64'))
   }
   writeFileSync(output+'/'+model+'-'+name+'.pcm',Buffer.concat(chunks))
  }
  report.push({model,tracks})
  console.log(model,tracks.map(t=>[t.name,t.peak]))
 }
 writeFileSync(output+'/cues.json',JSON.stringify(report,null,1)+'\n')
}finally{await browser.close()}
