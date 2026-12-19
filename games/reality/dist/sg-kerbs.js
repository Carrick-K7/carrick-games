// © OpenStreetMap contributors, ODbL. Model coordinates in metres.
// These are estimated boarding positions, not a resurvey of the source pins.
// 51011 is affected by the North-South Corridor diversion (LTA, 26 Oct 2025).
// Retain the original pin on every route, even when it lies behind the road.
const {sin,cos,PI,hypot}=Math
const stops=new Map()
function bind(id,x,z,yaw,advance){
 const c=cos(yaw),s=sin(yaw)
 const step=(left,forward=0)=>({x:x-c*left+s*forward,z:z-s*left-c*forward})
 const platform={id,...step(4.52),h:yaw-PI/2,yaw,advance}
 // Enter through the front, leave via the centre door. These points are
 // also used for the queue markings and the shelter collision checks.
 platform.front={...step(3.24,4.95),h:yaw+PI/2}
 platform.exit={...step(3.18,-.14),h:yaw+PI/2}
 platform.wait={...step(3.45,2.2),h:yaw-PI/2+.2}
 stops.set(id,Object.freeze(platform))
}
bind('27211',-15527.2,224.9,-2.07885915104,0)
bind('51011',2334.37,2488.193,-1.65311,16.8)
bind('07551',3891.005,5319.698,-.45031,0)
export const kerb=id=>stops.get(id)
export function atKerb(p){
 if(p&&p.y>0&&p.y<3)for(const k of stops.values()){
  const x=p.x-k.x,z=p.z-k.z
  if(Math.abs(x*cos(k.h)+z*sin(k.h))<6.65&&Math.abs(-x*sin(k.h)+z*cos(k.h))<1.97)return k
 }
}
export function apronGap(x,y,z){
 if(y>.4||x<2318||x>3901||z<2476||z>5334)return false
 for(const k of stops.values()){
  const dx=x-k.x,dz=z-k.z
  if(Math.abs(dx)>12||Math.abs(dz)>12)continue
  const u=dx*cos(k.h)+dz*sin(k.h),v=-dx*sin(k.h)+dz*cos(k.h)
  if(Math.abs(u)<8.2&&v>.85&&v<3.84)return true
 }
 return false
}
export function stopObstacle(x,z){
 if(x>3827&&x<3850&&z>5300&&z<5340){
  const a=Math.atan2(31.1,19.7),u=(x-3833.85)*cos(a)+(z-5321.25)*sin(a),v=-(x-3833.85)*sin(a)+(z-5321.25)*cos(a)
  if(v>-.8&&Math.abs(u)<18.4)return true
  if(Math.abs(v+2.78)<.57&&[16,10.7,5.55].some(t=>Math.abs(Math.abs(u)-t)<.58))return true
 }
 for(const k of stops.values()){
  const dx=x-k.x,dz=z-k.z
  if(hypot(dx,dz)>7.4)continue
  const u=dx*cos(k.h)+dz*sin(k.h),v=-dx*sin(k.h)+dz*cos(k.h)
  if(k.id==='27211'&&Math.abs(u-5.64)<.4&&Math.abs(v-1.06)<.38)return true
  if(Math.abs(v+.91)<.43&&Math.abs(u)<5.97&&Math.abs(u)>1.14)return true
  if(Math.abs(v+.82)<.66&&Math.abs(Math.abs(u)-2.91)<1.52)return true
  if(hypot(u-5.64,v-1.06)<.31)return true
 }
 return false
}
export function atBay(c,stop){
 const k=kerb(stop?.id)
 if(!k||!stop.platform||!stop.bay)return false
 const dx=c.x-stop.bay.x,dz=c.z-stop.bay.z
 const h=k.yaw
 return cos(c.h-h)>.983&&Math.abs(dx*cos(h)+dz*sin(h))<1.02&&Math.abs(dx*sin(h)-dz*cos(h))<1.45
}
