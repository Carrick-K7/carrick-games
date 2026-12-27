import {garageStep,garageTick} from './sg-garages.js'
import {jmStep} from './sg-jm16.js'
import {servedDoor} from './sg-doors.js'
import {supportCoach} from './sg-coach-grade.js'
import {depot,lastPublic} from './sg-depots.js'
import {docked} from './sg-terminals.js'
import {cargoZone,cargoService,visitorsEnd,visitorsLimit} from './sg-airline.js'
import {eastHall,eastU,eastV,westHall,uv,gateX,inConcourse,closeToBL} from './sg-boon.js'
import {hubDepth,hubZone,db,nearby,nearRoad,onTrack,point,distTo,dry,inBlock,busHeight,roadPitch,drivingDeck,lowRoof} from './sg-net.js'
import {clamp,C,S} from './geo.js'
import {personalCar} from './sg-cars.js'
import {coachLaunch,coachWheelbase,recovery} from './sg-coaches.js'
import {recordArc} from './sg-running.js'
import {incline} from './sg-relief.js'
import {taxiLanding} from './sg-landing.js'
import {roadRoute} from './sg-directions.js'
import {routeOptions,wayOpen,openLanes,offset} from './sg-rights.js'
// A fare starts and ends beside the left kerb, never at a junction node.
// Confirm the door sweep first. Search on the directed graph with the
// same clock and turn rules used by the other simulated road traffic.
export function serviceRoad(c,rand=Math.random,now){
 if(!taxiLanding(c)||cargoZone(c.x,c.z))return null
 const o=routeOptions({mode:'taxi',now,local:false}),goals=[]
 const src=drivingDeck(c.x,c.z,c.elev-.073,c.h)
 if(!src)return null
 const start={...c,road:src.s[0],lane:0}
 const w=db.roads[start.road],m=S(c.h)*src.s[3]-C(c.h)*src.s[4]>0?1:-1
 if(!wayOpen(w,m,o)||!(openLanes(w,m,o)&1))return null
 nearby(c.x,c.z,t=>{
  for(const [id,x,z,u,v,l,lo,hi]of t.r){
   const w=db.roads[id]
   if(l<10||!w[4]||w[0]<2||w[0]>5||w[3]&30||Math.abs(lo)+Math.abs(hi)>.03)continue
   const X=x+u*l*.5,Z=z+v*l*.5,d=Math.hypot(X-c.x,Z-c.z)
   if(d<220||d>1590)continue
   for(const m of [1,-1]){
    if(!wayOpen(w,m,o)||!(openLanes(w,m,o)&1))continue
    const a=offset(w,0)*m
    goals.push({x:X+v*a,z:Z-u*a,h:Math.atan2(m*u,-m*v),elev:.073,road:id,lane:0})
   }
  }
 },7)
 // A single random seed, then sample different bearings; a deterministic
 // random source in a replay must not repeatedly pick one distant street.
 const seed=rand()
 let attempts=0,cursor=0
 while(goals.length&&attempts<32){
  const j=Math.floor(((seed+.61803398875*cursor++)%1)*goals.length)
  const end=goals[j]
  goals[j]=goals.at(-1);goals.pop()
  const landing=taxiLanding(end)
  if(!landing)continue
  attempts++
  const r=roadRoute(start,end,{mode:'taxi',now:o.now,local:false,radius:2.3,maxMetres:2600})
  if(!r||r.total<215||r.total>2650)continue
  const {path,seg,total}=r
  const drop=db.names[db.roads[end.road][4]]
  return {path,seg,total,drop,landing,end,at:0,distance:0,cash:4.4,seconds:0,boarding:2.2}
 }
 return null
}
// Geometry only. Predicting several future poses must not perform a road
// and speed-limit search for every point on every approaching service.
export function chassisPose(trip,at){
 const {seg,total}=trip
 const t=clamp(at,0,total),p=point(seg,t),ahead=point(seg,t+5.1),back=point(seg,t-4.7)
 p.pitch=0
 if(trip.reverseEnd&&t<trip.reverseEnd+5.2){
  // Tangents are sampled on the same side of the stationary gear change.
  // The chassis faces the platform even though progress initially runs backwards.
  const cut=trip.reverseEnd,rev=t<cut
  const a=point(seg,rev?Math.min(cut,t+1.05):Math.max(cut,t-.85))
  const b=point(seg,rev?t-1.05:t+.85)
  p.h=Math.atan2(b.x-a.x,a.z-b.z);p.elev=.073;p.limit=12
  return p
 }
 p.h=Math.atan2(ahead.x-back.x,back.z-ahead.z)
 // Equal distances on both sides prevent a one metre door offset at termini.
 const blend=Math.min(t,total-t,4.9),u=point(seg,t+blend),v=point(seg,t-blend)
 p.x=p.x*.61+(u.x+v.x)*.195
 p.z=p.z*.61+(u.z+v.z)*.195
 return p
}
export function busPose(trip,at,model){
 const t=clamp(at,0,trip.total),p=chassisPose(trip,t)
 if(p.limit)return p
 if(eastHall(p)){p.elev=.073;p.limit=12;return p}
 if(westHall(p)){p.elev=.073;p.limit=15;return p}
 const base=trip.hub
 const inHub=base&&t>=base[0]&&t<=base[1]||trip.wood?.some(w=>t>=w[0]&&t<=w[1])
 const r=nearRoad(p.x,p.z,1,false,!inHub&&hubZone(p.x,p.z)?0:null,inHub)
 p.elev=.072+(inHub?r?.elev||0:busHeight(trip,t));p.limit=inHub?23:r?.w?.sg?.[0]||0
 if(inHub)p.pitch=roadPitch(r?.s,p.h)
 else{
  const a=Math.max(0,t-3),b=Math.min(trip.total,t+3)
  p.pitch=Math.atan2(busHeight(trip,b)-busHeight(trip,a),b-a)
  if(r?.w.deck||Math.abs(p.elev-.072)>.005){
   const q=drivingDeck(p.x,p.z,p.elev-.072,p.h)
   if(q)supportCoach(p,p.x,p.z,p.h,q,model,true)
  }
 }
 return p
}
import {atBay} from './sg-kerbs.js'
export function aligned(c,s){
 if(s.stand)return docked(c,s.stand)
 if(s.platform)return atBay(c,s)
 // The public pin covers multiple Woodlands bays and another road above.
 if(s.id==='46008'||s.id==='46009'){
  const {x,z,h}=s.bay,dx=c.x-x,dz=c.z-z
  return Math.abs(c.elev-hubDepth)<.46&&Math.cos(c.h-h)>.976&&
   Math.abs(dx*C(h)+dz*S(h))<.79&&Math.abs(dx*S(h)-dz*C(h))<1.4
 }
 if(s.id==='22009'&&s.berth){
  const [u,v]=uv(c.x,c.z)
  if(s.east)return Math.cos(c.h-s.bay.h)>.984&&Math.abs(u-eastU)<.49&&Math.abs(v-eastV(s.gate))<.49
  return Math.cos(c.h-s.bay.h)>.965 && (s.alight?
    Math.abs(u-46.4)<.85&&Math.abs(v-uv(s.bay.x,s.bay.z)[1])<1.22:
    Math.abs(v)<.82&&Math.abs(u-gateX(s.gate)-4.95)<1.16)
 }
 return Math.min(distTo(c,s.bay),distTo(c,s))<32
}
// Gravity projected along the vehicle. The terrain is independent from
// the signed bridge / tunnel ramp stored with the current road segment.
function uphill(c){
 return 9.81*S(incline(c.x,c.z,c.h)+(c.pitch||0))
}
export function indicate(c,side){
 c.blink=side;c.turnStart=c.h;c.blinkTime=0;c.flash=!!side
}
export function updateIndicators(c,b,dt){
 if(b.auto){
  // Use the same look-ahead for the passenger's bus and nearby services.
  // The signed angle stays continuous at the -pi/pi boundary.
  let side=0
  if(!b.finished&&!c.open&&c.v>0){
   const h=point(b.seg,Math.min(b.total,b.at+clamp(c.v*2,6,22))).h
   const turn=S(h-c.h)
   if(Math.abs(c.steer)>.16)side=Math.sign(c.steer)
   else if(Math.abs(turn)>.47)side=Math.sign(turn)
  }
  if(side!==(c.blink||0))indicate(c,side)
 }else if(c.blink&&Math.abs(c.steer)<.1&&c.blink*Math.atan2(S(c.h-c.turnStart),C(c.h-c.turnStart))>.56){
  indicate(c,0)
 }
 if(c.blink){
  c.blinkTime=(c.blinkTime+dt)%.9
  c.flash=c.blinkTime<.45
 }
}
export function busTick(c,b,dt,signal,trafficLimit=Infinity,visitor=false){
 const {seg,list,total}=b
 if(!b.paused)updateIndicators(c,b,dt)
 const next=list[b.index]
 if(!next||b.finished)return
 if(!b.auto){
  const q=onTrack(seg,c,Math.max(0,b.at-170),Math.min(total,b.at+900))
  if(q&&q.dist<60)b.at=q.d
  if(depot(next.id)&&b.index===list.length-1&&Math.abs(c.v)<.13&&c.door<.07&&Math.abs(b.at-next.d)<8&&distTo(c,next.bay)<8){
   b.finished=true;b.served=b.index;signal('空车回场完成');return
  }
  if(Math.abs(c.v)<.13&&servedDoor(c,next)&&!depot(next.id)&&aligned(c,next)&&Math.abs(b.at-next.d)<65&&b.served!==b.index){
   b.served=b.index;signal(next.name)
  }
  if(b.served===b.index&&c.door<.07){
   if(b.index===list.length-1)b.finished=true
   else b.index++
  }
  return
 }
 if(b.paused){c.v=0;c.throttle=0;c.brake=true;return}
 if(b.plan)b.runTime=(b.runTime||0)+dt
 if(b.wait>0){
  if(visitor&&lastPublic(next,list[b.index+1])){
   c.v=0;c.open=true;c.brake=true;b.finished=true;b.wait=0
   signal('本站为最后下客站，下一段为空车回场',5400);return
  }
  if(visitor&&visitorsEnd(next,list[b.index+1])){
   c.v=0;c.open=true;c.brake=true;b.finished=true;b.wait=0
   signal(visitorsLimit,5400);return
  }
  b.wait=Math.max(0,b.wait-dt)
  c.open=!depot(next.id)&&(b.wait>.85||b.index===list.length-1);c.v=0;c.brake=true
  if(!b.wait){
   if(b.index===list.length-1){
    b.finished=true;c.open=!depot(next.id)
    signal(c.open?'已到终点站':'空车回场完成');return
   }
   b.index++
  }
  return
 }
 c.open=false
 if(c.door>.04)return
 if(b.reverseEnd&&b.at<b.reverseEnd-1e-5){
  const rem=b.reverseEnd-b.at,speed=Math.min(trafficLimit,1.82,Math.sqrt(2.75*rem),Math.abs(c.v)+1.09*dt)
  const step=rem<.012?rem:Math.min(rem,speed*dt)
  b.at+=step;c.travel-=step;c.brake=speed+.001<Math.abs(c.v)
  const p=busPose(b,b.at,c.model),angle=Math.atan2(S(p.h-c.h),C(p.h-c.h))
  const base=coachWheelbase(c.model)
  recordArc(c,-step,angle,base)
  c.steer+=clamp(Math.atan2(-angle*base,Math.max(step,.002))-c.steer,-1.24*dt,1.24*dt)
  c.steer=clamp(c.steer,-.59,.59)
  c.v=-speed;c.throttle=c.brake?0:.24
  Object.assign(c,p)
  if(rem-step<1e-5){b.at=b.reverseEnd;c.v=0;c.brake=true;c.throttle=0;b.gearHold=1.15}
  return
 }
 if(b.gearHold>0){
  b.gearHold=Math.max(0,b.gearHold-dt);c.v=0;c.brake=true;c.steer*=Math.exp(-dt*6)
  return
 }
 const rem=next.d-b.at
 const here=point(seg,b.at),look1=point(seg,b.at+12),look2=point(seg,b.at+26)
 const bend=Math.max(Math.abs(Math.sin(here.h-look1.h)),Math.abs(Math.sin(here.h-look2.h)))
 const left=b.plan?b.plan[b.index]-b.runTime:0
 const pace=left>9?Math.max(3.1,rem/Math.max(1,left-8)):16.6
 const speed=c.limit>0?Math.min(16.65,c.limit/3.6):16.65
 const target=Math.min(trafficLimit,b.following??Infinity,pace,speed,16.45-11.35*bend,Math.sqrt(Math.max(0,3.04*rem)))
 b.following=Infinity
 const old=c.v,g=uphill(c)
 const power=clamp(1.47-g,.58,2.24),retard=clamp(2.8+g,1.75,3.7)
 c.v=Math.min(trafficLimit,clamp(target,Math.max(0,c.v-dt*retard),Math.max(0,c.v)+dt*power))
 c.brake=old>c.v||g<-.4&&target<=old
 c.throttle=c.brake?0:target>old?clamp(.8+g*.08,.58,1):clamp(g*.38,0,.58)
 const step=rem<=.035?Math.max(0,rem):Math.max(0,Math.min(c.v*dt,rem))
 b.at+=step;c.travel+=step
 const p=busPose(b,b.at,c.model),delta=Math.atan2(S(p.h-c.h),C(p.h-c.h))
 const base=coachWheelbase(c.model)
 recordArc(c,step,delta,base)
 c.steer+=clamp(Math.atan2(delta*base,Math.max(step,.002))-c.steer,-1.7*dt,1.7*dt)
 c.steer=clamp(c.steer,-.6,.6)
 Object.assign(c,p)
 if(rem-step<1e-6){
  c.v=0;c.throttle=0;b.wait=b.plan?Math.max(4.6,Math.min(b.index===1&&depot(list[0].id)?240:54,b.plan[b.index]-b.runTime)):4.6;c.open=!depot(next.id);c.steer=0;c.brake=true
  if(!depot(next.id))signal(next.name)
 }
}
export function distanceStep(c,v,rot,dt){
 const a=c.h+rot*.5
 return [S(a)*v*dt,-C(a)*v*dt]
}
export function drive(c,dt,f,steer,braking){
 if(c.garage)garageTick(c,dt)
 const bus=c.spec==='bus',spec=personalCar(c.spec),sport=spec?.id==='carrera'
 const wheel=spec?.wheel??(bus?coachWheelbase(c.model):2.7)
 const limit=(spec?.turn??(bus?.59:.54))/(1+(c.v/(bus?10.6:sport?14.8:13.4))**2)
 c.steer+=(steer*limit-c.steer)*(1-Math.exp(-dt*(bus?4.4:sport?9:6.8)))
 const rd=drivingDeck(c.x,c.z,c.elev-.073,c.h,null,c.v<0||!c.v&&f<0),on=!!rd||!!c.garage
 const brake=braking||f*c.v<-.2||c.door>.01
 c.brake=brake;c.throttle=brake?0:Math.abs(f)
 const g=uphill(c)
 let v=c.v
 if(brake||!f){
  const drag=braking?9.3:brake?5.8:on?.39+Math.abs(v)*.013+recovery(c):2.1
  // Braking at rest holds the car. Releasing the pedal allows a moving
  // vehicle to coast downhill, without reversing when crossing zero.
  v=Math.sign(v)*Math.max(0,Math.abs(v)-(drag+Math.sign(v)*g)*dt)
 }else{
  const acc=spec?(f<0?2.7:spec.acceleration):bus?coachLaunch[c.model]??1.63:3.41
  // The XW50's launch and highway roll-on have different slopes.
  // Integrating dt/dv = (1 + a*r² + b*r⁴) / (3.41 * (1 - r²)), r=v/50,
  // fits Toyota's 0–100 and 80–120 km/h times at the same peak speed.
  const ratio=(v/(spec?.max??(bus?22.2:50)))**2
  const thrust=f*acc*(1-ratio)/(spec||bus?1:1+.12547*ratio+6.412*ratio*ratio)
  const launch=Math.max(0,1-Math.abs(v)/4)*Math.max(0,Math.sign(f)*g-.85)
  v+=Math.sign(f)*(Math.abs(thrust)+Math.abs(f)*launch-Math.sign(f)*g)*dt
  if(v*f<0&&c.v*f>=0)v=0
 }
 if(!on&&Math.abs(v)>6.7)v-=Math.sign(v)*Math.min(Math.abs(v)-6.7,dt*7)
 v=c.garage?clamp(v,-2.35,3.28):clamp(v,-5.2,spec?.max??(bus?16.67:50))
 const rot=Math.tan(c.steer)/wheel*v*dt
 const [dx,dz]=distanceStep(c,v,rot,dt),x=c.x+dx,z=c.z+dz
 if(Math.abs(v)>.001){
  if(cargoZone(x,z)&&(!bus||!cargoService(c.route))&&!cargoZone(c.x,c.z)){
   c.v=0;c.throttle=0;c.brake=true
   return 'pass'
  }
  const deck=garageStep(c,x,z,c.h+rot,spec?.W??(bus?1.28:.88),spec?.L??(bus?6.22:2.27))
  if(deck){
   if(deck.hit){c.v=0;c.throttle=0;c.brake=true;return deck.hit}
   c.elev=deck.elev;c.pitch=deck.pitch
  }else{
   const s=rd?.s
   const rise=s?(s[7]-s[6])*(dx*s[3]+dz*s[4])/s[5]:0
   const next=drivingDeck(x,z,c.elev-.073+rise,c.h+rot,s)
   const road=!!next
   const y=road?next.elev:0
   if(bus){
    const end=v>0?6.04:-6.04
    // Check the leading edge, so that reversing away remains possible.
    if(lowRoof(x+S(c.h+rot)*end,z-C(c.h+rot)*end,y,1.29)){
     c.v=0;c.throttle=0;c.brake=true
     return 'height'
    }
   }
   if(!bus){
    const hit=jmStep(c,x,z,c.h+rot,spec?.W??.88,spec?.L??2.27,inBlock)
    if(hit){c.v=0;c.throttle=0;c.brake=true;return hit}
   }
   const hall=closeToBL(x,z)&&inConcourse(...uv(x,z))
   const hit=hall||!road&&(c.elev<-.29||!dry(x,z)||inBlock(x,z,y)||Math.abs(c.elev-y)>1.8)
   if(hit||Math.abs(c.elev-y)>1.8){c.v=0;c.throttle=0;c.brake=true;return}
   c.elev=.073+y
   c.pitch=road?roadPitch(next.s,c.h):0
   if(bus&&road)supportCoach(c,x,z,c.h+rot,next)
  }
 }
 recordArc(c,v*dt,rot,wheel)
 c.travel+=v*dt;c.v=v;c.h+=rot;c.x=x;c.z=z
}

