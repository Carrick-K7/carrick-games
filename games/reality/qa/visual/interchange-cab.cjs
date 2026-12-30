'use strict'
// Real starts, traffic, both mirrors and the four service departures.
// Supply a reproducible game clock only in the disposable local QA profile.
const assert=require('node:assert/strict')
const {writeFileSync,mkdirSync}=require('node:fs')
const {join}=require('node:path')
const {createHash}=require('node:crypto')
const stops=[[3,'179',0],[4,'199',0],[7,'157',1],[8,'194',0]]
const views=[['straight',0,0],['aisle',-130,-58],['gate',-267,-88],['side',-339,-88]]
function stepper(){
 const Native=Date,stamp=Native.parse('2026-12-28T04:00:00Z')
 window.Date=class extends Native{
  constructor(...args){if(args.length)super(...args);else super(stamp)}
  static now(){return stamp}
 }
 let n=0,seed=603,frame
 const next=requestAnimationFrame.bind(window),now=()=>2000+n*100
 Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 Object.defineProperty(performance,'now',{configurable:true,value:now})
 window.requestAnimationFrame=cb=>{
  if(cb.name!=='frame'||!document.getElementById('loader')?.hidden)return next(cb)
  frame=cb
  window.seated=true
  return 0
 }
 window.inspectBerth=()=>{
  // Step the real frame function. Read the city buffer before its swap,
  // without copying the HUD over the windscreen.
  for(let i=0;i<4;i++){n++;frame(now())}
  const city=document.getElementById('city'),sky=document.getElementById('sky')
  const canvas=document.createElement('canvas')
  const w=canvas.width=city.width,h=canvas.height=city.height,g=canvas.getContext('2d')
  g.drawImage(sky,0,0);g.drawImage(city,0,0)
  const cpu=document.body.classList.contains('cpu'),gl=cpu?null:city.getContext('webgl')
  // Let the native focus handler record the real seat and camera settings.
  window.dispatchEvent(new Event('blur'))
  const {b,car,foot,pan,tilt,hour,viewMode}=JSON.parse(localStorage.getItem('carrick.reality.sg.1'))
  window.dispatchEvent(new Event('focus'))
  const {model,route,x,z,elev,h:heading,v,spec,night}=car
  return {w,h,cpu,samples:cpu?0:gl.getParameter(gl.SAMPLES),error:cpu?null:gl.getError(),
   actor:{model,route,x,z,elev,heading,v,spec,night,foot,pan,tilt,hour,viewMode,
    stop:b.stopId,dir:b.dir,auto:b.auto,index:b.index,n},png:canvas.toDataURL('image/png').split(',')[1]}
 }
}
async function record({ask,run,root,details}){
 const target=process.argv[4]
 assert(target&&/^http:\/\/127\.0\.0\.1:\d+\/reality\//.test(root))
 mkdirSync(target,{recursive:true})
 await ask('Page.addScriptToEvaluateOnNewDocument',{source:'('+stepper.toString()+')()'})
 const rows=[]
 for(const cpu of [false,true]){
  const width=cpu?1280:1920,height=cpu?720:1080
  await ask('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
  const x=width/2,y=height/2
  const event=(type,a,b)=>ask('Input.dispatchMouseEvent',{type,x:x+a,y:y+b,button:'left',buttons:type==='mouseReleased'?0:1,clickCount:type==='mouseMoved'?0:1})
  for(const [gate,bus,dir]of stops)for(const time of ['day','night']){
   const query='bus='+bus+'&dir='+dir+'&stop=0&ride=0&view=cab&time='+time+(cpu?'&cpu':'')
   await ask('Page.navigate',{url:'about:blank'})
   await ask('Storage.clearDataForOrigin',{origin:new URL(root).origin,storageTypes:'local_storage'})
   const nav=await ask('Page.navigate',{url:root+query})
   if(nav.errorText)throw Error(nav.errorText)
   let ready=false
   const deadline=Date.now()+85000
   while(Date.now()<deadline){
    await new Promise(resolve=>setTimeout(resolve,180))
    try{ready=await run(()=>window.seated&&!window.realityRecovery?.failed);if(ready)break}catch{}
   }
   assert(ready,query)
   let a=0,b=0
   for(const [view,u,v]of views){
    if(a!==u||b!==v){
     await event('mousePressed',a,b)
     await event('mouseMoved',u,v)
     await event('mouseReleased',u,v)
     a=u;b=v
    }
    const {png,...shot}=await run(()=>window.inspectBerth())
    const name=[cpu?'wasm':'webgl','b'+gate,time,view].join('-')
    const bytes=Buffer.from(png,'base64'),hash=createHash('sha256').update(bytes).digest('hex')
    const row={name,query,hash,...shot}
    writeFileSync(join(target,name+'.png'),bytes,{flag:'wx'})
    console.log(JSON.stringify(row))
    validate(row,gate,bus,dir,time,view,cpu)
    rows.push(row)
   }
  }
 }
 writeFileSync(join(target,'cab.json'),JSON.stringify({details,rows}),{flag:'wx'})
}
function validate(r,gate,bus,dir,time,view,cpu){
 const {actor:a}=r,angle=views.findIndex(([key])=>key===view)
 const {x,z,heading,model}=a,s=Math.sin(-.34557),c=Math.cos(-.34557)
 const [u,v]=gate<=6?[-72+(gate-1)*19.6+4.95,0]:[76.95,5.65-6.2*(gate-7)]
 // boonLink encodes world X and Z separately as integer decimetres.
 const target=[-12746.6+c*u-s*v,1182.5+s*u+c*v].map(k=>Math.round(k*10)/10)
 assert.ok(Math.hypot(x-target[0],z-target[1])<1e-8&&Math.cos(heading+.34557+Math.PI/2)>.999)
 assert.ok(a.spec==='bus'&&a.route===bus&&a.stop==='22009'&&!a.foot&&a.viewMode===1)
 assert.ok(a.dir===dir&&a.index===0&&!a.auto&&model&&Math.abs(a.v)<1e-6)
 assert.ok(a.hour===(time==='day'?12:22)&&a.night===(time==='night'))
 assert.ok(Math.abs(a.pan-views[angle][1]*.005)<1e-6&&Math.abs(a.tilt-views[angle][2]*.004)<1e-6)
 assert.equal(a.n,(angle+1)*4)
 assert.equal(r.cpu,cpu)
 assert.equal(r.w,cpu?1280:1920);assert.equal(r.h,cpu?720:1080)
 assert.equal(r.error,cpu?null:0);assert.equal(r.samples,cpu?0:4)
}
module.exports=Object.assign(record,{validate,stops,views})
