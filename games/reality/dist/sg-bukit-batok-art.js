// Narrow islands at Bukit Batok have no queue rail or bench between
// buses. The overhead signs hang beyond the front bumper instead.
import {plane,local,box,pole,PI} from './geo.js'
import {mats} from './paint.js'
import {LIT} from './render.js'
const line=0xffcb43,white=0xe5e7dd,steel=0x5b747e,green=0x176555
export function batokFinger(s,signs,sign,trail){
 local(s.x,0,s.z,s.h,()=>{
  const edge=s.outerEdge,centre=-s.depth
  box(centre,.067,-3.72,edge-s.curb,.134,9.15,0xb7bdba)
  plane(centre,.139,-3.72,edge-s.curb,9.15,white,mats.pave,1,6)
  for(const x of [-s.curb-.09,-edge+.09]){
   plane(x,.147,-3.72,.1,9.15,line)
   for(let z=-6.82;z<.4;z+=.44)plane(x,.148,z,.13,.27,0xc9911a)
  }
  plane(0,.064,-6.25,3.14,.18,line)
  for(const d of [-1,1]){
   plane(1.48*d,.062,2.66,.102,7.75,white)
   box(1.63*d,2.62,-7.14,.144,5.24,.15,steel)
   box(1.63*d,.65,-7.14,.156,1.3,.157,green)
  }
  box(0,4.1,-7.14,4.56,.22,.51,green)
  plane(0,3.97,-7.11,2.63,.26,white,LIT)
  sign(0,3.15,-7.11,3.02,.95,signs.get(s.key))
 })
 for(const a of s.apron)trail(a,false)
}
export function batokHall(t,signs,sign){
 const {x,z,h}=t.face
 local(x,0,z,h,()=>{
  plane(25.4,.052,-6.7,31.48,103.2,0xd1d1cd,mats.road,5,16)
  plane(-25.1,.052,18.7,46.3,122.3,0xd1d1cd,mats.road,7,18)
  plane(-18.7,.055,-49.9,66.1,15.9,0xd1d1cd,mats.road,10,3)
  for(const u of [-75.6,36.65,50.52]){
   plane(-66,.053,-u,37.7,9.78,0xd1d1cd,mats.road,6,2)
  }
 })

 const tex=k=>signs.get(t.id+k)
 const e=t.entry
 // OSM 188855810 joins the west entrance at NS2. Keep the line of
 // sight down the covered path open all the way to the transfer board.
 local(e.x,0,e.z,e.h,()=>{
  plane(0,.103,-31.6,6.2,63.7,0xe6e2db,mats.pave,3,38)
  box(0,4.14,-26.25,6.13,.23,52.7,0xd4e2e2,true)
  for(const d of [-1,1]){
   box(3.02*d,4.02,-26.25,.19,.27,52.72,green)
   plane(2.74*d,.119,-31.6,.11,63.7,green)
  }
  for(let i=0;i<=52;i+=6.5){
   for(const d of [-1,1]){
    box(2.58*d,1.98,-i,.22,3.96,.24,white)
    box(2.58*d,.64,-i,.25,1.28,.258,0x35745f)
    box(2.58*d,1.12,-i,.27,.14,.269,line)
   }
   box(0,3.91,-i,6.05,.23,.31,steel)
   plane(0,3.783,-i,3.37,.19,white,LIT)
  }
  for(const i of [16.17,48.66]){
   sign(0,2.93,-i,4.43,1.01,tex('directions'),tex('exit'))
   for(const d of [-1.8,1.8])pole(d,3.73,-i,.032,.63,steel,6)
  }
 })
 // The low roof west of the parking garage and its projecting canopy
 // above the end-on bays are traced against OSM roof way 1501676587.
 local(x,0,z,h,()=>{
  plane(5.91,.091,16.78,14.83,121.4,0xe7e4da,mats.pave,9,72)
  box(2.23,5.63,57.64,22.8,.32,39.42,0xd5e0dd,true)
  box(11.85,5.63,6.68,3.9,.32,102.95,0xd5e0dd,true)
  box(-8.94,5.5,57.64,.4,.28,39.44,green)
  box(13.52,5.44,16.9,.42,.35,120.62,green)
  for(const u of [-74,-66,-47,-31,-24,-17,-7,5,12,29,35]){
   const y=u< -38?5.38:5.74
   box(5.18,y,-u,15.74,.24,.43,steel)
   box(5.18,y*.5,-u,.31,y,.35,0xc1cfcf)
   box(5.18,.63,-u,.37,1.26,.37,green)
   box(5.18,1.09,-u,.387,.16,.39,line)
   plane(1.7,y-.13,-u,3.97,.19,white,LIT)
   plane(8.3,y-.13,-u,4.44,.19,white,LIT)
  }
  for(const u of [-54,-27,25,33.5])for(const v of [-6.22,-1.44]){
   for(const d of [-1,1])box(-v,.31,-u+d*1.35,.31,.5,.14,steel)
   for(let i=-2;i<=2;i++)box(-v+i*.115,.59,-u,.1,.086,3.48,0x5a7d77)
   box(-v-.24,.895,-u,.09,.33,3.48,0x42645e)
  }
  for(const [u,front,back] of [[-43,'transfer','exit'],[-19,'west','west'],[8,'east','east']]){
   const height=u< -38?5.39:6.13
   for(const d of [1.13,5.37])pole(d,(height+3.97)*.5,-u,.036,height-3.97,steel,6)
   sign(3.25,3.4,-u,4.89,1.15,tex(front),tex(back))
  }
  // Parking opposite the north concourse, with a separate circulation
  // lane along its outer edge. No bay here is a passenger stop.
  for(const u of [-36,-20,-4,12,28]){
   box(-22.66,3.08,-u,.56,6.16,.57,0xb5bbbb)
   box(-22.66,.74,-u,.62,1.48,.62,green)
   box(-22.66,1.25,-u,.64,.15,.64,line)
   box(-22.66,5.94,-u,.75,.41,15.51,steel)
   plane(-22.66,5.71,-u,.23,3.62,white,LIT)
  }
  for(let j=0;j<=22;j++){
   const u=-67.5+4.23*j
   plane(-31.83,.064,-u,.1,13.51,white,0,1,1,1.18)
  }
  for(let j=0;j<9;j++){
   plane(30.76,.065,38-6*j,.104,3.11,white)
  }
  for(let v=-11;v<84;v+=4.6)plane(-v,.064,-51,.1,2.48,white,0,1,1,PI/2)
  for(const d of [-1,1]){
   box(-37.2,3.17,-(36.6+4.33*d),.3,6.34,.31,steel)
   box(-37.2,3.17,-(50.8+5.3*d),.3,6.34,.31,steel)
  }
 })
 for(const [u,k,w] of [[36.6,'northDrive',8.92],[50.8,'ramp',10.88]]){
  const [a,b]=t.face.at(u,37.2)
  local(a,0,b,h-PI/2,()=>{
   box(0,6.46,0,w,.43,.38,green)
   sign(0,6.46,-.25,4.83,1.03,tex(k))
  })
 }
 const [a,b]=t.face.at(1,-2.97)
 local(a,0,b,h-PI/2,()=>{
  for(const d of [-2,2])pole(d,4.99,0,.036,2.21,steel,6)
  sign(0,3.33,0,4.83,1.03,tex('north'),tex('south'))
 })
 for(const s of t.reserve)local(s.x,0,s.z,s.h,()=>{
  const wheelchair=s.label==='A1'||s.label==='A2'
  const color=wheelchair?0x176aa2:steel
  for(const d of [-1,1])plane(1.48*d,.062,0,.102,12.55,white)
  plane(0,.063,-6.21,3.13,.15,line)
  box(0,3.89,-7.11,4.56,.24,.43,color)
  for(const d of [-1.61,1.61])box(d,2.66,-7.11,.145,5.32,.145,steel)
  sign(0,3.15,-7.11,3.02,.95,tex(wheelchair?'accessible':'standby'))
  if(wheelchair){
   plane(-2.31,.107,-3.37,1.39,8.63,0x27759e)
   for(let j=0;j<9;j++)plane(-2.31,.113,-6.85+j*.83,1.22,.08,white,0,1,1,.29)
  }
 })
}
