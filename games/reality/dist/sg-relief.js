// Game and save coordinates are relative to local ground. This keeps
// flyovers, tunnels and raised stops on their original vertical layers.
// Convert to a common world datum only when rendering or measuring a grade.
import {hills} from './sg-relief-data.js'
const {floor,cos,sin,hypot,atan2}=Math
const charts=hills.map(({x,z,nx,nz,cm,step})=>{
 const stride=nx+6,a=new Float64Array(stride*(nz+6))
 for(let j=0;j<nz;j++)for(let i=0;i<nx;i++)a[(j+3)*stride+i+3]=cm[j*nx+i]/100
 return {x,z,step,stride,a,l:x-2*step,r:x+(nx+1)*step,t:z-2*step,b:z+(nz+1)*step}
})
export function hillsNear(x,z,r=0){
 return charts.some(c=>x+r>c.l&&x-r<c.r&&z+r>c.t&&z-r<c.b)
}
// Tensor cubic B-spline. Smooth derivatives keep the cab steady when
// crossing the surveyed curves or entering the neighbouring flat districts.
function spline(t,a,b,c,d){
 const v=1-t
 return (v*v*v*a+(4-6*t*t+3*t*t*t)*b+(4-6*v*v+3*v*v*v)*c+t*t*t*d)/6
}
function row(a,k,x){return spline(x,a[k],a[k+1],a[k+2],a[k+3])}
export function groundAt(x,z){
 for(const c of charts){
  if(x<=c.l||x>=c.r||z<=c.t||z>=c.b)continue
  const u=(x-c.x)/c.step,v=(z-c.z)/c.step,i=floor(u),j=floor(v)
  const {a,stride:s}=c,k=(j+2)*s+i+2,f=u-i
  return spline(v-j,row(a,k,f),row(a,k+s,f),row(a,k+2*s,f),row(a,k+3*s,f))
 }
 return 0
}
export function incline(x,z,h){
 if(!hillsNear(x,z,3))return 0
 const u=sin(h)*2.9,v=-cos(h)*2.9
 return atan2(groundAt(x+u,z+v)-groundAt(x-u,z-v),5.8)
}
// A single orthonormal frame for the chassis and all of its attachments.
// Project onto the tangent plane by rotating world up to the surface normal,
// retaining local lengths and angles and the independent pitch of the deck.
export function hillFrame(x,y,z){
 if(!hillsNear(x,z))return null
 const level=groundAt(x,z)
 if(level===0)return null
 const dx=groundAt(x+.5,z)-groundAt(x-.5,z),dz=groundAt(x,z+.5)-groundAt(x,z-.5)
 const b=1/hypot(dx,1,dz),a=-dx*b,c=-dz*b
 const xx=1-a*a/(1+b),zz=1-c*c/(1+b),xz=-a*c/(1+b)
 function vector(u,v,w){
  return [xx*u+a*v+xz*w,b*v-a*u-c*w,xz*u+c*v+zz*w]
 }
 function point(X,Y,Z){
  const [u,v,w]=vector(X-x,Y-y,Z-z)
  return [x+u,y+level+v,z+w]
 }
 function local(X,Y,Z){
  const u=X-x,v=Y-y-level,w=Z-z
  return [xx*u-a*v+xz*w,a*u+b*v+c*w,xz*u-c*v+zz*w]
 }
 // Equivalent Y-X-Z rotation for the WebGL and software draw paths.
 function angles(h,pitch=0,spin=0){
  const ch=cos(h),sh=sin(h),cp=cos(pitch),sp=sin(pitch)
  const [X,Y,Z]=vector(-sh*cp,-sp,ch*cp)
  const right=-a*ch-c*sh,up=b*cp+(a*sh-c*ch)*sp
  return [atan2(-X,Z),atan2(-Y,hypot(X,Z)),spin+atan2(-right,up)]
 }
 return {vector,point,local,angles,level}
}
