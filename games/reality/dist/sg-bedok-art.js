// Bedok Mall's covered EW5 link, glass concourse and central bus park.
// Bay dimensions and structural details are estimates on the mall grid.
import {plane,local,box,pole,PI} from './geo.js'
import {mats} from './paint.js'
import {LIT} from './render.js'
const steel=0x4f6269,green=0x126964,ivory=0xe5ece8,yellow=0xffcb43
export function bedokHall(t,signs,sign){
 const {x,z,h,at}=t.face
 const tex=k=>signs.get(t.id+k)
 const e=t.entry
 local(e.x,0,e.z,e.h,()=>{
  plane(0,.085,-10.4,7.34,24,0xdde3d8,mats.pave,4,16)
  box(0,4.09,-10.4,6.61,.24,23.4,0xa8b8b7,true)
  for(const d of [-1,1]){
   box(3.27*d,3.96,-10.4,.21,.35,23.42,green)
   plane(3.22*d,.132,-10,.11,21.3,green)
  }
  for(const s of [1,7,13,19]){
   for(const d of [-1,1]){
    box(d*2.98,2.01,-s,.23,4.06,.25,ivory)
    box(d*2.98,.58,-s,.26,1.16,.28,green)
   }
   box(0,3.86,-s,6.54,.23,.19,steel)
   plane(0,3.72,-s,3.16,.16,ivory,LIT)
  }
  for(const d of [-1.94,1.94])pole(d,3.51,-13,.027,.63,steel,6)
  sign(0,2.86,-13,4.73,1.09,tex('hall'),tex('exit'))
 })
 // A continuous walking floor follows the perimeter of the bus park.
 local(x,0,z,h,()=>{
  plane(74.6,.087,1.2,9.8,145.4,0xe0ddce,mats.pave,6,91)
  plane(19.5,.089,81.8,94,9.1,0xe2e3da,mats.pave,58,6)
  plane(15,.085,-87.1,106,7.6,0xe2e3da,mats.pave,66,5)
  for(const u of [-65,-47,-29,-11,7,25,43,61]){
   box(75.3,5.58,-u,11.3,.46,.52,steel)
   plane(76.4,5.33,-u,5.4,.19,ivory,LIT)
  }
  for(let j=0;j<22;j++){
   const v=-66+4.35*j
   box(-v,2.98,87.56,4.32,5.85,.124,0x7596a0)
   box(-v,1.82,87.41,4.32,.11,.13,ivory)
   box(-v,.25,87.45,4.34,.5,.21,green)
   box(-v+2.17,3.12,87.4,.16,6.08,.29,steel)
   if(j%3===0){
    box(-v,5.75,82.3,.38,.43,11.3,steel)
    plane(-v,5.52,82.3,.17,3.85,ivory,LIT)
   }
  }
  plane(5,.046,-1.7,83,118.2,0xd0d2cf,mats.road,14,21)
  for(const u of [-52,-34,-16,2,20,38,56])for(const v of [-45,-5,14,32]){
   box(-v,3.08,-u,.56,6.16,.6,0xbac8c9)
   box(-v,.69,-u,.62,1.38,.68,green)
   box(-v,1.18,-u,.639,.14,.69,yellow)
   box(-v,5.93,-u,.86,.45,17.98,steel)
   plane(-v,5.69,-u,.22,4.2,ivory,LIT)
  }
  // Two long parking positions and two rows of 28 angled 12 m lots.
  for(const u of [-28,25]){
   for(const d of [-1,1]){
    plane(.8+d*1.93,.054,-u,.096,19.8,ivory)
    plane(.8,.054,-u+9.87*d,3.96,.095,ivory)
   }
  }
  for(const v of [-34,23])for(let j=-14;j<=14;j++){
   plane(-v,.057,-4*j,.097,13.64,ivory,0,1,1,1.13)
  }
 })
 // Fixed panels frame the two open doorways. They stay short of
 // the tactile path, and leave a separate gap for the rear door.
 for(const s of t.stands)local(s.x,0,s.z,s.h,()=>{
  for(const [a,b] of [[-6.82,-6.08],[-3.12,-1.85],[1.35,3.36],[5.72,6.26]]){
   const z=(a+b)/2
   box(-4.07,2.31,z,.064,4.35,b-a,0x42636f)
   for(const k of [a,b])box(-4.07,2.31,k,.124,4.48,.119,steel)
   for(const y of [.46,1.35])box(-4.07,y,z,.084,.107,b-a,ivory)
  }
  box(-4.07,4.67,-.28,.23,.31,13.41,s.zone)
  for(const z of [-5,-.02,4.51]){
   box(-4.07,4.56,z,.35,.13,1.83,0x83d898)
   box(-4.07,4.83,z,.13,.44,.12,steel)
  }
 })
 // The two work zones have no boarding doors or service selector.
 for(const [u,v,key]of [[81.63,-38.25,'works'],[-76.9,-6,'closed']]){
  const [p,q]=at(u,v)
  local(p,0,q,h,()=>{
   for(let j=-5;j<=5;j++){
    box(.76*j,.72,0,.753,1.32,.32,j%2?ivory:0xdf572a)
    box(.76*j,.96,0,.759,.13,.352,j%2?0xdf572a:ivory)
   }
   for(const d of [-1.64,1.64])box(d,1.47,0,.084,2.93,.08,steel)
   sign(0,2.35,0,3.74,.94,tex(key))
  })
 }
 const [a,b]=at(-54,-75.1)
 local(a,0,b,h,()=>{
  for(const d of [-1.78,1.78])pole(d,4.87,0,.034,2.42,steel,6)
  sign(0,3.34,0,4.52,1.06,tex('way'))
 })
 // The driver's front bumper stops behind this line at the west exit.
 local(12077.42,0,2741.91,h-PI/2,()=>plane(0,.073,0,4.24,.26,ivory))
}
