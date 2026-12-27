// A continuous surface itinerary, including the part inside each hall.
// The official exit locations are independent of the bus-stop centroids.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {db,round,saveReport} from './qa/service-check.mjs'
import {profiles} from './qa/hubs-profile.mjs'
import {indexGuidance,footWays,junctionKey,distTo,inBlock,onTrack} from './dist/sg-net.js'
import {walkingPath} from './dist/sg-navigation.js'
import {stopObstacle} from './dist/sg-kerbs.js'
import {terminalFloor} from './dist/sg-terminals.js'
import {tampines as main,tampinesConcourse as far} from './dist/sg-tampines.js'

indexGuidance(JSON.parse(gunzipSync(readFileSync('dist/sg/walk.bin'))))
const ways=footWays()
const osm=[885368852,885368854,885368859,847973271].map(id=>ways.find(w=>w.osm===id))
assert.deepEqual(osm.map(w=>[w.kind,w.level]),[[2,0],[2,0],[2,0],[1,0]])
assert.equal(junctionKey(osm[0],0),junctionKey(osm[1],osm[1][5].length-2))
assert.equal(junctionKey(osm[1],0),junctionKey(osm[2],0))
assert.equal(junctionKey(osm[2],osm[2][5].length-2),junctionKey(osm[3],0))
const D=main.entry,F={x:13650.13,z:-463.74},G={x:13657.9,z:-508.24}
const gate=far.entry
assert(distTo(gate,{x:13521.66,z:-772.68})<.02)
assert.equal(db.blocks[44683].sg.name,'Tampines Concourse Bus Interchange')
const local=(u,v)=>{const [x,z]=main.face.at(u,v);return {x,z}}
const crossing=[local(34.48,123),local(34.5,138.4),local(39,142.84),local(53.4,142.81)]
const tests=[]
let probes=0
const now=Date.UTC(2026,11,17,1)
for(const a of [D,F,G,...main.stands.map(s=>s.arrival?s.exit:s.wait)]){
 for(const b of [gate,far.stands[0].exit,far.stands[1].wait]){
  for(const [from,to] of [[a,b],[b,a]]){
   const q=walkingPath(from,to,{now,maxMetres:750})
   assert(q&&q.label==='75009 ↔ 75019 · 淡滨尼',JSON.stringify({from,to}))
   assert(distTo(q.start,from)<.02&&q.gap<.02&&distTo(q.end,to)<.02)
   assert(q.total>330&&q.total<740)
   for(const p of crossing)assert(onTrack(q.seg,p).dist<.08)
   let prev=.15
   for(const leg of q.seg){
    const n=Math.ceil(leg.l/.19)
    for(let i=0;i<=n;i++){
     const x=leg.x+leg.u*leg.l*i/n,z=leg.z+leg.v*leg.l*i/n
     const y=terminalFloor(x,z,prev)
     assert(y!=null&&Math.abs(y-prev)<.012,[x,z,y,prev].join(','))
     assert(!inBlock(x,z,y)&&!stopObstacle(x,z,y),[x,z].join(','))
     prev=y;probes++
    }
   }
   tests.push({from:[from.x,from.z],to:[to.x,to.z],total:round(q.total),parts:q.seg.length})
  }
 }
}
assert.equal(tests.length,96)
const through=walkingPath(D,gate,{now})
const start=onTrack(through.seg,local(55.5,143.1))
const link=through.total-start.d
assert(link>245&&link<255)
const sections=profiles(()=>{
 const pts=[]
 for(const path of [main.lines[3],far.lines[1]])for(const leg of path){
  const [u,v]=main.face.uv(leg.x,leg.z)
  if(v<149.29)continue
  for(let j=1;j<leg.length;j+=3){
   const point=leg.at(j,0)
   const [x,z]=point
   pts.push({x,z,key:'link',origin:leg})
  }
 }
 return pts
})
const cover=sections.filter(p=>p.heights.some(y=>y>2.8&&y<3.8))
const tactile=sections.filter(p=>p.heights.some(y=>y>.073&&y<.2))
console.log('Tampines link',round(link),'m between kerb and west entry,',tests.length,'directions,',probes,'floor probes,',
 cover.length,'roof,',tactile.length,'tactile out of',sections.length)
assert.equal(tactile.length,sections.length)
assert.equal(cover.length,sections.length)
assert(sections.length>=80)
assert(Math.abs(through.total-657.1)<.1)
assert.equal(walkingPath(D,gate,{now,maxMetres:300}),null)
saveReport({link:round(link),tests,probes,sections})
