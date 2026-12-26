// Test the expanded graph independently, against the original node ID
// evidence. Preserve every legacy ID and compare same-position aliases.
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {db} from './qa/vehicles-scene.mjs'
import {onLand} from './qa/roads-ground.mjs'
import {junctionKey,inBlock,dry,drivingDeck} from './dist/sg-net.js'
import {routeOptions,openLanes,wayOpen,controlOpen,advanceTurn} from './dist/sg-rights.js'
import {roadGraph,nextArcs,roadRoute} from './dist/sg-directions.js'
const read=p=>JSON.parse(gunzipSync(readFileSync(p)))
const proof=read('qa/roads-open.json.gz'),baseline=read('dist/validation/junctions.json.gz')
assert.equal(proof.date,baseline.timestamp)
const refs=[...baseline.refs,...proof.priorityRefs,...proof.refs]
assert.equal(baseline.refs.length,143584)
assert.equal(proof.priorityRefs.length,479)
assert.equal(db.accessStart,144063)
assert.equal(proof.stats.ways,17870)
assert.equal(db.roads.length,161933)
assert.equal(db.roads.length,refs.length)
assert.equal(new Set([...proof.ids,...Object.values(proof.rejected).flat()]).size,30417)
assert.deepEqual(db.roads.slice(db.accessStart).map(w=>w.spur),proof.ids)
assert(proof.stats.samples>47000000&&proof.stats.compared>11000)
const keys=new Map(),nodes=new Map()
for(const [i,list] of refs.entries()){
 const w=db.roads[i]
 assert.equal(w[8],i)
 assert.equal(w[5].length,list.length*2)
 let n=0
 for(let j=0;j<list.length;j++){
  n+=list[j]
  const k=junctionKey(w,2*j)
  assert.equal(nodes.get(n)??k,k,'source node lost '+n)
  assert.equal(keys.get(k)??n,n,'merged unrelated nodes at '+i+'/'+j)
  nodes.set(n,k)
  keys.set(k,n)
 }
}
const now=Date.UTC(2026,11,21,12)
const car=routeOptions({now}),taxi=routeOptions({now,mode:'taxi'}),bus=routeOptions({now,mode:'bus'})
const catalog=new Map(db.roads.slice(db.accessStart).map(w=>[w.spur,w]))
const graph=roadGraph()
function exits(id,o){
 const w=db.roads[id],a=graph.arc(graph.base[id]+w[5].length-4)
 const moves=new Set()
 nextArcs(graph,a,advanceTurn(0,id),o,b=>moves.add(b.id))
 return moves
}
// Buona Vista terminal, mapped parking aisle exclusively for buses.
const bv=catalog.get(541952747)
assert(bv&&bv[3]&1&&bv[3]&16)
assert(wayOpen(bv,1,bus)&&!wayOpen(bv,-1,bus))
for(const o of [car,taxi]){
 assert(!wayOpen(bv,1,o)&&!wayOpen(bv,1,{...o,local:true}))
 assert(!exits(143754,o).has(bv[8]))
}
assert(exits(143754,bus).has(bv[8]))
assert(exits(bv[8],bus).has(5055))
const r=roadRoute({x:-3121.3,z:4524.35,road:143754,h:-1.78},{x:-3169.4,z:4560.8,road:5055,h:-2.91},
 {mode:'bus',now,radius:5})
