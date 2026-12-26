// Repeated stop-line arrows are not a prohibition on an earlier pocket.
// Test the incoming lane, the other branch, the prohibited approach and
// the actual route needed if the driver missed the last merge point.
import assert from 'node:assert/strict'
import {db} from './qa/vehicles-scene.mjs'
import {roadGraph,nextArcs,roadRoute} from './dist/sg-directions.js'
import {advanceTurn,arrows,offset,routeOptions,slipApproach,turnOpen,wayOpen} from './dist/sg-rights.js'
const now=Date.UTC(2026,11,21,12),g=roadGraph()
const plans=['car','taxi','bus'].map(mode=>routeOptions({now,mode}))
const cases=[
 [-105274,28922,-28893,[3,6]],
 [-142640,35117,-104743,[7]],
 [49776,44721,14994,[5,4]]
]
const {abs,sign,min,atan2}=Math
function arrival(id){
 return g.arc(id>0?g.base[id+1]-2:g.base[-id]+1)
}
function links(a,o){
 const result=new Map()
 nextArcs(g,a,advanceTurn(0,a.id),o,(b,_,mask)=>result.set(b.m*b.id,{b,mask}))
 return result
}
function at(a,t,lane){
 const side=offset(a.w,lane)
 return {x:a.x+t*a.u+side*a.v,z:a.z+t*a.v-side*a.u,road:a.id,h:atan2(a.u,-a.v),lane}
}
const detours=[]
let allowed=0,denied=0
for(const [id,slip,continuation,expect]of cases){
 const a=arrival(id)
 assert.equal(slipApproach(abs(id)),sign(id))
 assert.deepEqual(arrows(a.w,a.m),expect)
 for(const o of plans){
  const moves=links(a,o)
  assert.equal(moves.get(slip)?.mask,1)
  assert.equal(moves.get(continuation)?.mask,(1<<expect.length)-1)
  const back=arrival(-continuation)
  assert(!links(back,o).has(slip),'forbidden approach '+back.id)
  const {b}=moves.get(slip)
  const x=min(3,a.l*.45),y=min(3,b.l*.45)
  const opt={mode:o.mode,now,radius:.1,maxMetres:x+y+.001}
  const target=at(b,y,0),direct=roadRoute(at(a,a.l-x,0),target,opt)
  assert.deepEqual(direct?.legs.map(p=>p.arc),[a.i,b.i])
  ++allowed
  if(expect.length===1)continue
  const wrong=at(a,a.l-x,1)
  assert(!roadRoute(wrong,target,opt))
  ++denied
  // The only upstream land connection at Woodlands Link comes from
  // a private site. Regain the downstream carriageway on Avenue 9
  // instead of cutting through the gates or taking a prohibited turn.
  let destination=target
  if(id===-105274){
   assert(!wayOpen(db.roads[28929],-1,o))
   assert(!wayOpen(db.roads[28928],-1,o))
   assert(!links(arrival(24188),o).has(-105274))
   destination=at(g.arc(g.base[31499]+6),1,0)
   const via=roadRoute(at(a,a.l-x,0),destination,{...opt,maxMetres:100})
   assert.equal(via?.legs[1].id,slip)
  }
  const route=roadRoute(wrong,destination,{...opt,maxMetres:20000})
  assert(route&&route.total>x+y+30,'missing legal detour '+[id,o.mode])
  assert.equal(route.legs[1].id,abs(continuation))
  assert.equal(route.legs.at(-1).id,destination.road)
  detours.push([id,o.mode,Math.round(route.total)])
 }
}
const [car,taxi,bus]=plans
for(const o of [car,taxi]){
 assert(!wayOpen(db.roads[139315],1,o))
 assert(!wayOpen(db.roads[17689],1,o))
}
assert.equal(links(arrival(139315),bus).get(17689)?.mask,1)
assert.equal(links(arrival(139315),bus).get(139317)?.mask,1)
for(const o of plans){
 const a=arrival(130435)
 assert(!turnOpen(a.w,a.to,a.m,db.roads[130434],1,advanceTurn(0,130435),o))
}
console.log('Service slip approaches',{allowed,denied,detours})
