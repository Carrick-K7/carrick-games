// Every formerly orphaned expressway arm must still be addressable from
// the correct approach, without unlocking the other side of the fork.
import assert from 'node:assert/strict'
import {db} from './qa/vehicles-scene.mjs'
import {roadGraph,nextArcs,roadRoute} from './dist/sg-directions.js'
import {advanceTurn,routeOptions,wayOpen,laneCount,arrows,offset,turnOpen} from './dist/sg-rights.js'

const g=roadGraph(),now=Date.UTC(2026,11,21,12)
const car=routeOptions({now})
// Incoming, restored branch, lane bitset from left, other branch, bitset.
// Ang Mo Kio Avenue 3 permits a right turn at the near and far carriageway.
// Retain the restriction on a through crossing from the opposite approach.
const cases=[
 [119361,29,7,30835,24],[61902,84,14,55495,1],[13490,884,1,60600,1],
 [61004,2640,6,58855,1],[91723,3036,12,122667,3],[3393,3394,3,56227,7],
 [92673,3886,2,29442,1],[98226,4085,6,15011,1],[11833,6957,2,92715,1],
 [97719,7170,2,93280,1],[89155,7217,2,11951,1],[92619,7894,1,62312,3],
 [59852,7896,1,59851,7],[111991,8016,6,3979,1],[110028,9606,6,2395,1],
 [31077,9652,3,1189,1],[1262,13483,3,8290,1],[93277,14276,2,92776,3],
 [59504,14290,3,6184,4],[16352,16333,2,16350,1],[92911,16356,6,16355,1],
 [16363,16368,6,16338,1],[31994,16659,2,16649,1],[92260,21859,1,36771,14],
 [90413,32501,3,14285,1],[4352,91413,6,1851,1],[29175,101268,3,29176,12],
 [104241,104242,6,104245,3],[31038,107928,3,107930,4],[58631,117761,2,100476,1],
 [63306,118921,2,64571,3],[123905,123753,2,123754,1],[61260,130375,3,103710,1],
 [93071,135789,1,93071,7],[9501,136159,1,24707,3],[5690,141353,6,3933,3]
]
const place=(q,t,lane)=>{
 const side=offset(q.w,lane)
 return {x:q.x+q.u*t+q.v*side,z:q.z+q.v*t-q.u*side,h:Math.atan2(q.u,-q.v),road:q.id,lane}
}
let passes=0,rejects=0
for(const [id,left,one,right,two]of cases){
 const w=db.roads[id],s=db.roads[left]
 const end=w[5].findIndex((x,j)=>!(j%2)&&x===s[5][0]&&w[5][j+1]===s[5][1])
 assert(end>=2)
 const a=g.arc(g.base[id]+end-2),arms=new Map()
 nextArcs(g,a,advanceTurn(0,id),car,(b,state,lanes)=>arms.set(b.id,{b,lanes}))
 assert.equal(arms.size,2,id)
 assert.equal(one|two,(1<<laneCount(w,1))-1,id)
 for(const [out,mask]of [[left,one],[right,two]]){
  assert.equal(arms.get(out)?.lanes,mask,id+' → '+out)
  const b=arms.get(out).b
  const d=Math.min(3,a.l*.43),e=Math.min(3,b.l*.43)
  for(let lane=0;lane<laneCount(w,1);lane++){
   const from=place(a,a.l-d,lane),to=place(b,e,0)
   const path=roadRoute(from,to,{now,radius:.15,maxMetres:d+e+.001})
   if(mask&1<<lane){
    assert(path,id+' / '+lane+' → '+out)
    assert.deepEqual(path.legs.map(r=>r.arc),[a.i,b.i])
    assert.equal(path.legs[0].lane,lane)
    passes++
   }else{
    assert(!path,'illegal short cut '+id+' / '+lane+' → '+out)
    rejects++
   }
  }
 }
}
assert.equal(cases.length,36)
for(const mode of ['car','taxi','bus']){
 const o=routeOptions({mode,now,local:true})
 for(const id of [32911,141036]){
  const w=db.roads[id]
  assert(wayOpen(w,1,o)&&!wayOpen(w,-1,o))
  assert.equal(laneCount(w,1),w[2])
 }
 const t=db.roads[141036]
 assert(!turnOpen(t,0,-1,db.roads[13644],1,advanceTurn(0,141036),o))
 const prior=advanceTurn(advanceTurn(0,15422),3393)
 assert(!turnOpen(db.roads[3393],2,1,db.roads[3394],1,prior,o))
 assert(!turnOpen(db.roads[58153],2,1,db.roads[3394],1,advanceTurn(0,58153),o))
}
assert.deepEqual(arrows(db.roads[32911],1),[6,4])
assert(wayOpen(db.roads[32911],-1,routeOptions({now,mode:'foot'})))
console.log({forks:cases.length,passes,rejects})