assert(r&&r.legs.some(p=>p.id===bv[8])&&r.total>60&&r.total<100)
const morning=(oid,month,d,h,m)=>wayOpen(catalog.get(oid),1,routeOptions({mode:'car',now:Date.UTC(2026,month-1,d,h,m),local:true}))
for(const [d,h,m,ok] of [[24,10,8,true],[25,9,59,true],[25,10,0,false],[25,10,29,false],
 [25,10,30,true],[25,10,59,true],[25,11,0,false],[25,11,30,true],[26,11,1,true]]){
 assert.equal(morning(645261496,9,d,h,m),ok,'specific closure '+[d,h,m])
}
assert(morning(196047158,12,21,22,29)&&!morning(196047158,12,21,22,30))
assert(!morning(196047158,12,22,4,59)&&morning(196047158,12,22,5,0))
// A destination-only gate joins the public street to the aisle. Enter
// and depart on the actual driving side, then repeat after it is closed.
for(const m of [1,-1]){
 const a={x:4023,z:3953,h:m===1?-2.34:.8,road:70876}
 const b={x:4047,z:3999,h:m===1?2.44:-.7,road:catalog.get(196047158)[8]}
 const ends=m===1?[a,b]:[b,a]
 const q=roadRoute(...ends,{mode:'car',now,radius:4,maxMetres:140})
 assert(q&&q.total>50&&q.total<80)
 assert(q.legs.some(p=>p.id===139790)&&q.legs.some(p=>p.id===catalog.get(643728689)[8]))
 assert(!roadRoute(...ends,{mode:'car',now:Date.UTC(2026,11,21,23),radius:4,maxMetres:140}))
}
let samples=0,lanes=0,local=0,through=0,pickups=0
const byNode=new Map(),seen=new Set(),queue=[]
for(const w of db.roads.slice(db.accessStart)){
 assert.equal(w.traffic,proof.levels[w[8]-db.accessStart])
 assert(w.traffic>0)
 if(w.area){
  ++local
  for(const o of [car,taxi,bus])assert(!wayOpen(w,1,o),'no through traffic in aisles')
 }else ++through
 for(const m of [1,-1])for(const base of [car,taxi,bus]){
  const o={...base,local:true}
  if(!wayOpen(w,m,o))continue
  assert(w.traffic&o.bit)
  assert(m===1||!(w[3]&1))
  assert(openLanes(w,m,o))
  lanes++
 }
 const a=w[5]
 for(let j=0;j<a.length;j+=2){
  const k=junctionKey(w,j)
  if(!byNode.has(k))byNode.set(k,[])
  byNode.get(k).push(w)
  if(j===0)continue
  const dx=a[j]-a[j-2],dz=a[j+1]-a[j-1],l=Math.hypot(dx,dz),h=Math.atan2(dx,-dz)
  assert(l>.02)
  for(let i=0,n=Math.ceil(l/.85);i<=n;i++){
   const x=a[j-2]+dx*i/n,z=a[j-1]+dz*i/n
   // The additional lanes now share raised and underground approaches.
   // Obtain the longitudinal height from the compiled lane itself, then
   // independently resolve the drivable deck at this position.
   let y=0
   if(w.deck){
    const at=w.offsets[j/2-1]+l*i/n
    const strip=w.deck.find(s=>s[8]+s[5]>=at-.00001)
    assert(strip)
    y=strip[6]+(strip[7]-strip[6])*(at-strip[8])/strip[5]
   }
   const match=drivingDeck(x,z,y,h)
   assert(match&&Math.abs(match.elev-y)<.05,'wrong access level '+[w[8],x,z,y,match?.elev])
   for(let q=0;q<w[2];q++){
    const shift=w[1]*.05-(q+.5)*w[1]*.1/w[2]
    const margin=w.traffic===4?1.31:.98
    for(const extra of [-margin,0,margin]){
     const u=x+dz*(shift+extra)/l,v=z-dx*(shift+extra)/l
     assert(!inBlock(u,v,y)&&onLand(u,v),'building or water at '+w.spur)
     if(!(++samples%4001))assert(dry(u,v))
    }
   }
  }
 }
}
for(let i=0;i<db.accessStart;i++){
 const w=db.roads[i]
 if(w[0]===7)continue
 for(let j=0;j<w[5].length;j+=2){
  const k=junctionKey(w,j)
  if(!byNode.has(k)||seen.has(k))continue
  const allowed=[car,taxi,bus].map(o=>({...o,local:true})).some(o=>controlOpen(k,o)&&wayOpen(w,1,o))
  if(allowed){seen.add(k);queue.push(k);pickups++}
 }
}
const connected=new Set()
for(let i=0;i<queue.length;i++)for(const w of byNode.get(queue[i])){
 if(connected.has(w))continue
 connected.add(w)
 for(let j=0;j<w[5].length;j+=2){
  const k=junctionKey(w,j)
  if(!seen.has(k)){seen.add(k);queue.push(k)}
 }
}
assert.equal(connected.size,catalog.size,'all additional components require a real junction')
assert.equal(local,proof.stats.parking)
assert.equal(through,proof.stats.through)
console.log('Expanded Singapore roads',db.roads.length,'source nodes',nodes.size,
 'local',local,'through',through,'open mode directions',lanes,'roots',pickups,'samples',samples)
