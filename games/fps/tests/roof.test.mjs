import assert from 'node:assert/strict'
import {Round} from '../dist/sim.js?v=2.22.57'
import {roofs,roofAt,treads} from '../dist/roofs.js?v=2.22.57'
import {clear,trace,free,move,dist,zones,mobility} from '../dist/world.js?v=2.22.57'
import {deckAt} from '../dist/layout.js?v=2.22.57'
import {control} from '../dist/control.js?v=2.22.57'
import {positions} from '../dist/spawn.js?v=2.22.57'

const r=new Round({seed:43}),{p,nav,boxes}=r,u=r.units[1]
const permanent=boxes.filter(b=>b.type!=='freight')
const starts=[...zones.flatMap(q=>[q.south,q.north]),...control.bases].flatMap(positions)
const walk=(n,k)=>{
 for(let i=0;i<n/mobility(r.gun);i++){
  const prior=p.y
  r.player(1/60,k)
  assert(Math.abs(p.y-prior)<.11,'abrupt change on stairs')
  assert(Math.abs(p.y-deckAt(p.x,p.z,p.y))<.02)
 }
}
assert.equal(roofs.length,2)
let checked=0
for(const roof of roofs){
 const {x,z,h,goal}=roof
 assert.equal(roof.flights.length,2)
 assert.equal(deckAt(x,z),h)
 assert(!free(boxes,x,z,.38,0)&&free(boxes,x,z,.38,h))
 assert.equal(trace(boxes,x,h+1,z,0,-1,0,3),1)
 for(const b of roof.plant){
  assert(!free(boxes,b.x,b.z,.38,h))
  assert(!clear(boxes,{x:b.x-2,z:b.z},{x:b.x+2,z:b.z},h+.8,h+.8))
 }
 // Keep the view into the yard while screening even jumping players at spawn.
 const facing=-Math.sign(x)
 assert(trace(boxes,goal.x,h+1.61,goal.z+.5,facing,-.21,0,12)===12)
 for(let dx=-7;dx<=7;dx++)for(let dz=-7;dz<=7;dz++){
  const at={x:x+dx,z:z+dz}
  const id=nav.idx(at.x,at.z,h)
  if(!nav.grid[id]||nav.height[id]!==h)continue
  assert(nav.flow(goal)[id]<65535)
  for(const pad of starts){
   for(const eye of [1.61,2.96])assert(!clear(boxes,at,pad,h+1.61,eye),JSON.stringify({at,pad,eye}))
   checked++
  }
 }
 for(const f of roof.flights){
  const start=f.point(-1)
  assert.equal(roofAt(f.x,f.z),roof)
  let steps=0
  treads((t,d,y)=>{
   if(d<1)steps++
   const a=f.point(t)
   assert(Math.abs(deckAt(a.x,a.z)-y)<.1)
   assert(Math.abs(trace(boxes,a.x,y+.5,a.z,0,-1,0,1)-.5)<.001)
  })
  assert.equal(steps,34)
  const truck={...f.point(-.05),y:0}
  move(boxes,truck,0,f.s*.15,1.58)
  assert.equal(deckAt(truck.x,truck.z),0)
  r.units=[p];r.spawn(p)
  Object.assign(p,start,{y:0,yaw:f.s>0?Math.PI:0})
  walk(163,{KeyW:true});walk(36,{KeyD:true});walk(24,{})
  assert.equal(p.y,h);assert(Math.abs(x-p.x)<roof.w/2)
  walk(36,{KeyA:true});walk(24,{});walk(166,{KeyS:true})
  assert.equal(p.y,0);assert(dist(p,start)<1)
  r.units=[u];r.spawn(u)
  Object.assign(u,start,{y:0})
  for(const stop of [goal,start]){
   const arrived=()=>dist(u,stop)<1.1&&Math.abs(u.y-(stop.y??0))<.05
   for(let i=0;i<480&&!arrived();i++){
    Object.assign(u,{plan:60,think:60,goal:stop})
    r.bot(u,1/30)
   }
   assert(arrived(),JSON.stringify({start,stop}))
  }
 }
}
assert(checked>80000)
for(const team of [0,1]){
 const live=new Round({seed:43,format:3,team})
 for(const bot of [live.units[13],live.units[29]]){
  const roof=roofs[bot.team]
  live.units=[bot]
  for(let i=0;i<630&&!(bot.y===roof.h&&dist(bot,roof.goal)<1.2);i++){
   bot.think=60;live.bot(bot,1/30)
  }
  assert.equal(bot.goal,roof.goal)
  assert.equal(bot.y,roof.h)
 }
}
for(const [x,z] of [[-35,128],[60,28],[-79,-111],[40,-150]]){
 for(let t=-17;t<=17;t++){
  assert.equal(deckAt(x,z+t),0)
  assert(free(boxes,x,z+t,.4))
 }
}
console.log('Two workshops, four return routes, ramps removed,',checked,'roof-to-spawn pairs screened at both heights.')
