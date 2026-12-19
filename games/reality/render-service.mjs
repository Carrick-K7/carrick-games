import './load-groceries.mjs'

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
const {routes,platforms,markets,marketDoor,pose}=await import('./dist/network.js')
const {prepareShops,shopLayout,drawShop}=await import('./dist/shop-model.js')
const {prepareBusModel,busEye,drawBusModel,updateBusSigns}=await import('./dist/bus-model.js')
const {board,operate,busText,doorControl}=await import('./route-fixture.mjs')
const {S,C,PI}=await import('./dist/geo.js')
await init();initPaint();nightWindows();makeCity();finalize();makeActors();makeRiders();prepareTracks();population();createCabins();prepareBusModel();prepareShops();upload(shadowData())
const root=(process.argv[2]||'/tmp')+'/',demo=process.argv[3]==='steer',video=demo||process.argv[3]==='video',w=video?1280:1088,h=w*9/16
resize(w,h);sky.width=w;sky.height=h
const radar=document.getElementById('radar');radar.width=504;radar.height=332
let c={model:0,x:0,z:0,h:0,redStop:true},time=0,index=0,events=[]
let q=createCanvas(w,h),g=q.getContext('2d')
function localView(x,y,z,yaw,pitch=.08,fov=.76,mode=0){
 return [c.x+x*C(c.h)-z*S(c.h),y,c.z+x*S(c.h)+z*C(c.h),c.h+yaw,pitch,mode,fov]
}
function draw(cam,name,view='outside',shop=-1){
 if(video){
  events.push([index,'frame',{v:c.v,travel:c.travel,brake:c.brake,steer:c.steer,model:0,bus:true,wheel:c.wheelAngle,throttle:c.throttle,h:c.h,x:c.x,z:c.z,elev:0},view==='cab'?1:0,cam[3],shop])
  if(index<Number(process.argv[4]||0)||index>=Number(process.argv[5]||9999)){time+=1/24;index++;return}
  if(!demo)simulateTraffic(1/24,time,c)
 }
 const isBus=view==='outside'||view==='cab'||view==='inside'
 if(isBus){
  const t=busText(c)
  if(view==='cab')hud(c,c,true,time,true)
  updateBusSigns(c,t.route,t.end,t.next,'手动',time,radar,view==='cab'?(cam,r)=>{showCity(cam,r,true,185);streetLife(cam,time,true)}:null,cam[5],cam[3]-c.h)
 }
 startFrame(cam)
 if(shop>=0)staticWorld(cam,()=>drawShop(shop))
 else{
  staticWorld(cam,()=>showCity(cam,w/h,true))
  if(isBus)drawBusModel(c,view!=='outside')
  streetLife(cam,time,true)
 }
 finish()
 g.drawImage(sky,0,0);g.drawImage(viewCanvas,0,0)
 if(demo){
  g.save()
  const m=c.bus.spec
  const a=Math.round(c.wheelAngle*180/PI)||0
  const label=view==='cab'?'方向盘  '+(a>0?'右转 ':a<0?'左转 ':'回正 ')+Math.abs(a)+'°':m.short+'    '+m.edition
  g.font='bold 22px "Microsoft YaHei"'
  g.fillStyle='rgba(4,21,33,.86)';g.beginPath();g.roundRect(30,28,Math.max(g.measureText(label).width+44,235),85,14);g.fill()
  g.fillStyle='#8bf3cd';g.fillText(c.bus.route.no+'     '+'深圳公交',50,60)
  g.fillStyle='white';g.fillText(label,50,97)
  g.restore()
 }
 if(video){fs.writeFileSync(root+'f'+String(index).padStart(4,'0')+'.jpg',q.toBuffer('image/jpeg',96));time+=1/24;index++}
 else{fs.writeFileSync(root+name+'.jpg',q.toBuffer('image/jpeg',94))}
}
const viewCanvas=view
board(c,routes[0]);clearArrival(c)
if(!video&&!['fleet','portraits','steer'].includes(process.argv[3])){
 draw(localView(-8.3,2.34,-10.95,2.425,.085,.735),'busStart')
 draw(localView(-10.6,2.91,2,1.344,.145,.77),'busStop')
 draw(localView(0,2.008,.48,0,.18,1.19),'busInterior','inside')
 draw(busEye(c,0,0,1,0,w/h),'busCab','cab')
 for(let [i,m] of markets.entries()){
  const [x,z,a]=marketDoor(i,11.5)
  draw([x,1.68,z,a,-.17,1.015,0].map((v,k)=>k===5?0:k===6?1.015:v),'market'+i,'foot')
  let [u,v,h]=shopLayout(i).spawn
  draw([u,1.61,v,h,.06,0,1.035],'room'+i,'foot',i)
 }
 board(c,routes[0],10);clearArrival(c)
 draw(localView(-8.3,2.34,-10.95,2.425,.085,.735),'busEnd')
 draw(localView(-3.6,1.67,-1,1.5,.042,.932),'platform','foot')
}
if(demo){
 const {traffic}=await import('./dist/actors.js')
 traffic.length=0
 function show(no,code,count){
  board(c,routes.find(r=>!r.rev&&r.no===no),0,true,code)
  const m=c.bus.spec
  for(let i=0;i<count;i++){
   const u=i/count
   draw(localView(-6.92+.89*u,2.24+.26*u,-m.L-7.25+.63*u,2.62-.022*u,.072+.024*u,.651),'')
  }
 }
 show('M198','K8',42)
 let dt=1/24,t=0
 for(let k=0;k<500*24;k++){
  operate(c,dt,t,{})
  c.flash=(t-(c.blinkAt||0))%.84<.395
  if(k>=429.5*24&&k<439.5*24||k>=490*24&&k<499.5*24){
   time=t
   draw(busEye(c,0,0,1,0,w/h),'','cab')
  }
  t+=dt
 }
 show('M198','S8',38);show('982','S7',38);show('E27','S11',38)
 if(Number(process.argv[4]||0)===0)fs.writeFileSync(root+'steer.json',JSON.stringify(events))
 console.log(index,Math.min(...events.map(x=>x[2].wheel)),Math.max(...events.map(x=>x[2].wheel)))
}
if(video&&!demo){
 const s={bus:k=>events.push([index,'bus',k])},u=1/24
 function segment(n,fn){for(let j=0;j<n;j++)fn(j/(n-1),j)}
 function step(){for(let i=0;i<5;i++)operate(c,u/5,time+i*u/5,{},s)}
 segment(61,b=>{draw(localView(-8.5+b,2.32+.25*b,-11.9+b*.96,2.457+.021*b,.066,.70),'')})
 board(c,routes[0]);c.bus.timer=.44
 segment(53,b=>{step();draw(localView(0,2.01,1.24-b*.65,.05+.53*b,.14,1.19),'','inside')})
 c.v=7;c.bus.at=25;clearArrival(c)
 segment(108,b=>{step();draw(busEye(c,.042*S(b*5),0,1,0,w/h),'','cab')})
 board(c,routes[0],9);c.bus.dwell=false;c.bus.index=10;c.bus.front=0;c.bus.rear=0;c.bus.frontCmd=false;c.bus.rearCmd=false
 c.v=5.7;c.bus.at=c.bus.route.length-9.2;let [x,z,h0]=pose(c.bus.route,c.bus.at);c.x=x;c.z=z;c.h=h0;clearArrival(c)
 segment(67,b=>{step();draw(localView(-3.64-.58*b,1.89-.13*b,-12.07+1.73*b,2.81-.078*b,.046,.742),'')})
 segment(62,b=>{step();draw(localView(2.99,1.62,-1.93+.24*b,-PI/2,.062,1.862),'')})
 segment(42,b=>{let [x,z,a]=marketDoor(0,15-b*6.6);draw([x,1.68,z,a,-.135,0,1.017],'','foot')})
 s.bus('store')
 segment(82,b=>{let d=b*b*(3-2*b);draw([4.85+.2*d,1.605+.018*S(b*19),10.9-4.5*b,-1.13*d,.051+.045*b,0,1.04],'','foot',0)})
 segment(52,b=>{draw([-2.23,1.61,5.4-1.26*b,.064+.77*b,.128,0,.994],'','foot',0)})
 segment(61,b=>{draw([-6.6,1.61,10.4-3.6*b,.8*b*b,.066,0,1.015],'','foot',1)})
 fs.writeFileSync(root+'events.json',JSON.stringify(events))
}

