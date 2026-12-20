import {readFileSync} from 'node:fs';import{gunzipSync} from 'node:zlib'
import {indexData,busTrip,marks,inBlock,nearRoad,point,dry,inside,track,worldStop,distTo} from './dist/sg-net.js'
const raw=k=>JSON.parse(gunzipSync(readFileSync('dist/sg/'+k+'.bin')))
const db=indexData(...['roads','blocks','land','transit','places'].map(raw),[],raw('streets'),raw('volumes'));db.links=raw('links')
const line=(no,d=0)=>db.lines.find(l=>l[0]==no&&l[1]===d),trip=(no,d=0)=>busTrip(line(no,d)),p=(...x)=>console.log(...x),rd=a=>Number(a.toFixed(1)),r=a=>a.map(rd)

import {origin,uv,world,gates,gateX,footBlock,inConcourse,westHall} from './dist/sg-boon.js'
const local=(x,z)=>r(uv(x,z)),loc=(p)=>local(p.x,p.z),fmt=a=>a.map((_,i)=>i%2?undefined:local(a[i],a[i+1])).filter(Boolean)

import assert from 'node:assert/strict'
import {onTrack} from './dist/sg-net.js'
import {createCanvas} from '@napi-rs/canvas';global.document={getElementById(){},createElement:()=>createCanvas(1,1)};const {busPose,aligned,busTick,drive}=await import('./dist/sg-service.js');
const {clamp,stepDoor,body,collision}=await import('./qa/coach.mjs')
// Closed-loop test fixture. Steering/pedal inputs only. No vehicle pose writes after spawn.
// Keep this outside dist: no path controller is shipped to players.
for(const no of ['179','199'])for(const inbound of [false,true]){
 const b=trip(no),at=inbound?b.total-192:0,goal=inbound?b.total:327
 Object.assign(b,{index:inbound?b.list.length-1:0,at,auto:false,wait:0,served:null})
 const car=body(b,at),dt=1/30
 if(inbound){car.open=false;car.door=0}
 let n=0,dist=0,dev=0,approach=0,served=[],msg=[],err=null
 const tick=(f,s,brake)=>{
  stepDoor(car,dt)
  drive(car,dt,f,s,brake||car.open)
  busTick(car,b,dt,name=>{served.push(b.index);msg.push(name)})
 }
 for(let j=0;j<42;j++)tick(0,0,true)
 car.open=false
 for(;n<6000;n++){
  const q=onTrack(b.seg,car,Math.max(at,at+dist-6),Math.min(goal,at+dist+6))
  dist=q.d-at
  dev=Math.max(dev,q.dist)
  const look=point(b.seg,Math.min(goal,at+dist+Math.max(3.4,car.v*1.28)))
  const len=Math.max(.1,distTo(look,car))
  const steer=Math.atan(2*5.92*Math.sin(Math.atan2(look.x-car.x,car.z-look.z)-car.h)/len)
  const lim=.59/(1+(car.v/10.6)**2)
  const rem=goal-q.d
  const brake=inbound&&rem<car.v**2/17.3+.165
  tick(car.v<2.84?1:0,clamp(steer/lim,-1,1),brake)
  if(westHall(car)){
   approach++
   const hit=collision(car)
   if(hit&&!err)err=[hit,loc(car),rd(dist)]
  }
  if((!inbound&&rem<.3)||(inbound&&car.v===0&&rem<.3))break
 }
 if(inbound){
  car.open=true;for(let j=0;j<55;j++)tick(0,0,true)
  car.open=false;for(let j=0;j<25;j++)tick(0,0,true)
 }
 p('Manual controls',no,inbound?'in':'out',rd(dist),'m',rd(n*dt),'s',rd(dev),'max deviation',loc(car),served,approach,err)
 {
  assert.equal(err,null);assert(n<6000&&approach>250&&dev<1.25)
  assert.deepEqual(served,[inbound?b.list.length-1:0])
  assert(inbound?b.finished:b.index===1)
 }
}
