// Paired CPU renders using production vehicle geometry. The checks compare
// control states within a run, never replacing a stored reference photograph.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {createCanvas} from '@napi-rs/canvas'
import './vehicles-scene.mjs'
import {fleetSpecs} from '../dist/sg-coaches.js'
import {personalCars} from '../dist/sg-cars.js'
const {prepareSGFleet,drawSGVehicle,sgEye}=await import('../dist/sg-fleet.js')
const {prepareLocals,drawLocal}=await import('../dist/sg-locals.js')
const {resize,init,upload,startFrame,staticWorld,finish,sky,view}=await import('../dist/render.js')
const {PI,min,abs}=Math
const out=process.argv[2]&&resolve(process.argv[2])
if(out)mkdirSync(out,{recursive:true})
const w=352,h=216
await init()
resize(w,h);sky.width=w;sky.height=h
prepareSGFleet();prepareLocals()
upload(new Uint8Array(4096*4096))
const screen=createCanvas(w*3,h*4),g=screen.getContext('2d')
const ctx=view.getContext('2d')
const models=[...personalCars.map(p=>p.id),'taxi',...Object.keys(fleetSpecs)]
const evidence=[]
function changed(a,b){
 let count=0,bright=0
 for(let i=0;i<a.length;i+=4){
  if(abs(a[i]-b[i])+abs(a[i+1]-b[i+1])+abs(a[i+2]-b[i+2])>23)count++
  if(b[i]>171&&b[i]>b[i+1]*1.5&&b[i]-a[i]>22)bright++
 }
 return {count,bright}
}
// Movement at the tyre edge used to pass even if the saloon floor or
// the wheel housing covered half the hub. Compare the spoke / vent ring
// in each quadrant, excluding the tread, hubcap and brake lights.
function rimQuadrants(a,b){
 const q=[0,0,0,0]
 for(let y=-51;y<=51;y++)for(let x=-51;x<=51;x++){
  const r=x*x+y*y
  if(r<18*18||r>51*51)continue
  // The axle is 22 mm below this camera, at row 111 in the side view.
  const i=4*((h/2+3+y)*w+w/2+x)
  if(abs(a[i]-b[i])+abs(a[i+1]-b[i+1])+abs(a[i+2]-b[i+2])>23)q[2*(y>0)+(x>0)]++
 }
 return min(...q)
}
function draw(cam,paint,index){
 startFrame(cam);staticWorld(cam,()=>{})
 paint();finish()
 if(index!=null&&out){
  const x=index%3*w,y=Math.floor(index/3)*h
  g.fillStyle=cam[5]?'#24334a':'#8ba1ac';g.fillRect(x,y,w,h)
  g.drawImage(view,x,y)
 }
 return ctx.getImageData(0,0,w,h).data
}
for(const model of models){
 const bus=!!fleetSpecs[model],spec=bus?'bus':model,car=personalCars.find(p=>p.id===spec)
 const c={x:0,z:0,elev:0,h:0,spec,model,gear:1,clock:'11:03',v:0,steer:0,travel:0,studio:true,door:0}
 const axles=bus?fleetSpecs[model].axles:car?car.axles.map(a=>a.z):[-1.375,1.325]
 const track=bus?1.108:car?.axles[0].track??.777
 const frame=(cam,i,first=false)=>draw(cam,()=>drawSGVehicle(c,first),i)
 const foot=sgEye(c,.064,.884,.53,0,w/h)
 const column=sgEye(c,.034,.48,.66,0,w/h)
 const rear=[-.79,bus?1.31:1.01,bus?10.4:5.77,bus?.16:.21,.095,2,bus?.639:.611]
 const still=frame(foot,0,true),hand=frame(column,3,true),lamp=frame(rear,9)
 c.throttle=1
 const gas=changed(still,frame(foot,1,true)).count
 c.throttle=0;c.brake=true
 const pedal=changed(still,frame(foot,2,true)).count
 const red=changed(lamp,frame(rear,10)).bright
 c.steer=.18
 const steering=changed(hand,frame(column,4,true)).count
 c.steer=-.19
 const reverse=changed(hand,frame(column,5,true)).count
 frame([bus?2.14:1.72,bus?1.44:.94,bus?10.77:5.64,bus?-.38:-.416,.071,0,.688],11)
 c.steer=0;c.brake=false
 const wheels=[]
 for(const [j,z] of axles.entries())for(const side of [-1,1]){
  const cam=[side*(track+(bus?2.1:1.6)),bus?.52:.323,z,-side*PI/2,0,0,.664]
  c.travel=0
  const front=!j&&side<0
  const tyre=frame(cam,front?6:null)
  c.travel=.158
  const rolling=frame(cam,front?7:null),rotate=changed(tyre,rolling).count
  c.travel=0;c.steer=.39
  const turned=frame(cam,front?8:null),turn=changed(tyre,turned).count
  let visible
  if(bus){
   visible=[rimQuadrants(tyre,rolling)]
   if(!j){
    c.travel=.158
    visible.push(rimQuadrants(turned,frame(cam)))
    c.steer=-.39
    const reverse=frame(cam)
    c.travel=0
    visible.push(rimQuadrants(reverse,frame(cam)))
   }
  }
  c.steer=0
  wheels.push({axle:j,side,rotate,turn,visible})
 }
 console.log(model,{gas,pedal,red,steering,reverse,roll:min(...wheels.map(q=>q.rotate)),turn:min(...wheels.filter(q=>!q.axle).map(q=>q.turn))})
 if(out)writeFileSync(out+'/'+model+'-actions.webp',screen.toBuffer('image/webp',91))
 evidence.push({model,gas,pedal,red,steering,reverse,wheels})
}
const locals=[]
for(const id of [31,1,2,3,4])for(const d of [22,75,133]){
 const frame=(v,turn,brake=false)=>draw([2.8,.73,.05,-PI/2,.03,0,1.52],
  ()=>drawLocal(id,0,0,0,0,v,d,brake,false,0,{d:v,steer:turn}))
 const tyre=frame(0,0)
 locals.push({id,d,rotate:changed(tyre,frame(.184,0)).count,turn:changed(tyre,frame(0,.39)).count})
}
console.log(locals)
if(out)writeFileSync(out+'/vehicle-actions.json',JSON.stringify({models:evidence,locals},null,1)+'\n')
for(const {model,gas,pedal,red,steering,reverse,wheels} of evidence){
 assert(gas>25&&pedal>25&&red>25&&steering>300&&reverse>300,model)
 for(const {axle,side,rotate,turn,visible} of wheels){
  assert(rotate>40&&(axle?turn===0:turn>80),model+' '+axle)
  // Require motion in at least one eighth of each quarter-annulus.
  if(visible)assert(min(...visible)>Math.PI*(51*51-18*18)/32,model+' obscured wheel '+axle+' / '+side+' '+visible)
 }
}
for(const {id,d,rotate,turn} of locals)assert(rotate>25&&turn>25,id+' '+d)
