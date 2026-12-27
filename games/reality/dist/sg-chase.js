import {inBlock,atDeck,lowRoof,tunnelAt} from './sg-net.js'
import {apronView,eastHall,westHall} from './sg-boon.js'
import {C,S,clamp} from './geo.js'
import {inJM16} from './sg-jm16.js'

// Sweep the viewer towards the car before it can enter the coach behind it.
// Use each bus's local axes so a passing bus in the next lane stays visible.
function clearArm(c,h,d,fleet){
 for(const next of fleet){
  if(Math.abs(c.elev-next.elev)>3)continue
  const dx=c.x-next.x,dz=c.z-next.z,u=C(next.h),v=S(next.h)
  let start=0,end=d
  function crop(x,slope,radius){
   if(Math.abs(slope)<1e-6){if(Math.abs(x)>radius)end=-1;return}
   const a=(-radius-x)/slope,b=(radius-x)/slope
   start=Math.max(start,Math.min(a,b));end=Math.min(end,Math.max(a,b))
  }
  crop(dx*u+dz*v,-S(h-next.h),1.55)
  crop(dz*u-dx*v,C(h-next.h),6.36)
  if(start<end&&start>0)d=start-.58
 }
 return d
}
// Sweep the whole view ray inside the road, including the point where
// the roof starts. A shorter arm can still be too high on a ramp.
// Keep the view along the road when there is no room to orbit sideways.
function boreView(c,section,pan,tilt,zoom,mode,fleet){
 const bus=c.spec==='bus',target=c.elev+(bus?1.97:1.13)
 const minimum=bus?7.05:3.1,orbit=bus?13.4:8.1
 const axis=C(pan)<0?Math.PI:0
 const diff=Math.atan2(S(pan-axis),C(pan-axis))
 for(const fraction of [1,.62,.3,0]){
  const h=c.h+axis+fraction*diff,u=-S(h),v=C(h)
  const arm=Math.max(minimum,clearArm(c,h,orbit*zoom,fleet))
  let base=section.y,limit=Infinity,d=0,eye
  const n=Math.ceil(arm/.42)
  for(let i=1;i<=n;i++){
   const t=i*arm/n,x=c.x+u*t,z=c.z+v*t
   const next=tunnelAt(x,z,base,-.63)
   if(!next&&base<-.09)break
   base=next?.y??0
   const roof=next?.ceiling??Infinity
   limit=Math.min(limit,(roof-.12-target)/t)
   const y=Math.min(base+(bus?4.63:3.41)*zoom,target+limit*t)
   if(y<base+1.46||inBlock(x,z,y)||atDeck(x,z,y,base))break
   d=t;eye=y
  }
  if(d>=minimum){
   const pitch=Math.atan2(eye-target,d)
   return [c.x+u*d,eye,c.z+v*d,h,clamp(pitch+tilt,-.8,1.49),mode,1.055,.58]
  }
 }
 // A tight bend can hide both ends of the vehicle. Use the driver's
 // view for the occluded frames without changing the saved camera mode.
 const eye=[c.x,c.elev+1.51,c.z,c.h,tilt,mode,1.055,.58]
 eye.cabin=true
 return eye
}
export function chase(c,pan,tilt,zoom,mode,overhead,fleet){
 const bus=c.spec==='bus',h=c.h+pan,u=-S(h),v=C(h)
 const section=c.elev<.074&&tunnelAt(c.x,c.z,c.elev-.073)
 if(section&&(section.y<0||Math.min(section.s[6],section.s[7])<0))return boreView(c,section,pan,tilt,zoom,mode,fleet)
 const covered=!bus&&inJM16(c.x,c.z,7)&&c.elev<.5
 const under=covered||c.elev<-.13||westHall(c)||eastHall(c)
 const dist=(bus?14.6:8.35)*zoom
 const target=bus?1.95:1.24
 function obstacle(d,y){
  const n=Math.ceil(d/.52)
  for(let i=1;i<=n;i++){
   const t=d*i/n
   const x=c.x+u*t,z=c.z+v*t,elev=c.elev+target+(y-target)*i/n
   if(inBlock(x,z,elev)||!under&&atDeck(x,z,elev,c.elev))return t-.65
  }
  return d
 }
 if(overhead&&!under){
  const d=26*zoom,y=38*zoom
  if(obstacle(d,y)===d)return [c.x+u*d,c.elev+y,c.z+v*d,h,clamp(.935+tilt,-.8,1.49),mode,1.055,.58]
 }
 const min=bus?8.35:3.75
 let d=Math.max(min,clearArm(c,h,dist,fleet))
 if(bus&&under){
  const inside=apronView(c,h,d,tilt,zoom,mode)
  if(inside)return inside
 }
 // Lower the camera first when driving under an occupied upper storey.
 let y=(bus?(under?4.91:5.85):3.55)*zoom
 if(under)y=Math.min(5.18,y)
 if(bus)y=Math.max(4.63,y)
 if(!bus&&lowRoof(c.x,c.z,c.elev,dist))y=Math.min(1.91,y)
 if(y>4.28&&obstacle(d,y)<d)y=4.28
 // Retraction changes the angle to the target. Check the shortened
 // arm again so its endpoint cannot move back inside a sloping soffit.
 for(let i=0;i<5;i++){
  const next=obstacle(d,y)
  if(next>=d)break
  if(d>min){d=Math.max(min,next);continue}
  if(bus||y<=1.74)break
  y=Math.max(1.74,y-.39)
 }
 if(covered&&obstacle(d,y)<d){
  const eye=[c.x,c.elev+1.28,c.z,h,tilt,mode,1.055,.58]
  eye.cabin=true
  return eye
 }
 // Keep the rear tyres and roof framed as the arm retracts at a wall.
 const pitch=Math.max(Math.atan2(y-target,d),Math.atan2(y,d-(bus?6.08:2.45)*Math.abs(C(pan)))-.418)
 return [c.x+u*d,c.elev+y,c.z+v*d,h,clamp(pitch+tilt,-.8,1.49),mode,1.055,.58]
}
