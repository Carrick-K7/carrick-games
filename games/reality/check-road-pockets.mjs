// Keep a legal turning pocket all the way to the far carriageway.
// An extra survey vertex before a stop line is not room to change lanes.
import assert from 'node:assert/strict'
import {db} from './qa/vehicles-scene.mjs'
import {roadGraph,roadRoute} from './dist/sg-directions.js'
import {openLanes,offset,routeOptions} from './dist/sg-rights.js'
const g=roadGraph(),now=Date.UTC(2026,11,21,12)
const cases=[
 // Clementi Road into Clementi Avenue 2. The near side has no exit.
 [{x:-5374.642839004893,z:3656.2284524522356,h:2.909225934342981,road:30105,lane:4},
  {x:-5401.826723403464,z:3711.7039929492835,h:-1.744467525136476,road:51169,lane:1},
  [[30105,4],[51141,2],[51170,1],[51169,1]],24],
 // Paterson Road, Orchard Boulevard, Paterson Road in the other direction.
 [{x:1221.003949004385,z:5073.179513786091,h:-2.440688235703385,road:6,lane:4},
  {x:1211.5489861523552,z:5067.313668213467,h:.7983844463175989,road:5455,lane:3},
  [[6,4],[5177,5],[5455,3]],16]
]
let correct=0,denied=0
const detours=[]
for(const mode of ['taxi','bus','car'])for(const [from,to,expected,allowed]of cases){
 const o=routeOptions({mode,now})
 const options={mode,now,radius:.5,maxMetres:260}
 const path=roadRoute(from,to,options)
 assert(path,mode+' '+from.road)
 const trace=[]
 for(const leg of path.legs){
  assert(leg.choices&1<<leg.lane)
  assert(openLanes(db.roads[leg.id],leg.m,o)&1<<leg.lane)
  if(leg.id!==trace.at(-1)?.[0]||leg.lane!==trace.at(-1)[1])trace.push([leg.id,leg.lane])
 }
 assert.deepEqual(trace,expected)
 const enter=path.legs.findLast(p=>p.id===from.road)
 assert.equal(enter.choices,allowed)
 const a=g.arc(enter.arc)
 for(let lane=0;lane<5;lane++){
  const side=offset(a.w,lane),d=a.l-2.8
  const p={x:a.x+a.u*d+a.v*side,z:a.z+a.v*d-a.u*side,road:a.id,h:Math.atan2(a.u,-a.v),lane}
  const plan=roadRoute(p,to,options)
  if(allowed&1<<lane){
   assert.equal(plan?.legs[0].lane,lane)
   assert.equal(plan.legs[1].lane,expected[1][1]+lane-4)
   correct++
  }else{
   assert(!plan,'late turn '+[a.id,lane,mode])
   const longer=roadRoute(p,to,{...options,maxMetres:20000})
   assert(longer&&longer.total>450)
   const [first,across,exit]=longer.legs
   assert.equal(first.lane,lane)
   if(a.id===30105){
    assert.deepEqual([across.id,across.lane,exit.id],[51141,lane,136517])
   }else if(lane===3){
    assert.deepEqual([across.id,across.lane,exit.id],[5177,4,58498])
   }else assert.equal(across.id,51143)
   detours.push(Math.round(longer.total))
   denied++
  }
 }
}
assert.deepEqual([correct,denied],[9,21])
console.log('Divided intersection pockets',{correct,denied,detours})
