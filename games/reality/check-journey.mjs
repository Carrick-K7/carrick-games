import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {frameDuration,asClock,shenzhen,steering,readPosition,savePosition,daylight} from './dist/journey.js'
global.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {distanceStep}=await import('./dist/dynamics.js')
const {fleet,makeFleet,vehicleParts}=await import('./dist/motors.js')
const {setCollector}=await import('./dist/render.js')
const {initPaint}=await import('./dist/paint.js')
const {assignments}=await import('./dist/bus-fleet.js')
const test=(x,y,e=1e-6)=>assert(Math.abs(x-y)<e, x+' vs '+y)
const frames=[[1000/144],[1000/120],[1000/60],[1000/30],[1000/12],[8,348,50,39,274,16,7,12,68,137,562,1650]]
for(const m of fleet.concat(Object.values(assignments).flat())){
 for(const deltas of frames)for(const speed of [30,60]){
  const c={v:speed/3.6,yawRate:0}
  let stamp=0,x=0,z=0,heading=1.2436,i=0
  while(stamp<60000){
   const prev=stamp
   stamp=Math.min(60000,stamp+deltas[i++%deltas.length])
   let remaining=frameDuration(prev,stamp)
   while(remaining>1e-9){
    const dt=Math.min(.01,remaining),[dx,dz]=distanceStep(c,heading,m.rear,dt)
    x+=dx;z+=dz;remaining-=dt
   }
  }
  test(Math.hypot(x,z),speed/3.6*60)
 }
}
console.log('60 s at 30 / 60 km/h → 500 / 1000 m at 12, 30, 60, 120, 144 Hz and with frame drops')
test(shenzhen(0),480);assert.equal(asClock(shenzhen(16*3600000)), '00:00')
assert.deepEqual([0,365,720,1080,1423].map(daylight),[2,1,0,1,2])
for(const width of [360,1366,2048]){
 test(steering(0,width,132),0);test(steering(3,width,100),0)
 test(steering(-width,width,100),-1);test(steering(80,width,100),-steering(-80,width,100))
}
let snapshot
global.localStorage={getItem(){return snapshot},setItem(k,v){snapshot=v}}
const car={x:5,z:-2312.12,h:-.305,elev:12.379,model:4,v:1.1,seatLift:-.03,travel:3.7}
const walk={x:8.167,z:-2158.58,h:.7,a:.13}
const frame={driving:true,viewpoint:1,orbit:-.794,tilt:.098,zoom:1,minute:717}
assert(!readPosition())
assert(savePosition(car,walk,frame,null))
const s=readPosition()
for(const k of ['x','z','h','elev','model','seatLift','travel'])test(car[k],s.car[k])
assert(!('v' in s.car));assert.equal(s.minute,717)
for(let shop of [0,1]){
 savePosition(car,{...walk,shop},{...frame,driving:false},null)
 assert.deepEqual(readPosition().walk,{...walk,shop})
}
car.model=0;car.bus={route:{no:'M198',rev:1},spec:{code:'K8'},at:342.13,index:3,front:.93,frontCmd:true}
savePosition(car,walk,frame,null)
assert.deepEqual(readPosition().bus,{no:'M198',rev:1,code:'K8',at:342.13,index:3,front:.93,frontCmd:true})
snapshot='broken';assert(!readPosition())
console.log('Clock, mouse steering, stopped resume, bus doors, both shops, invalid save OK')
setCollector(batch=>{
 const lo=[Infinity,Infinity,Infinity],hi=lo.map(()=>-Infinity)
 for(const a of batch.values())for(let i=0;i<a.length;i+=8){
  for(let j=0;j<3;j++){
   let v=a[i+j];assert(Number.isFinite(v))
   lo[j]=Math.min(lo[j],v);hi[j]=Math.max(hi[j],v)
  }
 }
 batch.clear();return {lo,hi}
})
initPaint();makeFleet()
for(const m of fleet){
 const parts=vehicleParts(m.id),{lo,hi}=parts[0].mesh
 // Include the hinged passenger door of the e6 in the closed body envelope.
 const door=parts.find(p=>p.name.startsWith('右后门'))
 if(door)for(let i=0;i<3;i++){
  const shift=[door.x,0,door.z][i]
  hi[i]=Math.max(hi[i],door.mesh.hi[i]+shift)
  lo[i]=Math.min(lo[i],door.mesh.lo[i]+shift)
 }
 const dims=[hi[2]-lo[2],hi[0]-lo[0],hi[1],parts[2].z-parts[1].z].map(m=>Math.round(1000*m))
 console.log(m.short,dims,'mm body and axle centres')
 test(parts[2].z-parts[1].z,m.dim[3]/1000)
 for(let i=0;i<3;i++)test(dims[i],m.dim[i],2)
}
