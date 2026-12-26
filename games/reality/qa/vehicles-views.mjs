// Produce new review frames outside the repo first. No image is a pass
// threshold. Inspect the original renders before selecting evidence.
import {mkdirSync,mkdtempSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createCanvas} from '@napi-rs/canvas'
import {db} from './vehicles-scene.mjs'
import {busTrip} from '../dist/sg-net.js'
import {personalCars} from '../dist/sg-cars.js'
import {coachLaunch} from '../dist/sg-coaches.js'
const {createWorld,drawWorld}=await import('../dist/sg-world.js')
const {sgEye,prepareSGFleet,drawSGVehicle,updateSGMirrors}=await import('../dist/sg-fleet.js')
const {districtLight}=await import('../dist/sg-sun.js')
const {resize,init,upload,startFrame,staticWorld,finish,sky,view}=await import('../dist/render.js')
const {busPose}=await import('../dist/sg-service.js')
const {PI,sin,cos,atan2}=Math
const models=process.argv.slice(3)
const base=fileURLToPath(new URL('../../../.ci/reality/',import.meta.url))
if(!process.argv[2])mkdirSync(base,{recursive:true})
const dir=process.argv[2]?resolve(process.argv[2]):mkdtempSync(base+'vehicles-views-')
mkdirSync(dir,{recursive:true})
console.log('Views',dir)
const w=640,h=360,columns=2,rows=4
await init()
resize(w,h);sky.width=w;sky.height=h
prepareSGFleet();createWorld();upload(districtLight())
const trip=busTrip(db.lines.find(([no,d])=>no==='179'&&!d))
const stop=trip.list.find(s=>s.id==='22521'),pose=busPose(trip,stop.d)
const paper=createCanvas(w*columns,h*rows),g=paper.getContext('2d')
let time=0
for(const model of models.length?models:[...personalCars.map(p=>p.id),'taxi',...Object.keys(coachLaunch)]){
 const bus=!!coachLaunch[model],spec=bus?'bus':model,dd=['B9TL','A95','A95-3'].includes(model)
 // This is a common photographic fixture, not a claim that each model is
 // deployed on 179. The platform location and driver camera are in-game.
 const c={...pose,spec,model,operator:'SBST',route:'179',dest:'Boon Lay Int',clock:'12:35',gear:1,door:0,v:0,steer:0,travel:0}
 const centre=bus?(dd?2.18:1.58):.78
 function frame(i,cam,first=false,world=false){
  const mode=cam[5]
  c.night=mode===2
  if(first&&world)for(let k=0;k<5;k++)updateSGMirrors(c,mode,time+=.2,(a,r)=>drawWorld(a,r,true,c))
  startFrame(cam);staticWorld(cam,()=>{if(world)drawWorld(cam,w/h,false,c)})
  drawSGVehicle(c,first);finish()
  const x=(i%columns)*w,y=Math.floor(i/columns)*h
  if(world)g.drawImage(sky,x,y)
  else{
   const bg=g.createLinearGradient(0,y,0,y+h)
   bg.addColorStop(0,mode?'#151d30':'#b6c8d8');bg.addColorStop(1,mode?'#2a3240':'#e3e5e5')
   g.fillStyle=bg;g.fillRect(x,y,w,h)
  }
  g.drawImage(view,x,y)
 }
 function outside(i,angle,y,d,fov,night=false,world=false,look=centre,forward=0){
  const a=c.h+angle
  const camera=[c.x-sin(a)*d+sin(c.h)*forward,c.elev+y,c.z+cos(a)*d-cos(c.h)*forward,a,atan2(y-look,d),night?2:0,fov,.59]
  frame(i,camera,false,world)
 }
 function cab(i,pan,tilt,real=true){
  frame(i,[...sgEye(c,pan,tilt,1,0,w/h),.59],true,real)
 }
 outside(0,PI-.55,1.65,bus?14.6:5.93,bus?.661:.626)
 outside(1,PI/2,1.65,bus?12.6:5.6,bus?.68:.59)
 Object.assign(c,{brake:true,steer:.36,travel:1.7})
 outside(2,-.53,bus?4.7:1.82,bus?14.3:6.02,bus?.68:.621)
 outside(3,.18,1.6,bus?14.1:5.7,bus?.656:.522,true)
 cab(4,0,0)
 cab(5,0,.88,true)
 Object.assign(c,{open:true,door:1,hired:!bus,meter:5.18,steer:0})
 if(bus){
  outside(6,PI/2,1.43,3.41,.92,false,false,1.37,4.75)
  outside(7,PI/2+.42,1.63,10.18,.79,false,true)
 }else{
  cab(6,-2.22,.18)
  outside(7,PI/2+.39,1.36,4.47,.62,false,true)
 }
 writeFileSync(dir+'/'+model+'.webp',paper.toBuffer('image/webp',88))
 console.log(model,Math.round(process.memoryUsage.rss()/1048576),'MiB')
}
