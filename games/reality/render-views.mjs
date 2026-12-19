import {createCanvas,ImageData,GlobalFonts} from '@napi-rs/canvas'
import fs from 'node:fs'
GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','Noto Sans CJK SC')
GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc','Microsoft YaHei')
let dom=new Map()
globalThis.ImageData=ImageData
globalThis.document={getElementById(id){if(!dom.has(id))dom.set(id,createCanvas(1,1));dom.get(id).setAttribute=()=>{};dom.get(id).dataset={};return dom.get(id)},createElement(){return createCanvas(1,1)},body:{classList:{add(){}}}};
globalThis.location={search:'cpu'}
globalThis.fetch=async()=>({arrayBuffer:async()=>fs.readFileSync('dist/render.wasm')})
const {view,resize,init,upload,startFrame,finish,sky}=await import('./dist/render.js')
const {fleet,paintCar,makeFleet}=await import('./dist/motors.js')
const {makeCity,pois,street}=await import('./dist/city.js')
const {drawCab,eye,createCabins,updates}=await import('./dist/cabin.js')
const {showCity,finalize,shadowData}=await import('./dist/geo.js')
const {initPaint,nightWindows}=await import('./dist/paint.js')
const {makeActors,population,streetLife,you}=await import('./dist/actors.js')
const {hud}=await import('./dist/hud.js')
const {createTaxi,tickMeter}=await import('./dist/taxi.js')
document.body.classList.toggle=()=>{}
await init();initPaint();nightWindows();console.time('world');makeCity();finalize();console.timeEnd('world');makeActors();population();createCabins();upload(shadowData())
let w=1664,h=970;resize(w,h);sky.width=w;sky.height=h
let root=process.argv[2]||'/tmp/';
const radar=dom.get('radar')||document.getElementById('radar');radar.width=504;radar.height=332
let list=JSON.parse(process.argv[3]||'[[0],[1],[2],[0,-1.04],[0,1.08],[2,0,0.48],[1,2.5],[0,0,0,0]]')
let i=0
for(let [model,pan=0,tilt=0,poi=1,mode=0,viewpoint=1] of list){
 let [name,u,v,x,z,a]=pois[poi]
 let car={x,z,h:a,model,steer:0,v:0,travel:0},time=12.37
 if(model===3&&viewpoint===1){
  const service=createTaxi(car,()=>{},{taxi(){}})
  car.night=mode===2;service.start()
  if(pan===0&&car.taxi.ready){
   service.act();while(car.taxi.transfer)service.step(.05)
   car.taxi.fold=1
   tickMeter(car.taxi,0,1.1,car.night)
  }
 }
 hud(car,car,true,time,true)
 let cam=eye(car,pan,tilt,1,mode,w/h)
 if(viewpoint!==1){let q=a+pan,d=viewpoint===2?52:6.2;cam=[x-d*Math.sin(q),viewpoint===2?91:2.06,z+d*Math.cos(q),q,tilt,mode,viewpoint===2?1.08:.77]}
 else updates(car,pan,time,mode,radar,street(x,z),(q,r)=>{showCity(q,r,true,209);streetLife(q,time,true)},true)
 startFrame(cam);showCity(cam,w/h,false);streetLife(cam,time,false);if(viewpoint===1)drawCab(car);else you(car,null,true,false,mode)
 finish()
 const q=createCanvas(w,h),g=q.getContext('2d');g.drawImage(sky,0,0);g.drawImage(view,0,0)
 fs.writeFileSync(root+'bt'+i+'.jpg',q.toBuffer('image/jpeg',96))
 let p=createCanvas(940,548);p.getContext('2d').drawImage(q,0,0,940,548);fs.writeFileSync(root+'s'+i+'.jpg',p.toBuffer('image/jpeg',92))
 console.log(i,model,pan,name,cam[0],process.memoryUsage().rss/1e6);i++
}
