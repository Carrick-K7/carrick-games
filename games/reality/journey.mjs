
import {createCanvas,ImageData,GlobalFonts} from '@napi-rs/canvas'
import fs from 'node:fs'
GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','Noto Sans CJK SC')
GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc','Microsoft YaHei')
let dom=new Map()
globalThis.ImageData=ImageData
globalThis.document={getElementById(id){if(!dom.has(id))dom.set(id,createCanvas(1,1));dom.get(id).setAttribute=()=>{};dom.get(id).append=()=>{};dom.get(id).dataset={};return dom.get(id)},createElement(t){return t==='div'||t==='span'?{append(){}}:createCanvas(1,1)},body:{classList:{add(){}}}};
globalThis.location={search:'cpu'}
globalThis.fetch=async()=>({arrayBuffer:async()=>fs.readFileSync('dist/render.wasm')})
const {view,resize,init,upload,startFrame,finish,sky,staticWorld}=await import('./dist/render.js')
const {fleet,paintCar,makeFleet}=await import('./dist/motors.js')
const {makeCity,pois,street}=await import('./dist/city.js')
const {drawCab,eye,createCabins,updates}=await import('./dist/cabin.js')
const {showCity,finalize,shadowData}=await import('./dist/geo.js')
const {initPaint,nightWindows}=await import('./dist/paint.js')
const {makeActors,population,streetLife,you}=await import('./dist/actors.js')
const {hud}=await import('./dist/hud.js')
const {createTaxi,tickMeter}=await import('./dist/taxi.js')
document.body.classList.toggle=()=>{}

