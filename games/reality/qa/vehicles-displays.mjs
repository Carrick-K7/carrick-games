// Check independent display and lamp changes from actual rendered frames.
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import './vehicles-scene.mjs'
import {fleetSpecs} from '../dist/sg-coaches.js'
import {setDoors,stepDoors} from '../dist/sg-doors.js'
import {prepareSGFleet,drawSGVehicle,sgEye} from '../dist/sg-fleet.js'
import {resize,init,upload,startFrame,staticWorld,finish,sky,view} from '../dist/render.js'

const w=512,h=288
await init()
resize(w,h);sky.width=w;sky.height=h
prepareSGFleet()
upload(new Uint8Array(4096*4096))
const g=view.getContext('2d'),report=[]
for(const [model,p] of Object.entries(fleetSpecs)){
 const c={x:0,z:0,h:0,elev:0,model,spec:'bus',route:'179',dest:'Boon Lay Int',clock:'12:35',
  gear:1,door:0,steer:0,v:0,travel:0,brake:true,studio:true}
 const frames=[
  [0,2.066,-10.833,Math.PI,0,2,.735],
  [-6.043,2.066,p.doors[0]+1.83,Math.PI/2,0,2,.735],
  [0,2.211,11.527,0,0,2,.892],
  sgEye(c,0,.131,.58,0,w/h)
 ]
 const render=(index,patch)=>{
  const car={...c,...patch}
  startFrame(frames[index]);staticWorld(frames[index],()=>{})
  drawSGVehicle(car,index===3);finish()
  return g.getImageData(0,0,w,h).data
 }
 function changed(a,b){
  let n=0
  for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>36)n++
  return n
 }
 const normal=frames.map((_,i)=>render(i))
 const compare=(index,patch)=>changed(normal[index],render(index,patch))
 const fields=[0,1,2].map(i=>[compare(i,{route:'96'}),compare(i,{dest:'Clementi Int'})])
 for(const [i,[number,destination]] of fields.entries()){
  assert(number>14,model+' route '+i)
  assert(i===2?destination===0:destination>30,model+' destination '+i)
 }
 const lamps=[]
 for(const i of [0,2]){
  const left=render(i,{blink:-1,flash:true}),right=render(i,{blink:1,flash:true})
  const sides=[changed(normal[i],left),changed(normal[i],right)]
  assert(sides.every(n=>n>17)&&changed(left,right)===sides[0]+sides[1],model+' turn signal '+i)
  assert.equal(compare(i,{blink:1,flash:false}),0)
  lamps.push(sides)
 }
 const open=[],opened=[]
 for(let i=0;i<p.doors.length;i++){
  setDoors(c,i);stepDoors(c,.75)
  const image=render(3),pixels=changed(normal[3],image)
  assert(pixels>24,model+' panel '+i)
  for(const other of opened)assert(changed(image,other)>24,model+' indistinguishable door '+i)
  opened.push(image)
  open.push(pixels)
  setDoors(c,i);stepDoors(c,.75)
  assert.equal(compare(3,{}),0,model+' did not clear door '+i)
 }
 let energy
 if(p.electric){
  const pull=render(3,{v:7,throttle:.65,brake:false}),lift=render(3,{v:7,throttle:0,brake:false})
  energy=changed(pull,lift)
  assert(energy>18,model+' recovery')
 }
 const row={model,fields,lamps,open,energy}
 console.log(row)
 report.push(row)
}
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(report,null,1)+'\n')
