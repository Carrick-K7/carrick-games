// Frozen projection measured at the threshold of 621. Keep this test frame
// independent of the mesh so a misplaced part fails the regional checks.
import assert from "node:assert/strict"
const {sin,cos,tan}=Math
const door=[-13406.494424904662,993.5306141200181]
const U=-.9838195801219376,V=.17916203216277257
export function projection(w,h,[x,y,z,h0,pitch,,fov]){
 const focal=h*.5/tan(fov*.5)
 return (a,v,d)=>{
  const dx=door[0]+a*U-d*V-x,dz=door[1]+a*V+d*U-z,dy=v-y
  const f=dx*sin(h0)-dz*cos(h0),depth=f*cos(pitch)-dy*sin(pitch)
  assert(depth>0)
  return [w*.5+focal*(dx*cos(h0)+dz*sin(h0))/depth,h*.5-focal*(dy*cos(pitch)+f*sin(pitch))/depth]
 }
}
