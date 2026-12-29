// Six levels above the two original street elevations at 59 Nanyang Dr.
// Glass uses one continuous field across the change of angle. Profiles,
// spandrels and the shadows in the rooms use the same metre-scale detail
// as the joinery. No texture or room lighting is shared with other blocks.
import {db} from './sg-net.js'
import {lightMap,shade} from './sg-interior.js'
import {reflection} from './sg-ntu-glass.js'
import {hairline} from './sg-brushed.js'

const {min,max,abs,floor,sin,cos,exp,PI}=Math
export const envelope={}
const level=(s,k)=>((s.charCodeAt(k>>1)>>(4*(k&1)))&15)/15
function* screen(g,night,w,h){
 const field=atob(reflection)
 // Resolve the low-frequency reflection without 4 x 2 pixel stair steps.
 const sample=(i,j)=>level(field,min(127,i)+128*min(127,j))
 const line=(i,t,j)=>sample(i,j)*(1-t)+sample(i+1,j)*t
 const img=g.createImageData(w,h),p=img.data
 for(let j=0;j<h;j++){
  if(j&&!(j%8))yield
  const y=j*128/h,b=floor(y),v=y-b
  for(let i=0;i<w;i++){
   const x=i*128/w,a=floor(x),t=x-a,k=(j*w+i)*4
   const r=line(a,t,b)*(1-v)+line(a,t,b+1)*v
   const q=i*29/w,room=floor(q)
   const gradient=.5+.5*cos(2*PI*q)
   const n=sin(room*71.71)*6+gradient*10
   const l=27+140*r+n
   p[k]=night?13+19*r:l*.74
   p[k+1]=night?32+33*r:l*.91+29
   p[k+2]=night?47+48*r:l+39
   p[k+3]=night?55+57*r+n*.42:109+72*r+n
  }
 }
 g.putImageData(img,0,0)
}

function* make(){
 const brush=atob(hairline)
 const grain=(x,y)=>level(brush,(x&255)+((y&127)<<8))-.5
 envelope.skirt=yield* lightMap(256,64,function*(g,night,w,h){
  yield* shade(g,w,h,(u,v,i,j)=>{
   const glint=cos(5.2*v-.88+.15*sin(11*u))
   const l=52+grain(i,j)*7-26*exp(-18*v)+14*glint
    -19*exp(-min(u,1-u)*54)
   return [l*.62,l+11,l+(night?31:23)]
  })
 },0)
 envelope.trim=yield* lightMap(256,64,function*(g,night,w,h){
  yield* shade(g,w,h,(u,v,i,j)=>{
   const l=172+grain(i,j+52)*28+41*exp(-90*(v-.22)**2)
    +18*exp(-260*(v-.81)**2)-27*exp(-23*min(u,1-u))-17*v
   return [l-19,l-3,l+(night?18:9)]
  })
 },0)
 envelope.blind=yield* lightMap(128,256,function*(g,night,w,h){
  yield* shade(g,w,h,(u,v,i,j)=>{
   const l=(night?144:182)+6*cos(u*36)+3*cos(u*93)+grain(i,j)*13
    -33*exp(-14*v)-46*exp(-min(u,1-u)*29)-(j%4===0?6:0)
   return [l-4,l+4,l+(night?6:8)]
  })
 })
 envelope.reveal=yield* lightMap(256,128,function*(g,night,w,h){
  yield* shade(g,w,h,(u,v,i,j)=>{
   const frame=abs(v-.46)<.009||abs(u-.5)<.004
   const l=(night?104:92)+54*v+grain(i,j)*5-32*exp(-24*min(u,1-u))-
    36*exp(-17*(1-v))-(frame?17:0)
   return [l+6,l+10,l+7]
  })
 })
 envelope.wall=yield* lightMap(256,256,function*(g,night,w,h){
  yield* shade(g,w,h,(u,v,i,j)=>{
   const seam=u<.005||u>.995||abs(u-.5)<.005
   const k=exp(-2.76*v)*(1+cos((u-.5)*4.8))
   const l=(night?90:86)+(night?59:46)*k+grain(i,j)*7-
    44*exp(-min(v,1-v)*25)-32*exp(-min(u,1-u)*18)-(seam?14:0)
   if(v>.687&&v<.727)return [l*.49,l*.66,l*.66]
   if(v>.727){
    const gap=(i+7)%50<2
    const base=gap?l*.35:l*.75
    return [base,base+4,base+3]
   }
   return [l+7,l+9,l+6]
  })
 })
 envelope.glass=yield* lightMap(512,256,screen,4|8)
}
let pending
export function prepareCurtain(slices=Infinity){
 if(envelope.glass)return
 pending??=make()
 while(slices-- >0)if(pending.next().done){pending=null;return}
}
export function approachCurtain(x,z){
 if(envelope.glass)return
 const b=db.blocks[40429]
 if(b&&abs(b[5]-x)<1420&&abs(b[6]-z)<1420)prepareCurtain(2)
}
