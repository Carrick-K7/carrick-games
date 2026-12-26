// On a level apron every part of either bus can meet a mirror. Use
// separate rectangles, since extending the *whole* bus by its mirror
// overhang would hide whether the noses or the tail swing actually fit.
const {sin,cos,abs,min,max}=Math
// Longitudinal centre, offset to the right, half length and half width.
// Same body and two mirror boxes as the street-mesh collision sweep.
const pieces=[[0,0,6.06,1.29],[6.085,-1.395,.445,.205],[5.86,1.395,.22,.205]]
export function mirrorGap(a,b){
 const dx=b.x-a.x,dz=b.z-a.z
 const x=dx*sin(a.h)-dz*cos(a.h),z=dx*cos(a.h)+dz*sin(a.h)
 const s=sin(b.h-a.h),c=cos(b.h-a.h),S=abs(s),C=abs(c)
 let gap=Infinity
 for(const [u,v,l,w] of pieces)for(const [U,V,L,W] of pieces){
  const X=x+c*U-s*V-u,Z=z+s*U+c*V-v
  const margin=max(abs(X)-l-C*L-S*W,abs(Z)-w-S*L-C*W,
   abs(X*c+Z*s)-L-C*l-S*w,abs(Z*c-X*s)-W-S*l-C*w)
  gap=min(gap,margin)
 }
 return gap
}
