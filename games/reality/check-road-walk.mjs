// No physical test is allowed to replace OSM node identity. In particular,
// a bridge and its at-grade road are not a pedestrian intersection.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {db} from './qa/vehicles-scene.mjs'
import {indexGuidance,footWays,junctionKey,walkwayAt,inBlock,marks,worldStop} from './dist/sg-net.js'
import {roadGraph,roadRoute,roadAnchor} from './dist/sg-directions.js'
const read=p=>JSON.parse(gunzipSync(readFileSync(p)))
const proof=read('qa/roads-walk.json.gz')
assert.equal(proof.date,'2026-12-16T21:21:18Z')
assert(proof.sampled>14000000&&proof.compared>1600)
const walk=read('dist/sg/walk.bin')
indexGuidance(walk)
assert(!db.walk.ways,'defer expansion until there is a request')
const graph=roadGraph(true),ways=footWays()
assert.equal(graph.count,2+proof.stats.open*2)
assert.equal(ways.length,walk[0].length)
const raw=new Map(ways.map(w=>[w.osm,w]))
assert(raw.size>74000)
assert.equal(db.accessStart,144063)
assert.equal(db.roads.length,db.accessStart+read('qa/roads-open.json.gz').ids.length)
const now=Date.UTC(2026,11,21,8)
const opt={mode:'foot',now,radius:.2}
const foot=(osm,k=0)=>{
 const w=raw.get(osm)
 return {road:w[8],x:w[5].at(k),z:w[5].at(k+1)}
}
// The two flights meet the northernmost section of the Telok Blangah
// footbridge. It spans both the road and the decks of West Coast Highway.
const north=foot(166563023,-2),south=foot(681732972,-2)
for(const [a,b,ids]of [[north,south,[166563023,46671394,681732972]],[south,north,[681732972,46671394,166563023]]]){
 const q=roadRoute(a,b,opt)
 assert(q&&q.total>75&&q.total<78)
 assert.deepEqual(q.legs.map(r=>graph.ways[r.id].osm),ids)
 let y=a===north?.15:0,high=0,previous=null
 for(const leg of q.legs){
  const edge=graph.arc(leg.arc)
  if(previous)assert.equal(junctionKey(previous.w,previous.to),junctionKey(edge.w,edge.from))
  for(let j=0,n=Math.ceil(edge.l/.1);j<=n;j++){
   const x=edge.x+edge.u*edge.l*j/n,z=edge.z+edge.v*edge.l*j/n
   const next=walkwayAt(x,z,y)
   assert(next!=null&&Math.abs(y-next)<.19&&!inBlock(x,z,next))
   y=next;high=Math.max(y,high)
  }
  previous=edge
 }
 assert(Math.abs(high-6.32)<.01&&y<.16)
}
const deck={...foot(46671394),elev:0}
assert.equal(roadAnchor(deck,opt).length,0)
assert(roadAnchor({...deck,elev:6.32},opt).length)
assert(!roadRoute(north,south,{...opt,mode:'car'}))
assert(!roadRoute(north,south,{...opt,maxMetres:70}))
// Mapped opening hours and an access exception whose default is closed.
for(const [osm,a,b] of [[47248784,7,19],[361797981,7,18],[1485785545,8,22]]){
 for(const [minute,open]of [[60*a-1,false],[60*a,true],[60*b-1,true],[60*b,false]]){
  const points=roadAnchor(foot(osm),{...opt,now:Date.UTC(2026,11,21,0,minute)})
  assert.equal(!!points.length,open,osm+' at '+minute)
 }
}
const sign=slug=>marks.find(t=>t.slug===slug)
const sample=[[worldStop('27211'),sign('arc'),100,125],[worldStop('22521'),worldStop('22529'),255,335],[sign('orchard'),sign('raffles'),4000,4600]]
for(const [a,b,min,max] of sample){
 const route=roadRoute(a,b,{...opt,radius:35})
 assert(route&&route.total>=min&&route.total<=max)
 let last=null
 for(const leg of route.legs){
  const edge=graph.arc(leg.arc)
  assert(edge.w.walk&&edge.id>=db.roads.length)
  if(last)assert.equal(junctionKey(last.w,last.to),junctionKey(edge.w,edge.from))
  last=edge
 }
}
console.log('SG pedestrian topology',raw.size,'source ways',proof.stats.open,'segments and two-way bridge, public crossing and city walks')
