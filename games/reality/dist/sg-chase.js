import {inBlock,atDeck} from './sg-net.js'
import {apronView,eastHall,westHall} from './sg-boon.js'
import {C,S,clamp} from './geo.js'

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
export function chase(c,pan,tilt,zoom,mode,overhead,fleet){
 const bus=c.spec==='bus',h=c.h+pan,u=-S(h),v=C(h)
 const under=c.elev<-.13||westHall(c)||eastHall(c)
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
 if(y>4.28&&obstacle(d,y)<d)y=4.28
 d=Math.max(min,obstacle(d,y))
 // Keep the rear tyres and roof framed as the arm retracts at a wall.
 const pitch=Math.max(Math.atan2(y-target,d),Math.atan2(y,d-(bus?6.08:2.45)*Math.abs(C(pan)))-.418)
 return [c.x+u*d,c.elev+y,c.z+v*d,h,clamp(pitch+tilt,-.8,1.49),mode,1.055,.58]
}
