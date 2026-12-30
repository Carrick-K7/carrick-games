import {tankEntry} from './tanks.js?v=2.22.44'
import {coast} from './harbour.js?v=2.22.44'
// All posture and collision decisions are made on the 60 Hz simulation clock.
// Camera and listener use the result even on frames that draw multiple ticks.
import {clamp} from './world.js?v=2.22.44'

const duration=.74
const approach=(a,b,h)=>a+(b-a)*(1-Math.exp(-h))
export function resetPosture(a){
 // A Ctrl held through a vehicle exit is not a new press.
 Object.assign(a,{flat:false,diveTime:0,prone:0,proneRate:0,crouched:false,duck:0,lean:0,lookX:0,lookZ:0,slideMix:0,
  slideTime:0,slideX:0,slideZ:0,readyAt:0,lastC:false,lastCtrl:!!a.lastCtrl,lastRun:false,stayLow:false})
}
export function height(a){
 if(a.ride)return 2.17
 const h=(1.61-a.duck*.53)*(1-a.slideMix)+.785*a.slideMix
 return h*(1-a.prone)+.475*a.prone-.077*Math.abs(a.lean)
}
function endSlide(round,bump=false){
 const p=round.p
 if(!p.slideTime)return
 p.slideTime=0
 if(bump)p.vx=p.vz=0
 round.event('slideEnd',{bump})
}
export function posture(round,dt,k,f){
 const p=round.p,onFloor=Math.abs(p.vy)<.02
 // Tap flags preserve presses between ticks, including the touch buttons.
 // Holding or releasing a key must not toggle the stance again.
 const ctrl=!!(k.ControlLeft||k.ControlRight)
 const crouch=!!(k.crouchTap||k.KeyC&&!p.lastC)
 const prone=!!(k.proneTap||ctrl&&!p.lastCtrl)
 // Pushing a touch stick through its sprint threshold must still allow
 // full-speed crawling. Only an explicit keyboard sprint gets the player up.
 const run=!!((k.ShiftLeft||k.ShiftRight||k.run&&!p.flat)&&f>0)
 const startRun=run&&!p.lastRun
 p.lastC=!!k.KeyC;p.lastCtrl=ctrl;p.lastRun=run
 if(!k.KeyC)p.stayLow=false
 if(p.ride){
  round.sprint=0
  return {sprint:false,duck:false,side:0}
 }
 p.diveTime=Math.max(0,p.diveTime-dt)
 const wasFlat=p.flat
 if(prone&&onFloor){
  p.flat=!p.flat
  endSlide(round)
 }else if(p.flat&&(startRun||k.jump||crouch))p.flat=false
 if(wasFlat!==p.flat){
  p.diveTime=p.flat&&round.sprint>.43&&p.moving>4.25?.31:0
  round.event('prone',{down:p.flat})
  if(wasFlat)k.jump=false
 }
 if(p.flat||wasFlat||startRun||k.jump)p.crouched=false
 if(p.slideTime&&(k.jump||!onFloor))endSlide(round)
 // The press that initiates a slide is consumed by it.
 if(crouch&&!prone&&!wasFlat&&!k.jump&&p.prone<.18&&onFloor&&!p.slideTime&&round.time>=p.readyAt
    &&p.moving>4.25&&round.sprint>.43){
  const speed=Math.hypot(p.vx,p.vz)||1
  p.slideSpeed=speed
  p.slideX=p.vx/speed;p.slideZ=p.vz/speed
  p.slideTime=duration;p.readyAt=round.time+1.26;p.stayLow=true;p.crouched=false
  round.event('slide',{})
 }else if(crouch&&!prone&&!p.flat&&!k.jump){
  p.crouched=!p.crouched
 }
 const side=p.slideTime||!onFloor?0:Number(!!k.KeyE)-Number(!!k.KeyQ)
 const sprint=!!(run&&!side&&!k.fire&&!p.flat&&!p.slideTime&&!p.stayLow&&!p.crouched)
 const duck=!!(!sprint&&!p.flat&&(p.crouched||p.stayLow))
 if(sprint)round.aim=false
 round.sprint=approach(round.sprint,+sprint,dt*(p.slideTime?26:13))
 // Ease into the floor, retaining velocity if a stance changes mid-motion.
 // Keep a low shoulder until the chest clears a crouched start.
 p.duck=approach(p.duck,+duck,dt*(p.flat&&p.prone<.85?1.5:14))
 const omega=p.flat?16:14,target=Number(p.flat),delta=p.prone-target
 const velocity=(p.proneRate||0)+omega*delta,decay=Math.exp(-omega*dt)
 p.prone=clamp(target+(delta+velocity*dt)*decay)
 p.proneRate=(velocity*(1-omega*dt)-omega*delta)*decay
 if(Math.abs(p.prone-target)<.0001){p.prone=target;p.proneRate=0}
 p.slideMix=approach(p.slideMix,p.slideTime?1:0,dt*(p.slideTime?22:13))
 return {sprint,duck,side}
}
export function slideVelocity(p,dt,strafe){
 // Turning the view can't redirect momentum. Allow a small lateral correction.
 const angle=clamp(strafe,-1,1)*.53*dt,c=Math.cos(angle),s=Math.sin(angle)
 const dx=p.slideX*c-p.slideZ*s
 p.slideZ=p.slideX*s+p.slideZ*c;p.slideX=dx
 const v=p.slideSpeed*(.26+.98*(p.slideTime/duration)**1.29)
 p.vx=p.slideX*v;p.vz=p.slideZ*v
}
export function slideTravel(round,dt){
 const p=round.p
 if(!p.slideTime)return
 if(p.moving<.51*Math.hypot(p.vx,p.vz))endSlide(round,true)
 else if(p.slideTime<=dt)endSlide(round)
 else p.slideTime-=dt
}
// Sweep a padded head along the requested offset. The sweep includes thin
// walls, corners, cover destroyed this tick and the outer map boundary.
function clearance(round,dx,dz,distance,y){
 const p=round.p,r=.149,ix=1/(dx||1e-12),iz=1/(dz||1e-12)
 let limit=Math.min(distance,((dx>=0?coast.x-r:r-coast.x)-p.x)*ix,((dz>=0?coast.z-r:r-coast.z)-p.z)*iz)
 for(const b of round.boxes){
  if(b.dead||b.type==='deck'||y-r>b.top||y+r<b.y)continue
  const x0=((dx>=0?b.minX-r:b.maxX+r)-p.x)*ix
  if(x0>=limit)continue
  const z0=((dz>=0?b.minZ-r:b.maxZ+r)-p.z)*iz
  const enter=Math.max(0,x0,z0)
  if(enter>=limit)continue
  const x1=((dx>=0?b.maxX+r:b.minX-r)-p.x)*ix
  const z1=((dz>=0?b.maxZ+r:b.minZ-r)-p.z)*iz
  const exit=Math.min(x1,z1)
  if(enter<=exit)limit=b.type==='tank'?Math.min(limit,tankEntry(b,p.x,y,p.z,dx,0,dz,enter,exit,r)):enter
 }
 return Math.max(0,limit)
}
export function lean(round,dt,side){
 const p=round.p
 const amount=approach(p.lean,side,dt*(side?15:20))
 if(Math.abs(amount)<.0005){p.lean=p.lookX=p.lookZ=0;return}
 const sign=Math.sign(amount),dx=Math.cos(p.yaw)*sign,dz=Math.sin(p.yaw)*sign
 const reach=.465-.148*p.prone
 const y=p.y+height(p)+.077*(Math.abs(p.lean)-Math.abs(amount))
 const offset=clearance(round,dx,dz,reach*Math.abs(amount),y)
 p.lean=sign*offset/reach;p.lookX=dx*offset;p.lookZ=dz*offset
}
