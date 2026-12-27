// The IDs here are independent map references. The compiler never changes
// these fixtures. Run from games/reality with the installed app dependencies.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {db} from './qa/vehicles-scene.mjs'
import {junctionKey,marks,parking,distTo,point,drivingDeck} from './dist/sg-net.js'
import {routeOptions,wayOpen,controlOpen,advanceTurn,turnOpen,openLanes} from './dist/sg-rights.js'
import {nextArcs,roadGraph,roadRoute} from './dist/sg-directions.js'
import {serviceRoad} from './dist/sg-service.js'
import {taxiLanding} from './dist/sg-landing.js'
const read=file=>JSON.parse(gunzipSync(readFileSync(file)))
const ref=read('dist/validation/lineage.json.gz').roads
const relations=read('qa/roads-relations.json.gz')
ref.push(...relations.supplement)
assert.equal(relations.date,'2026-12-16T21:21:18Z')
const all=new Set(Object.values(relations.relationIds).flat())
const added=new Set(relations.accessRelations)
assert.equal(added.size,11998)
assert.deepEqual([...added].filter(id=>!all.has(id)),[])
assert.equal(all.size-added.size,89824)
assert.equal(relations.supplement.length,479)
assert.deepEqual(relations.supplement.slice(0,3),[54139196,74476531,74549004])
const byOSM=id=>{
 const i=ref.indexOf(id)
 assert(i>=0,id)
 return db.roads[i]
}
const now=Date.UTC(2026,11,21,8)
const at=(mode='car',h=8,m=0,d=21)=>routeOptions({mode,now:Date.UTC(2026,11,d,h,m)})
const car=at(),taxi=at('taxi'),bus=at('bus'),foot=at('foot')
const access=(id,m,o)=>wayOpen(byOSM(id),m,o)
assert(!access(22732933,1,car)&&access(22732933,-1,foot),'pedestrian street')
assert(!access(527969754,1,car)&&access(527969754,1,taxi)&&!access(527969754,-1,taxi),'taxi exception')
assert(!access(23825791,1,bus)&&access(23825791,1,car),'bus restriction')
for(const id of [644880602,644880601,644881180])assert(!access(id,1,taxi)&&access(id,1,bus),'Airline Road permit area')
assert(!access(461216621,1,bus)&&access(461216621,1,car),'2.4 m clearance')
assert(!access(34240330,-1,car)&&access(34240330,-1,at('car',8,0,19)),'weekday one-way')
assert(access(464804554,-1,at('car',12,59))&&!access(464804554,-1,at('car',13,0)))
assert(!access(464804554,-1,at('car',13,44))&&access(464804554,-1,at('car',13,45)))
assert(access(173767691,1,car)&&!access(173767691,1,at('car',8,0,25)),'PH closure')
for(const [day,h,m,ok]of [[21,18,59,true],[21,19,0,false],[22,2,59,false],[22,3,0,true],[25,15,0,false],[26,14,59,true],[26,15,0,false]]){
 assert.equal(access(479529434,1,at('car',h,m,day)),ok,'Boon Tat '+[day,h,m])
 assert.equal(access(479529434,1,at('foot',h,m,day)),!ok,'foot:conditional')
}
for(const w of db.roads.slice(143584,144063)){
 assert(wayOpen(w,1,bus))
 assert(!wayOpen(w,1,taxi)&&!wayOpen(w,-1,car))
}
const bol=byOSM(9585771),alex=byOSM(16685932)
assert.equal(openLanes(bol,1,at('car',7,29)),31)
assert.equal(openLanes(bol,1,at('car',7,30)),30)
assert.equal(openLanes(bol,1,at('taxi',22,59,19)),30)
assert.equal(openLanes(bol,1,at('car',23,0,19)),31)
assert.equal(openLanes(bol,1,at('car',8,0,20)),31)
assert.equal(openLanes(bol,1,at('car',8,0,25)),31)
for(const [h,m,closed] of [[7,29,false],[7,30,true],[9,30,false],[17,0,true],[20,0,false]]){
 assert.equal(openLanes(alex,1,at('taxi',h,m)),closed?6:7,'Alexandra Road')
 assert.equal(openLanes(alex,1,at('bus',h,m)),7)
}
const palawan=db.roads[34709]
assert.equal(db.names[palawan[4]],'Palawan Beach Walk')
assert(!controlOpen(junctionKey(palawan,palawan[5].length-2),car),'closed gate')
assert(!serviceRoad({...parking(272.68,11186.3),elev:.073},()=>.21,now))
function turn(f,j,t,o,d=1,m=1){
 const w=byOSM(f),v=byOSM(t)
 return turnOpen(w,j===-1?w[5].length-2:j,m,v,d,advanceTurn(0,w[8]),o)
}
assert(!turn(474467369,-1,45065627,car)&&turn(474467369,-1,45065627,bus),'Fort Road bus exception')
assert(!turn(594262582,-1,594262590,car)&&turn(594262582,-1,594262590,taxi),'Clementi PSV exception')
assert(!turn(572409118,0,718260599,car,1,-1)&&turn(572409118,0,718260599,at('car',9),1,-1))
assert(!turn(676587727,-1,669033839,at('car',13),-1)&&turn(676587727,-1,669033839,at('car',13,0,25),-1))
// Both halves of divided source relation 8932097 appear in *both*
// roles. Forbidding the Cartesian product closes Nanyang Drive to 179.
// Both 8945505 and 8971042 had a missing member in the old road list.
assert.equal(relations.relationIds.splitReversal.filter(id=>![8945505,8971042].includes(id)).length,16)
for(const id of [8945505,8971042])assert(relations.relationIds.splitReversal.includes(id))
assert.equal(relations.relationIds.splitReversal.length,18)
assert(relations.relationIds.splitReversal.includes(8932097))
for(const o of [car,bus,taxi]){
 assert(turn(699889832,-1,1498112810,o))
 assert(turn(1498112810,0,699889832,o,-1,-1))
 assert(!turn(699889832,-1,699889832,o,-1))
 assert(!turn(1498112810,0,1498112810,o,1,-1))
}
// Changing Thomson Road to the opposite carriageway via Novena Rise
// would be a prohibited U-turn (relation 3472872). Another approach to
// exactly the same final pair of ways may take that exit.
const incoming=byOSM(764062835),via=byOSM(258733507),out=byOSM(258736324)
const context=advanceTurn(advanceTurn(0,incoming[8]),via[8])
assert(!turnOpen(via,2,1,out,1,context,car))
assert(turnOpen(via,2,1,out,1,advanceTurn(0,via[8]),car))
assert(!turnOpen(via,2,1,via,-1,context,car))
const spawn=slug=>{
 const m=marks.find(t=>t.slug===slug),r=parking(m.x,m.z)
 return {x:r.x,z:r.z,h:r.h,elev:r.elev+.073}
}
const graph=roadGraph()
let routes=0,arcs=0,metres=0,samples=0
for(const [f,t] of [['boonlay','ntu'],['ntu','boonlay'],['bay','merlion'],['merlion','bay'],
 ['bay','changi'],['changi','bay'],['jurong','raffles'],['woodlands','changi'],
 ['tuas','woodlands'],['tuas','changi'],['changi','tuas'],['orchard','tampines']]){
 const a=spawn(f),b=spawn(t),trip=roadRoute(a,b,{now})
 assert(trip&&trip.total>=distTo(a,b)-8,f+' → '+t)
 assert(distTo(a,trip.start)<3.1&&distTo(b,trip.end)<3.1)
 assert(trip.path.every(Number.isFinite))
 let state,prior
 for(const p of trip.legs){
  assert(p.choices&1<<p.lane)
  const edge=graph.arc(p.arc)
  assert.equal(edge.id,p.id)
  if(prior){
   assert.equal(junctionKey(prior.w,prior.to),junctionKey(edge.w,edge.from))
   let found=false
   nextArcs(graph,prior,state,car,(next,context)=>{
    if(next.i===edge.i){state=context;found=true}
   })
   assert(found)
  }else state=advanceTurn(0,edge.id)
  prior=edge
  arcs++
 }
 // Validate the new lane path against the actual driving surface and
 // previous deck, including the return on the opposite carriageway.
 let y=trip.start.elev,last=null
 for(let d=0;d<trip.total;d+=.7){
  const p=point(trip.seg,d),deck=drivingDeck(p.x,p.z,y,p.h,last)
  assert(deck&&Math.abs(deck.elev-y)<.25,f+' → '+t+' lost surface at '+d)
  y=deck.elev;last=deck.s;samples++
 }
 assert(Math.abs(y-trip.end.elev)<.25,'wrong floor on arrival')
 routes++;metres+=trip.total
}
const counter=spawn('gb')
assert(!roadRoute({...counter,h:counter.h+Math.PI,road:101185},spawn('ntu'),{now}),'wrong-way departure')
for(const slug of ['ntu','adm','bl7','gb','gaia']){
 const c=spawn(slug),t=serviceRoad(c,()=>.21,now)
 assert(t&&t.total>215&&t.total<2650,slug)
 assert.deepEqual(t.landing,taxiLanding(t.end))
 assert(Math.hypot(t.path.at(-2)-t.end.x,t.path.at(-1)-t.end.z)<.01)
 assert.equal(t.drop,db.names[db.roads[t.end.road][4]])
}
console.log('Singapore directed routes',routes,arcs,'arcs',Math.round(metres),'m',samples,'deck samples, five kerb fares')
