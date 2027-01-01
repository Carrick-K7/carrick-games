'use strict'
// Drive the two actual game pages on the local QA port. Freeze the clock
// and scene only in this disposable browser, after loader completion.
const {join}=require('node:path')
const {mkdirSync,readFileSync,writeFileSync}=require('node:fs')
function freeze(){
 const stamp=Date.parse('2026-12-28T04:00:00Z'),Native=Date
 window.Date=class extends Native{
  constructor(...args){if(args.length===0)super(stamp);else super(...args)}
  static now(){return stamp}
 }
 let n=0,seed=603
 Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const next=requestAnimationFrame.bind(window),now=()=>2000+n*100
 Object.defineProperty(performance,'now',{configurable:true,value:now})
 window.requestAnimationFrame=cb=>{
  if(cb.name!=='loop'&&(cb.name!=='frame'||!document.getElementById('loader')?.hidden))return next(cb)
  if(n>=4){window.held=true;return 0}
  return next(()=>{n++;cb(now())})
 }
}
// An extra offline WebGL control, run alongside the production MSAA pass.
function centre(){
 const original=HTMLCanvasElement.prototype.getContext
 HTMLCanvasElement.prototype.getContext=function(type,options){
  if(type==='webgl')return original.call(this,type,{...options,antialias:false})
  return original.apply(this,arguments)
 }
}
function mapAtlas(hold=false){
 // Chrome can rasterize the 3960-wide overview in different tiles even
 // when revisiting the same URL. Only the separate map pass pins this 2D
 // buffer to CPU readback. The WebGL framebuffer is never intercepted.
 const get=HTMLCanvasElement.prototype.getContext
 HTMLCanvasElement.prototype.getContext=function(type,opts){
  if(type==='2d'&&(this.width===3960&&this.height===2820||hold&&this.id==='radar')){
   return get.call(this,type,{...opts,willReadFrequently:true})
  }
  return get.apply(this,arguments)
 }
}
async function render(city,cameras,seconds,group,distinct){
 const {software,startFrame,staticWorld,finish,sky,view,rearPass}=await import('./render.js')
 const canvas=document.createElement('canvas')
 const w=canvas.width=view.width,h=canvas.height=view.height,g=canvas.getContext('2d')
 const gl=software?null:view.getContext('webgl')||view.getContext('webgl2')
 const images={},calls={},stream=window.realitySubmission?.(gl),inputs={}
 let draw,lane,rain
 if(city==='sg'){
  const {drawWorld,trafficAt}=await import('./sg-world.js')
  const {drawLots}=await import('./lot-model.js')
  const {onGround}=await import('./sg-hills.js')
  draw=cam=>{staticWorld(cam,()=>drawWorld(cam,w/h,false));drawLots('sg',cam,null,onGround)}
  if(group==='axle'||group==='rotation'){
   const {drawSGVehicle}=await import('./sg-fleet.js')
   draw=cam=>{
    const lens=cam.slice(0,8),actor={...cam[8],night:cam[5]===2,dusk:cam[5]===1}
    staticWorld(lens,()=>drawWorld(lens,w/h,false,actor))
    drawLots('sg',lens,actor,onGround)
    drawSGVehicle(actor,!!cam[9])
   }
  }
  if(['paving','flow','bore'].includes(group)){
   const {spaceAt,precipitation,drawRain}=await import('./sg-atmosphere.js')
   const {rainOptions}=await import('./sg-weather.js')
   const normal=draw
   rain=active=>precipitation(active?rainOptions.heavy:rainOptions.clear)
   draw=cam=>{
    normal(cam)
    drawRain(cam,71/60,spaceAt({x:cam[0],y:cam[1],z:cam[2]}))
   }
   if(seconds)rain(true)
  }
  if(group==='lane'||group==='cabedge'||group==='fleetedge'||group==='serviceedge'){
   const {drawSGVehicle}=await import('./sg-fleet.js')
   const {drawServices}=await import('./sg-traffic.js')
   const mirrors=[-1,1].map(side=>{
    const screen=document.createElement('canvas')
    screen.width=256;screen.height=128
    return {side,screen}
   })
   lane=(key,cam)=>{
    const [x,y,z,heading,,mode]=cam,s=Math.sin(heading),c=Math.cos(heading)
    const n=Number(key.split('-')[1]),at=(n-8)*1.25
    const cars=[
     [1,6,at],[2,19,-1],[3,43,3],[4,-9,-at],[5,-28,0],
     [6,-19,8],[7,120,2],[8,10,-70],[9,-38,82],[10,8,64]
    ].map(([id,d,u])=>({
     id:group==='cabedge'?id*12:id,x:x+s*d+c*u,z:z-c*d+s*u,h:heading+(id===1?1.57:id===4?-1.57:0),
     elev:0,pitch:group==='cabedge'?(n-8)*.012:0,d:n*1.25,steer:group==='cabedge'?.23:0,brake:n%2===1
    }))
    const paint=()=>{
     if(group==='serviceedge'){
      // Cross the left and right edges and move into the two rear views.
      // Keep front and rear plates active when the same vehicle returns.
      const services=[
       ['A22',19,at*3.7,Math.PI,'179','Boon Lay','SG 1882 R'],
       ['A95',31,-at*4.2,0,'97','Marina Centre','SG 5802 Y'],
       ['K230UB',-21,at*2.8,Math.PI,'95','Kent Ridge','SBS 8000 T'],
       ['B9TL',-35,-at*3.4,0,'179A','NTU','SG 3875 E']
      ].map(([model,d,u,turn,route,dest,plate],i)=>({
       spec:'bus',model,route,dest,plate,runKey:route+'/0/'+(100+i),
       x:x+s*d+c*u,z:z-c*d+s*u,h:heading+turn,elev:0,pitch:.014*(n-8),
       travel:n*.2,door:n%4/3,flash:true,blink:n%4<2?-1:1,brake:n%3===0,night:mode===2
      }))
      drawServices({x,z,elev:0},services)
      return
     }
     if(group!=='fleetedge')return trafficAt({x,z},12,mode===2,[],cars)
     // Only change one of route, destination and registration at a time.
     // Reuse the near plates in both mirror passes and return after eviction.
     const stage=n===16?0:n
     for(const [model,dist,across,turn,route,dest,plate]of [
      ['A22',14,1.6+at*.19,Math.PI,stage%4<2?'179':'179A','Boon Lay','SG 1882 R'],
      ['A95',17,-3.1+at*.11,0,'97',stage%4===0?'Jurong East':'Marina Centre','SG 5802 Y'],
      ['K230UB',-16,2.2-at*.17,0,'95','Kent Ridge','SBS '+(8001+stage)+' T'],
      ['A22',-26,-3.4,Math.PI,'179','Boon Lay','SG 1883 M']
     ]){
      drawSGVehicle({spec:'bus',model,route,dest,plate,h:heading+turn,
       x:x+s*dist+c*across,z:z-c*dist+s*across,elev:0,pitch:0,travel:n*.2,
       door:n%4/3,flash:n%2===0,blink:n%4<2?-1:1,brake:n%3===0,night:mode===2},false)
     }
    }
    for(const {screen,side} of mirrors){
     const rear=[x+c*side*1.53,y,z+s*side*1.53,heading+Math.PI-.081*side,.13,mode,.788]
     rearPass(rear,screen,()=>{drawWorld(rear,2,true);paint()})
    }
    startFrame(cam);draw(cam);paint();finish()
    g.drawImage(sky,0,0);g.drawImage(view,0,0)
    for(const {side,screen} of mirrors)g.drawImage(screen,side<0?0:w-256,0)
   }
  }
 }else{
  const {showCity}=await import('./geo.js')
  draw=cam=>showCity(cam,w/h,false)
 }
 if(seconds){
  // The game clock is held for reproducibility. RAF timestamps come
  // directly from Chrome and are never replaced by the camera script.
  const path=cameras.map(([,cam])=>cam)
  if(path.length<2)throw Error('Need a camera path')
  const next=()=>new Promise(requestAnimationFrame)
  const initial=await next()
  let last=initial,start,frames=0
  const delta=[]
  for(;;){
   const phase=.5-.5*Math.cos((last-initial)*Math.PI/3000)
   const u=(path.length-1)*phase,i=Math.min(path.length-2,Math.floor(u))
   const cam=path[i].slice(0,8).map((n,j)=>n+(path[i+1][j]-n)*(u-i))
   const lens=cam.slice()
   if(group==='rotation'){
    const a=path[i][8],b=path[i+1][8]
    cam.push({...a,travel:a.travel+(b.travel-a.travel)*(u-i)},false)
   }
   startFrame(lens);draw(cam);finish()
   const t=await next()
   if(start!=null&&t>last)delta.push(t-last)
   if(start==null&&t-initial>=5000)start=t
   frames++;last=t
   if(last-start>=seconds*1000)break
  }
  const ordered=delta.slice().sort((a,b)=>a-b),tail=ordered.slice(-Math.ceil(delta.length*.01))
  // RAF stamps are in the document time domain. Record their absolute
  // origin after the last sample, without reading the frozen game clock.
  return {w,h,err:gl?.getError(),frames,startedAt:performance.timeOrigin+start,
   duration:last-start,delta,visible:document.visibilityState,
   median:1000/ordered[Math.ceil(ordered.length/2)-1],low:1000*tail.length/tail.reduce((a,b)=>a+b),
   renderer:gl?.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL)}
 }
 for(const [key,cam] of cameras){
  stream?.begin()
  if(rain)rain(key.startsWith('rain')||group==='bore')
  if(group==='serviceedge'){
   const original=gl.drawArrays
   let draws=0,vertices=0
   gl.drawArrays=function(type,first,count){draws++;vertices+=count;return original.call(this,type,first,count)}
   try{lane(key,cam)}finally{gl.drawArrays=original}
   calls[key]=[draws,vertices]
  }else if(lane)lane(key,cam)
  else{
   startFrame(cam.slice(0,8));draw(cam);finish()
   g.drawImage(sky,0,0);g.drawImage(view,0,0)
  }
  if(stream)inputs[key]=await stream.end(group==='serviceedge')
  const png=canvas.toDataURL('image/png').split(',')[1]
  if(distinct){
   // In a long, instrumented series keep the complete sequence of raw
   // readbacks and encoded hashes but transfer each distinct PNG once.
   // The normal image pass and timing pass never enter this branch.
   const encoded=Uint8Array.fromBase64(png)
   const digest=await crypto.subtle.digest('SHA-256',encoded)
   inputs[key].png=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')
   const stored=window.realitySubmission.saved??=new Set()
   if(stored.has(inputs[key].png))continue
   stored.add(inputs[key].png)
  }
  images[key]=png
 }
 rain?.(false)
 return {images,w,h,...(group==='serviceedge'?{calls}:{}),...(stream?{inputs}:{}),
  samples:gl?.getParameter(gl.SAMPLES),msaa:gl?.getContextAttributes()?.antialias,err:gl?.getError(),
  renderer:gl?.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL)}
}
// Exercise the original map element, including resets at equal dimensions.
// The full-screen map and WebGL output are not replaced or sampled here.
async function pausedRadar(){
 const {radar}=await import('./sg-map.js')
 const canvas=document.getElementById('radar'),g=canvas.getContext('2d')
 const raw=g.drawImage,rows=[]
 let paints=0
 g.drawImage=function(...args){paints++;return raw.apply(this,args)}
 const place={x:-13118.427177217975,z:1418.0784541038245,h:0}
 async function draw(name,trip=null){
  const start=paints
  radar(place,trip)
  const {width:w,height:h}=canvas
  const pixels=g.getImageData(0,0,w,h).data
  const digest=await crypto.subtle.digest('SHA-256',pixels)
  const hash=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')
  rows.push({name,w,h,hash,draws:paints-start})
 }
 await draw('JM16')
 for(let i=1;i<=8;i++)await draw('idle-'+i)
 place.h=Math.PI*.7;await draw('turn')
 place.x+=6;await draw('east')
 place.z-=11;await draw('north')
 const {x,z}=place
 const trip={no:'179',path:[x-100,z,x+80,z,x+90,z-90],list:[{x:x-100,z},{x:x+80,z}],index:0}
 await draw('route',trip)
 trip.index=1;await draw('next',trip)
 trip.path[1]+=20;await draw('change',trip)
 await draw('clear')
 await draw('still')
 canvas.width+=20;await draw('wider')
 canvas.width-=20;await draw('normal')
 // Dispatch the restoration notification after erasing the pixels, with
 // the original context, dimensions and pose.
 g.clearRect(0,0,canvas.width,canvas.height)
 canvas.dispatchEvent(new Event('contextrestored'))
 await draw('restored')
 await draw('still-restored')
 g.drawImage=raw
 const replacement=canvas.cloneNode(false)
 const next=replacement.getContext('2d',{willReadFrequently:true})
 canvas.replaceWith(replacement)
 radar(place,null)
 const bytes=next.getImageData(0,0,replacement.width,replacement.height).data
 const digest=await crypto.subtle.digest('SHA-256',bytes)
 const replaced=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')
 return {rows,replaced}
}
async function maps(samples,readback,footprints){
 const {radar}=await import('./sg-map.js')
 let canvas=document.getElementById('radar')
 const operations={},outlines={},cost={}
 // The game clock stays frozen. Time the CPU side of minimap submission
 // on the uninstrumented canvas only, excluding hashing and readback.
 const clock=Performance.prototype.now.bind(performance)
 const trace=[]
 const digest=async bytes=>{
  const hash=await crypto.subtle.digest('SHA-256',bytes)
  return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')
 }
 if(readback){
  // A separate, readback-friendly surface avoids Chrome switching from
  // GPU to CPU mid-series. Also retain the normal page's framebuffer.
  const copy=canvas.cloneNode(false)
  const g=copy.getContext('2d',{willReadFrequently:true})
  for(const f of ['beginPath','moveTo','lineTo','stroke','closePath','fillText','strokeText']){
   const call=g[f].bind(g)
   g[f]=(...args)=>{trace.push(f,...args);return call(...args)}
  }
  canvas.replaceWith(copy);canvas=copy
 }
 const path=samples.filter(([id])=>id.startsWith('sg-bus-179-')).flatMap(([,p])=>[p[0],p[2]])
 const images={},png={}
 for(const [name,[x,,z,h]]of samples){
  trace.length=0
  const start=footprints&&!readback?clock():0
  radar({x,z,h},name.startsWith('sg-bus-179-')?{no:'179',path}:null)
  if(footprints&&!readback)cost[name]=Math.round((clock()-start)*1000)
  if(footprints&&readback){
   if(trace[0]!=='beginPath')throw Error('Missing building path')
   const end=trace.indexOf('beginPath',1)
   if(end===-1)throw Error('Missing street layer')
   const polys=trace.slice(1,end),points=polys.filter(x=>x!=='closePath')
   const hash=async t=>digest(new TextEncoder().encode(JSON.stringify(t)))
   outlines[name]={
    rings:points.filter(v=>v==='moveTo').length,closed:polys.length-points.length,
    coords:await hash(points),rest:await hash(trace.slice(end))
   }
  }
  const raw=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height)
  png[name]=canvas.toDataURL('image/png').split(',')[1]
  images[name]=await digest(raw.data)
  if(readback)operations[name]=[trace.length,await digest(new TextEncoder().encode(JSON.stringify(trace)))]
 }
 return {w:canvas.width,h:canvas.height,images,png,operations,...(footprints?{outlines,cost}:{})}
}
module.exports=async function capture({ask,run,root,duration}){
 const [output,...paths]=process.argv.slice(4)
 if(!paths.length)throw Error('Provide an output folder and camera records')
 const records=paths.map(file=>JSON.parse(readFileSync(file)))
 const city=records[0].city
 if(!['sg','sz'].includes(city)||records.some(r=>r.city!==city))throw Error('One city per browser')
 mkdirSync(output,{recursive:true})
 await ask('Page.addScriptToEvaluateOnNewDocument',{source:'('+freeze.toString()+')()'})
 if(process.argv[3]==='--capture'){
  const single=process.env.CGR_PIXEL_CENTRE==='1',trace=process.env.CGR_TRACE_GPU==='1'
  if(single&&trace)throw Error('Record production inputs separately')
  if(single||trace){
   const install=single?centre:require('./submission.cjs')
   await ask('Page.addScriptToEvaluateOnNewDocument',{source:'('+install.toString()+')()'})
  }
 }
 if(records.length===1&&records[0].group==='radar'){
  await ask('Page.addScriptToEvaluateOnNewDocument',{source:'('+mapAtlas.toString()+')('+Boolean(records[0].stationary)+')'})
 }
 // A rear-view display holds the live street at the spawn stop before
 // the four-frame pause. For the 0/11 crossing, start the bus at stop 0
 // itself so the mirrors carry the same physical street on both runs.
 const trip=process.env.CGR_FROM_TERMINAL==='1'&&records.length===1&&records[0].group==='serviceedge'
 const stop=trip?0:13
 const url=city==='sg'?root+'bus=179&ride=0&stop='+stop+'&view=cab&time=day':root.replace('city=sg','city=sz')+'place=yungu&time=day'
 const nav=await ask('Page.navigate',{url})
 if(nav.errorText)throw Error(nav.errorText)
 let ready=false
 const until=Date.now()+85000
 while(Date.now()<until){
  await new Promise(done=>setTimeout(done,330))
  try{ready=await run(()=>window.held&&!window.realityRecovery?.failed);if(ready)break}catch{}
 }
 if(!ready)throw Error('Game did not produce four frames')
 for(const {group,cameras,distinct=false} of records){
  if(distinct&&(distinct!==true||records.length!==1||group!=='tailor'||
   process.argv[3]!=='--capture'||process.env.CGR_TRACE_GPU!=='1'))throw Error('Distinct PNGs require a single instrumented shopfront study')
  const shots=Object.entries(cameras)
  if(group==='radar'){
   if(records[0].stationary){
    writeFileSync(join(output,'stationary.json'),JSON.stringify(await run(pausedRadar)))
    continue
   }
   for(const readback of [false,true]){
    const {png,...result}=await run(maps,shots,readback,Boolean(records[0].footprints))
    const id=readback?'readback':'radar'
    writeFileSync(join(output,id+'.json'),JSON.stringify(result))
    for(const [name,bytes] of Object.entries(png)){
     if(!/^[a-zA-Z0-9_-]+$/.test(name))throw Error('Invalid map name')
     writeFileSync(join(output,id+'-'+name+'.png'),Buffer.from(bytes,'base64'))
    }
   }
   continue
  }
  if(process.argv[3]==='--sweep'){
   if(!/^[a-zA-Z0-9_-]+$/.test(group))throw Error('Invalid path name')
   for(const mode of [0,2]){
    const subset=shots.filter(([,cam])=>cam[5]===mode)
    const result=await run(render,city,subset,duration,group)
    if(result.w!==1920||result.h!==1080||result.err!==0||result.visible!=='visible'||!result.renderer||/SwiftShader|software|llvmpipe/i.test(result.renderer))throw Error('Invalid hardware test')
    writeFileSync(join(output,group+'-'+mode+'.json'),JSON.stringify({group,mode,subset,...result}))
    console.log(JSON.stringify({group,mode,median:result.median,low:result.low,frames:result.frames}))
   }
   continue
  }
  for(let j=0;j<shots.length;j+=4){
   const {images,...info}=await run(render,city,shots.slice(j,j+4),null,group,distinct)
   if(info.w!==1920||info.h!==1080||info.err!==0||!info.renderer||/SwiftShader|software|llvmpipe/i.test(info.renderer))throw Error(JSON.stringify(info))
   for(const [name,bytes] of Object.entries(images)){
    if(!/^[a-zA-Z0-9_-]+$/.test(name))throw Error('Invalid frame name')
    writeFileSync(join(output,name+'.png'),Buffer.from(bytes,'base64'))
   }
   if(info.inputs&&group==='serviceedge'){
    const {gzipSync}=require('node:zlib')
    for(const [id,p]of Object.entries(info.inputs)){
     const {stream,values,sources,...small}=p
     writeFileSync(join(output,id+'.json.gz'),gzipSync(JSON.stringify(p)),{flag:'wx'})
     info.inputs[id]=small
    }
   }
   console.log(JSON.stringify({group,j,...(trip?{stop}:{}),...info}))
  }
 }
}
