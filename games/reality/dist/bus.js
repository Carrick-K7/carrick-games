import {C,S,clamp} from './geo.js'
import {pose,nearest} from './network.js'
import {busFor} from './bus-fleet.js'
import {resetChassis,driveStep,turnRack} from './dynamics.js'
import {trafficBlocked} from './actors.js'
const {abs,max,hypot,exp}=Math
const ease=(a,b,t)=>a+(b-a)*(1-exp(-t))
export function board(c,r,i=0,code){
 const spec=busFor(r.no,code)
 const stop=r.stops[i],[x,z,h]=pose(r,stop.at)
 resetChassis(c)
 Object.assign(c,{model:0,x,z,h,v:0,elev:0,brake:true,travel:0,stopped:false,edge:Infinity,pass:null,safe:null,taxi:null,steer:0,blink:0})
 c.bus={route:r,spec,at:stop.at,index:i,dwell:true,distance:0,timer:4.8,hold:false,front:1,rear:spec.single?0:1,frontCmd:true,rearCmd:!spec.single,
  done:i===r.stops.length-1,off:0,wait:0,served:0,missed:0,speed:1}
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
}
function depart(c,s){
 const b=c.bus
 if(b.done||!shut(b))return
 b.index++;b.dwell=false;b.hold=false;b.wait=0;b.timer=0
 b.distance=b.route.stops[b.index].at-b.at
 s?.bus('go',b.route.stops[b.index].name)
}
// Judge manual arrival in the local frame of the actual platform. Opening
// for practice away from a stop is allowed but cannot earn a stop there.
export function berthHint(c,st){
 const p=st.platform,dx=c.x-st.x,dz=c.z-st.z
 const along=dx*S(p.h)-dz*C(p.h),side=dx*C(p.h)+dz*S(p.h)
 if(C(c.h-p.h)<.982)return '请摆正车头'
 if(along<-4.2)return '再往前一点'
 if(along>4.2)return '已超出站台'
 if(side<-.88)return '向右靠站'
 if(side>.36)return '向左回正'
 return ''
}
export function doorControl(c,which,s,notice){
 if(!c.bus)return
 if(c.bus.spec.single&&which==='rear'){notice('此车为单组塞拉门');return}
 if(abs(c.v)>.09){notice('请完全停稳后再开门');return}
 let b=c.bus,up=which==='both'?!(b.frontCmd||b.rearCmd):!b[which+'Cmd']
 c.v=0;c.brake=true;c.throttle=0
 if(!b.dwell&&up){
  const st=b.route.stops[b.index],hint=berthHint(c,st)
  if(!hint)arrive(c,s)
  else if(hypot(c.x-st.x,c.z-st.z)<14)notice(hint+' · 关门后调整')
 }
 command(b,s,which==='rear'?b.frontCmd:up,which==='front'?b.rearCmd:up)
 b.hold=b.rearCmd||b.frontCmd
 if(!b.hold)b.timer=0
}
function manual(c,dt,t,input,s){
 const b=c.bus,r=b.route
 if(!shut(b)){
  c.brake=true;c.throttle=c.v=0;rest(c,dt)
  return 0
 }
 if(b.dwell&&!b.done)depart(c,s)
 const impact=driveStep(c,b.spec,dt,t,input,trafficBlocked)
 if(b.done)return impact
 const p=nearest(r,c.x,c.z,b.at,75)
 b.at=p.d;b.off=p.dist
 let target=r.stops[b.index]
 if(b.at>target.at+14&&b.index<r.stops.length-1){
  b.index++;b.missed++;target=r.stops[b.index]
 }
 b.distance=max(0,target.at-b.at)+p.dist
 return impact
}
function rest(c,dt){
 const m=c.bus.spec
 turnRack(c,m,c.rack*exp(-dt*6.5),dt,true)
 c.steer=c.rack/m.angle;c.pitch=ease(c.pitch,c.grade||0,dt*5);c.roll=ease(c.roll,c.bank||0,dt*5)
 c.load=0;c.yawRate=0
}
export function operate(c,dt,t,input,s){
 const b=c.bus
 for(let k of ['front','rear']){
  const u=Number(b[k+'Cmd'])
  b[k]=clamp(b[k]+clamp(u-b[k],-dt*1.05,dt*1.12),0,1)
 }
 return manual(c,dt,t,input,s)
}
export function busText(c){
 const b=c.bus,r=b.route,st=r.stops[b.index],next=r.stops[b.index+1]
 const v=abs(c.v),dist=Math.round(b.distance),meters=dist>999?(dist/1000).toFixed(1)+' km':dist+' m'
 const stage=b.done?'终点':b.dwell?'停靠':'下一站'
 let hint=b.done?'本区间已完成':b.dwell?shut(b)?'可以起步':'关门后起步':b.off>8?'偏离线路 · P 回站':!shut(b)?'车门联锁':dist<12?v<.1?(berthHint(c,st)||'按 T 开门'):'靠站停车':meters
 return {name:st.name,stage,hint,next:next&&b.dwell&&!b.done?next.name:st.name,end:r.stops.at(-1).name,route:r.no}
}

