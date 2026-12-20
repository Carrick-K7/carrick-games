import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createCanvas} from '@napi-rs/canvas'
import assert from 'node:assert/strict'
import {indexData,tiles,walkwayAt,inBlock} from './dist/sg-net.js'
import {walkways,stairways} from './dist/sg-walk-data.js'
import {districtLight} from './dist/sg-sun.js'
globalThis.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {masks}=await import('./dist/sg-world.js')
const read=k=>JSON.parse(gunzipSync(readFileSync('dist/'+k)))
const raw=k=>read('sg/'+k+'.bin')
const db=indexData(...['roads','blocks','land','transit','places'].map(raw),masks,raw('streets'),raw('volumes'))
const proof=read('validation/footbridges.json.gz')
assert.equal(proof.timestamp,'2026-12-16T21:21:18Z')
assert.deepEqual(proof.review,[])
assert.equal(walkways.length,2162)
assert.equal(proof.details.length,walkways.length)
assert.equal(walkways.filter(r=>r[3]&4).length,6)
const spans=new Map(walkways.map(r=>[r[0],r]))
const seen=new Set()
let edges=0
for(const [id,osm,layer,group,h,crossings] of proof.details){
 assert(osm>0&&layer>=1&&spans.has(group))
 assert(!seen.has(id));seen.add(id)
 const row=spans.get(id)
 assert.equal(row[1],h)
 for(const [road,overhead,bottom,top] of crossings){
  assert(db.roads[road]&&bottom<=top)
  if(overhead)assert(bottom>=h+(row[3]&1?378:320)-1)
  else assert(h>=top+631)
  edges++
 }
}
// Walk each stair in both directions, including all turns, using the
// interpolated height from the preceding step just as in the player loop.
const flights=new Map()
for(const o of tiles.values())for(const s of o.f){
 if(s[0]===4){
  const parts=flights.get(s[11])||[]
  parts.push(s);flights.set(s[11],parts)
 }
}
assert.equal(flights.size,770)
const je=stairways.find(s=>s[0]===1230580888)
assert.deepEqual(je.slice(1,4),[0,632,19])
assert.equal(walkwayAt(-8776.35,1999.6,6.32),6.32)
assert.notEqual(walkwayAt(-8776.35,1999.6,0),6.32)
// Canberra's stairs must land on the pedestrian deck above both bores.
assert.equal(spans.get(1264)[1],590)
assert.equal(stairways.find(s=>s[0]===429057528)[1],590)
let samples=0,maxRise=0
for(const [id,from,to,,,count] of stairways){
 const steps=flights.get(id)
 assert(steps&&steps.reduce((n,s)=>n+s[10],0)===count)
 for(const reverse of [false,true]){
  let y=(reverse?to:from)*.01
  const sign=(from<to)!==reverse?1:-1
  const pieces=steps.slice().sort((a,b)=>sign*(a[6]-b[6]))
  for(const [,x,z,u,v,,lo,,,hi] of pieces){
   const n=Math.ceil(Math.hypot(u,v)/.11)
   for(let i=0;i<=n;i++){
    const t=reverse?1-i/n:i/n,a=x+u*t,b=z+v*t
    const level=walkwayAt(a,b,y)
    assert(level!=null&&Math.abs(level-(lo+(hi-lo)*t))<.22,id+' incorrect deck')
    assert(!inBlock(a,b,level),id+' in wall')
    maxRise=Math.max(maxRise,Math.abs(y-level))
    y=level;samples++
   }
  }
  assert(Math.abs(y-(reverse?from:to)*.01)<.12)
 }
}
assert(maxRise<.2)
// Cross Telok Blangah Road from the north stair to the 44-riser flight.
assert.deepEqual(spans.get(37),[37,632,26,3])
assert.equal(stairways.find(s=>s[0]===681732972)[5],44)
for(let i=0;i<=360;i++){
 const x=-22.6-19.7*i/360,z=9276.6+45.5*i/360
 assert.equal(walkwayAt(x,z,6.32),6.32)
 assert(!inBlock(x,z,6.32))
 assert.notEqual(walkwayAt(x,z,0),6.32)
}
for(const id of [7611,57358]){
 const w=db.roads[id]
 assert.equal(db.names[w[4]],'West Coast Highway')
 assert(w.deck.some(s=>Math.abs(s[1]+37)<12&&s[6]>10.9&&s[7]>10.9))
}
const lighting=districtLight()
assert(lighting.update(-52,9293,0))
assert(!lighting.update(-49,9293,0))
assert.equal(lighting.size,1024)
const {data,size,uniforms}=lighting
function depth(x,z,y){
 const [cx,cz,u,v]=uniforms
 return data[Math.floor((z-cz+y*v)*2+512)*size+Math.floor((x-cx+y*u)*2+512)]
}
const deck=db.roads[7611].deck[0]
const [,x,z,,,,y]=deck
assert.equal(depth(x,z,y),11)
assert(depth(x+uniforms[2]*y,z+uniforms[3]*y,0)>10)
const day=data.slice()
assert(lighting.update(-52,9293,1))
assert.notDeepEqual(day,data)
assert.equal(depth(x,z,y),11)
assert(lighting.update(-52,9293,2))
assert.equal(depth(x,z,y),11)
assert(lighting.update(1620,5200,0))
assert(data.some(h=>h>80))
console.log('SG bridges',spans.size,'cross sections',edges,'stairs',flights.size,'steps sampled',samples,'max rise',maxRise)
