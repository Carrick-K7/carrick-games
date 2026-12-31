'use strict'
// A single disposable browser, driven over an inherited pipe only.
const {spawn}=require('node:child_process')
const {tmpdir}=require('node:os')
const {mkdtempSync,rmSync}=require('node:fs')
const {join}=require('node:path')
const port=Number(process.env.CG_PREVIEW_PORT||5320)
if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid local preview port')
const duration=Number(process.argv[2]||24)
if(!Number.isFinite(duration)||duration<10||duration>60)throw Error('10 to 60 seconds per scene')
const profile=mkdtempSync(join(tmpdir(),'reality-1080p-'))
const child=spawn(process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',[
 '--user-data-dir='+profile,'--remote-debugging-pipe','--window-size=1920,1080','--force-device-scale-factor=1',
 '--no-first-run','--no-default-browser-check','--disable-extensions','--disable-background-networking','--disable-sync',
 '--headless=new','--enable-gpu','--use-angle=d3d11','about:blank'
],{windowsHide:true,stdio:['ignore','ignore','ignore','pipe','pipe']})
const pending=new Map()
let n=0,buffer=''
child.stdio[4].setEncoding('utf8')
child.stdio[4].on('data',chunk=>{
 buffer+=chunk
 while(buffer.includes('\0')){
  const i=buffer.indexOf('\0')
  const o=JSON.parse(buffer.slice(0,i));buffer=buffer.slice(i+1)
  if(o.id){pending.get(o.id)?.(o);pending.delete(o.id)}
  else if(o.method==='Runtime.exceptionThrown'||o.method==='Inspector.targetCrashed')console.error(JSON.stringify(o).slice(0,500))
 }
})
child.on('error',console.error)
child.on('exit',code=>{
 for(const cb of pending.values())cb({error:'exit '+code})
 pending.clear()
 // Only the new, browser-generated temporary profile belongs to this run.
 if(profile.startsWith(join(tmpdir(),'reality-1080p-')))try{rmSync(profile,{recursive:true,force:true,maxRetries:12,retryDelay:250})}catch(e){console.error(e.message)}
})
const send=(method,params={},sessionId)=>new Promise((yes,no)=>{
 const id=++n
 const timeout=setTimeout(()=>{pending.delete(id);no(new Error('Timeout '+method))},105000)
 pending.set(id,p=>{clearTimeout(timeout);p.error?no(new Error(JSON.stringify(p.error))):yes(p.result)})
 child.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0')
})
async function main(){
 const {targetId}=await send('Target.createTarget',{url:'about:blank'})
 const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true})
 const ask=(method,params)=>send(method,params,sessionId)
 async function run(fn,...args){
  const r=await ask('Runtime.evaluate',{expression:'('+fn.toString()+')(...'+JSON.stringify(args)+')',returnByValue:true,awaitPromise:true})
  if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text)
  return r.result.value
 }
 await ask('Page.enable');await ask('Runtime.enable')
 await ask('Emulation.setDeviceMetricsOverride',{width:1920,height:1080,deviceScaleFactor:1,mobile:false})
 const details=await run(()=>{
  const gl=document.createElement('canvas').getContext('webgl')
  return {w:innerWidth,h:innerHeight,ua:navigator.userAgent,gl:gl?.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}
 })
 console.log(JSON.stringify(details))
 if(!details.gl||/SwiftShader|llvmpipe|software/i.test(details.gl))throw Error('Hardware WebGL renderer not confirmed')
 const root='http://127.0.0.1:'+port+'/reality/?city=sg&'
 if(process.argv[3]==='--garage-pace')return require('./visual/garage-pace.cjs')({ask,run,root,details,duration})
 if(process.argv[3]==='--interchange')return require('./visual/interchange-cab.cjs')({ask,run,root,details})
 if(process.argv[3]==='--swatches')return require('./visual/swatch-run.cjs')({ask,run,root,details})
 if(['--capture','--sweep'].includes(process.argv[3]))return require('./visual/capture.cjs')({ask,run,root,duration})
 await measure({ask,run,root})
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(child.exitCode===null)await send('Browser.close').catch(()=>{})})

async function measure({ask,run,root}){
 const drivingScene=require('./materials/driving-scene.cjs')
 // Log the compositor cadence before navigating to either build. Do
 // not use this data to gate runs or to normalise any in-game sample.
 let idleClock=await run(async()=>{
  const next=()=>new Promise(requestAnimationFrame)
  const start=await next(),intervals=[]
  let last=start
  while(last-start<5000){
   const tick=await next()
   if(tick>last)intervals.push(tick-last)
   last=tick
  }
  return {url:location.href,visible:document.visibilityState,duration:last-start,intervals}
 })
 const seconds=duration,list={
 city:'place=bay&car=e200',
 downtown:'bus=97&stop=44&ride=1',
 mirrors:'bus=179&stop=2&ride=1&view=cab',
 campus:'bus=179&stop=11&ride=1',
 underground:'bus=169&ride=1&view=cab'
 }
 for(const [scene,query] of Object.entries(list)){
  if(process.argv.length>3&&!process.argv.slice(3).includes(scene))continue
  const previous=await run(()=>performance.timeOrigin)
  const nav=await ask('Page.navigate',{url:root+query+'&time=day'})
  if(nav.errorText)throw Error(nav.errorText)
  const deadline=Date.now()+85000
  let ready
  while(Date.now()<deadline){
   await new Promise(yes=>setTimeout(yes,350))
   try{
    ready=await run(drivingScene,previous)
   }catch{continue}
   if(ready?.failed)throw Error('Scene '+scene+' failed during loading')
   if(ready?.renderer)break
  }
  if(!ready?.renderer||/SwiftShader|llvmpipe|software/i.test(ready.renderer)||ready.w!==1920||ready.h!==1080)throw Error('Scene '+scene+': '+JSON.stringify(ready))
  const memory=await ask('Runtime.getHeapUsage')
  const result=await run(async(seconds)=>{
   const state=()=>{
    const {car,viewMode,b}=JSON.parse(localStorage.getItem('carrick.reality.sg.1')||'{}')
    return car?{spec:car.spec,model:car.model,x:car.x,z:car.z,travel:car.travel,elev:car.elev,v:car.v,viewMode,b:b?.no}:null
   }
   const next=()=>new Promise(requestAnimationFrame)
   const init=await next()
   let last=init
   while(last-init<5000)last=await next()
   const before=state(),s=last,delta=[]
   while(last-s<seconds*1000){
    const t=await next()
    if(t>last)delta.push(t-last)
    last=t
   }
   const ordered=delta.slice().sort((a,b)=>a-b),get=q=>ordered[Math.ceil(q*ordered.length)-1]
   return {count:delta.length,duration:last-s,before,after:state(),median:1000/get(.5),p99:1000/get(.99),
    low:1000/(ordered.slice(-Math.ceil(.01*delta.length)).reduce((s,v)=>s+v,0)/Math.ceil(delta.length*.01)),
    longest:get(1),delta}
  },seconds)
  const end=await ask('Runtime.getHeapUsage')
  console.log(JSON.stringify({scene,query,ready,mb:[memory.usedSize,end.usedSize].map(v=>Math.round(v/1048576)),...result,idleClock}))
  idleClock=undefined
 }
}
