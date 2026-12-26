// Run on the full game database. The government layers have their own
// feature IDs. A drawing direction on an SLA polyline is not a legal turn.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {db} from './qa/vehicles-scene.mjs'
import {roadRoute} from './dist/sg-directions.js'
import {wayOpen,routeOptions} from './dist/sg-rights.js'
const read=k=>JSON.parse(gunzipSync(readFileSync(k)))
const m=read('qa/roads-inventory.json.gz')
const extra=read('qa/roads-open.json.gz'),base=read('dist/validation/junctions.json.gz')
const refs=[...base.refs,...extra.priorityRefs,...extra.refs]
const osm=[...read('dist/validation/lineage.json.gz').roads,...read('qa/roads-relations.json.gz').supplement,...extra.ids]
assert.equal(m.date,'2026-12-26')
assert.equal(m.rows.length,db.roads.length)
assert.equal(m.rows.length,161933)
assert.equal(m.names.length,4708)
assert.deepEqual(m.changes,{added:[],removed:[],changedMetadata:[],unchanged:9195})
const present=new Set(osm)
assert.equal(present.size,m.rows.length)
const excluded=new Map(Object.entries(extra.rejected).flatMap(([type,list])=>list.map(way=>[way,type])))
for(const row of m.missing){
 assert.equal(row.length,11)
 assert.equal(excluded.get(row[0]),row[10])
 assert(!present.has(row[0]))
 assert(excluded.delete(row[0]))
}
assert(!excluded.size)
assert.equal(m.missing.length,12547)
const streets=new Map(),support=new Map()
let nominalDirections=0,forward=0,backward=0,contrary=0,unresolved=0
for(const [name,count]of [['Arrow',107952],['WordMarkings',27498]]){
 const data=m.lta[name],ids=new Map(data)
 assert.equal(data.length,count)
 assert.equal(ids.size,count)
 const wrong=new Map()
 for(const [oid,code]of data){
  if(code===0)continue
  const w=db.roads[Math.abs(code)-1]
  assert(w)
  if(code<0&&w[3]&1)wrong.set(oid,w[8])
  support.set(code,1+(support.get(code)||0))
 }
 for(const [oid,id,candidate,x,z,bearing]of m.opposition[name]){
  assert.equal(wrong.get(oid),id)
  wrong.delete(oid)
  assert([x,z,bearing].every(Number.isInteger))
  if(candidate){
   const w=db.roads[Math.abs(candidate)-1]
   assert(w&&(candidate>0||!(w[3]&1)))
  }else ++unresolved
 }
 assert(!wrong.size)
}
for(const [id,row]of m.rows.entries()){
 const w=db.roads[id],nodes=refs[id]
 const [oid,name,one,head,tail,dm,sla,ura,f,r]=row
 assert.equal(oid,osm[id])
 assert.equal(name,w[4])
 assert.equal(w[3]&1,one)
 assert.equal(head,nodes[0])
 assert.equal(tail,nodes.reduce((a,b)=>a+b,0))
 assert(Math.abs(w[7]*10-dm)<.5001,'geometry changed at '+id)
 assert.equal(f,support.get(id+1)||0)
 assert.equal(r,support.get(-id-1)||0)
 if(!streets.has(name))streets.set(name,[name,db.names[name],0,0,0,0,0,0,0])
 const a=streets.get(name)
 for(const [k,v]of [1,one,dm,sla,ura,f,r].entries())a[k+2]+=v
 nominalDirections+=one?1:2
 if(f)++forward
 if(r&&one)++contrary
 else if(r)++backward
}
assert.deepEqual(m.names,[...streets.values()].sort((a,b)=>a[0]-b[0]))
assert.deepEqual(m.totals,{roads:osm.length,names:streets.size-1,unnamed:streets.get(0)[2],nominalDirections,forward,backward,contrary})
assert.equal(m.ura.length,12232)
assert.equal(new Set(m.ura.map(a=>a[0])).size,m.ura.length)
assert.equal(m.sla.rows.length,9195)
const ids=new Set(),summary={}
let missing=0,partial=0
for(const [id,name,kind,length,samples,ok,same,from,to,along]of m.sla.rows){
 assert(!ids.has(id)&&m.sla.names[name]&&kind)
 ids.add(id)
 assert(length>0&&samples>=2&&ok<=samples&&same<=ok)
 if(!ok)++missing
 else if(ok<samples)++partial
 assert(db.roads[from[0]]&&db.roads[to[0]])
 for(const leg of along)assert(db.roads[Math.abs(leg)-1])
}
assert.equal(m.sla.gaps.length,460)
assert.equal(m.sla.reviews.length,m.sla.gaps.length)
assert.equal(missing,68)
assert.equal(partial,337)
for(const [j,[id,start,len]]of m.sla.gaps.entries()){
 assert(ids.has(id)&&start>=0&&len>0)
 const [kind,median,peak,paths,near]=m.sla.reviews[j]
 assert(median>=0&&peak>=median)
 assert(paths.length&&paths.every(i=>db.roads[i]))
 for(const [oid,type]of near)assert(extra.rejected[type].includes(oid))
 summary[kind]=1+(summary[kind]||0)
}
assert.deepEqual(summary,{offset:294,shift:54,aligned:98,construction:2,proposed:5,join:2,ClementiJunction:1,footConversion:4})
assert.deepEqual(m.duplicates.exact,[[43769,135163],[142693,142694],[143525,143527]])
assert.equal(m.duplicates.shared.length,17)
assert.equal(m.duplicates.nearby.length,17)
// Test actual alternative paths around construction closures and the
// replacement for the permanently pedestrianised Old Punggol Road.
const now=Date.UTC(2026,11,21,12)
function middle(id){
 const w=db.roads[id],p=w[5]
 let d=w[7]*.5
 for(let j=2;j<p.length;j+=2){
  const dx=p[j]-p[j-2],dz=p[j+1]-p[j-1],l=Math.hypot(dx,dz)
  if(l>=d)return {road:id,x:p[j-2]+dx*d/l,z:p[j-1]+dz*d/l}
  d-=l
 }
 assert.fail('road length '+id)
}
const detours=[]
for(const [a,b,low,high,street,mode='car']of [
 [24964,10860,1010,1300,'Pasir Ris Street 12'],[25096,10855,1010,1300,'Pasir Ris Street 11'],
 [24859,106081,1750,2500,'Loyang Way'],[106082,105877,1750,2500,'Pasir Ris Drive 3'],
 [121186,132176,300,420,'New Punggol Road'],[15534,52728,300,420,'New Punggol Road'],
 [115398,133299,550,665,'Loyang Avenue','bus']
]){
 const p=roadRoute(middle(a),middle(b),{now,mode,radius:10,maxMetres:3100})
 assert(p&&p.total>low&&p.total<high,'replacement '+a+'/'+b)
 assert(p.legs.some(l=>db.names[db.roads[l.id][4]]===street))
 detours.push(Math.round(p.total))
}
for(const mode of ['car','taxi','bus']){
 const o=routeOptions({now,mode,local:true})
 assert(!wayOpen(db.roads[142430],1,o))
 assert.equal(wayOpen(db.roads[131432],1,o),mode==='bus')
}
console.log('Singapore current road inventory',m.totals,'SLA discrepancies',summary,'LTA bearings with no alternative',unresolved,'detours',detours)
