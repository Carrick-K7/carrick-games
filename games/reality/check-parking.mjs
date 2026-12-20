import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createCanvas} from '@napi-rs/canvas'
import {lots,pose,slot,assess,observe} from './dist/parking.js'

import {indexData,inBlock,dry} from './dist/sg-net.js'
import {savePosition,readPosition} from './dist/journey.js'
global.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {drive}=await import('./dist/sg-service.js')
const {masks}=await import('./dist/sg-world.js')
const {makeCity}=await import('./dist/city.js')
const {fleet}=await import('./dist/motors.js')
const {driveStep,clearance,resetChassis}=await import('./dist/dynamics.js')
const {initPaint}=await import('./dist/paint.js')
const {setCollector}=await import('./dist/render.js')
const load=k=>JSON.parse(gunzipSync(readFileSync('dist/sg/'+k+'.bin')))
indexData(...['roads','blocks','land','transit','places'].map(load),masks,load('streets'),load('volumes'))
setCollector(b=>b.clear());initPaint();makeCity()
let state
global.localStorage={getItem:()=>state,setItem:(k,v)=>state=v}
const fail=[]
let count=0,slots=0
for(const city of ['sg','sz'])for(const lot of lots[city])for(const i of [1,2,3]){
 const sg=city==='sg',code=slot(lot,i)
 slots++
 for(const m of sg?[{W:.88,L:2.27}]:fleet){
  for(const nose of [false,true]){
  const id=code+' / '+(m.title||'Prius')+(nose?' forward':' reverse')
  const car={...pose(lot,i,true,nose),model:m.id,elev:sg?.073:0,hired:false,v:0,steer:0,travel:0,door:0,parkingAim:code}
  if(!sg)resetChassis(car)
  const q={...car,...pose(lot,i,false,nose)}
  assert(assess(city,q,m).fits,id)
  assert(assess(city,{...q,h:q.h+Math.PI},m).fits)
  assert(!assess(city,{...q,h:q.h+.38},m).fits)
  assert(!assess(city,{...q,x:q.x+lot.c,z:q.z+lot.s},m).fits)
  assert(!observe(city,{...q,v:.3},m,1,true))
  for(const dir of [-1,1]){
   const longitudinal=dir*(3.2-m.L+.02),side=dir*(3.25/2-m.W+.03)
   assert(!observe(city,{...q,x:q.x+side*lot.c,z:q.z+side*lot.s},m,1,true),id)
   assert(!observe(city,{...q,x:q.x-longitudinal*lot.s,z:q.z+longitudinal*lot.c},m,1,true),id)
   assert(!observe(city,{...q,pitch:.12*dir},m,1,true),id)
   assert(!observe(city,{...q,roll:.12*dir},m,1,true),id)
   assert(!observe(city,{...q,elev:3*dir},m,1,true),id)
   assert(observe(city,{...q,h:q.h+.067*dir},m,1,true),id)
   assert(!observe(city,{...q,x:q.x+lot.c*dir*1.625,z:q.z+lot.s*dir*1.625},m,1,true),id)
  }
  for(let j=0;j<=26;j++){
   const x=q.x-lot.s*.5*j,z=q.z+lot.c*.5*j
   if(!(sg?dry(x,z)&&!inBlock(x,z):clearance(x,z,q.h,m))){fail.push(id+' blocked at '+j*.5);break}
  }
  const dt=.01
  for(let step=0;step<1200&&!car.parked;step++){
   const gap=assess(city,car,m)?.dz??Infinity
   const brake=gap<=.18
   if(sg)drive(car,dt,brake?0:nose?.44:-.44,0,brake)
   else driveStep(car,m,dt,step*dt,{f:brake?0:nose?.4:-.4,steer:0,hand:brake})
   car.v=Math.min(1.7,Math.max(-1.7,car.v))
   observe(city,car,m,dt,brake)
  }
  if(car.parked!==code){fail.push(id+' missed '+JSON.stringify(assess(city,car,m)));continue}
  assert.equal(car.v,0)
  if(!sg){
   savePosition(car,{x:0,z:0,h:0},{driving:true,viewpoint:2,orbit:0,tilt:0,zoom:1})
   assert.equal(readPosition().car.parked,code)
  }
  car.parked=null;car.released=true
  for(let j=0;j<120;j++)observe(city,car,m,dt,true)
  assert(!car.parked)
  count++
  }
 }
}
console.log(slots,'bays,',count,'front-in / reverse and park tests,',fail.length,'errors')
if(fail.length){for(const line of fail)console.error(line);process.exitCode=1}
