// Offline visual review. Run the real manual controls and all nearby
// traffic at 40 Hz. Only write the selected part of the loop to disk.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import {spawnSync} from 'node:child_process'
import {runLoop} from './loop-driver.mjs'
import {busTrip,db} from '../dist/sg-net.js'
import {drawServices,streetTraffic} from '../dist/sg-traffic.js'
import {vehicle} from '../dist/sg-dispatch.js'
import {sgEye,drawSGVehicle,updateSGMirrors} from '../dist/sg-fleet.js'
import {drawLots} from '../dist/lot-model.js'
import {drawWorld,trafficAt} from '../dist/sg-world.js'
import {startFrame,staticWorld,finish,sky,view} from '../dist/render.js'
const {round}=Math
const smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x)
const parts={
 pioneer:[692,1645],campus:[2540,5080],return:[5725,9600],approach:[7990,9170]
}
const glances={
 '22501':[-1.25,-.41],'22511':[-1.34,-.39],'22521':[-.69,-.24],
 '22529':[-.98,-.25],'22519':[-1.32,-.38],'22509':[-1.31,-.39]
}
// Keep native graphics allocations bounded. Advance the whole loop once,
// then give each renderer just a few seconds plus a mirror warm-up.
const size=160,lead=12
function render(dir,canvas,index){
 const {start,batch}=JSON.parse(gunzipSync(readFileSync(dir+'/take-'+index+'.json.gz')))
 assert(batch.length<=size+lead)
 const ctx=canvas.getContext('2d'),aspect=canvas.width/canvas.height
 let maxRSS=0
 for(const [j,{c,t,pan,tilt,coaches,cars}] of batch.entries()){
  const mode=c.night?2:0,n=start+j
  const cam=[...sgEye(c,pan,tilt,.87,mode,aspect),.59]
  const live=()=>{
   drawServices(c,coaches)
   if(cars)trafficAt(c,t,c.night,coaches,cars)
  }
  updateSGMirrors(c,mode,t,(a,r)=>{drawWorld(a,r,true,c);drawLots('sg',a,c);live()},pan)
  startFrame(cam)
  staticWorld(cam,()=>drawWorld(cam,aspect,false,c))
  drawLots('sg',cam,c);live();drawSGVehicle(c,true);finish()
  if(n<index*size)continue
  ctx.drawImage(sky,0,0);ctx.drawImage(view,0,0)
  const tag=String(n).padStart(6,'0')
  writeFileSync(dir+'/'+tag+'.jpg',canvas.toBuffer('image/jpeg',94))
  maxRSS=Math.max(maxRSS,process.memoryUsage.rss()/1048576)
  assert(maxRSS<3400,'Film renderer exceeded memory budget')
 }
 console.log('Frames',size*index,'to',start+batch.length-1,round(maxRSS),'MiB')
}
export function record(name,dir,canvas){
 if(process.env.TAKE!=null)return render(dir,canvas,Number(process.env.TAKE))
 const night=process.env.NIGHT==='1',mode=night?2:0
 const fps=Number(process.env.FPS||20),dt=.025
 assert(Number.isInteger(40/fps)&&fps>0)
 const [from,to]=parts[name]||name.split('-').map(Number)
 assert(from>=0&&to>from&&to<=9600)
 const aspect=canvas.width/canvas.height
 const trip=busTrip(db.lines.find(l=>l[0]==='179'&&!l[1]))
 const epoch=Date.UTC(2026,11,18,night?22:12)
 const frames=[],audio=[],clock=ms=>new Date(ms).toISOString().slice(11,16)
 let batch=[],count=0
 function flush(){
  const start=frames.length-batch.length
  writeFileSync(dir+'/take-'+(count++)+'.json.gz',gzipSync(JSON.stringify({start,batch}),{level:1}))
  batch=batch.slice(-lead)
 }
 let at=null,served=-1,arrival=-50,recording=false
 const traffic=(car,b,t)=>{
  const now=epoch+t*1000
  const {coaches,cars,limit}=streetTraffic(car,b,t,now)
  if(car.travel<from||car.travel>to)return limit
  if(!recording&&round(t/dt)%(40/fps))return limit
  recording=true
  const {v,brake,open,throttle}=car
  audio.push([v,!!brake,!!open,throttle||0,car.gear,car.blink,car.flash])
  if(round(t/dt)%(40/fps))return limit
  const c={...car,...vehicle('179'),route:'179',dest:'Boon Lay Int',clock:clock(now),night}
  if(car.open&&served!==b.index){served=b.index;arrival=t}
  const id=b.list[b.index].id
  const [look,raise]=glances[id]||[-.8,-.27]
  const dwell=smooth((t-arrival-.67)/2.1)*smooth((10.56-(t-arrival))/2.7)
  // Follow the left verge at low speed, turn towards the block on each dwell.
  const pan=look*dwell-.092,tilt=-.127+(raise+.127)*dwell
  const cam=[...sgEye(c,pan,tilt,.87,mode,aspect),.59]
  batch.push({c,t,pan,tilt,coaches:coaches.map(q=>({...q})),
   cars:cars?.map(({id,x,elev,z,h,d,brake,pitch,steer,sweep,frontExtra})=>({id,x,elev,z,h,d,brake,pitch,steer,sweep,frontExtra}))})
  if(at!=null)assert(Math.abs(t-at-1/fps)<.0001)
  at=t
  frames.push([round(t*1000),round(c.travel*100)*.01,id,round(c.x*100)*.01,round(c.z*100)*.01,cam.slice(3,5)])
  if(frames.length%size===0)flush()
  return limit
 }
 const run=runLoop(trip,{night,auto:false,dt,traffic})
 assert.equal(run.calls.length,24)
 assert.deepEqual(run.fail,[])
 assert.deepEqual(run.blocked,[])
 assert(frames.length&&audio.length<=frames.length*40/fps)
 if(frames.length%size)flush()
 const out={name,fps,dt,epoch,model:vehicle('179').model,run,frames,audio}
 writeFileSync(dir+'/drive.json',JSON.stringify(out)+'\n')
 console.log(frames.length,'frames',frames.length/fps,'seconds',run.calls.length,'stops')
 for(let i=0;i<count;i++){
  const child=spawnSync(process.execPath,[process.argv[1],dir],{env:{...process.env,TAKE:String(i)},stdio:'inherit'})
  assert.equal(child.status,0,'Could not render take '+i)
 }
}
