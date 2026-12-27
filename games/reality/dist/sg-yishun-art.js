import {local,plane,face,box,pole,PI} from './geo.js'
import {mats} from './paint.js'
import {LIT} from './render.js'

const teal=0x157268,steel=0x465756,pale=0xe5ebe4,line=0xf5c848,yard=0xc1c3be
export function yishunHall(t,signs,sign){
 const {x,z,h,at}=t.face
 const hang=(u,v,a,k,b=k,y=3.16,w=4.4)=>{
  const [X,Z]=at(u,v)
  local(X,0,Z,h+a,()=>{
   for(const r of [-.41,.41])pole(w*r,3.08+y/2,0,.04,6.16-y,steel,6)
   sign(0,y,0,w,.25*w,signs.get(t.id+k),signs.get(t.id+b))
  })
 }
 hang(84.36,71.7,1.05,'entry','mall',2.94,4.21)
 hang(90.35,35.6,1.31,'entry','alight')
 hang(95.1,53.1,0,'mall','entry')
 hang(93.2,16.4,1.57,'b12','mall')
 for(const [u,k] of [[71,'b12'],[45,'b34'],[-4,'b56'],[-50,'b78']])hang(u,-2.44,PI,k,'mall')
 hang(60.95,75.1,1.34,'north','north',5.36,4)
 hang(-90.12,46.71,-1.96,'south','south',4.98,4.1)
 local(x,0,z,h,()=>{
  // Covered apron. Keep the two access lanes as separate extensions
  // rather than paving over the public sidewalk on Yishun Avenue 2.
  plane(-12,.046,4,22.4,177,yard,mats.road,4,33)
  face([-75,.045,-70],[-21,.045,-83],[-21,.045,90],[-49,.045,95],yard,mats.road,1,8,31)
  face([-101,.044,-62],[-69,.044,-71],[-69,.044,-51],[-101,.044,-50],yard,mats.road,1,6,3)
  face([-68,.043,81],[-43,.043,76],[-43,.043,91],[-68,.043,98],yard,mats.road,1,5,3)
  // Through lane, boarding edge and the public concourse to the mall.
  plane(2,.093,-.1,9,168,0xe4e0d5,mats.pave,6,100)
  plane(5.92,.097,-.1,.18,168,teal)
  face([4.5,.092,-96],[4.5,.092,-82],[-19,.092,-82],[-19,.092,-97],pale,mats.pave,1,8,14)
  face([-12,.094,-97],[-12,.094,-87],[-82,.094,-70],[-82,.094,-80],pale,mats.pave,1,6,43)
  plane(-54,.096,-96,8.6,29,pale,mats.pave,5,18,-.21)
  plane(-63,.091,-106.4,22,8.6,pale,mats.pave,13,5,-.23)
  for(let u=-75;u<81;u+=12){
   box(2.18,5.91,-u,9.56,.43,.45,steel)
   box(6.31,3,-u,.54,6,.54,0xb1c3bc)
   box(6.31,1.01,-u,.58,1.9,.6,teal)
   box(6.31,1.61,-u,.62,.12,.62,line)
   plane(2.23,5.67,-u,4,.25,pale,LIT)
  }
  for(let u=-28;u<51;u+=4.2){
   plane(-28.3,.073,-u,13.8,.12,pale,0,1,1,-.34)
  }
  for(let v=43;v<70;v+=3.8){
   const u=-83.92-(v-43)*.224
   plane(-v,.079,-u,1.95,.14,pale,0,1,1,-.22)
  }
  for(let u=-77;u<58;u+=6)plane(-19.72,.073,-u,.13,3.2,pale)
  for(const [u,v,angle] of [[43,15.7,PI],[-10,15.7,PI],[-87.26,53,-1.799],[-84.58,56,1.35],[65.2,91,1.34],[-62,15.7,PI],[21,43.68,-.18],[-43,31.94,-.18]]){
   const [X,Z]=at(u,v)
   local(X,0,Z,h+angle,()=>{
    plane(0,.076,.27,.22,3.63,pale)
    for(const d of [-1,1])plane(.48*d,.077,-.98,.23,1.92,pale,0,1,1,d*.5)
   })
  }
 })
}
