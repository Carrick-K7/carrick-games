// Exercise a seeded queue from Boon Lay all the way to the PIE ramps.
// Different software-renderer frame lengths used to change whether a 179
// would lose ten consecutive greens to the opposing lanes.
import assert from 'node:assert/strict'
import {route,busPose,busTick,round,saveReport} from './service-check.mjs'
import {prepareFlow} from '../dist/sg-flow.js'
import {streetTraffic} from '../dist/sg-traffic.js'
import {nextRun,timetable,departureState} from '../dist/sg-dispatch.js'
import {distTo} from '../dist/sg-net.js'
import {stepDoor} from './coach.mjs'

const {sin,cos,abs}=Math
function contact(a,b){
 const dx=b.x-a.x,dz=b.z-a.z
 if(abs(dx)>14||abs(dz)>14||abs(a.elev-b.elev)>2.4)return false
 const span=(v,angle)=>abs(sin(v.h-angle))*(v.spec==='bus'?1.29:.97)+abs(cos(v.h-angle))*(v.spec==='bus'?6.06:2.45)
 return [a.h,b.h,a.h+Math.PI/2,b.h+Math.PI/2].every(angle=>
  abs(dx*sin(angle)-dz*cos(angle))<span(a,angle)+span(b,angle))
}
const results=[]
for(let i=0;i<23;i++){
 const minute=12+i%3,delay=3+i*7.621%26,seed=i*13+41
 const t0=Date.UTC(2026,11,20,15,minute),selected=nextRun(timetable('179',0),t0)
 const start=selected?selected.ts-6000:t0
 let rnd=seed
 const random=()=>((rnd=Math.imul(rnd,1664525)+1013904223>>>0)/4294967296)
 const b=route('179')
 Object.assign(b,departureState(b,0,true,selected))
 const c={...busPose(b,0),spec:'bus',v:0,steer:0,travel:0,door:1,open:true}
 let t=0,idle=0,paused=0,worst=0,checked=0,inBox=0,enter,exit,previous=new Set()
 const incidents=new Map()
 prepareFlow()
 while(t<1300){
  for(let left=.04+random()*.13;left>1e-8;){
   const dt=Math.min(.028,left)
   t+=dt;left-=dt
   const {coaches,cars,limit}=streetTraffic(c,b,t+delay,start+t*1000)
   stepDoor(c,dt)
   busTick(c,b,dt,()=>{},limit)
   paused=c.v<.06&&!c.open&&b.wait<=0?paused+dt:0
   worst=Math.max(worst,paused)
   if(!c.open&&c.v<.06)idle+=dt
   if(b.at<2510||b.at>2800)continue
   enter??=t;exit=t
   const seen=new Set([...coaches,...cars])
   for(const p of seen){
    previous.delete(p)
    checked++
    if(contact(c,p))incidents.set(p.route||p.id,[round(t),round(b.at)])
   }
   for(const p of previous)assert(distTo(p,c)>378)
   previous=seen
   const through=cars.filter(p=>p.island?.through&&p.d>p.island.start-12&&p.d<p.island.last+4)
   for(let j=0;j<through.length;j++)for(let k=0;k<j;k++){
    const a=through[j],o=through[k]
    inBox++
    if(contact(a,o))incidents.set(a.id+'/'+o.id,[round(t),round(b.at)])
   }
  }
 }
 const row={minute,delay:round(delay),seed,idle:round(idle),worst:round(worst),crossing:round(exit-enter),
  metres:round(b.at),index:b.index,checked,inBox,incidents:[...incidents]}
 results.push(row)
 console.log(seed,row.metres,row.idle,row.worst,row.crossing,inBox,row.incidents.length)
}
saveReport({results})
for(const run of results){
 assert(run.metres>2800&&run.worst<110&&run.crossing<180&&run.checked>10000,JSON.stringify(run))
 assert.deepEqual(run.incidents,[])
}
