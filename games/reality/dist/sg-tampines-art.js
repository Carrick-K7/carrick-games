import {local,plane,face,box,pole,PI} from './geo.js'
import {mats} from './paint.js'
import {LIT} from './render.js'

const teal=0x17726f,amber=0xf6ca50,pale=0xe6eadd,steel=0x48575a
const yard=0xd0cfc7
function boards(t,signs,sign){
 const f=t.face
 return (u,v,a,w,k,b=k,y=3.22,ceiling=6.16)=>{
  const [x,z]=f.at(u,v)
  local(x,0,z,f.h+a,()=>{
   for(const d of [-.41,.41])pole(w*d,(ceiling+y)/2,0,.039,ceiling-y,steel,6)
   sign(0,y,0,w,w*.245,signs.get(t.id+k),signs.get(t.id+b))
  })
 }
}
// LTA Lane Markings A4. These two pairs flank the transfer across
// Central 1 and Tampines Concourse at the north-west corner.
function markings(){
 for(const [x,z,X,Z]of [
  [13661.8,-583.7,13672.4,-594.1],[13663.9,-581.6,13674.5,-592],
  [13660.7,-576.7,13672.6,-564.6],[13662.8,-578.9,13676,-565.4]
 ]){
  const l=Math.hypot(X-x,Z-z)
  local(x,0,z,Math.atan2(X-x,z-Z),()=>{
   for(let j=.1;j<l;j+=.5)plane(0,.088,-j,.2,.2,0xf5f3e8)
  })
 }
}
export function tampinesHall(t,signs,sign){
 const {x,z,h,at}=t.face,hung=boards(t,signs,sign)
 markings()
 hung(79.6,31,PI/2,3.92,'bus','exit',2.83,3.64)
 hung(67,3.25,PI,5.1,'main','exit')
 hung(42,-3.39,PI,4.6,'east')
 hung(3,-3.39,0,4.6,'east')
 hung(38,3.25,PI,4.6,'west')
 hung(-22,3.25,0,4.6,'west')
 hung(-65.8,17,-PI/2,4.6,'a','back')
 hung(-42.2,64,-PI/4,4.24,'g','a')
 hung(-15.7,97,-PI/2,3.87,'cross','back',2.83,3.64)
 const [X,Z]=at(59.2,211)
 local(X,0,Z,h-PI/2,()=>{
  // Below the existing 3.05 m link roof, over the walking line.
  sign(0,2.65,0,2.66,.67,signs.get(t.id+'link'),signs.get(t.id+'back'))
 })
 local(x,0,z,h,()=>{
  plane(21,.046,-3.8,20.5,134,yard,mats.road,5,26)
  plane(48,.046,-35.4,36.8,69.7,yard,mats.road,7,14)
  plane(-25.8,.046,-9.4,28.16,120.4,yard,mats.road,6,23)
  // The fan of end-on bays extends diagonally from the west apron.
  face([-34,.044,-44],[-34,.044,58.3],[-86,.044,6.3],[-86,.044,-44],yard,mats.road,1,18,11)
  face([-58,.043,-64],[-40,.043,-70],[-35,.043,-34],[-77,.043,-35],yard,mats.road,1,7,8)
  for(const u of [5,9,13,17,21,25,29,33,37,41,45,49]){
   plane(54,.075,-u,13.6,.12,0xf2eacd)
   plane(35,.075,-u,9.1,.12,0xf2eacd)
  }
  for(const v of [-3.39,3.25]){
   plane(-v,.094,-4.8,11,138.32,0xe3e2d5,mats.pave,7,84)
   plane(-v*2.65,.099,-4.8,.16,134,teal)
  }
  for(let u=-55;u<73;u+=12){
   box(-.65,5.96,-u,21.36,.36,.38,steel)
   box(0,3,-u,.42,6,.42,0xadbbb6)
   box(0,1.32,-u,.45,.17,.46,teal)
   for(const d of [-1,1]){
    plane(3.25*d,5.74,-u,3.42,.19,pale,LIT)
    box(d*8.86,5.7,-u,.12,.47,11.98,teal)
   }
  }
  // Recessed ticket and information islands leave both queues open.
  for(const u of [-38,-14,22,46]){
   box(0,1.39,-u,2.15,2.79,6.2,0x5c8887)
   box(0,.74,-u,2.36,1.14,6.41,pale)
   box(0,2.82,-u,2.52,.36,6.55,teal)
   box(0,2.61,-u,2.43,.09,6.43,amber)
  }
  plane(-23.41,.092,65.8,38.1,6.22,0xe3e2d5,mats.pave,20,4)
 })
}
export function concourseHall(t,signs,sign){
 const {x,z,h}=t.face,hung=boards(t,signs,sign)
 hung(57.91,374.5,-PI/2,2.74,'turn','other',2.66,3.05)
 hung(96,389.3,0,4.6,'north','other',3.24,6.48)
 hung(151,391.2,0,3.72,'spare','spare',3.2,6.48)
 local(x,0,z,h,()=>{
  plane(-433.8,.046,-173.9,17.3,15.8,yard,mats.road,3,3)
  plane(-387.61,.094,-118.5,14.56,76.6,0xe1dfce,mats.pave,9,46)
  plane(-377.2,.093,-70.56,4.8,26.4,0xe5e6da,mats.pave,3,12)
  box(-377.2,3.54,-71.14,4.22,.23,25.56,teal,true)
  for(const u of [62.7,68.9,79.28])for(const d of [-1,1]){
   box(-377.2+1.91*d,1.78,-u,.135,3.48,.15,steel)
  }
  for(let u=88;u<156;u+=11){
   box(-390,6.3,-u,11,.32,.35,steel)
   plane(-389.3,6.1,-u,3.43,.17,pale,LIT)
  }
 })
}
