// Use the public game functions on the same source geometry loaded by the
// browser. These are new routes, not the teleport positions or bus tracks.
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {db} from './qa/vehicles-scene.mjs'
import {indexGuidance,marks,parking,distTo,point,inBlock,nearRoad,drivingDeck,dry,walkwayAt} from './dist/sg-net.js'
import {drivingPath,walkingPath,walkConnection,arrival,guidance,directions,stillOpen} from './dist/sg-navigation.js'
import {cargoZone} from './dist/sg-airline.js'
import {arcBarrier,arcWalk} from './dist/sg-arc.js'
import {footBlock} from './dist/sg-boon.js'
import {stopObstacle} from './dist/sg-kerbs.js'
import {routeOptions,wayOpen,openLanes} from './dist/sg-rights.js'
import {roadGraph,roadRoute} from './dist/sg-directions.js'
import {carLanding} from './dist/sg-landing.js'
indexGuidance(JSON.parse(gunzipSync(readFileSync('dist/sg/walk.bin'))))
const place=s=>marks.find(t=>t.slug===s)
const now=Date.UTC(2026,11,21,8),options=routeOptions({now})
const carAt=slug=>{
 const p=place(slug),q=parking(p.x,p.z)
 return {spec:'e200',x:q.x,z:q.z,h:q.h,v:0,elev:q.elev+.073}
}
const origin=carAt('bay')
const runs=[
 ['changi',120991,5.5,19000,24000],
 ['rws',136495,-7.2,5500,8000],
 ['palawan',null,0,6000,12000],
 ['punggol',null,0,15000,24000],
 ['ntu',null,0,21000,32000],
 ['raffles',null,0,600,3000]
]
let drove=0,walked=0,checks=0
const graph=roadGraph()
const checkDrive=(from,t,road,y,low,high)=>{
 const before={...from}
 const q=drivingPath(from,t,{now})
 assert.deepEqual(from,before,'planning must never teleport or move the car')
 assert(q&&q.total>low&&q.total<high,t.slug+' drive')
 if(road!=null)assert.equal(q.end.road,road)
 assert(Math.abs(q.end.elev-y)<.08)
 const car={...from,...q.end,elev:q.end.elev+.073}
 assert(stillOpen(q,car,now))
 assert.equal(arrival(q,{...car,v:3},now),null)
 assert.equal(arrival(q,{...car,h:car.h+Math.PI},now),null)
 const landing=arrival(q,car,now)
 assert(landing&&distTo(landing,q.landing)<.12,'must have a clear, same-level landing')
 if(!q.transfer)assert(carLanding(car,options))
 assert(!cargoZone(landing.x,landing.z))
 const side=(car.x-landing.x)*Math.cos(car.h)+(car.z-landing.z)*Math.sin(car.h)
 assert(side>.9,'left-hand pavement')
 assert(q.walk.total>0&&q.walk.gap===q.gap)
 assert(distTo(q.walk.start,landing)<.1)
 assert(Math.abs(distTo(q.walk.end,t)-q.gap)<.11,'the last gap must not be hidden')
 assert(Math.abs(landing.y-1.67-y)<.15)
 assert(!!drivingDeck(car.x,car.z,y,car.h))
 for(let i=0;i<q.legs.length;i++){
  const leg=q.legs[i],w=graph.ways[leg.id]
  assert(wayOpen(w,leg.m,options)&&openLanes(w,leg.m,options)&1<<leg.lane)
  assert(leg.choices&(1<<leg.lane))
 }
 q.steps=directions(q)
 assert.equal(q.steps.at(-1).action,'靠左停稳')
 assert(q.steps.some(a=>a.name&&a.at<q.total))
 assert(guidance(q,{x:from.x+500,z:from.z+500},0).off)
 let at=0
 for(let d=0;d<q.total;d+=13){
  const p=point(q.seg,d),a=guidance(q,p,at)
  assert(!a.off&&Math.abs(d-a.at)<4.6,JSON.stringify([d,a]))
  assert(a.action)
  at=a.at
  checks++
 }
 assert(guidance(q,car,at).done)
 const walk=walkingPath(landing,t,{now})
 assert(walk&&distTo(walk.start,landing)<.1)
 assert(walk.gap<.15||Math.abs(distTo(walk.end,t)-walk.gap)<.2)
 let floor=y
 for(const s of walk.seg)for(let j=0,n=Math.ceil(s.l/.24);j<=n;j++){
  const k=s.l*j/n,x=s.x+s.u*k,z=s.z+s.v*k
  if(q.transfer){
   const road=nearRoad(x,z,1,false,floor,q.transfer==='rws')
   const hall=floor<0&&Math.abs(x-96)<36&&Math.abs(z-10315)<36
   assert(hall||road&&road.d<road.w[1]*.05+1.3&&Math.abs(road.elev-floor)<.15)
  }else{
   const level=walkwayAt(x,z,floor)
   const deck=nearRoad(x,z,1,false,floor)
   const on=deck&&deck.d<deck.w[1]*.05+1.3
   const next=level??(on?deck.elev:0)
   assert(Math.abs(next-floor)<1.85&&!(level==null&&floor>.38))
   assert(level!=null||on||dry(x,z))
   floor=next
  }
  assert(!cargoZone(x,z)&&!inBlock(x,z,floor)&&!arcBarrier(arcWalk(x,z)))
  if(floor<2.3)assert(!footBlock(x,z)&&!stopObstacle(x,z,floor))
 }
 drove+=q.total;walked+=walk.total
 return q
}
for(const [slug,...spec]of runs)checkDrive(origin,place(slug),...spec)
const foot=roadGraph(true).ways.find(w=>w.osm===47248784)
const pin=k=>({x:foot[5].at(k),z:foot[5].at(k+1),road:foot[8]})
const timed=roadRoute(pin(0),pin(-2),{mode:'foot',now,radius:.2})
assert(timed)
timed.mode='foot'
assert(stillOpen(timed,origin,now))
assert(!stillOpen(timed,origin,Date.UTC(2026,11,21,19)))
const arc=walkingPath(place('lwn'),place('arc'),{now})
assert(arc&&arc.total>120&&arc.total<137&&arc.label==='The Arc')
assert(directions(arc).length>=3)
assert(!walkConnection({x:18842,z:-1250,elev:5.5},{x:18842,z:-1250,elev:0}))
assert(!drivingPath(origin,{x:19800,z:-3350},{now}))
console.log('Singapore navigation',runs.length,'connected drives',Math.round(drove),'m',Math.round(walked),'m on foot',checks,'turn prompts sampled')
