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
const {retail,streetParking,platformSpot}=await import('./dist/retail.js')
const {road,project}=await import('./dist/city.js')
const {platforms}=await import('./dist/network.js')
assert.equal(new Set(retail.map(o=>o.slug)).size,retail.length)
const {matchPlace}=await import('./dist/atlas.js')
for(const [query,expected] of [['79号渔船','79'],['七十九号渔船','79'],['79號漁船','79'],['招行','cmb'],['2A01','muwu'],['木屋烧烤二店','bbq'],['八合里','beef'],['天安云谷 4栋 209','beef']]){
 const a=retail.filter(q=>matchPlace(q.name+q.branch+q.address+q.alias,query))
 assert.deepEqual(a.map(r=>r.slug),['cloud-'+expected])
}
let maxDist=0,failed=0
for(const q of [...retail,...platforms]){
 const spot=q.spot||platformSpot(q,{road,hits,footLevel})
 if(!spot){console.log('NO SPOT',q.slug||q.name,q.x,q.z);failed++;continue}
 const {x,z,elev,h}=spot
 assert(Number.isFinite(h)&&!hits(x,z,.39,elev+.44),q.slug||q.name)
 assert(elev>6||!road(x,z,-.38))
 assert.equal(footLevel(x,z,elev),elev)
 assert(Math.abs((q.y||0)-elev)<.51)
 if(q.slug){
  let y=elev,d=Math.hypot(x-q.x,z-q.z)
  for(let r=d;r>.73;r-=.14){
   const u=q.x+(x-q.x)*r/d,v=q.z+(z-q.z)*r/d
   const lev=footLevel(u,v,y)
   if(lev==null||Math.abs(lev-y)>.38||hits(u,v,.32,lev+.47)){console.log('Door approach failed',q.slug,u,v,y,lev,r);failed++;break}
   y=lev
  }
 }
 for(const m of fleet){
  const a=streetParking(spot,m,{road,project,clearance})
  assert(a&&clearance(...a.slice(0,3),m),q.slug||q.name)
  maxDist=Math.max(maxDist,Math.hypot(a[0]-x,a[1]-z))
 }
}
console.log({shops:retail.length,platforms:platforms.length,maxDist,failed})
assert(!failed)