const {prepareTracks,drawTracks}=await import('./dist/tracks.js')
const {driveStep,resetChassis}=await import('./dist/dynamics.js')
const {makeRiders,rideCamera,drawRider,actorPose}=await import('./dist/passenger.js')
const {simulateTraffic,clearArrival}=await import('./dist/actors.js')
await init();initPaint();nightWindows();makeCity();finalize();makeActors();makeRiders();prepareTracks();population();createCabins();upload(shadowData())
let root=process.argv[2]||'/tmp/'
let video=process.argv[3]==='video',w=video?1280:1000,h=video?720:564
resize(w,h);sky.width=w;sky.height=h
const radar=dom.get('radar')||document.getElementById('radar');radar.width=504;radar.height=332
let [name,u,v,x,z,a]=pois[1]
let car={model:3,x,z,h:a,travel:0,steer:0,v:0},time=0,idx=0,mode=0
const events=[]
const c=car,service=createTaxi(c,console.log,{taxi(i){events.push([idx,'taxi',i])}},clearArrival)
service.start()
let q=createCanvas(w,h),g=q.getContext('2d')
function render(cam,dash=false){
 if(video){
  events.push([idx,'frame',{v:c.v,travel:c.travel,brake:c.brake,steer:c.steer,model:c.model,rough:c.rough,buzz:c.buzz,slip:c.slip,h:c.h,x:c.x,z:c.z,elev:c.elev||0},dash?1:0,cam[3]])
  simulateTraffic(1/24,time,c,actorPose(c,time))
  if(idx<Number(process.argv[4]||0)){idx++;return}
 }
 if(dash){hud(c,c,true,time,true);updates(c,cam[3]-c.h,time,mode,radar,street(c.x,c.z),(q,r)=>{showCity(q,r,true,209);streetLife(q,time,true)},true)}
 startFrame(cam);staticWorld(cam,()=>showCity(cam,w/h,false));streetLife(cam,time,false)
 drawTracks(c,time);you(c,null,true,dash,mode);drawRider(c,time);if(dash)drawCab(c)
 finish();g.drawImage(sky,0,0);g.drawImage(view,0,0)
 if(video){
  const wide=g.createLinearGradient(0,0,0,h)
  wide.addColorStop(0,'#06111f62');wide.addColorStop(.155,'#04162600')
  wide.addColorStop(.81,'#05132400');wide.addColorStop(1,'#04101959')
  g.fillStyle=wide;g.fillRect(0,0,w,h)
  g.save();g.shadowColor='#081621cc';g.shadowBlur=5;g.shadowOffsetY=1
  g.fillStyle='#fff';g.font='bold 19px "Microsoft YaHei"';g.fillText('深圳  /  坂田',42,50)
  g.textAlign='right';g.font='bold 16px "Microsoft YaHei"';g.fillStyle='#f7f8fe';g.fillText('CARRICK REALITY     /     07',w-42,50)
  g.restore()
  g.font='bold 22px "Microsoft YaHei"'
  const caption=label[0],small=label[1];let cap=g.measureText(caption).width
  g.font='500 16px "Microsoft YaHei"'
  g.fillStyle='#0a1525d9';g.beginPath();g.roundRect(39,h-87,cap+g.measureText(small).width+75,51,14);g.fill()
  g.fillStyle='#cbfa76';g.font='bold 22px "Microsoft YaHei"';g.fillText(caption,59,h-54)
  g.fillStyle='#dce5ef';g.font='500 16px "Microsoft YaHei"';g.fillText(small,59+cap+25,h-55)
  if(speedo){
   g.save();g.shadowColor='#000';g.shadowBlur=4;g.textAlign='right';g.font='bold 37px "Microsoft YaHei"'
   g.fillStyle='white';g.fillText(Math.round(Math.abs(c.v)*3.6)+'',w-109,h-51);g.font='bold 17px "Microsoft YaHei"';g.fillText('km/h',w-51,h-53);g.restore()
  }
  if(!(idx%60))console.log('frame',idx,c.x,c.z,caption)
 }
 fs.writeFileSync(root+('0000'+idx).slice(-4)+'.jpg',q.toBuffer('image/jpeg',94))
 idx++
}
const shot=(angle,d,y,b,fov=.85)=>[c.x-d*Math.sin(c.h+angle),y,c.z+d*Math.cos(c.h+angle),c.h+angle,b,mode,fov]
const drive=(f=0,steer=0,dt=.01)=>{driveStep(c,fleet[c.model],dt,time,{f,steer,hand:false});time+=dt}
const advance=(dt)=>{for(let t=0;t<dt-.00001;t+=.01){if(!c.taxi.transfer)break;service.step(Math.min(.01,dt-t));time+=Math.min(.01,dt-t)}}
const set=(x,z,h,model=0)=>{Object.assign(c,{x,z,h,v:0,steer:0,model,elev:0,taxi:null,travel:0});resetChassis(c);clearArrival(c);drive()}
const fps=24,duration=n=>Math.round(n*fps)
drive()
console.log(c.taxi.rider,actorPose(c,time))
if(!video){
 render(shot(-.95,6,1.705,.151))
 render(eye(c,0,0,1,mode,w/h),true)
 service.act()
 const duration=c.taxi.transfer.duration
 for(let p of [-duration+.01,-duration*.51,-.2,.31,.89,1.12,1.48,1.95,2.36,2.85,3.25,3.74]){
  advance(duration+p-c.taxi.transfer.t)
  console.log('pose',p,idx)
  render(rideCamera(c,w/h,mode,time))
 }
 advance(1)
 render(eye(c,2.38,.054,1,mode,w/h),true)
 for(let [a,b,y] of [[110.603,466.824,.1275366],[338.79,-635.838,.89269],[2105.154,-3089.2024,1.549725],[2281.152,-1089.135,1.14627],[-932.481,-4482.234,5.34696]]){
  set(a,b,y)
  render(shot(0,7.1,2.67,.157))
  for(let j=0;j<425;j++)drive(1)
  render(shot(-.324,7.2,2.12,.18));render(eye(c,0,0,1,mode,w/h),true)
 }
}
let label=[],speedo=false
if(video){
 const run=(n,fn)=>{for(let i=0;i<duration(n);i++)fn(i/duration(n))}
 const move=(f=1,steer=0)=>{for(let n=0;n<5;n++)drive(f,steer,1/120)}
 const taxiTake=()=>{
  service.act()
  if(!c.taxi.transfer)throw new Error('Ride unavailable')
  while(c.taxi.transfer){
   const a=c.taxi.transfer
   label=['深圳出租',a.boarding?a.p<0?'乘客走近车辆':'右后门开启  ·  上车':a.p<0?'乘客离开':'到达下客点  ·  下车']
   render(rideCamera(c,w/h,mode,time));advance(1/fps)
  }
 }
 label=['坂田站','比亚迪 e6  ·  乘客候车']
 run(1.45,k=>{move(0);render(eye(c,.074*k,0,1,mode,w/h),true)})
 taxiTake()
 c.taxi.fold=1
 label=['载客','从驾驶位回看后排']
 run(1.78,k=>{move(0);tickMeter(c.taxi,0,1/fps,false);render(eye(c,2.289+.115*k,.016,1.045,mode,w/h),true)})
 const p=c.taxi.target
 Object.assign(c,{x:p.x,z:p.z,h:p.h,elev:0})
 resetChassis(c);clearArrival(c);drive()
 tickMeter(c.taxi,c.taxi.path.len,c.taxi.path.len/8,false)
 service.paint(true,time,true)
 console.log('drop',p.name,p.x,p.z,c.taxi.ready)
 taxiTake()
 label=['本单已结算','坂田站  /  '+p.name]
 run(.74,k=>{move(0);render(shot(-.77+.082*k,6.1,1.5,.105))})
 speedo=true
 set(110.603,466.824,.1275366)
 label=['问界 M9','驶过路沿  ·  四轮独立采样']
 run(3.45,k=>{move(1);if(c.patch===2)label=['问界 M9','草地  ·  轮胎压痕与悬架起伏'];render(shot(-.19-k*.39,7.32,1.48+(c.lift||0)*.2,.109,.712))})
 label=['驾驶位','草地  ·  车身颠簸与胎噪']
 run(2.29,k=>{move(k<.28?1:0,k<.43?.48:-.28);render(eye(c,0,0,.96,mode,w/h),true)})
 set(2105.154,-3089.2024,1.549725,1)
 label=['Model S','坂李大道  ·  接近模拟边界']
 run(3.46,k=>{move();if(k<.51)render(shot(-.15+.11*k,7.5,2.25,.147));else render(eye(c,0,0,1,mode,w/h),true)})
 label=['边界停车','可倒车或掉头']
 run(1.63,k=>{move(k<.38?1:-1,k>.64?.92:0);render(shot(-.69-k*.17,7.2,2.01,.186,.794))})
 console.log('frames',idx)
 fs.writeFileSync(root+'events.json',JSON.stringify(events))
}
