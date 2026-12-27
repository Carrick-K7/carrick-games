// Read-only regression of lane UV continuity, directional permissions,
// bus-period striping, survey IDs and the actual at-grade meshes.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {db} from './qa/vehicles-scene.mjs'
import {tiles,cell,indexGuidance,readData} from './dist/sg-net.js'
import {arrows,slipApproach,wayOpen,laneCount,routeOptions,openLanes,busLane} from './dist/sg-rights.js'
import {validMarkings,words,strokes,markLength} from './dist/sg-marking-schema.js'
import {prepareMarkings,laneSymbols,busGuide,streetPaint,alignedStation,nearbySymbol,markedAt} from './dist/sg-markings.js'
import {setCollector} from './dist/render.js'
import {model} from './dist/geo.js'
const loaded=file=>JSON.parse(gunzipSync(readFileSync(file)))
const proof=loaded('qa/roads-markings.json.gz')
const survey=loaded('qa/roads-inventory.json.gz').lta
const ids=[new Set(survey.Arrow.map(v=>v[0])),new Set(survey.WordMarkings.map(v=>v[0]))]
const path='dist/sg/markings.bin'
globalThis.window={sgPacked:{markings:readFileSync(path).toString('base64')}}
const data=await readData('markings')
delete globalThis.window
indexGuidance(null,data)
assert(validMarkings(data))
for(const invalid of [null,[],[1,[],[],[]],[1,[[1,20,0,1]],[[1,0,2,0,0,5,5]],[]],
 [1,[[1,20,1,1]],[[1,0,3,0,0,5,5]],[]],[1,[[1,20,1,1]],[[1,0,2,0,0,5,5]],[[1,12,10,9]]]]){
 assert(!validMarkings(invalid))
}
prepareMarkings()
const [,roads,cells,guides]=data
const plans=['car','taxi','bus'].map(mode=>routeOptions({now:Date.UTC(2026,11,21,12),mode}))
const peak=routeOptions({now:Date.UTC(2026,11,21,8)})
const seen=new Set(),stats={arrows:0,words:0,profile:0,reverse:0,seams:0,lines:0,bus:0,triangles:0}
const check=(a,b)=>assert(Math.abs(a-b)<.000001,a+' != '+b)
const strips=new Map(),coverage=new Set()
for(const t of tiles.values())for(const s of t.r){
 if(!db.roads[s[0]].marks)continue
 if(!strips.has(s[0]))strips.set(s[0],[])
 strips.get(s[0]).push(s)
}
assert.equal(roads.length,proof.roads.length)
assert.equal(cells.length,proof.tiles.length)
assert.equal(guides.length,proof.bus.length)
const arrowHandles=[0,-1,-2,-3,-4,-5,-6,-7]
setCollector(batch=>batch)
try{
 for(const [q,r]of roads.entries()){
  const id=r[0],w=db.roads[id],origin=proof.roads[q]
  assert.equal(origin[0],id)
  assert.equal(origin.length,1+(r.length-1)/3)
  assert.equal(w.marks,r)
  const mesh=strips.get(id)
  let sum=0,expect=0
  for(let i=1;i<r.length;i+=3){
   const t=r[i]*.1,code=r[i+1],d=Math.sign(code),lane=Math.abs(code)-1,k=r[i+2]
   const oid=origin[(i-1)/3+1]
   assert(ids[Number(k>=8)].has(oid))
   assert(!seen.has(oid))
   seen.add(oid)
   assert(lane<laneCount(w,d))
   assert(plans.some(o=>wayOpen(w,d,o)&&openLanes(w,d,o)&1<<lane))
   if(k<8){
    ++stats.arrows
    const expected=arrows(w,d)?.[lane]
    if(expected&&expected!==k){
     assert.equal(lane,0)
     assert.equal(slipApproach(id),d)
     assert((d>0?w[7]-t:t)<45)
     assert.equal(k,expected|1)
    }
   }else{
    ++stats.words
    if(words[k-8]==='BUS')assert(busLane(w,d,lane,peak))
   }
   const size=markLength(k)
   assert(t>size/2&&t+size/2<w[7])
   assert(nearbySymbol(w,lane,d,t))
   if(w.deck)++stats.profile
   if(d<0)++stats.reverse
   if(mesh.some(s=>Math.abs(s[8]-t)<size*.5-.00001))++stats.seams
   for(let j=1;j<i;j+=3)if(r[j+1]===code){
    assert((r[i]-r[j])*.1>(size+markLength(r[j+2]))*.5)
   }
   expect+=1
  }
  for(const s of mesh){
   const [,x,z,u,v,len,h,y,start]=s
   const point=(t,r,lift)=>{
    assert(t>=0&&t<=len)
    assert(Math.abs(r)<w[1]*.05)
    return [x+u*t-v*r,h+(y-h)*t/len+lift,z+v*t+u*r]
   }
   const batch=model(()=>laneSymbols(w,start,len,point,.05,arrowHandles))
   for(const [tex,a]of batch){
    assert.equal(a.length%48,0)
    for(let i=0;i<a.length;i+=48){
     // Clip along the texture axis, not the width. A missing seam or
     // duplicated full symbol changes the total UV span on this road.
     const du=a[i+11]-a[i+3],dv=a[i+20]-a[i+4]
     check(du,tex<0?1:.96/8)
     assert(dv>0)
     sum+=dv/du
     for(let j=i;j<i+48;j+=8){
      const t=(a[j]-x)*u+(a[j+2]-z)*v
      check(a[j+1],h+(y-h)*t/len+.071)
     }
    }
   }
  }
  check(sum,expect)
 }
 for(const [q,row]of cells.entries()){
  const t=tiles.get(row[0]),src=proof.tiles[q]
  assert.equal(src[0],row[0])
  let ids=1
  for(let j=1;j<row.length;){
   const type=strokes[row[j++]],n=row[j++]
   assert.equal(cell(row[j]*.1,row[j+1]*.1),row[0])
   assert(src[ids]>0&&src[ids+1]>=0)
   ids+=2
   coverage.add(type)
   ++stats.lines
   j+=2*n
  }
  assert.equal(src.length,ids)
  const rendered=model(()=>streetPaint(t))
  assert(rendered.size)
  for(const a of rendered.values()){
   assert(a.every(Number.isFinite))
   assert.equal(a.length%24,0)
   for(let i=1;i<a.length;i+=8)assert(a[i]>.060&&a[i]<.081)
   stats.triangles+=a.length/24
  }
 }
}finally{setCollector(null)}
for(const [q,row]of guides.entries()){
 const w=db.roads[Math.abs(row[0])-1],d=Math.sign(row[0])
 assert.equal(proof.bus[q][0],row[0])
 assert.equal(proof.bus[q].length,1+2*(row.length-1)/3)
 assert(busLane(w,d,0,peak))
 let last=0
 for(let i=1;i<row.length;i+=3){
  assert(row[i]>=last&&row[i+1]*.1<=w[7]+.051)
  const code=strokes[row[i+2]]
  coverage.add(code)
  assert.equal(!!busLane(w,d,0,plans[0]),['Q','A6','A7'].includes(code))
  last=row[i+1]
  ++stats.bus
 }
 function span(start,stop){
  let n=0
  busGuide(w,d,start,0,stop-start,(a,b,width)=>{
   assert(a>=-.0001&&b<=stop-start+.0001&&b>a)
   assert(width===.1||width===.3)
   n+=b-a
  })
  return n
 }
 const cut=w[7]*.427
 check(span(0,w[7]),span(0,cut)+span(cut,w[7]))
}
assert.equal(coverage.size,strokes.length)
assert(nearbySymbol(db.roads[12351],3,1,6))
assert(!nearbySymbol(db.roads[12351],2,1,6))
// Yishun Avenue 1, 4.9 m crossing half-width and 12 m nominal lead.
check(alignedStation(db.roads[12351],1,db.roads[12351][7]-4.9-12),6.2)
check(alignedStation(db.roads[56392],1,19),15.4)
assert(markedAt('J',13666.5,-592.1,.25))
assert(!markedAt('J',0,0,.25))
assert.equal(stats.arrows,proof.stats.points.arrow)
assert.equal(stats.words,proof.stats.points.text)
assert(stats.arrows>43000&&stats.words>12000&&stats.seams>4300&&stats.profile>3000&&stats.reverse>1000)
const accepted=strokes.slice(0,9).reduce((n,k)=>n+proof.stats.lines[k].accepted,0)
assert.equal(stats.lines,accepted)
assert(stats.lines>20000&&stats.bus>1600&&stats.triangles>150000)
console.log('Singapore LTA paint',stats)
