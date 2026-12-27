// Segregated U-turns must use the connector and finish facing the other
// way. A median is not a licence to reverse a directed edge in place.
import assert from 'node:assert/strict'
import {db} from './qa/vehicles-scene.mjs'
import {roadGraph,nextArcs,roadRoute} from './dist/sg-directions.js'
import {advanceTurn,arrows,offset,oneDirection,openLanes,routeOptions,wayOpen} from './dist/sg-rights.js'
const now=Date.UTC(2026,11,21,12),g=roadGraph()
const {min,abs,atan2,PI}=Math
// Approach, required arm, first opposing section (may be part of the
// U itself instead of the next surveyed road), lane mask from the left.
const cases=[
 [26613,57861,57861,4],[31078,107812,109673,2],[31282,16298,115114,8],
 [31914,45756,61613,8],[31961,31932,11531,8],[33083,34935,34935,4],
 [37227,32871,33611,8],[38843,22806,38842,8],[48278,93476,42220,4],
 [50684,102342,126535,2],[55680,94009,106673,8],[55689,30630,30630,8],
 [57986,92666,126678,8],[58906,9242,9837,4],[60990,36092,40925,16],
 [63089,92717,124310,4],[63399,130956,135316,16],[63692,31519,8688,4],
 [64787,94558,56134,1],[88072,112190,113794,4],[89975,113495,37143,8],
 [91456,27050,27050,4],[92126,28515,34638,8],[92427,8915,9189,4],
 [92777,52139,92765,4],[93546,3431,3431,4],[94178,25653,93568,4],
 [113942,33781,90910,8],[125549,35200,35200,8]
]
const point=(a,t,lane)=>{
 const r=offset(a.w,lane)
 return {x:a.x+a.u*t+a.v*r,z:a.z+a.v*t-a.u*r,road:a.id,h:atan2(a.u,-a.v),lane}
}
let legal=0,wrong=0,visited=0
const lengths=[],restricted=[]
for(const [id,arm,end,mask]of cases){
 const w=db.roads[id],paint=arrows(w,1)
 assert.equal(paint.reduce((m,n,i)=>n&8?m|1<<i:m,0),mask)
 for(const mode of ['car','taxi','bus']){
  const o=routeOptions({mode,now})
  if(!wayOpen(w,1,o)||!wayOpen(db.roads[arm],1,o)){
   assert.equal(mode,'bus')
   restricted.push(arm)
   continue
  }
  let entry
  for(let i=g.base[id];i<g.base[id+1];i+=2){
   const a=g.arc(i)
   nextArcs(g,a,advanceTurn(0,id),o,(b,ctx,lanes,h)=>{
    assert.notEqual(b.i,i^1)
    if(id===50684&&b.id===102341)assert.equal(lanes,1)
    if(b.id!==arm)return
    assert.equal(lanes,mask,id+' to '+arm)
    entry={a,b,ctx,h}
   })
  }
  assert(entry,'missing '+[mode,id,arm])
  const {a,b,ctx,h}=entry
  const before=min(3,a.l*.44),after=min(3,b.l*.44),to=point(b,after,0)
  for(let lane=0;lane<paint.length;lane++){
   if(!(openLanes(w,1,o)&1<<lane))continue
   const from=point(a,a.l-before,lane)
   const path=roadRoute(from,to,{now,mode,radius:.1,maxMetres:before+after+.001})
   if(mask&1<<lane){
    assert.deepEqual(path?.legs.map(l=>l.arc),[a.i,b.i],mode+' '+id)
    legal++
   }else{
    assert(!path,'wrong lane '+[id,lane])
    wrong++
   }
  }
  const walk=[[b,ctx,0,h]],seen=new Set()
  let found
  while(walk.length){
   const [p,history,d,turn]=walk.shift()
   if(seen.has(p.i)||d>110)continue
   seen.add(p.i);visited++
   if(p.id===end&&oneDirection(p.w)&&p.u*a.u+p.v*a.v<-.7&&abs(turn-PI)<.72){
    found=d
    break
   }
   nextArcs(g,p,history,o,(q,v,lanes,delta)=>{
    assert(lanes&&q.i!==(p.i^1))
    if(delta>-.56&&q.w[0]!==6)walk.push([q,v,d+p.l,turn+delta])
   })
  }
  assert(found>4,'missing opposite carriageway '+[id,arm,end,mode])
  lengths.push(found)
 }
}
assert.deepEqual(restricted,[30630,130956,52139])
assert.equal(legal,84)
assert.equal(wrong,201)
console.log('Separated reversals',{sites:cases.length,legal,wrong,visited,shortest:min(...lengths),longest:Math.max(...lengths)})
