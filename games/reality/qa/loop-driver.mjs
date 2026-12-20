import {onTrack,point,distTo} from '../dist/sg-net.js'
import {aligned,busTick,drive} from '../dist/sg-service.js'
import {departureState} from '../dist/sg-dispatch.js'
import {clamp,stepDoor,body,collision} from './coach.mjs'
const rd=a=>Number(a.toFixed(1))

// The manual run uses only controls available to a driver. It never writes
// a new position, heading or velocity. Passenger mode uses the timetable.
export function runLoop(b,{night,auto,dt,sample,spacing=.4,traffic,from=0,through=b.list.length-1}){
 Object.assign(b,departureState(b,from,auto,null))
 const car={...body(b,b.at),night}
 if(!auto&&b.index>from){car.open=false;car.door=0}
 let last=b.at,tm=0,maxDev=0,lastD=0,maxStep=0,blocked=[],freeze=0,fail=[],calls=[],samples=0
 const mark=()=>{calls.push({id:b.list[b.index].id,time:rd(tm),metres:rd(car.travel),x:rd(car.x),z:rd(car.z),offset:rd(distTo(car,b.list[b.index].bay))})}
 if(auto)mark()
 let dwell=12,backing=!auto&&!from&&b.reverseEnd>0,reverse=0,distance=0
 while(tm<4800&&!b.finished&&b.index<=through){
  const trafficLimit=traffic?.(car,b,tm,dt)??Infinity
  const old={...car},target=b.list[b.index]
  stepDoor(car,dt)
  if(!auto){
   const q=onTrack(b.seg,car,Math.max(backing||from?0:b.reverseEnd||0,last-4),Math.min(backing?b.reverseEnd:b.total,last+4))
   last=q.d
   maxDev=Math.max(maxDev,q.dist)
   if(backing&&!car.v&&b.index!==from&&last>=b.reverseEnd-.32){backing=false;last=b.reverseEnd}
   const back=backing&&b.index!==from,rem=(back?b.reverseEnd:target.d)-last
   const look=point(b.seg,Math.min(back?b.reverseEnd:b.total,last+Math.max(3.5,car.v*1.12)))
   const len=Math.max(.13,distTo(look,car))
   const desired=Math.atan(2*5.92*Math.sin(Math.atan2(look.x-car.x,car.z-look.z)-car.h)/len)
   const lim=.59/(1+(car.v/10.6)**2)
   const steer=clamp(desired/lim,-1,1)
   const here=point(b.seg,last)
   const a=Math.max(...[6,14,23].map(d=>Math.abs(Math.sin(point(b.seg,last+d).h-here.h))))
   const v=Math.min(trafficLimit,last<336||b.total-last<178?2.8:Math.min(night?9.7:10.8,2.9+9.1*(1-a)**4))
   const brake=rem<car.v*car.v/17.5+.195||car.v>v+1.36||car.v>trafficLimit
   if(!back&&car.v===0&&rem<=.28&&b.served!==b.index)car.open=true
   if(b.served===b.index){dwell-=dt;if(dwell<.65)car.open=false}
   drive(car,dt,brake?0:back?car.v> -1.75?-1:0:car.v<v?1:0,steer,brake||car.open)
  }
  busTick(car,b,dt,()=>{
   if(!b.finished){mark();dwell=12;if(!aligned(car,b.list[b.index]))fail.push(b.index)}
  },trafficLimit)
  if(!auto&&car.v===0&&!car.open&&car.door===0)freeze+=dt
  else freeze=0
  if(freeze>(traffic?120:4)){console.error('Stopped',tm,car.x,car.z,b.index,last,target.d,car.travel);break}
  const step=distTo(car,old);maxStep=Math.max(maxStep,step)
  if(step>Math.max(Math.abs(car.v),Math.abs(old.v))*dt+.1)fail.push(['step',b.index,rd(step)])
  if(b.reverseEnd&&from===0){
   distance+=step
   if(car.v<0)reverse+=step
  }else distance=car.travel
  if(distance>=lastD){
   sample?.(car,b,tm)
   const hit=collision(car)
   if(hit&&(!blocked.length||distance-blocked.at(-1)[0]>5))blocked.push([rd(distance),b.index,rd(car.x),rd(car.z),hit])
   lastD+=spacing;samples+=10
  }
  tm+=dt
 }
 const row={night,auto,seconds:rd(tm),wheel:rd(car.travel),maxStep:rd(maxStep),maxDev:rd(maxDev),samples,blocked,fail,calls}
 if(reverse)row.reverse=rd(reverse)
 return row
}
