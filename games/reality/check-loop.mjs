import {readFileSync} from 'node:fs';import{gunzipSync} from 'node:zlib'
import {indexData,busTrip,marks,inBlock,nearRoad,point,dry,inside,track,worldStop,distTo} from './dist/sg-net.js'
const raw=k=>JSON.parse(gunzipSync(readFileSync('dist/sg/'+k+'.bin')))
const db=indexData(...['roads','blocks','land','transit','places'].map(raw),[],raw('streets'));db.links=raw('links')
const line=(no,d=0)=>db.lines.find(l=>l[0]==no&&l[1]===d),trip=(no,d=0)=>busTrip(line(no,d)),p=(...x)=>console.log(...x),rd=a=>Number(a.toFixed(1)),r=a=>a.map(rd)

import {origin,uv,world,gates,gateX,footBlock,inConcourse,westHall} from './dist/sg-boon.js'
const local=(x,z)=>r(uv(x,z)),loc=(p)=>local(p.x,p.z),fmt=a=>a.map((_,i)=>i%2?undefined:local(a[i],a[i+1])).filter(Boolean)

import assert from 'node:assert/strict'
import {onTrack} from './dist/sg-net.js'
import {createCanvas} from '@napi-rs/canvas';global.document={getElementById(){},createElement:()=>createCanvas(1,1)};const {busPose,aligned,busTick,drive}=await import('./dist/sg-service.js');
const {clamp,stepDoor,body,collision}=await import('./qa/coach.mjs')
// Physical steering test, separate from the automatic passenger path.
import {pace} from './dist/sg-dispatch.js'
import {writeFileSync} from 'node:fs'
const report={runs:[]}
for(const [night,auto,dt] of [[false,false,.025],[true,false,.02],[false,true,.025],[true,true,.02]]){
 const b=trip('179')
 Object.assign(b,{auto,at:0,index:0,wait:auto?4.6:0,plan:pace(b),runTime:-4.6})
 const car={...body(b,0),night}
 let last=0,tm=0,maxDev=0,lastD=0,maxStep=0,blocked=[],freeze=0,fail=[],calls=[],samples=0
 const mark=()=>{calls.push({id:b.list[b.index].id,time:rd(tm),metres:rd(car.travel),x:rd(car.x),z:rd(car.z),offset:rd(distTo(car,b.list[b.index].bay))})}
 if(auto)mark()
 let dwell=12
 while(tm<4800&&!b.finished){
  const old={...car},target=b.list[b.index]
  stepDoor(car,dt)
  if(!auto){
   const q=onTrack(b.seg,car,Math.max(0,last-4),Math.min(b.total,last+4))
   last=q.d
   maxDev=Math.max(maxDev,q.dist)
   const rem=target.d-last
   const look=point(b.seg,last+Math.max(3.5,car.v*1.12))
   const len=Math.max(.13,distTo(look,car))
   const desired=Math.atan(2*5.92*Math.sin(Math.atan2(look.x-car.x,car.z-look.z)-car.h)/len)
   const lim=.59/(1+(car.v/10.6)**2)
   const steer=clamp(desired/lim,-1,1)
   const here=point(b.seg,last)
   const a=Math.max(...[6,14,23].map(d=>Math.abs(Math.sin(point(b.seg,last+d).h-here.h))))
   const v=last<336||b.total-last<178?2.8:Math.min(night?9.7:10.8,2.9+9.1*(1-a)**4)
   const brake=rem<car.v*car.v/17.5+.195||car.v>v+1.36
   if(car.v===0&&rem<=.28&&b.served!==b.index)car.open=true
   if(b.served===b.index){dwell-=dt;if(dwell<.65)car.open=false}
   drive(car,dt,car.v<v&&!brake?1:0,steer,brake||car.open)
  }
  busTick(car,b,dt,()=>{
   if(!b.finished){mark();dwell=12;if(!aligned(car,b.list[b.index]))fail.push(b.index)}
  })
  if(!auto&&car.v===0&&!car.open&&car.door===0)freeze+=dt
  else freeze=0
  if(freeze>4){p('Stopped',tm,car.x,car.z,b.index,last,target.d,car.travel);break}
  const step=distTo(car,old);maxStep=Math.max(maxStep,step)
  if(step>Math.max(Math.abs(car.v),Math.abs(old.v))*dt+.1)fail.push(['step',b.index,rd(step)])
  if(car.travel>=lastD){
   const hit=collision(car)
   if(hit&&(!blocked.length||car.travel-blocked.at(-1)[0]>5))blocked.push([rd(car.travel),b.index,rd(car.x),rd(car.z),hit])
   lastD+=.4;samples+=10
  }
  tm+=dt
 }
 const row={night,auto,seconds:rd(tm),wheel:rd(car.travel),maxStep:rd(maxStep),maxDev:rd(maxDev),samples,blocked,fail,calls}
 report.runs.push(row)
 p(auto?'ride':'manual',night?'night':'day',rd(tm),rd(car.travel),calls.length,rd(maxDev),rd(maxStep),blocked.length,blocked.slice(0,4),fail.length,Math.max(...calls.map(c=>c.offset)))
}
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(report,null,1)+'\n')
for(const r of report.runs){
 assert.equal(r.calls.length,24)
 assert.deepEqual(r.calls.map(c=>c.id),line('179')[3])
 assert(r.maxDev<1.9&&r.maxStep<.55)
 assert(r.calls.every(c=>c.offset<1))
 assert(r.wheel>9530&&r.wheel<9650)
 if(r.auto)assert(r.seconds>2100&&r.seconds<2880)
 assert.equal(r.blocked.length,0)
 assert.equal(r.fail.length,0)
}
