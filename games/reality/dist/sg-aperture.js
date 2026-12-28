// Cut a rectangular reveal out of an existing wall, preserving its UV origin,
// winding and texel scale. Only the render mesh changes. The outer ring and
// all ground-floor clearance planes stay in their original coordinate frame.
import {patch,WHITE} from './geo.js'
import {wallCoords} from './sg-frontage.js'

export function wallOpening(slot,x,z,dx,dz,bottom,top,tex,shade,u,v,local=false,tint=WHITE){
 const {edge,centre,half,head}=slot
 const [a,d0]=local?[x,0]:wallCoords(edge,x,z)
 const [b,d1]=local?[x+dx,0]:wallCoords(edge,x+dx,z+dz)
 if(Math.abs(d0)>.002||Math.abs(d1)>.002||Math.abs(a-b)<.001||bottom>=head)return false
 const p=(centre-half-a)/(b-a),q=(centre+half-a)/(b-a)
 const left=Math.max(0,Math.min(p,q)),right=Math.min(1,Math.max(p,q))
 if(right<=left)return false
 const at=(t,y)=>[x+dx*t,y,z+dz*t,u*t,v*(top-y)/(top-bottom)]
 function strip(l,r,floor){
  if(l<r&&floor<top)patch(at(l,top),at(r,top),at(r,floor),at(l,floor),tex,tint,shade)
 }
 strip(0,left,bottom)
 strip(left,right,head)
 strip(right,1,bottom)
 return true
}
