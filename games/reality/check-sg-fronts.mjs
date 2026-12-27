// Validate data associations and real movement, including unreachable
// addresses. A rejected address must not be replaced by a distant road.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {db} from './qa/service-check.mjs'
import {streetLabel,validFronts} from './dist/sg-property.js'
import {openFloor,lowerWalls} from './dist/sg-clearance.js'
import {dry,inBlock,drivingDeck,inside,nearRoad,nearTraffic,floorOf} from './dist/sg-net.js'
import {wayOpen,openLanes,routeOptions} from './dist/sg-rights.js'
const {streetDetails}=await import('./dist/sg-streets.js')
const {wallCoords,onWall}=await import('./dist/sg-frontage.js')
const {prepareBusway,coachPath}=await import('./dist/sg-busway.js')
const {streetArrival,roadArrival}=await import('./dist/sg-arrival.js')
const {walkStep}=await import('./dist/sg-walk.js')
prepareBusway()
const read=f=>JSON.parse(gunzipSync(readFileSync(f)))
const fronts=read('dist/sg/fronts.bin'),audit=read('qa/fronts.json.gz')
assert(validFronts(fronts))
assert(!validFronts([fronts[0].concat([[124293,1990,3,1]]),...fronts.slice(1)]))
assert.deepEqual(fronts.map(a=>a.length),[11582,4790,9189,11450,5275,122])
const registered=new Set(fronts[3].map(r=>r[0]))
assert.equal(registered.size,11450)
for(const j of fronts[4])assert(!registered.has(j))
const counts={}
const add=k=>counts[k]=(counts[k]||0)+1
for(const b of db.blocks){
 if(!b.hdb&&!b.conserved&&!b.tenants)continue
 const f=streetDetails(b)
 if(!f)continue
 const e=f.edges[0]
 if(b.hdb){
  assert.equal(f.finish.floors,b.hdb.floors)
  assert(b.sg.number&&b.sg.street)
  if(f.home)add('estates')
  if(f.carpark)add('carparks')
 }
 for(const door of e.doors){
  const p=onWall(e,door.along,0)
  assert(Math.hypot(p.x-door.x,p.z-door.z)<=.331)
  add('doors')
 }
 if(f.old&&b.conserved){
  assert.equal(f.cuts[0],-e.w/2)
  assert.equal(f.cuts.at(-1),e.w/2)
  for(let i=1;i<f.cuts.length;i++)assert(f.cuts[i]-f.cuts[i-1]>2.6)
  if(f.cuts.length>2)add('split')
  if(e.d>1.3){
   const a=onWall(e,.34-e.w/2,.58),foot={...a,y:1.67}
   let ok=true
   for(let x=.34-e.w/2;x<=e.w/2-.34;x+=.18){
    const p=onWall(e,x,.58)
    if(!walkStep(foot,p.x,p.z)){ok=false;break}
   }
   add(ok?'arcades':'blocked')
  }
 }
 let end=-e.w/2
 for(const {p,x,span,depth}of f.business){
  const [along,d]=wallCoords(e,p[3],p[4])
  assert(p.site.wall&&Math.abs(along-x)<.54&&d===depth&&depth>=-4.5)
  assert(x-span/2>end&&x+span/2<e.w/2)
  end=x+span/2
  add('panels')
 }
}
for(const p of db.places){
 const site=p.site
 if(!site)continue
 const b=db.blocks[site.i],address=streetLabel(db,site)
 if(!site.hall){
  const [,edited,index]=audit.tenants.links[site.j]
  assert.equal(index,site.i)
  assert(registered.has(site.j)&&b.tenants.includes(p)&&edited<='2026-12-16')
  assert(address.includes(site.number||b.sg.number)&&address.includes(site.street||b.sg.street))
 }
 const q=streetArrival({x:p[3],z:p[4],site})
 if(!q){add('unavailable');continue}
 assert(!inBlock(q.x,q.z)&&dry(q.x,q.z))
 assert(!nearTraffic(q.x,q.z)&&!coachPath(q.x,q.z,.22))
 if(q.entrance==='沿街骑楼'){
  const cut=floorOf(b),road=nearRoad(q.x,q.z,1,false,0)
  assert(inside(b[3],q.x,q.z)&&openFloor(cut,q.x,q.z))
  assert.equal(road.name,site.street||b.sg.street)
  const match=lowerWalls(b[3],cut,inside).some(([x,z,u,v,,route])=>{
   if(route!==road.s[0])return false
   const len=Math.hypot(u,v),e={x:x+u/2,z:z+v/2,u:u/len,v:v/len}
   const [at,depth]=wallCoords(e,q.x,q.z)
   if(Math.abs(at)+.7>len/2||depth<.61||depth>.85)return false
   const foot={...q,y:q.eye}
   for(const sign of [-1,1])for(let step=0;step<=16;step++){
    const p=onWall(e,at+sign*Math.min(step,16-step)*.08,depth)
    assert(walkStep(foot,p.x,p.z)&&!nearTraffic(p.x,p.z)&&!coachPath(p.x,p.z,.22))
   }
   return true
  })
  assert(match,address)
  const forward={x:q.x,z:q.z,y:q.eye}
  for(let step=1;step<=20;step++){
   const x=q.x+Math.sin(q.h)*step*.12,z=q.z-Math.cos(q.h)*step*.12
   assert(walkStep(forward,x,z)&&!nearTraffic(x,z,.22)&&!coachPath(x,z,.22),'No clear first steps at '+address)
  }
 }else if(b)assert(!inside(b[3],q.x,q.z))
 assert(walkStep({x:q.x,z:q.z,y:q.eye},q.x,q.z))
 add(q.entrance)
}
console.log('Singapore frontage survey',counts)
assert(counts.estates>9600&&counts.carparks>780&&counts.panels>1400)
assert.equal(counts.blocked||0,0,'Interrupted five-foot way')
assert(counts.split>60&&counts.arcades>1000&&counts.unavailable<200)
assert(counts['地图入口']>1000&&counts['店面外']>1350)
assert(counts['沿街骑楼']>250&&counts['同址楼外']>=16&&counts.unavailable<50)
const cases=['Orchard Road','East Coast Parkway','Boon Lay Way','Nanyang Drive','Cross Street','Marina Coastal Expressway']
const options=routeOptions({now:Date.UTC(2026,11,28,8)})
for(const name of cases){
 const id=db.names.indexOf(name),w=db.roadIndex.get(id)
 const a=w[5],i=2*Math.floor(a.length/4),t={road:w[8],x:a[i],z:a[i+1]}
 const p=roadArrival(t,options)
 assert(p&&wayOpen(w,p.m,options)&&openLanes(w,p.m,options)&(1<<p.lane),name)
 assert.equal(drivingDeck(p.x,p.z,p.elev,p.h).s[0],t.road)
 if(name==='Marina Coastal Expressway')assert(p.elev< -5)
}
assert.equal(roadArrival({road:-1,x:0,z:0}),undefined)
