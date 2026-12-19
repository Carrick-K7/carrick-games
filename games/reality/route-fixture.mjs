// Development-only route replay for the geometry tests and still renderer.
// All player input and actual boarding always run through the published manual module.
import {board as park,operate as drive,doorControl,busText} from './dist/bus.js'
export {doorControl,busText}
import {C,S,clamp} from './dist/geo.js'
import {pose,runAt} from './dist/network.js'
import {approaching} from './dist/signals.js'
import {turnRack,bodyResponse} from './dist/dynamics.js'
import {traffic} from './dist/actors.js'
const {abs,min,max,atan2,hypot,sqrt,exp}=Math
const difference=a=>atan2(S(a),C(a)),ease=(a,b,t)=>a+(b-a)*(1-exp(-t))
export function board(c,r,i=0,replay=true,code){
 park(c,r,i,code)
 c.bus.replay=replay
}
function command(b,s,f,r=f){
 if(b.spec.single)r=false
 if(b.frontCmd!==f||b.rearCmd!==r)s?.bus(f&&!b.frontCmd||r&&!b.rearCmd?'open':'shut')
 b.frontCmd=f;b.rearCmd=r
}
const shut=b=>!b.frontCmd&&!b.rearCmd&&b.front<.001&&b.rear<.001
function arrive(c,s){
 const b=c.bus
 b.timer=3.8;b.dwell=true;b.done=b.index===b.route.stops.length-1;b.hold=false;b.served++
 b.distance=0;c.v=0;c.load=0;c.brake=true;c.blink=0;c.stopped=false
 s?.bus('stop',b.route.stops[b.index].name)
 if(b.replay)command(b,s,true)
}
function depart(c,s){
 const b=c.bus
 if(b.done||!shut(b))return
 b.index++;b.dwell=false;b.hold=false;b.wait=0;b.timer=0
 b.distance=b.route.stops[b.index].at-b.at
 s?.bus('go',b.route.stops[b.index].name)
}
function trafficLimit(c,b,dt){
 // Follow the vehicle ahead on the same carriageway. Crossing traffic
 // checks the full swept size of the bus in simulateTraffic().
 let limit=20,front=null
 for(const a of traffic){
  let x=a.x-c.x,z=a.z-c.z
  if(a.hidden||abs(a.elev)>2.2||abs(x)>52||abs(z)>52||C(a.heading-c.h)<.83)continue
  const d=x*S(c.h)-z*C(c.h),side=abs(x*C(c.h)+z*S(c.h))
  if(d<1||d>51||side>b.spec.W+a.wide)continue
  const gap=max(0,d-a.half-b.spec.L-1.25)
  const speed=sqrt(max(0,a.v*a.v+4.4*max(0,gap-.69*a.v)))
  if(speed<limit){limit=speed;front=a}
 }
 b.wait=limit<.4&&abs(c.v)<.4?b.wait+dt:0
 b.queue=!!front&&limit<c.v+.7
 return limit
}
function automatic(c,b,dt,t,s){
 const r=b.route,stop=r.stops[b.index],d=max(0,stop.at-b.at)
 b.distance=d;b.off=0
 const va=c.v,lim=runAt(r,b.at).limit
 const light=approaching(c,t,b.spec.L)
 const approach=light&&light.status!==0&&c.pass!==light.sig.key&&(light.status===2||light.d>va*va/6+.42*va)
 const red=approach?sqrt(4.28*max(0,light.d-1.05)):24
 const cap=min(lim,sqrt(3.42*d),red,trafficLimit(c,b,dt))
 c.v=max(0,va+clamp(cap-va,-3.85*dt,b.spec.acc*(.78+.15*min(1,va/5))*dt))
 c.brake=c.v<va-.006||cap<.13

 // Final approach is constrained by the remaining arc length to the stopping mark.
 const ds=min(c.v*dt,d);b.at+=ds;c.travel+=ds
 const [x,z,h]=pose(r,b.at),m=b.spec
 // Preview the front axle entering the bend. Blend in measured yaw to reflect
 // actual vehicle motion when the driver hands control back.
 const span=clamp(2.15+.16*c.v,2.4,4.4),at=b.at+min(2.65,.155*c.v+.42)
 const curvature=difference(pose(r,at+span)[2]-pose(r,at-span)[2])/(2*span)
 const old=c.h
 b.dx=(b.dx||0)*exp(-dt*1.1);b.dz=(b.dz||0)*exp(-dt*1.1)
 c.x=x+b.dx;c.z=z+b.dz;c.h+=difference(h-c.h)*min(1,dt*18)
 c.yawRate=(c.h-old)/dt
 const measured=c.yawRate/max(c.v,.55)
 const want=Math.atan(m.base*(.77*curvature+.23*clamp(measured,-.22,.22)))
 const target=va<.04&&c.v<.04?c.rack:want*clamp(d/2,0,1)
 turnRack(c,m,ease(c.rack,target,dt*10.5),dt,true)
 c.steer=c.rack/m.angle
 c.throttle=cap>va+.15?1:0;c.load=ease(c.load,(c.v-va)/dt,dt*6)
 const [dive,sway]=bodyResponse(c.load,c.yawRate*c.v,1.08)
 c.pitch=ease(c.pitch,dive,dt*4.9);c.roll=ease(c.roll,sway,dt*5.2)
 c.lift=.012+.005*S(c.travel*1.4)*min(1,c.v/6)
 const turn=difference(pose(r,b.at+max(17,c.v*2.6))[2]-c.h)
 const blink=d<24?1:abs(turn)>.49?Math.sign(turn):0
 if(c.blink!==blink){c.blink=blink;c.blinkAt=t;c.turnStart=c.h}
 if(d-ds<.026&&!c.stopped){b.at=stop.at;Object.assign(c,{x:stop.x,z:stop.z,h:stop.h});arrive(c,s)}
}
function rest(c,dt){
 const m=c.bus.spec
 turnRack(c,m,c.rack*exp(-dt*6.5),dt,true)
 c.steer=c.rack/m.angle;c.pitch=ease(c.pitch,c.grade||0,dt*5);c.roll=ease(c.roll,c.bank||0,dt*5)
 c.load=0;c.yawRate=0
}
export function operate(c,dt,t,input,s){
 const b=c.bus
 if(!b.replay)return drive(c,dt,t,input,s)
 for(let k of ['front','rear']){
  const u=Number(b[k+'Cmd'])
  b[k]=clamp(b[k]+clamp(u-b[k],-dt*1.05,dt*1.12),0,1)
 }
 if(b.dwell){
  c.v=c.throttle=0;rest(c,dt);c.brake=true
  if(!b.hold&&!b.done){
   b.timer=max(0,b.timer-dt)
   if(b.timer===0)command(b,s,false)
   if(shut(b))depart(c,s)
  }
 }else if(shut(b))automatic(c,b,dt,t,s)
 return 0
}
