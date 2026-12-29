import {createCanvas,ImageData,GlobalFonts} from '@napi-rs/canvas'
import fs from 'node:fs'
// The masked tour uses the exact production geometry and textures, with
// lettering suppressed before the canvas atlases are rasterised.
if(process.env.HIDE_NAMES==='1'){
 const context=Object.getPrototypeOf(createCanvas(1,1).getContext('2d'))
 context.fillText=context.strokeText=()=>{}
}
GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','Noto Sans CJK SC')
GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc','Microsoft YaHei')
let dom=new Map()
globalThis.ImageData=ImageData
globalThis.document={documentElement:{dataset:{region:"sg"}},getElementById(id){if(!dom.has(id))dom.set(id,createCanvas(1,1));dom.get(id).setAttribute=()=>{};dom.get(id).dataset={};return dom.get(id)},createElement(){return createCanvas(1,1)},body:{classList:{add(){}}}};
globalThis.location={search:'cpu'}
globalThis.fetch=async()=>({arrayBuffer:async()=>fs.readFileSync('dist/render.wasm')})
const {view,resize,init,upload,startFrame,finish,sky}=await import('./dist/render.js')
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
const load=k=>JSON.parse(gunzipSync(fs.readFileSync('dist/sg/'+k+'.bin')))
const {createWorld,drawWorld,masks,trafficAt,info}=await import('./dist/sg-world.js')
const {indexData,indexGuidance,marks,db:unused,parking,dry,busTrip,nearRoad,point,inBlock}=await import('./dist/sg-net.js')
const {prepareSGFleet,drawSGVehicle,sgEye}=await import('./dist/sg-fleet.js')
const {staticWorld}=await import('./dist/render.js')
const {spaceAt,prepareRain,precipitation,drawRain}=await import('./dist/sg-atmosphere.js')
const {weather,rainOptions}=await import('./dist/sg-weather.js')
const {stepWipers,runningLights}=await import('./dist/sg-wipers.js')
const {drawGarages}=await import('./dist/sg-garage-art.js')
const {drawLots}=await import('./dist/lot-model.js')
const {onGround}=await import('./dist/sg-hills.js')
const dir=process.argv[2];fs.mkdirSync(dir,{recursive:true})
const laneAudit=process.env.REALITY_TRACE_LANE
const lanes=laneAudit?await (await import('./qa/visual/lane-probe.mjs')).probe(init,dir,laneAudit):null
if(!lanes)await init()
console.time('index')
const {bindFronts}=await import('./dist/sg-property.js')
const {activateBiology}=await import('./dist/sg-biology.js')
const data=['roads','blocks','land','transit','places'].map(load),links=load('links')
// The film and the v2.8 comparisons use the December 19 stop numbers.
if(process.env.SERVICE_DAY)activateBiology(data[3],links,Date.parse(process.env.SERVICE_DAY))
data[4]=bindFronts(data[1],data[4],load('fronts'))
const db=indexData(...data,masks,load('streets'),load('volumes'))
db.links=links
indexGuidance(null,load('markings'))
console.timeEnd('index')
const W=Number(process.env.WIDTH)||870,H=Math.round(W*9/16)
resize(W,H);sky.width=W;sky.height=H
const buffer=createCanvas(W,H),g=buffer.getContext('2d')
const {districtLight}=await import('./dist/sg-sun.js')
prepareSGFleet();prepareRain();createWorld();upload(districtLight())
precipitation(rainOptions[process.env.RAIN])
if(process.argv[3]==='--asphalt'){
 const {capture}=await import('./qa/materials/road-samples.mjs')
 capture(dir,buffer,process.argv.includes('--stills'))
 process.exit(0)
}
if(process.env.FILM){
 const {record}=await import('./qa/film.mjs')
 record(process.env.FILM,dir,buffer)
 process.exit(0)
}
const poses=process.env.RECORD?JSON.parse(fs.readFileSync(process.env.RECORD)).cameras:JSON.parse(process.env.CAMS||'{}')
const option=process.argv.slice(3)
for(let t of process.env.RECORD?[]:marks){
 const q=parking(t.x,t.z)
 console.log('mark',t.slug,dry(t.x,t.z),inBlock(t.x,t.z),q?.name,Math.round(q?.d))
 poses[t.slug]=[t.x,t.eye||35,t.z,t.h??1.4,t.tilt??.25,0,1.06,.399]
 if(q){
  poses[t.slug+'Car']=[q.x-Math.sin(q.h)*8,q.elev+3.65,q.z+Math.cos(q.h)*8,q.h,.275,0,1.05,.62,q]
  poses[t.slug+'Bus']=[...sgEye({...q,spec:'bus'},0,0,1,0,W/H),.62,q,'bus']
  poses[t.slug+'Cab']=[...sgEye({...q,spec:'taxi'},0,0,1,0,W/H),.62,q,'cab']
 }
}
const {busPose}=await import('./dist/sg-service.js')
const {vehicle}=await import('./dist/sg-dispatch.js')
for(const [name,[id,dir,station,shift=0,view='street',mode=0,pan=0,tilt=0]] of Object.entries(JSON.parse(process.env.RUNS||'{}'))){
 const b=busTrip(db.lines.find(l=>l[0]===id&&l[1]===dir))
 const row=b.list.at(station),p=busPose(b,row.d+shift)
 const pose={...p,...vehicle(id),spec:'bus',route:id,dest:b.list.at(-1).name,door:shift===0?1:0,travel:row.d+shift,v:0,clock:'14:27'}
 const {h,x,z,elev}=pose
 const cam=view==='cab'?[...sgEye(pose,pan,tilt,1,mode,W/H),.5]:[x-Math.sin(h)*13,elev+4.7,z+Math.cos(h)*13,h,.19,mode,1.02,.5]
 poses[name]=[...cam,pose,view==='cab'?'bus':null]
}
for(const [name,cam] of Object.entries(poses)){
 if(process.env.PREFIX&&!name.startsWith(process.env.PREFIX))continue
 if(option.length&&!option.includes(name))continue
 const [q,cab]=cam.slice(8);const c=q?.spec?q:q?{...q,spec:cab==='bus'?'bus':'taxi',steer:.11,v:0,travel:0,door:0,clock:'12:46',elev:q.elev+.065}:null
 console.time(name)
 const space=spaceAt(c||{x:cam[0],y:cam[1],z:cam[2]})
 if(c){
  c.rain=space==='street'?weather.rain:0
  c.night=cam[5]===2;c.dusk=cam[5]===1
  if(c.rain)for(let i=0;i<71;i++)stepWipers(c,1/60)
 }
 lanes?.arm(name)
 startFrame(cam.slice(0,8));staticWorld(cam.slice(0,8),()=>drawWorld(cam,W/H,false,c))
 drawLots('sg',cam,c,onGround)
 drawGarages(cam,c,drawSGVehicle)
 drawRain(cam,71/60,space)
 if(c){trafficAt(c,6,runningLights(c));drawSGVehicle(c,!!cab)}
 finish()
 g.drawImage(sky,0,0);g.drawImage(view,0,0)
 lanes?.read(name,buffer)
 if(process.env.WEBP)fs.writeFileSync(dir+'/'+name+'.webp',buffer.toBuffer('image/webp',74))
 else fs.writeFileSync(dir+'/'+name+'.jpg',buffer.toBuffer('image/jpeg',94))
 console.timeEnd(name);console.log(info(),Math.round(process.memoryUsage().rss/1024/1024))
}
