import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
global.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {setCollector}=await import('./dist/render.js')
const {initPaint,nightWindows}=await import('./dist/paint.js')
const {makeCity,hits,footLevel,pois}=await import('./dist/city.js')
const {cloudStart,cloudBuildings,deckY,parkView}=await import('./dist/cloud-park.js')
const {roads,buildings}=await import('./dist/geodata.js')
const {clearance}=await import('./dist/dynamics.js')
const {fleet}=await import('./dist/motors.js')
const {finalize}=await import('./dist/geo.js')
setCollector(b=>b.clear())
initPaint();nightWindows();makeCity();finalize()
assert.equal(buildings.filter(b=>cloudBuildings.has(b.id)).length,cloudBuildings.size)
assert.equal([...cloudBuildings.values()].filter(t=>t.reference).length,3)
for(const aspect of [.5,1,1.6,2.2]){
 for(const yaw of [-3,0,3])assert(parkView(yaw,-.7,1,0,aspect).every(Number.isFinite))
}
function traverse(path,level){
 let [x,z]=path[0],peak=level,low=level
 for(let [a,b]of path){
  let n=Math.max(1,Math.ceil(Math.hypot(a-x,b-z)/.086))
  for(let i=0;i<=n;i++){
   const u=x+(a-x)*i/n,v=z+(b-z)*i/n
   let next=footLevel(u,v,level)
   const at=JSON.stringify({u,v,level,next})
   assert(next!==null,'drop '+at);assert(!hits(u,v,.32,next+.47),'blocked '+at)
   assert(Math.abs(next-level)<.29,'change '+at)
   level=next;peak=Math.max(peak,next);low=Math.min(low,next)
  }
  x=a;z=b
 }
 return {peak,low,level}
}
const path=[[-97,-3542],[-131,-3542],[-131,-3546],[-232,-3546],[-232,-3561],[-249,-3561],[-249,-3569],[-275,-3569]]
for(const pts of [path,[...path].reverse()]){
 const {peak,level}=traverse(pts,0)
 assert.equal(peak,deckY);assert(Math.abs(level)<.2)
}
for(let j of [3,5]){
 const {x,z,elev}=cloudStart
 traverse([[x,z],[x,-3546],...path.slice(3,j+1)],elev)
}
assert.equal(footLevel(-181,-3554,deckY),null,'pool')
assert.equal(footLevel(-195,-3534.91,deckY),null,'rail')
assert(Math.abs(footLevel(-195,-3552,0))<.1)
assert.equal(footLevel(-195,-3552,deckY),deckY)
const way=roads.find(w=>w.id===705403726)
const {low,level}=traverse(way.p,0)
assert(low<-6&&Math.abs(level)<.02)
for(const q of way.seg)for(let t=1;t<q.l;t+=.25){
 const x=q.x+t*q.u,z=q.z+t*q.v
 assert(clearance(x,z,q.a,fleet[0],way.level(t)),'underpass at '+t)
}
const [,,,x,z,a]=pois.find(p=>p[0]==='天安云谷')
assert(clearance(x,z,a,fleet[0]))
console.log('Cloud Park OK: mapped buildings, panoramas, both stairs, entry, street, rails and drive-through.')
// Reach the western stair on foot from the inbound M198 stop without cutting
// through a tower, the planted median or the ramp.
const {routes}=await import('./dist/network.js')
const {board}=await import('./dist/bus.js')
const r=routes.find(t=>t.no==='M198'&&t.stops.at(-1).name==='天安云谷'),c={}
board(c,r,r.stops.length-1)
const forward=-c.bus.spec.doors[0].z
const sx=c.x+2.65*Math.cos(c.h)+forward*Math.sin(c.h),sz=c.z+2.65*Math.sin(c.h)-forward*Math.cos(c.h)
const seen=new Set(),queue=[]
function push(i,j){
 const u=sx+i*.35,v=sz+j*.35
 if(u< -283||u> -201||v< -3724||v> -3564)return
 const id=i*10000+j
 if(seen.has(id))return
 seen.add(id)
 const l=footLevel(u,v,0)
 if(l===null||Math.abs(l)>.2||hits(u,v,.32,.49))return
 queue.push([i,j])
}
push(0,0)
let arrived=false
for(let i=0;i<queue.length;i++){
 const [x,z]=queue[i]
 if(Math.hypot(sx+x*.35+275,sz+z*.35+3569)<.26){arrived=true;break}
 push(x+1,z);push(x-1,z);push(x,z+1);push(x,z-1)
}
assert(arrived,'path to stairs from '+sx+','+sz+', visited '+queue.length+' points')
console.log('Inbound M198 front door to west stair OK')

