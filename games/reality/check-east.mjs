import {readFileSync} from 'node:fs';import{gunzipSync} from 'node:zlib'
import {indexData,busTrip,marks,inBlock,nearRoad,point,dry,inside,track,worldStop,distTo} from './dist/sg-net.js'
const raw=k=>JSON.parse(gunzipSync(readFileSync('dist/sg/'+k+'.bin')))
const db=indexData(...['roads','blocks','land','transit','places'].map(raw),[],raw('streets'),raw('volumes'));db.links=raw('links')
const line=(no,d=0)=>db.lines.find(l=>l[0]==no&&l[1]===d),trip=(no,d=0)=>busTrip(line(no,d)),p=(...x)=>console.log(...x),rd=a=>Number(a.toFixed(1)),r=a=>a.map(rd)

import {origin,uv,world,gates,gateX,footBlock,inConcourse,westHall} from './dist/sg-boon.js'
const local=(x,z)=>r(uv(x,z)),loc=(p)=>local(p.x,p.z),fmt=a=>a.map((_,i)=>i%2?undefined:local(a[i],a[i+1])).filter(Boolean)

import assert from 'node:assert/strict'
import {apronView,eastV,gateAt,outbound} from './dist/sg-boon.js'
import {onTrack} from './dist/sg-net.js'
import {createCanvas} from '@napi-rs/canvas';global.document={getElementById(){},createElement:()=>createCanvas(1,1)};const {busPose,aligned,busTick,drive}=await import('./dist/sg-service.js');
const {saveSingapore,readSingapore}=await import('./dist/sg-journey.js')
const {clamp,stepDoor,body,collision}=await import('./qa/coach.mjs')
let started=0,returned=0,probes=0,slowest=0
for(const l of db.lines.filter(l=>l[3].includes('22009'))){
 const b=busTrip(l)
 for(const stop of b.list.filter(s=>s.east)){
  const label=b.no+' / '+stop.berth
  for(let j=0;j<=1900;j++){
   const s=busPose(b,stop.alight?stop.d-j/10:j/10)
   const hit=collision(s,stop.gate);assert(!hit,label+' @ '+j/10+'m '+hit);probes+=10
  }
  assert(aligned(busPose(b,stop.d),stop))
  if(stop.alight){
   returned++
   const q=busPose(b,b.total-88-eastV(stop.gate))
   assert(Math.abs(uv(q.x,q.z)[0]-94.5)<.45,label+' inbound lane '+loc(q))
   continue
  }
  assert(stop.d===0&&b.reverseEnd>20&&b.reverseEnd<22)
  started++
  for(const zoom of [.75,1,1.33]){
   for(let j=0;j<=400;j++){
    const s=busPose(b,j/10)
    const view=apronView(s,s.h,14.6*zoom,0,zoom,0)
    if(!view)continue
    const [x,y,z]=view
    assert(Math.hypot(s.x-x,s.z-z)>8.49,label+' short arm')
    assert(!inBlock(x,z,y),label+' camera wall at '+j/10+' m '+local(x,z))
    for(const t of [.2,.4,.6,.8])assert(!inBlock(x+(s.x-x)*t,z+(s.z-z)*t,y-2.55*t))
   }
  }
  for(const dt of [1/30,1/60,.05]){
   Object.assign(b,{at:0,index:0,auto:true,wait:4.6,gearHold:0})
   const c=body(b,0)
   let backing=0,stationary=0,left=false
   for(let i=0;i<90/dt;i++){
    const old={...c},was=b.at,hold=b.gearHold
    stepDoor(c,dt);busTick(c,b,dt,()=>{})
    assert(b.at>=was&&Math.cos(c.h-old.h)>.997,label+' discontinuity '+b.at)
    assert(distTo(old,c)<Math.max(.018,Math.abs(c.v)*dt+.016),label+' jump')
    if(c.door>.04)assert.equal(c.v,0)
    if(c.v<0){
     assert(c.v>=-1.82&&b.at<b.reverseEnd)
     assert(c.travel<old.travel)
     assert((c.x-old.x)*Math.sin(c.h)-(c.z-old.z)*Math.cos(c.h)<0)
     backing+=dt
    }
    if(hold>0){assert(c.v===0&&was===b.at);stationary+=dt}
    if(c.v>0)assert(stationary>1.14&&backing>11&&c.travel>old.travel)
    const [u,v]=uv(c.x,c.z)
    if(v< -71){
     assert(Math.abs(u-90)<.56&&c.v>0&&b.index===1)
     left=true;slowest=Math.max(slowest,i*dt);break
    }
   }
   assert(left,label+' never departed')
  }
 }
}
assert.deepEqual([started,returned],[12,9])
p('East manoeuvres',started,returned,'body samples',probes,'max (s)',rd(slowest))
// A saved coach waiting at the old public marker moves with its passenger.
// Save again midway through backing and after engaging the parking brake.
for(const no of ['157','194','246']){
 const b=busTrip(outbound(db.lines,no)),q=b.list[0]
 let value,storage={read:()=>value,write:str=>(value=str,true)}
 value=JSON.stringify({car:{...body(b,0),x:q.x,z:q.z},foot:{x:q.x,z:q.z,h:0,y:1.67},b:{rev:25,no,dir:b.dir,at:0,index:0,wait:4,auto:true,stopId:'22009'}})
 const restored=readSingapore(storage)
 assert(aligned(restored.car,q)&&gateAt(restored.foot)===q.gate)
 for(const at of [13,b.reverseEnd]){
  const car=body(b,at),bus={...b,at,index:1,auto:true,gearHold:at===13?0:.7}
  car.door=0;car.open=false
  assert(saveSingapore(storage,{car,bus}))
  const next=readSingapore(storage)
  assert.equal(next.bus.at,at);assert.equal(next.bus.gearHold,bus.gearHold)
  assert(distTo(next.car,car)<1e-6)
  busTick(next.car,next.bus,1/30,()=>{})
  assert(at===13?next.car.v<0:next.car.v===0)
 }
}
