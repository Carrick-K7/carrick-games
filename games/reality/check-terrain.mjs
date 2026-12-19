import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
global.document={createElement:()=>createCanvas(1,1),getElementById(){}}
let {roads,pois,land,bounds,coverage}=await import('./dist/geodata.js'),{nearRoad,project,makeCity,hits,road,inside,material,wet,street}=await import('./dist/city.js')
const {initPaint}=await import('./dist/paint.js'),{setCollector}=await import('./dist/render.js')
const {rim,terminals}=await import('./dist/edge.js'), {hills,deckAt}=await import('./dist/levels.js')
setCollector(x=>x);initPaint();makeCity()
const {cos:C,sin:S}=Math
const {fleet}=await import('./dist/motors.js')
const {driveStep,clearance}=await import('./dist/dynamics.js')
const turf=[110.603,466.824,.1275366],edge=[2105.154,-3089.2024,1.549725]
for(let m of fleet){
 for(let test of [turf,edge]){
  let [x,z,h]=test,c={x,z,h,v:0,steer:0,model:m.id},peak=0,mean=0,travel=0,inputs=new Set()
  for(let i=0;i<880;i++){
   driveStep(c,m,.01,i*.01,{f:1,steer:0,hand:false})
   assert(inside(c.x,c.z,1.1)&&Number.isFinite(c.roll+c.pitch+c.lift+c.v))
   peak=Math.max(peak,Math.abs(c.roll));mean+=c.buzz/880
   inputs.add(c.patch)
  }
  console.log(m.short,test===turf?'turf':'edge',c.x.toFixed(1),c.z.toFixed(1),Math.round(c.travel),c.v.toFixed(2),c.edge.toFixed(1),peak.toFixed(3),mean.toFixed(4),[...inputs])
  if(test===turf){assert(inputs.has(2)&&inputs.has(0)&&mean>.001&&c.travel>38)}
  else{assert(c.edge<6&&c.edge>=m.L&&Math.abs(c.v)<.5)}
  let old=c.edge
  // Reverse is torque-limited independently of the forward launch. Allow four seconds to clear the boundary.
  for(let i=0;i<400;i++)driveStep(c,m,.01,i*.01,{f:-1,steer:0,hand:false})
  if(test===edge)assert(c.edge>old+6)
 }
}
let t=0,old=0,now=0,water=0,wetBlocked=0
const m=fleet[0]
for(let z=bounds[1]+4;z<bounds[3];z+=12)for(let x=bounds[0]+3;x<bounds[2];x+=12){
 if(!inside(x,z,0))continue
 const h=nearRoad(x,z)?.a||0,s=S(h),k=C(h),end=m.L-m.W
 t++
 if([-end,0,end].every(d=>road(x+d*s,z-d*k,m.W*.94)&&!hits(x+d*s,z-d*k,m.W)))old++
 let ok=clearance(x,z,h,m)
 if(ok)now++
 if(wet(x,z)&&!road(x,z,0)){water++;if(!ok)wetBlocked++}
}
console.log({t,old,now,water,wetBlocked,ratio:now/old,area:now*144/1e6})
assert(old*2<now&&water===wetBlocked)