if(process.argv[3]==='fleet'){
 for(const [no,code] of [['M198','K8'],['M198','S8'],['M198','S10'],['982','S7'],['E27','S11'],['M572','B7'],['M300','B7'],['M156','B8'],['高峰221','K7'],['高快32','C8B'],['M584','C8'],['M453','K8']]){
  const r=routes.find(o=>o.no===no)
  board(c,r,0,false,code);clearArrival(c)
  const m=c.bus.spec,id=no+(no===code?'':'-'+code)
  draw(localView(-6.37,2.43,-m.L-6.883,2.61,.083,.668),id+'-body')
  draw(localView(2.96,1.618,m.single?m.doors[0].z:m.doors.reduce((q,o)=>q+.5*o.z,0),-PI/2,.08,m.mini?1.32:1.787),id+'-doors')
  draw(localView(0,2.01+(m.coach?.59:0),m.mini?.785:2.02,0,.126,1.147),id+'-inside','inside')
  draw(busEye(c,0,0,1,0,w/h),id+'-cab','cab')
 }
}

if(process.argv[3]==='portraits'){
 const {assignments}=await import('./dist/bus-fleet.js')
 const names={}
 for(const [no,list] of Object.entries(assignments))for(let m of list){
  const id=no+'-'+m.code
  if(names[id])continue
  const r=routes.find(q=>q.no===no)
  board(c,r,0,false,m.code)
  c.x=0;c.z=0;c.h=0;c.bus.front=c.bus.rear=0
  const t=busText(c)
  updateBusSigns(c,t.route,t.end,t.next,'手动',0)
  const factor=.24+.76*m.L/5.25,cam=[-10.31*factor,2.68,-9.37*factor,2.26,m.mini?.14:.104,0,.60]
  startFrame(cam);drawBusModel(c,false);finish()
  const target=createCanvas(360,172),ctx=target.getContext('2d')
  ctx.imageSmoothingQuality='high'
  ctx.drawImage(view,0,43,1088,520,0,0,360,172)
  const bytes=target.toBuffer('image/webp',91)
  fs.writeFileSync(root+id+'.webp',bytes)
  names[id]='data:image/webp;base64,'+bytes.toString('base64')
 }
 fs.writeFileSync('dist/fleet-views.js','export const portraits='+JSON.stringify(names)+'\n')
}
