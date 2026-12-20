import {pavingAt} from './paving.js'
import {S,C,PI,clamp} from './geo.js'
import {material,objectHit,road,inside,wet} from './city.js'
import {deckAt,hills} from './levels.js'
import {rim} from './edge.js'
const {abs,sign,max,min,sqrt,hypot,atan,tan,exp}=Math
const ease=(a,b,k,dt)=>a+(b-a)*(1-exp(-dt*k))
// Approximate game calibrations: running mass (kg), effective wheel power (kW),
// drag area, CG height, sprung frequency (Hz), damping ratio, regeneration (m/s²).
const tuning=[
 [2610,357,.84,.69,1.24,.52,1.09],
 [2180,646,.50,.48,1.79,.63,1.53],
 [2310,237,.62,.54,1.29,.55,.72],
 [1985,91,.82,.61,1.55,.45,.94],
 [2455,395,.615,.535,1.18,.62,.6],
 [13350,185,5.81,1.15,1.04,.57,.84]
]
export const surfaces=[
 {name:'柏油路',mu:1.04,loss:.013,noise:0,y:.008},
 {name:'铺装',mu:.86,loss:.026,noise:.11,y:-.027},
 {name:'草地',mu:.53,loss:.093,noise:.78,y:-.073},
 {name:'土坡',mu:.45,loss:.119,noise:1,y:-.076},
 {name:'水面',mu:.38,loss:.16,noise:.6,y:-.065}
]
// Same piece of ground gives the same input to any wheel, in either direction.
function irregularity(x,z){
 return .044*S(x*1.97+z*1.29)+.031*S(3.27*z-2.92*x)+.016*C(7.3*x+4.2*z)+.009*S(12.01*z-9.03*x)
}
export function resetChassis(c){
 Object.assign(c,{rpm:0,gear:undefined,gearIndex:0,controls:null,wheels:null,sprung:null,throttle:0,jolt:0,tremor:0,yawRate:0,rack:0,wheelAngle:0,roll:0,pitch:0,lift:0,buzz:0,rough:0,slip:0,shiftTime:0,load:0,deck:undefined,grade:0,bank:0,patch:0})
}
export function worldAt(c,x,y,z){
 const tilt=-c.pitch||0,lean=c.roll||0,u=x*C(lean)+y*S(lean),k=y*C(lean)-x*S(lean),v=z*C(tilt)+k*S(tilt)
 return [c.x+u*C(c.h)-v*S(c.h),(c.elev||0)+(c.lift||0)+k*C(tilt)-z*S(tilt),c.z+u*S(c.h)+v*C(c.h)]
}
// Rack position is the equivalent single-track road wheel angle in radians.
// Both the steering column and the two front knuckles use this same state.
export function turnRack(c,m,desired,dt,automatic=false){
 const target=clamp(desired,-m.angle,m.angle)
 const prev=c.rack||0,step=(automatic?.67:3.25)*dt
 c.rack=prev+clamp(target-prev,-step,step)
 if(abs(c.rack)<.00006&&abs(target)<.00006)c.rack=0
 c.wheelAngle=c.rack*(m.ratio||2.82/m.angle)
}
export function knuckle(c,m,dx){
 const k=tan(c.rack||0)/m.base
 return atan(m.base*k/(1-dx*k))
}
// Isolate acceleration-induced travel from the ground plane. Curbs and grass
// still move the four suspension inputs independently.
export function bodyResponse(ax,lat,com){
 return [clamp(-ax*com*.00215,-.014,.016),clamp(-lat*com*.0033,-.019,.019)]
}
function spring(c,i,want,f,damp,dt){
 let a=c.sprung[i]
 if(!a){a=c.sprung[i]={pos:want,v:0};return want}
 const k=2*PI*f
 a.v+=dt*(k*k*(want-a.pos)-2*k*damp*a.v)
 a.pos+=a.v*dt
 return a.pos
}
const ground=(x,z,last,h)=>deckAt(x,z,last,h)
export function clearance(x,z,h,m,last=0,prev=null){
 const s=S(h),k=C(h),level=ground(x,z,last,h),raised=abs(level)>.38
 if(abs(level-last)>1.25)return false
 const base=level||hills(x,z)
 if(!level&&prev&&!prev.deck&&abs(base-(prev.elev||0))>.53)return false
 // An oriented chain of overlapping hulls, with corners tested at the perimeter.
 const rad=m.W*.984,end=m.L-rad
 if(rim(x,z)<m.L+m.W){
  for(let d of [-m.L,m.L])for(let l of [-m.W,m.W])
   if(!inside(x+s*d+k*l,z-k*d+s*l,.15))return false
 }
 for(let d of m.id===5?[-end,-end/2,0,end/2,end]:[-end,0,end]){
  const a=x+s*d,b=z-k*d
  if(!inside(a,b,rad)||objectHit(a,b,rad,base+.67))return false
  if(!raised&&wet(a,b,rad*.86)&&(!road(a,b,rad*.82)||!level&&material(a,b)!==0))return false
  if(!level&&abs(hills(a,b)-base)>.55*abs(d)+.19)return false
 }
 if(raised){
  for(let u of [-m.W,m.W])for(let d of [m.front,m.rear]){
   const a=x+u*k-d*s,b=z+u*s+d*k
   if(abs(ground(a,b,level,h)-level)>.85)return false
  }
 }
 return true
}
function suspension(c,m,dt,ax,lat){
 let y=c.elev||0,grip=0,loss=0,rough=0,vertical=0
 if(!c.wheels){
  c.wheels=Array.from({length:4},()=>({dist:c.travel||0,steer:0}))
  c.sprung=[]
 }
 const v=abs(c.v),pace=min(1,v/9),h=c.h
 const [,,,com,freq,damping]=tuning[m.id]
 let raw=0
 for(let i=0;i<4;i++){
  const j=c.wheels[i],dx=(i<2?-1:1)*m.track*.5,dz=i%2?m.rear:m.front
  const x=c.x+C(h)*dx-S(h)*dz,z=c.z+S(h)*dx+C(h)*dz
  const deck=ground(x,z,c.deck,h),id=material(x,z,deck),mat=surfaces[id]
  const stepY=!deck&&id===1?pavingAt(x,z):undefined
  const groundY=deck?deck+.041:stepY!==undefined?stepY+.006:hills(x,z)+mat.y
  const roadInput=groundY+irregularity(x,z)*mat.noise
  if(j.y===undefined)j.y=roadInput
  raw+=abs(j.y-roadInput)
  j.y=ease(j.y,roadInput,64,dt)
  j.flat=groundY;j.kind=id
  j.steer=i%2?0:knuckle(c,m,dx)
  j.dist+=dt*(c.v-dx*c.yawRate)/C(j.steer)
  grip+=mat.mu;loss+=mat.loss;rough+=mat.noise;vertical+=j.y
 }
 c.grip=grip*.25;c.loss=loss*.25;c.rough=rough*.25
 const [a,b,d,e]=c.wheels
 c.grade=atan((b.flat+e.flat-a.flat-d.flat)*.5/m.base)
 c.bank=atan((a.flat+b.flat-d.flat-e.flat)*.5/m.track)
 const p=atan((b.y+e.y-a.y-d.y)*.5/m.base),r=atan((a.y+b.y-d.y-e.y)*.5/m.track)
 // Positive longitudinal acceleration lifts the nose. Steering right loads the left springs.
 const [dive,sway]=bodyResponse(ax,lat,com)
 const passenger=c.taxi?.state===1?1:0
 const height=vertical*.25-(m.front+m.rear)*.5*tan(p)-passenger*.006
 c.lift=clamp(spring(c,0,height,freq*1.23,damping,dt)-y,-.145,.155)
 c.pitch=clamp(spring(c,1,p+dive,freq*1.17,max(.82,damping),dt),-.52,.52)
 c.roll=clamp(spring(c,2,r+sway+passenger*.002,freq*1.3,max(.84,damping),dt),-.52,.52)
 c.buzz=ease(c.buzz||0,min(.057,raw*.31)*min(1,v/3),18,dt)
 c.jolt=clamp((vertical*.25-c.sprung[0].pos)*.71,-.036,.036)*pace
 c.tremor=clamp((p-c.pitch)*.32,-.024,.024)*pace*c.rough
}
// Forward force is limited first by wheel torque, then power at the road.
// Full accelerator reproduces the reference run on level dry asphalt.
function driveEffort(m,force,mass,v,forward){
 if(!forward)return min(m.acc,m.id===5?.96:1.52)*(.78+.22*min(v/2,1))
 if(m.id===5)return min(force/mass,m.acc*.95)*(.84+.16*min(1,v/6))
 return force/mass
}
export function distanceStep(c,h,rear,dt){
 const beta=atan(rear*(c.yawRate||0)/(c.v||1))
 return [S(h+beta)*c.v*dt,-C(h+beta)*c.v*dt]
}
export function driveStep(c,m,dt,time,input,blocked=()=>false){
 let {f,steer,hand}=input
 const old=c.v,v=abs(old),dx0=c.x,dz0=c.z
 const [empty,power,cd,,,,regen]=tuning[m.id]
 const mass=(m.mass||empty)+(c.taxi?.state===1?72:0)
 if(c.deck===undefined)c.deck=ground(c.x,c.z,c.elev||0,c.h)
 c.patch=material(c.x,c.z,c.deck)
 if(!c.wheels){
  c.elev=c.deck||hills(c.x,c.z);c.yawRate=0;c.throttle=0;c.shiftTime=0
  suspension(c,m,dt,0,0)
 }
 c.stopped=false
 const stopping=input.brake||f*old<0
 c.brake=hand||stopping
 if(input.brake){c.shiftTime=0;c.throttle=0}
 else if(stopping)c.shiftTime=.32
 else c.shiftTime=f?max(0,c.shiftTime-dt):0
 c.throttle=ease(c.throttle,hand||stopping||c.shiftTime>0?0:f,stopping||hand?30:!f?12:f<0||m.id===5?4.1:m.id===1?20:m.id===0?11:8,dt)
 c.steer=ease(c.steer,steer,steer?6.35:9.8,dt)
 const speedLimit=9.81*c.grip
 const force=min(m.acc*mass,1000*(m.power||power)/max(1,v))
 const motor=driveEffort(m,force,mass,v,f>0)
 const coast=regen*min(1,v*2)+.28/(1+v)
 const drag=.612*cd*v*v/mass+c.loss*9.81+c.rough*.0077*v*v
 const demand=c.brake?-(hand?10.2:m.id===5?4.02:9.54)*sign(old):f&&!c.shiftTime?motor*c.throttle:-coast*sign(old)
 const long=clamp(demand,-speedLimit,m.id===1&&c.patch===0?speedLimit*1.45:speedLimit)
 const grade=9.81*S(c.grade)
 let next=old+(long+grade)*dt
 if(c.brake||!f||c.shiftTime>0){
  if(next*old<=0||v<.06&&abs(grade)<3.9)next=0
 }
 c.v=clamp(sign(next)*max(0,abs(next)-drag*dt),m.id===5?-4:-9.8,m.id===5?19.44:33.33)
 c.pass=null
 // Limit the approach speed along the boundary normal only. Reversing and tangent motion stay free.
 const normal={},edge=rim(c.x,c.z,normal)
 c.edge=edge
 if(edge<108&&c.v!==0){
  const toward=sign(c.v)*(C(c.h)*normal.nz-S(c.h)*normal.nx)
  if(toward>.06){
   const cap=sqrt(2*6.15*max(0,edge-m.L-.6))/toward
   if(abs(c.v)>cap){c.v=sign(c.v)*cap;c.brake=true}
  }
 }
 const room=sqrt(max(.1,speedLimit**2-(.84*long)**2))*(hand?.72:.97)
 const wish=c.v*tan(m.angle*c.steer)/(m.base*(1+.0059*v*v))
 const yaw=clamp(wish,-room/max(1,v),room/max(1,v))
 c.slip=clamp(abs(wish-yaw)*v/7+abs(long-demand)*.09,0,1)
 c.yawRate=ease(c.yawRate,yaw,7.9+4*c.grip,dt)
 if(abs(c.v)<.06)c.yawRate=0
 const a=c.h+dt*c.yawRate
 turnRack(c,m,c.steer*m.angle,dt)
 const dist=c.v*dt
 const [dx,dz]=distanceStep(c,a,m.rear,dt)
 let x=c.x+dx,z=c.z+dz
 let impact=0
 if(dist){
  const fits=(u,v,b)=>clearance(u,v,b,m,c.deck,c)&&!blocked(c.x,c.z,u,v,b,false,m,c.elev)
  if(fits(x,z,a)){c.x=x;c.z=z;c.h=a}
  else{
   // No teleport or velocity through a wall. Preserve motion that steers away.
   if(abs(a-c.h)>.0001&&fits(c.x+dist*S(c.h),c.z-dist*C(c.h),a)){
    c.x+=dist*S(c.h);c.z-=dist*C(c.h);c.h=a;c.v*=exp(-5*dt)
   }else{impact=abs(c.v);c.v=0;c.brake=true;c.yawRate=0;c.throttle=0}
  }
 }
 c.deck=ground(c.x,c.z,c.deck,c.h)
 c.elev=c.deck||hills(c.x,c.z)
 c.patch=material(c.x,c.z,c.deck)
 c.travel=(c.travel||0)+sign(c.v)*hypot(c.x-dx0,c.z-dz0)
 const acc=clamp((c.v-old)/dt,-10,10)
 if(m.id===4){
  const demand=Math.max(0,c.throttle),u=abs(c.v)
  const ratios=[5.5,3.33,2.31,1.66,1.21,1,.86,.72,.6]
  let n=clamp(c.gearIndex||0,0,8)
  const rev=u*71.6
  if(c.gear!=null)n=Math.max(0,c.gear-1)
  else{
   if(n<8&&rev*ratios[n]>1760+3620*demand)n++
   if(n&&rev*ratios[n]<885+1130*demand)n--
  }
  c.gearIndex=n;c.rpm=ease(c.rpm||660,max(660+810*demand,rev*ratios[n]),10,dt)
 }
 c.load=ease(c.load||0,acc,11,dt)
 suspension(c,m,dt,c.load,c.yawRate*c.v)
 if(!c.patch&&edge>9&&road(c.x,c.z,m.W)&&(!c.safe||hypot(c.safe.x-c.x,c.safe.z-c.z)>3)&&clearance(c.x,c.z,c.h,m,c.deck))
  c.safe={x:c.x,z:c.z,h:c.h,elev:c.elev}
 return impact
}
