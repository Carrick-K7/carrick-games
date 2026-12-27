// Count actual visible bodies at a fixed pavement viewpoint. A coach
// behind a building or beyond the camera is not a visible coach merely
// because the simulation kept its clock running.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {prepareFlow} from '../dist/sg-flow.js'
import {coachPlateHeight} from '../dist/sg-coaches.js'
import {createCanvas} from '@napi-rs/canvas'
import {db} from './vehicles-scene.mjs'
import {dry,inBlock,drivingDeck} from '../dist/sg-net.js'
const {drawServices}=await import('../dist/sg-traffic.js')
const {createWorld,drawWorld,trafficAt}=await import('../dist/sg-world.js')
const {drawLots}=await import('../dist/lot-model.js')
const {onGround}=await import('../dist/sg-hills.js')
const {prepareSGFleet}=await import('../dist/sg-fleet.js')
const {districtLight}=await import('../dist/sg-sun.js')
const {resize,init,upload,startFrame,staticWorld,finish,sky,view}=await import('../dist/render.js')
const {sin,cos,abs}=Math
const dir=resolve(process.argv[2])
const read=name=>JSON.parse(readFileSync(dir+'/'+name+'.json'))
const report=read('weekday'),{p}=read('arrival-1')
const w=704,h=396
const offset=Number(process.argv[3]||10.7)
const inset=Number(process.argv[4]||-1.4)
const x=p.x-sin(p.h)*offset+cos(p.h)*inset,z=p.z+cos(p.h)*offset+sin(p.h)*inset
const eye={...p,x,z,h:p.h-.505}
const cam=[x,eye.y,z,eye.h,-.036,0,.965,.404]
const q=drivingDeck(x,z,0,eye.h)
console.log(eye,'map',dry(x,z),inBlock(x,z),q&&db.names[db.roads[q.s[0]][4]])
assert(dry(x,z)&&!inBlock(x,z)&&!q)
prepareFlow()
const samples=[]
await init()
resize(w,h);sky.width=w;sky.height=h
prepareSGFleet();createWorld();upload(districtLight())
const film=createCanvas(w,h),screen=film.getContext('2d')
const ctx=view.getContext('2d')
function render({coaches,cars,t},exclude){
 startFrame(cam);staticWorld(cam,()=>drawWorld(cam,w/h,false,eye))
 drawLots('sg',cam,null,onGround)
 drawServices(eye,exclude?coaches.filter(c=>c!==exclude):coaches)
 trafficAt(eye,t,false,coaches,cars)
 finish()
}
const names=[...report.calls.map((_,i)=>'arrival-'+(i+1)),'largest','queued']
const chosen=report.calls.map((q,i)=>report.calls.findIndex(c=>c.model===q.model)===i?i:-1).filter(i=>i>=0)
assert.equal(chosen.length,6)
const board=createCanvas(w*2,h*3),grid=board.getContext('2d')
for(const [i,name] of names.entries()){
 const scene=read(name),{t,coaches}=scene
 render(scene)
 const all=ctx.getImageData(0,0,w,h).data
 screen.drawImage(sky,0,0);screen.drawImage(view,0,0)
 writeFileSync(dir+'/'+name+'.webp',film.toBuffer('image/webp',90))
 const j=chosen.indexOf(i)
 if(j>=0)grid.drawImage(film,j%2*w,Math.floor(j/2)*h)
 const visible=[]
 for(const c of coaches){
  render(scene,c)
  const other=ctx.getImageData(0,0,w,h).data
  let n=0
  for(let k=0;k<all.length;k+=4)if(abs(all[k]-other[k])+abs(all[k+1]-other[k+1])+abs(all[k+2]-other[k+2])>50)n++
  if(n>=48)visible.push({route:c.route,plate:c.plate,pixels:n})
 }
 console.log(name,t.toFixed(2),coaches.length,visible.map(c=>c.route+' '+c.pixels))
 samples.push({name,t:+t.toFixed(3),around:coaches.length,visible})
}
writeFileSync(dir+'/weekday.webp',board.toBuffer('image/webp',88))
writeFileSync(dir+'/visible.json',JSON.stringify({eye,cam,w,h,samples},null,1)+'\n')
for(const [i,call] of report.calls.entries())assert(samples[i].visible.some(q=>q.plate===call.plate&&q.pixels>1800),call.key)

