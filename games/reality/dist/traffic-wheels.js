import {model,face,box,S,C,T,clamp} from './geo.js'
import {draw} from './render.js'
import {along} from './geometry.js'

// Ambient traffic shares wheel meshes, but not hub angles or turning radii.
const styles=new Map()
const car={radius:.336,base:2.732,track:1.68,front:-1.366,rear:1.366,W:.948}
function rollingWheel(radius,half,side,bus,far){
 const steps=far?12:24
 const rim=bus?.606:.65,spokes=bus?8:5
 const p=(a,r,u)=>[side*u,radius*r*C(a),radius*r*S(a)]
 for(let k=0;k<steps;k++){
  const a=k*T/steps,b=(k+1)*T/steps
  const ring=(r1,r2,x1,x2,col,light=1)=>face(p(a,r1,x1),p(b,r1,x1),p(b,r2,x2),p(a,r2,x2),col,0,light)
  ring(1,1,-half,half*.84,0x20232b,(.82+.12*(k%2)))
  ring(1,.89,half*.84,half,0x161a20)
  ring(.89,rim,half,half,0x232730)
  ring(rim,rim-.07,half+.002,half+.003,0xbcc8d0)
  ring(rim-.07,0,half,half,0x202731)
  if(far)continue
  ring(1,0,-half,-half,0x15191f)
  ring(.868,.86,half+.001,half+.001,0x42464b)
  ring(.46,.34,half+.001,half+.001,0x58616b)
  ring(.195,.154,half+.009,half+.015,0x8a939e)
  ring(.154,0,half+.015,half+.016,0x394552)
 }
 for(let j=0;j<spokes;j++){
  const a=j*T/spokes
  const x=half+.006
  face(p(a-.31,.138,x),p(a+.28,.138,x),p(a+.19,rim-.025,x),p(a-.075,rim-.025,x),0xd2dbe1)
  if(far)continue
  face(p(a-.31,.138,x),p(a-.48,.17,x),p(a-.14,rim-.025,x),p(a-.075,rim-.025,x),0x71808b)
  box(side*(x+.01),.116*radius*C(a),.116*radius*S(a),.008,.012,.012,0xc4cace)
 }
 if(!far)box(side*(half+.002),.78*radius,.027,.003,.017,.046,0x86877e)
}
export function wheelSet(spec){
 const m=spec||car
 if(!styles.has(m)){
  const half=m.W-m.track/2+.013
  const pair=far=>[-1,1].map(s=>model(()=>rollingWheel(m.radius,half,s,!!spec,far)))
  styles.set(m,{m,close:pair(false),far:pair(true)})
 }
 return styles.get(m)
}
export function rollTraffic(q,ds,dt){
 const {m}=q.axles
 const range=Math.max(4,m.base*1.35),t=q.at
 // Look across the bend, avoiding a jump at the seam of an open itinerary.
 const a=Math.max(0,t-range),b=Math.min(q.route.lengthM,t+range)
 const d=along(q.route,b)[2]-along(q.route,a)[2]
 const target=clamp(Math.atan2(S(d),C(d))/Math.max(1,b-a),-.54/m.base,.54/m.base)
 q.curve+=(target-q.curve)*(1-Math.exp(-dt*9))
 if(ds<=0)return
 for(let i=0;i<4;i++){
  const offset=(i<2?-1:1)*m.track/2
  const lateral=1-offset*q.curve,forward=i%2?0:m.base*q.curve
  q.angles[i]=(q.angles[i]+ds*Math.hypot(lateral,forward)/m.radius)%T
 }
}
export function drawTrafficWheels(q,dist2){
 const {m,close,far}=q.axles,sets=dist2>45*45?far:close
 const sl=-q.grade,s=S(sl),c=C(sl)
 for(let i=0;i<4;i++){
  const dx=(i<2?-1:1)*m.track/2,dz=i%2?m.rear:m.front
  const v=dz*c+m.radius*s
  const steer=i%2?0:Math.atan2(m.base*q.curve,1-dx*q.curve)
  draw(sets[i>>1],q.x+dx*q.cs-v*q.sn,q.elev+m.radius*c-dz*s,
       q.z+dx*q.sn+v*q.cs,q.heading+steer,sl-q.angles[i])
 }
}
