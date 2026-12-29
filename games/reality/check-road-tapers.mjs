// Verify the rendered asphalt and the actual legal movements at each
// unbranched 3-to-2 seam. The apron is a shoulder, never a third exit.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {db} from './qa/vehicles-scene.mjs'
import {indexGuidance,tiles,junctionKey} from './dist/sg-net.js'
import {advanceTurn,openLanes,routeOptions,wayOpen} from './dist/sg-rights.js'
import {roadGraph,nextArcs} from './dist/sg-directions.js'
import {materials,setCollector} from './dist/render.js'
import {initPaint} from './dist/paint.js'
import {model} from './dist/geo.js'
import {prepareRoad,roadStrip,laneTexture,edgeIndex,mergeTaper} from './dist/sg-road.js'
import {widening} from './dist/sg-busway.js'
const {abs,min,max,hypot}=Math
indexGuidance(null,JSON.parse(gunzipSync(readFileSync('dist/sg/markings.bin'))))
initPaint(true)
prepareRoad()
// Inspect the actual uploaded sources. Wet variants must be confined to
// exposed roads and wheel paths must remain readable without a tile edge.
{
 const lanes=materials.filter((m,i)=>laneTexture(i))
 const dry=lanes.find(m=>m.wet),covered=lanes.find(m=>m.c?.width===256&&m.c.height===512&&!m.wet),wet=materials[dry.wet]
 assert(covered&&wet.wetRoad)
 assert.equal(covered.mips,6)
 const w=1024,h=2048
 const sample=m=>{
  assert.equal(m.mips,8)
  assert.equal(m.c.width,w)
  assert.equal(m.c.height,h)
  return m.c.getContext('2d').getImageData(0,0,w,h).data
 }
 const src=sample(dry),rain=sample(wet)
 const bands=new Float64Array(16)
 let seamX=0,seamY=0,delta=0
 for(let i=0;i<w*h;i++){
  const k=i*4,x=i%w
  assert.equal(src[k+3],255)
  assert.equal(src[k+2]-src[k],8)
  assert(rain[k+3]>=148)
  bands[x>>6]+=src[k]/(w*h/16)
  delta+=src[k]-rain[k]
  if(!x)seamX+=abs(src[k]-src[k+4*(w-1)])
  if(i<w)seamY+=abs(src[k]-src[k+4*w*(h-1)])
 }
 console.log('aggregate',delta/(w*h),seamX/h,seamY/w,bands[0]-bands[3],bands[8]-bands[11])
 assert(delta/(w*h)>20)
 assert(seamX/h<14&&seamY/w<14)
 for(const offset of [0,8])assert(bands[offset]-bands[offset+3]>6)
}
const g=roadGraph()
const sites=new Map(),at=new Map()
for(const o of tiles.values())for(const s of o.r){
 const m=mergeTaper(s)
 if(!m)continue
 assert(!sites.has(s[0]))
 sites.set(s[0],s);at.set(s,o)
}
assert.equal(mergeTaper(sites.get(50893)).to,106081)
const plans=['car','taxi','bus'].map(mode=>routeOptions({mode,now:Date.UTC(2026,11,21,12)}))
let pairs=0,lanes=0,skin=0,joins=0,triangles=0
function mesh(s){
 const [,x,z,u,v]=s
 const size=.038+(7-db.roads[s[0]][0])*.002
 const paint=[],asphalt=[]
 const tile=at.get(s)
 const world=model(()=>roadStrip(s,true,[],()=>{},edgeIndex(tile)))
 for(const [tex,p] of world)for(let i=0;i<p.length;i+=24){
  const tri=[0,8,16].map(k=>{
   const X=p[i+k],Z=p[i+k+2]
   return {d:(X-x)*u+(Z-z)*v,r:(Z-z)*u-(X-x)*v,y:p[i+k+1]-size,X,Z}
  })
  ++triangles
  if(laneTexture(tex)&&tri.every(q=>abs(q.y)<.002))asphalt.push(tri)
  if(!tex&&tri.every(q=>q.y>.009&&q.y<.014))paint.push(...tri)
 }
 assert(asphalt.length&&paint.length,'missing markings '+s[0])
 return {paint,asphalt}
}
// Intersect asphalt triangles with each perpendicular section and
// require the intervals to overlap all the way to the original kerbs.
function span(tris,d,r){
 const pieces=[]
 for(const tri of tris){
  const hits=[]
  for(let i=0;i<3;i++){
   const a=tri[i],b=tri[(i+1)%3]
   if((a.d>d)===(b.d>d))continue
   hits.push(a.r+(b.r-a.r)*(d-a.d)/(b.d-a.d))
  }
  if(hits.length)pieces.push([min(...hits),max(...hits)])
 }
 let top=-r
 for(const [low,high]of pieces.sort((a,b)=>a[0]-b[0])){
  if(low<=top+.008)top=max(top,high)
 }
 assert(top>=r-.008,'gap '+[d,r,top])
 skin++
}
setCollector(batch=>batch)
try{
 for(const [id,s]of sites){
  const m=mergeTaper(s)
  if(m.to==null)continue
  ++pairs
  const t=sites.get(m.to),next=mergeTaper(t)
  const a=db.roads[id],b=db.roads[m.to],key=junctionKey(a,a[5].length-2)
  assert.equal(next.from,id)
  assert.equal(key,junctionKey(b,0))
  assert.equal(db.joints.get(key).length,2)
  assert.equal(a[4],b[4]);assert.equal(a[2],3);assert.equal(b[2],2)
  const entry=g.arc(g.base[id+1]-2)
  for(const plan of plans){
   if(!wayOpen(a,1,plan)||!wayOpen(b,1,plan))continue
   let pass=0
   nextArcs(g,entry,advanceTurn(0,id),plan,(q,_,mask)=>{
    assert.equal(q.id,m.to)
    assert.equal(mask,openLanes(a,1,plan))
    assert.equal(openLanes(b,1,plan),3)
    ++pass
   })
   assert.equal(pass,1)
   lanes+=3
  }
  const before=mesh(s),after=mesh(t)
  assert(before.paint.some(p=>abs(p.r)<.19&&p.d>s[5]-6))
  assert(!before.paint.some(p=>p.r>1.4&&p.r<1.9&&p.d>s[5]-20))
  const overlaps=edgeIndex(at.get(t))
  for(const d of [-1,1]){
   const profile=next[d]
   assert(abs(widening(profile,0)-d*1.65)<.0001)
   assert(abs(widening(profile,26))<.001)
   let last=1.65
   for(let k=0;k<=104;k++){
    const r=abs(widening(profile,.25*k))
    assert(r<=last+.0001&&last-r<.027)
    if(k<96){
     const x=t[1]+k*.25*t[3]-d*(3.25+r)*t[4],z=t[2]+k*.25*t[4]+d*(3.25+r)*t[3]
     assert(!overlaps(t[0],x,0,z,.1,0,[id]))
    }
    last=r
   }
   const edge=p=>p.r*d>4.51
   const A=before.paint.filter(p=>edge(p)&&p.d>s[5]-1)
   const B=after.paint.filter(p=>edge(p)&&p.d<1)
   assert.equal(!!A.length,!!B.length)
   if(A.length){
    ++joins
    assert(A.every(p=>B.some(q=>hypot(p.X-q.X,p.Z-q.Z)<.12)))
   }
   if(id===50893)assert(A.length&&B.length)
  }
  for(let k=0;k<48;k++){
   const d=.75+k*.5
   span(after.asphalt,d,3.25+widening(next[1],d)-.1)
   span(before.asphalt,s[5]-d,4.86)
  }
 }
}finally{setCollector(null)}
assert.equal(sites.size,pairs*2)
assert(pairs>10&&joins>pairs)
console.log('Street reductions',{pairs,lanes,triangles,skin,joins})