// Reuse each actual stopped coach at its real pose for front and rear
// plate close-ups. Verify that both panels change when only the run's
// registration changes. A metadata-only plate would yield zero pixels.
const plates=createCanvas(4*256,Math.ceil(report.calls.length/2)*144),sheet=plates.getContext('2d')
for(const [i,call] of report.calls.entries()){
 const scene=read('arrival-'+(i+1)),bus=scene.coaches.find(c=>c.runKey===call.key)
 for(const s of [1,-1]){
  const d=s*7.51
  const capture=c=>{
   const y=c.elev+coachPlateHeight(c.model,s>0)+d*sin(c.pitch||0)
   const close=[c.x+sin(c.h)*d,y,c.z-cos(c.h)*d,c.h+(s>0?Math.PI:0),0,0,.26,.59]
   startFrame(close);staticWorld(close,()=>{})
   drawServices(eye,[c]);finish()
   return ctx.getImageData(0,0,w,h).data
  }
  const control=capture({...bus,plate:'TEST 0000 X'}),target=capture(bus)
  let n=0
  for(let j=0;j<target.length;j+=4)if(abs(target[j]-control[j])>60)n++
  assert(n>200,call.key+' '+s+' plate not visible '+n)
  const col=i%2*2+(s<0?1:0)
  sheet.drawImage(view,col*256,Math.floor(i/2)*144,256,144)
 }
}
writeFileSync(dir+'/plates.webp',plates.toBuffer('image/webp',93))

// Continuous, fixed camera. Replay the same 40 Hz simulation sampled
// every 0.25 s, with no seek between calls or time compression in the file.
if(process.argv.includes('--record')){
 const {hz,duration}=report
 assert.equal(hz,4)
 const cols=6,rows=duration/30/cols,W=320,H=180
 const sheet=createCanvas(cols*W,rows*H),mosaic=sheet.getContext('2d')
 const encoder=spawn('ffmpeg',['-nostdin','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgba',
  '-s',w+'x'+h,'-r',String(hz),'-i','pipe:0','-an','-c:v','libx264','-threads','1','-pix_fmt','yuv420p',
  '-preset','veryfast','-crf','21','-movflags','+faststart',dir+'/weekday.mp4'],{stdio:['pipe','ignore','inherit']})
 const result=once(encoder,'exit')
 let count=0
 for(let m=0;m<duration/60;m++){
  const batch=JSON.parse(gunzipSync(readFileSync(dir+'/minute-'+m+'.json.gz')))
  assert.equal(batch.length,hz*60)
  for(const scene of batch){
   assert.equal(scene.t,count/hz)
   render(scene)
   screen.drawImage(sky,0,0);screen.drawImage(view,0,0)
   const pixels=screen.getImageData(0,0,w,h).data
   if(!encoder.stdin.write(Buffer.from(pixels.buffer,pixels.byteOffset,pixels.byteLength)))await once(encoder.stdin,'drain')
   if(scene.t%30===0){
    const cell=scene.t/30
    mosaic.drawImage(film,cell%cols*W,Math.floor(cell/cols)*H,W,H)
   }
   count++
  }
  console.log('minute',m+1,'frames',count,'MiB',Math.round(process.memoryUsage().rss/1048576))
 }
 encoder.stdin.end()
 const [code]=await result
 assert.equal(code,0)
 assert.equal(count,hz*duration)
 writeFileSync(dir+'/street.webp',sheet.toBuffer('image/webp',88))
}
