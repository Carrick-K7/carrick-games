// Start at the approach in each individual lane and lock the destination
// to one outgoing arm. A later, longer detour cannot pass this short test.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {db} from './qa/vehicles-scene.mjs'
import {roadGraph,roadRoute,nextArcs} from './dist/sg-directions.js'
import {openLanes,wayOpen,advanceTurn,routeOptions,offset,arrows} from './dist/sg-rights.js'
import {decodeRefs} from './qa/crossings.mjs'
const read=p=>JSON.parse(gunzipSync(readFileSync(p)))
const {ways,nodes}=read('qa/roads-motorway-nodes.json.gz')
const refs=decodeRefs(read('dist/validation/junctions.json.gz'),read('qa/roads-open.json.gz'))
const g=roadGraph(),now=Date.UTC(2026,11,21,12)
const plans=['car','taxi','bus'].map(mode=>routeOptions({mode,now}))
const {min,atan2,round}=Math
const point=(a,t,lane)=>{
 const r=offset(a.w,lane)
 return {x:a.x+a.u*t+a.v*r,z:a.z+a.v*t-a.u*r,road:a.id,h:atan2(a.u,-a.v),lane}
}
let signed=0,unnumbered=0,arms=0,correct=0,denied=0
const unmatched=[],seen=new Set()
function fork(id,j,o){
 const a=g.arc(g.base[id]+j-2)
 assert.equal(a.to,j)
 const moves=[]
 if(wayOpen(a.w,1,o))nextArcs(g,a,advanceTurn(0,id),o,(b,history,mask,angle)=>{
  moves.push({b,mask,angle})
 })
 moves.sort((u,v)=>u.angle-v.angle)
 return {a,moves}
}
function replay(a,moves,o){
 const bits=openLanes(a.w,1,o)
 const [l,r]=moves.map(m=>m.mask)
 assert.equal(moves.length,2)
 assert.equal(l|r,bits)
 assert.equal(l&(l+1),0)
 assert.equal((bits^r)&((bits^r)+1),0)
 assert.notEqual(l,r)
 const d=min(a.l*.425,2.5)
 assert(d>.05)
 for(const {b,mask}of moves){
  ++arms
  const t=min(b.l*.425,2.5),first=openLanes(b.w,b.m,o)
  const end=point(b,t,31-Math.clz32(first&-first))
  for(let lane=0;lane<a.w[2];lane++)if(bits&1<<lane){
   const from=point(a,a.l-d,lane)
   const path=roadRoute(from,end,{mode:o.mode,now,radius:.1,maxMetres:d+t+.002})
   if(mask&1<<lane){
    assert.deepEqual(path?.legs.map(p=>p.arc),[a.i,b.i],o.mode+' '+[a.id,b.id,lane])
    assert.equal(path.legs[0].lane,lane)
    correct++
   }else{
    assert(!path,'crossing a taper from '+[o.mode,a.id,b.id,lane])
    denied++
   }
  }
 }
}
for(const [node,x,z,tags,incident]of nodes){
 assert(!seen.has(node));seen.add(node)
 let hits=0
 for(const [id,j]of incident){
  const w=db.roads[id]
  assert.equal(refs[id][j/2],node)
  assert.equal(round(w[5][j]*10),x)
  assert.equal(round(w[5][j+1]*10),z)
  assert.equal(ways[id][1]['turn:lanes']||'',w.sg[1]||'')
  if(!j)continue
  const {a,moves}=fork(id,j,plans[0])
  if(moves.length<2)continue
  if(tags.ref)signed++
  else unnumbered++
  hits++
  for(const o of plans){
   const f=fork(id,j,o)
   assert.deepEqual(f.moves.map(m=>m.b.id),moves.map(m=>m.b.id))
   replay(a,f.moves,o)
  }
 }
 if(!hits&&tags.ref)unmatched.push(node)
}
assert.equal(signed,216)
assert.equal(unnumbered,36)
assert.deepEqual(unmatched,[5726594740,10796879481,10796929257])
assert.deepEqual(arrows(db.roads[4513],1),[1,2,2,2])
assert.deepEqual(arrows(db.roads[141691],1),[2,2,4])
// Combine left/straight markings through the first carriageway.
// In Joo Koon only the first lane can reach the early side slip.
const other=[
 [397,12,1,14],[9304,8,3,6],[14383,8,3,6],[17699,6,1,63],
 [29672,2,1,6],[34834,6,1,14],[56576,4,3,14],[63099,2,3,14],
 [91599,4,1,14],[98106,8,1,14],[100147,2,3,4],[141691,2,3,4]
]
for(const [id,j,left,right]of other)for(const o of plans){
 const {a,moves}=fork(id,j,o)
 assert.deepEqual(moves.map(t=>t.mask),[left,right])
 replay(a,moves,o)
}
for(const [id,j,l,r]of [[92905,2,7,28],[112431,2,3,14],[2234,34,1,7],[2234,50,1,7],[12254,2,7,12]]){
 assert.deepEqual(fork(id,j,plans[0]).moves.map(t=>t.mask),[l,r])
}
// An unspecified movement beside a designated slip lane may not
// jump across that lane at the gore. Check all such tagged forks.
let blank=0
for(const [,,,,incident] of nodes)for(const [id,j] of incident){
 if(!j||!ways[id][1]['turn:lanes']?.includes('none'))continue
 const {a,moves}=fork(id,j,plans[0])
 if(moves.length!==2)continue
 const signs=arrows(a.w,1)
 if(!signs)continue
 const left=signs.reduce((bits,value,i)=>bits|((value&1)<<i),0)
 const through=signs.reduce((bits,value,i)=>bits|((value===0||(value&2)?1:0)<<i),0)
 assert.deepEqual(moves.map(r=>r.mask),[left,through],String(id))
 assert.equal(moves[0].b.w[2],signs.filter(s=>s&1).length)
 blank++
}
assert.equal(blank,13)
assert.deepEqual([arms,correct,denied],[1584,3540,3000])
console.log('Motorway branches',{signed,unnumbered,adjacent:other.length,arms,correct,denied})