// Walking graph on actual floor and hull queries, not just geometric overlap of slabs.
// Separate street and deck nodes permit passage on both layers at the same (x,z).
const {cloudPlaces,stairs}=await import('./dist/cloud-district.js')
const {retail,streetParking}=await import('./dist/retail.js')
const {road,project}=await import('./dist/city.js')
for(const [edge,z,dir] of stairs){
 const a=[edge-dir*.91,z],b=[edge+dir*20.01,z]
 assert.equal(traverse([b,a],footLevel(...b,0)).level,deckY)
 assert(traverse([a,b],deckY).level<.29)
}
const flight=[[-100.1,-3639],[-100.1,-3606],[-128,-3606],[-128,-3610.75]]
assert.equal(traverse(flight,7.56).level,16.2)
assert.equal(traverse([...flight].reverse(),16.2).level,7.56)
console.log('3B gallery both ways OK')
const targets=[...cloudPlaces,...retail.filter(q=>q.slug.startsWith('cloud-'))]
const goal=new Map()
for(const q of targets){
 assert(q.spot,'No landing at '+q.slug)
 const {x,z,elev}=q.spot

 assert(!hits(x,z,.36,elev+.47))
 assert.equal(footLevel(x,z,elev),elev)
 for(const m of fleet)assert(streetParking(q.spot,m,{project,road,clearance}),q.slug+' car '+m.title)
 goal.set(q.slug,q.spot)
}
const units=.52,W=929,H=717,area=W*H,N=area*3
const heights=new Float32Array(N),blocked=new Uint8Array(N),trail=new Int32Array(N),fifo=new Int32Array(N)
let size=0
const grid=(x,z)=>Math.round((x+495)/units)+W*Math.round((z+3820)/units)
function enter(pt,h,src){
 const x=-495+pt%W*units,z=-3820+Math.floor(pt/W)*units
 let k=pt+(h>8.01?area*2:h>3.8?area:0)
 if(blocked[k]&&Math.abs(heights[k]-h)<.02)return
 const y=footLevel(x,z,h)
 if(y===null||Math.abs(y-h)>.41)return
 k=pt+(y>8.01?area*2:y>3.8?area:0)
 if(blocked[k]||hits(x,z,.32,y+.47))return
 if(src>=0){
  const ox=-495+src%W*units,oz=-3820+Math.floor(src%area/W)*units
  const yy=footLevel((x+ox)/2,(z+oz)/2,h)
  if(yy===null||Math.abs(yy-h)>.295||Math.abs(y-yy)>.295||hits((x+ox)/2,(z+oz)/2,.32,yy+.47))return
 }
 blocked[k]=1;heights[k]=y;trail[k]=src;fifo[size++]=k
}
enter(grid(cloudStart.x,cloudStart.z),deckY,-1)
for(let j=0;j<size;j++){
 const k=fifo[j],i=k%area,y=heights[k]
 if(i%W)enter(i-1,y,k)
 if(i%W!==W-1)enter(i+1,y,k)
 if(i>=W)enter(i-W,y,k)
 if(i<area-W)enter(i+W,y,k)
}
for(const [id,p] of goal)for(let off of [0,-W,W,1,-1]){
 const k=grid(p.x,p.z)+off+(p.elev>8.01?area*2:p.elev>3.8?area:0)
 if(blocked[k]&&Math.abs(heights[k]-p.elev)<.43){goal.delete(id);break}
}
if(goal.size)for(let j=-3641;j<=-3604;j++){
 const k=grid(-100,j);console.log(j,heights[k+area],heights[k+area*2])
}
console.log('Public walking routes:',size,'samples,',targets.length,'goals. Unreachable:',[...goal.keys()])
assert(!goal.size,'Walkway not connected')

// All inspection links are matched to a live carriageway and a hull-checked parking pose.
const {endStreets,approachPoint}=await import('./dist/access.js')
const {readFileSync}=await import('node:fs')
const {records}=JSON.parse(readFileSync('dist/access.html','utf8').split('const data=')[1].split(',$=k=>')[0])
assert.equal(endStreets.length,records.filter(r=>r.state===1).length)
const missing=[]
for(const {i,id,dir,k} of records){
 assert.equal(roads[i].id,id)
 for(const m of fleet){
  const result=approachPoint(i+'_'+dir,roads,m,clearance)
  if(!result)missing.push([k,i,m.title])
 }
}
console.log('Approach links:',records.length,'Unavailable:',missing.length,missing.slice(0,20))
assert.equal(missing.length,0)

// The two centre lines run towards their shared node. Sweep all lanes
// continuously through the join, reversing the lateral offset on the far arm.
const pathQ=roads.find(w=>w.id===1256770696),pathS=roads.find(w=>w.id===1256770694)
const {along}=await import('./dist/geometry.js')
assert.deepEqual(pathQ.p.at(-1),pathS.p.at(-1))
for(const m of fleet)for(const off of [-5.055,-1.685,1.685,5.055]){
 const trace=s=>{
  const w=s>0?pathS:pathQ
  return along(w.seg,w.seg.lengthM-Math.abs(s),s>0?-off:off)
 }
 for(let d=-70;d<=70;d+=.12){
  const [x,z]=trace(d),[x1,z1]=trace(d-.45),[x2,z2]=trace(d+.45)
  const a=Math.atan2(x2-x1,z1-z2)+(off<0?Math.PI:0)
  assert(road(x,z,m.W*.9)&&clearance(x,z,a,m),'bend '+m.title+' '+off+' '+d)
 }
}
console.log('Qiusuo / Sicheng approach and turn clearance OK')
