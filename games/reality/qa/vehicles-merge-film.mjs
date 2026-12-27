// Render the exact saved 40 Hz simulation poses every fourth sample.
// The fixed camera is for reviewing traffic, never an input to the replay.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {createCanvas} from '@napi-rs/canvas'
import './vehicles-scene.mjs'
import {prepareFlow} from '../dist/sg-flow.js'
const {drawServices}=await import('../dist/sg-traffic.js')
const {createWorld,drawWorld,trafficAt}=await import('../dist/sg-world.js')
const {drawLots}=await import('../dist/lot-model.js')
const {onGround}=await import('../dist/sg-hills.js')
const {prepareSGFleet}=await import('../dist/sg-fleet.js')
const {districtLight}=await import('../dist/sg-sun.js')
const {resize,init,upload,startFrame,staticWorld,finish,sky,view}=await import('../dist/render.js')
const {sin,cos,hypot,atan2}=Math
const w=768,h=432,dir=resolve(process.argv[2])
const clips=[
 ['KJE',3,8,-.12,31,18,4.4],
 ['PIE',11,-8,-2.2,33,18,5.2],
 ['Loyang',-9,8,.74,42,26,5.2],
 ['LoyangHold',-5,6,.74,38,23,8.3],
 ['Nanyang',5,8,0,31,15,9.1],
 ['Thomson',15,-10,.94,57,32,10.2]
]
prepareFlow()
await init()
resize(w,h);sky.width=w;sky.height=h
prepareSGFleet();createWorld();upload(districtLight())
const canvas=createCanvas(w,h),ctx=canvas.getContext('2d')
const summary=createCanvas(w*2,h*3),sheet=summary.getContext('2d')
const record=process.argv.includes('--record')
const encoder=record&&spawn('ffmpeg',['-nostdin','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgba',
 '-s',w+'x'+h,'-r','10','-i','pipe:0','-an','-c:v','libx264','-threads','1','-pix_fmt','yuv420p',
 '-preset','veryfast','-crf','19','-movflags','+faststart',dir+'/merges.mp4'],{stdio:['pipe','ignore','inherit']})
const result=record&&once(encoder,'exit')
let frame=0
for(const [index,[name,dx,dz,heading,height,back,chosen]] of clips.entries()){
 const {centre,frames}=JSON.parse(gunzipSync(readFileSync(dir+'/'+name+'.json.gz')))
 const eye={x:centre.x+dx-sin(heading)*back,z:centre.z+dz+cos(heading)*back,h:heading,y:height}
 const cam=[eye.x,height,eye.z,heading,atan2(height,back),0,.95,.404]
 for(const [i,{time,cars,coaches}]of frames.entries()){
  assert.equal(time,i/10)
  if(!record&&time!==chosen)continue
  startFrame(cam);staticWorld(cam,()=>drawWorld(cam,w/h,false,eye))
  drawLots('sg',cam,null,onGround)
  drawServices(eye,coaches)
  trafficAt(eye,time,false,coaches,cars)
  finish()
  ctx.drawImage(sky,0,0);ctx.drawImage(view,0,0)
  ctx.fillStyle='rgba(9,22,33,.83)';ctx.fillRect(12,12,222,34)
  ctx.fillStyle='#f4f7fc';ctx.font='bold 17px sans-serif';ctx.fillText(name==='LoyangHold'?'Loyang · taxi':name,24,35)
  ctx.font='16px monospace';ctx.textAlign='right';ctx.fillText(time.toFixed(1)+' s',219,35);ctx.textAlign='left'
  if(time===chosen){
   writeFileSync(dir+'/'+name+'.webp',canvas.toBuffer('image/webp',90))
   sheet.drawImage(canvas,index%2*w,Math.floor(index/2)*h)
  }
  if(record){
   const pixels=ctx.getImageData(0,0,w,h).data
   if(!encoder.stdin.write(Buffer.from(pixels.buffer,pixels.byteOffset,pixels.byteLength)))await once(encoder.stdin,'drain')
   frame++
  }
 }
}
if(record){
 encoder.stdin.end()
 assert.equal((await result)[0],0)
}
writeFileSync(dir+'/merges.webp',summary.toBuffer('image/webp',90))
console.log(clips.length,'views',frame,'frames')
