// Render a game-generated fare at the actual kerb, including the roof
// light, passenger crossing the rear sill, fare display and returned car.
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {createCanvas} from '@napi-rs/canvas'
import './vehicles-scene.mjs'
import {marks,parking,point} from '../dist/sg-net.js'
import {taxiLanding} from '../dist/sg-landing.js'
import {startTransfer,tickFare,dropLanding,taxiRider} from '../dist/sg-hire.js'
const {serviceRoad}=await import('../dist/sg-service.js')
const {createWorld,drawWorld}=await import('../dist/sg-world.js')
const {sgEye,prepareSGFleet,drawSGVehicle,updateSGMirrors}=await import('../dist/sg-fleet.js')
const {districtLight}=await import('../dist/sg-sun.js')
const {resize,init,upload,startFrame,staticWorld,finish,sky,view}=await import('../dist/render.js')
const {PI,sin,cos,atan2}=Math
const dir=resolve(process.argv[2]),record=process.argv.includes('--record')
mkdirSync(dir,{recursive:true})
const now=Date.UTC(2026,11,21,8),slug=process.env.STOP||'gb'
const marker=marks.find(q=>q.slug===slug),p=parking(marker.x,marker.z)
const car={spec:'taxi',x:p.x,z:p.z,elev:p.elev+.073,h:p.h,clock:'08:00',v:0,steer:0,travel:0,gear:1,brake:true}
const fare=serviceRoad(car,()=>.21,now)
const w=640,h=360,paper=createCanvas(w*2,h*5),ctx=paper.getContext('2d')
await init()
resize(w,h);sky.width=w;sky.height=h
prepareSGFleet();createWorld();upload(districtLight())
let time=0,k=0
function outside(y=1.56,d=5.7,angle=PI/2-.76,look=.88,forward=0,fov=.655,left=0){
 const a=car.h+angle
 return [car.x-sin(a)*d+sin(car.h)*forward-cos(car.h)*left,car.elev+y,car.z+cos(a)*d-cos(car.h)*forward-sin(car.h)*left,a,atan2(y-look,d),0,fov,.59]
}
function shoot(i,cam,first=false){
 if(first)for(let j=0;j<5;j++)updateSGMirrors(car,0,time+=.19,(a,r)=>drawWorld(a,r,true,car))
 startFrame(cam)
 staticWorld(cam,()=>drawWorld(cam,w/h,false,car))
 drawSGVehicle(car,first)
 finish()
 if(i!=null){
  const x=(i%2)*w,y=Math.floor(i/2)*h
  ctx.drawImage(sky,x,y);ctx.drawImage(view,x,y)
 }
 if(record&&!first){
  const frame=createCanvas(w,h),g=frame.getContext('2d')
  g.drawImage(sky,0,0);g.drawImage(view,0,0)
  writeFileSync(dir+'/hire-'+String(k++).padStart(4,'0')+'.webp',frame.toBuffer('image/webp',86))
 }
}
function cab(i,pan,tilt){
 shoot(i,[...sgEye(car,pan,tilt,1,0,w/h),.59],true)
}
function transfer(out){
 const p=out?dropLanding(car,fare,now):taxiLanding(car)
 if(!startTransfer(car,fare,p,out))throw Error('No safe landing for '+slug+' at '+fare.drop)
 const total=fare.boarding,views=out?[[.57,8]]:[[.23,2],[.5,3],[.78,4]]
 for(let n=0;fare.boarding>0;n++){
  const i=views.length&&total*(1-views[0][0])>=fare.boarding?views.shift()[1]:null
  if(i!=null||record&&!(n%5))shoot(i,outside(1.77,5.16,PI/2-.64,.91,-.59,.691,.72))
  if(i!=null)console.log(i,car.stage,car.meter,car.door,taxiRider(car)?.x)
  tickFare(car,fare,.02)
 }
}
shoot(0,outside(1.52,6.1,PI-.615,.8))
shoot(1,outside(1.24,5.9,PI/2+.13,.86,0,.65))
transfer(false)
cab(5,-2.22,.147)
for(let d=0;d<fare.total;){
 const end=Math.min(fare.total,d+.66),q=point(fare.seg,end)
 Object.assign(car,{x:q.x,z:q.z,h:q.h,v:6.6,travel:end})
 tickFare(car,fare,(end-d)/6.6);d=end
}
Object.assign(car,fare.end,{v:0})
cab(6,0,0)
shoot(7,outside())
transfer(true)
shoot(9,outside())
writeFileSync(dir+'/prius.webp',paper.toBuffer('image/webp',90))
console.log(slug,'to',fare.drop,fare.total,fare.cash,k)
