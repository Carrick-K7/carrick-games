import {roofs} from './roofs.js?v=2.22.10'
import {resetPosture} from './posture.js?v=2.22.10'
import {clamp} from './world.js?v=2.22.10'

// The wall is z=0 in ladder space. Positive distances face the street.
// Reserve the narrow shaft for vertical travel, then step onto solid roofing.
const stand=.84,landing=1.05
const ease=t=>t*t*(3-2*t)
export function ladderNear(r,preview=false){
 const p=r.p
 if(p.hp<=0||p.ride||p.flat||p.crouched||p.slideTime||p.vy||r.pauseLeft||r.over||
    r.operator===p||r.throwTime||r.cook||r.reload||r.cycling||r.swing||r.swap)return
 for(const {ladder:l} of roofs){
  const dx=Math.abs(p.x-l.x)
  if(dx>(preview ? .75 : .46))continue
  const d=(p.z-l.z)*l.s
  if(p.y===0&&d>=.36&&d<=(preview?2.55:1.13)&&Math.cos(p.yaw)*l.s>.72)return l
  if(p.y===l.h&&dx<=.34&&d<=0&&d>=-(preview?1.65:1.2))return l
 }
}
function begin(r,l,catching){
 const p=r.p
 resetPosture(p)
 r.cancelInspect()
 p.vx=p.vy=p.vz=p.moving=0
 r.buffer=r.recoil=r.sprint=r.ads=r.aimRate=r.returnYaw=r.returnPitch=0
 r.aim=r.shouldered=false
 p.climb={ladder:l,blend:0,startX:p.x,startZ:p.z,entry:0,top:p.y===l.h,
  catching,exit:0,travel:0,left:true}
}
function release(r){
 r.p.climb=null
 r.previousSlot=r.slot
 r.swap=.15
 r.cool=Math.max(r.cool,r.swap)
}
export function climb(r,dt,k,forward,right){
 const p=r.p
 if(!p.climb){
  if(k.jump||k.editLoadout||Math.abs(forward)<.32||Math.abs(right)>Math.abs(forward))return false
  const l=ladderNear(r)
  if(!l)return false
  // Walking out over the upper lip catches the handrail. Release forward
  // before climbing back up, or press back to descend straight away.
  const catching=p.y===l.h&&forward>0&&Math.cos(p.yaw)*l.s<-.55&&(p.z-l.z)*l.s>-.38
  if(!catching&&(p.y===0?forward<0:forward>0))return false
  begin(r,l,catching)
 }
 const c=p.climb,l=c.ladder,s=l.s
 r.aim=false;r.fireHeld=!!k.fire;r.cool=Math.max(0,r.cool-dt)
 const turn=Math.atan2(Math.sin(p.yaw)*s,Math.cos(p.yaw)*s)
 p.yaw-=turn*(1-Math.exp(-dt*13))
 p.pitch+=(.16-p.pitch)*(1-Math.exp(-dt*7))
 if(forward<.2)c.catching=false
 if(c.entry<1){
  c.entry=Math.min(1,c.entry+dt/(c.top ? .43 : .19))
  const t=ease(c.entry)
  p.x=c.startX+(l.x-c.startX)*t
  p.z=c.startZ+(l.z+s*stand-c.startZ)*t
  c.blend=c.top?0:t
 }else if(c.exit){
  c.exit=Math.min(1,c.exit+dt/.42)
  p.z=l.z+s*(stand-(stand+landing)*ease(c.exit))
  if(c.exit===1)release(r)
 }else if(k.jump){
  // Drop straight through the sleeve. A sideways kick here could put
  // the player inside its back plate.
  p.vy=-.65
  release(r)
 }else{
  const previous=p.y,speed=c.catching?0:clamp(forward,-1,1)*2.4
  p.y=clamp(previous+speed*dt,0,l.h)
  const grip=clamp((l.h-p.y)/.6)*(speed<0?clamp(p.y/.24):1)
  if(speed)c.blend+=clamp(grip-c.blend,-12*dt,12*dt)
  c.travel+=Math.abs(p.y-previous)
  if(c.travel>=.6){
   const side=c.left?'L':'R'
   r.event('stride',{a:p,kind:'footstep-metal-'+side,side,surface:'metal',power:.86})
   c.left=!c.left;c.travel-=.6
  }
  if(p.y===l.h&&speed>0)c.exit=dt/.42
  if(p.y===0&&speed<0)release(r)
 }
 k.jump=false
 return true
}
