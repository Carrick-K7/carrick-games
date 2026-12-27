// Independent of the route planner's allowed height tolerance. Each
// physical shared vertex must join its survey peers to millimetre precision.
import assert from 'node:assert/strict'
import {db} from './qa/vehicles-scene.mjs'
import {junctionKey,drivingDeck,hubDepth,tiles,roadPitch} from './dist/sg-net.js'
import {roadGraph,nextArcs} from './dist/sg-directions.js'
import {advanceTurn,routeOptions,wayOpen} from './dist/sg-rights.js'
import {tunnelHeight} from './dist/sg-grades.js'
import {intersects} from './qa/coach-clearance.mjs'
import {setCollector} from './dist/render.js'
import {prepareWoodlands} from './dist/sg-woodlands.js'
const {abs,min,max,atan2,sin,cos,ceil,hypot}=Math
const heights=new Map(),jumps=[]
let visits=0,shared=0,extra=0,peak=0
for(const w of db.roads){
 if(w[0]>6||w.duplicateOf!=null)continue
 const p=w[5]
 let d=0,s=0
 for(let j=0;j<p.length;j+=2){
  if(j)d+=hypot(p[j]-p[j-2],p[j+1]-p[j-1])
  let y=w.b1Level?.(d)??0
  if(w.deck){
   while(s+1<w.deck.length&&w.deck[s][8]+w.deck[s][5]<d-.00001)++s
   const seg=w.deck[s]
   assert(d>=seg[8]-.0001&&d<=seg[8]+seg[5]+.0001)
   y=seg[6]+(seg[7]-seg[6])*(d-seg[8])/seg[5]
  }
  ++visits
  const key=junctionKey(w,j),prev=heights.get(key)
  if(!prev){heights.set(key,[w[8],y]);continue}
  ++shared
  if(w[8]>=143584)++extra
  const gap=abs(y-prev[1])
  peak=max(peak,gap)
  if(gap>.0011)jumps.push([w[8],j,...prev,y])
 }
}
console.log('Shared street grades',{visits,shared,extra,peak,jumps:jumps.length})
if(jumps.length)console.log(jumps.slice(0,10))
assert(!jumps.length)
const g=roadGraph(),now=Date.UTC(2026,11,21,12)
const bus=routeOptions({mode:'bus',now})
const links=[[121010,143672],[143672,11392],[143616,143990],[143617,143989],
 [143990,143989],[143989,143627],[143627,144054],[144054,143616]]
for(const [i,j]of links){
 const w=db.roads[i]
 let connected=false
 for(let e=g.base[i];e<g.base[i+1];e+=2){
  nextArcs(g,g.arc(e),advanceTurn(0,i),bus,(b,_,mask)=>{
   if(b.id===j&&b.m>0&&mask)connected=true
  })
 }
 assert(connected,'missing coach connection '+i+'/'+j)
}
const west=new Set([143989,143990,144054,143627])
const targets=new Set([...west,143672])
for(const id of targets){
 const w=db.roads[id]
 assert(wayOpen(w,1,bus)&&!wayOpen(w,-1,bus))
 for(const mode of ['car','taxi'])assert(!wayOpen(w,1,routeOptions({mode,now,local:true})))
 if(id===143672){
  assert(w.tunnel&&w.deck.every(s=>tunnelHeight(w,s)>=4.79&&abs(s[6]+6.45)<.001&&abs(s[7]+6.45)<.001))
 }else{
  assert(w.b1)
  assert(abs(w.b1Level(0)-hubDepth)<.001&&abs(w.b1Level(w[7])-hubDepth)<.001)
  if(id===143627)assert(abs(w.b1Level(w[7]/2))<.001)
 }
}
const scene=[]
setCollector(batch=>scene.push(batch))
try{prepareWoodlands()}finally{setCollector(null)}
const tris=scene.map(batch=>{
 const list=[]
 for(const data of batch.values())for(let i=0;i<data.length;i+=24){
  const t=[0,8,16].map(d=>data.slice(i+d,i+d+3))
  const xx=t.map(q=>q[0]),zz=t.map(q=>q[2])
  if(min(...xx)>-3890)continue
  list.push([min(...xx),max(...xx),min(...zz),max(...zz),t])
 }
 return list
})
let samples=0,contacts=0,checks=0
const bad=new Map()
for(const tile of tiles.values())for(const s of tile.r){
 const [id,x,z,u,v,l,y,Y]=s
 if(!targets.has(id))continue
 const h=atan2(u,-v),pitch=roadPitch(s,h),c=cos(pitch),sn=sin(pitch)
 const n=ceil(l/.32)
 for(let k=0;k<=n;k++){
  const X=x+u*l*k/n,Z=z+v*l*k/n,level=y+(Y-y)*k/n
  const resolved=drivingDeck(X,Z,level,h,s)
  ++samples
  assert(resolved&&abs(resolved.elev-level)<.03,'wrong layer '+[id,X,Z,level,resolved?.elev])
  if(!west.has(id))continue
  for(const [left,right,back,front,tri]of tris[level<-.13?0:1]){
   if(X<left-7||X>right+7||Z<back-7||Z>front+7)continue
   const local=tri.map(([a,b,d])=>{
    const dx=a-X,dz=d-Z,dy=b-level-.073
    const f=u*dx+v*dz
    return [-v*dx+u*dz,f*c+dy*sn,dy*c-f*sn]
   })
   checks++
   if(intersects(local,[-1.285,1.285,-6.04,6.04,.155,4.43])){
    contacts++
    bad.set([id,tri[0][0].toFixed(1),tri[0][2].toFixed(1)].join(' '),{id,X,Z,level,tri})
   }
  }
 }
}
console.log('Woodlands return and T3 Basement Drive',{samples,checks,contacts})
if(contacts)console.log(JSON.stringify([...bad.values()].slice(0,5)))
assert(!contacts)
