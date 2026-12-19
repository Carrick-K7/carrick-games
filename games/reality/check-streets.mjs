import {createCanvas} from '@napi-rs/canvas'
global.document={getElementById(){},createElement:()=>createCanvas(1,1)}
global.location={search:'cpu'}
const {initPaint,nightWindows}=await import('./dist/paint.js')
const {hits,makeCity,road,inside,material}=await import('./dist/city.js')
const {setCollector}=await import('./dist/render.js')
const {routes,platforms,markets,marketDoor,pose}=await import('./dist/network.js')
const {clearance}=await import('./dist/dynamics.js')
const {C,S}=await import('./dist/geo.js')
import fs from 'node:fs'
global.fetch=async()=>({arrayBuffer:async()=>fs.readFileSync('dist/render.wasm')})
const {init}=await import('./dist/render.js')
setCollector(b=>{b.clear()})
initPaint();nightWindows();makeCity();
import assert from 'node:assert/strict'
const {roads,pois,buildings}=await import('./dist/geodata.js')
const {BANXING,ARTS}=await import('./dist/civic.js')
const {along}=await import('./dist/geometry.js')
const {deckAt,hills}=await import('./dist/levels.js')
const {fleet}=await import('./dist/motors.js')
const {driveStep}=await import('./dist/dynamics.js')
const bx=roads.find(w=>w.id===BANXING),L=bx.seg.lengthM
assert.equal(buildings.filter(b=>b.id===ARTS).length,1)
for(let d=0;d<=L;d+=1)for(let o of [-9,-5.1,0,5.1,9]){
 const [x,z]=along(bx.seg,d,o)
 assert(hills(x,z)<.02,'Untrimmed terrain at '+d+' / '+o)
}
assert(!hits(-491,-1475,.55),'East plaza pedestrian start')
const {pavingAt}=await import('./dist/paving.js')
for(const p of platforms)assert(Math.abs(pavingAt(p.x+C(p.h),p.z+S(p.h))-.138)<.001,p.name)
const {islands}=await import('./dist/islands.js')
for(const [pts] of islands)for(const [x,z] of pts)assert(!road(x,z,0),'Raised island crosses a road at '+x+','+z)
for(let [i,m]of fleet.entries())for(let dir of [0,1]){
 let s=dir?-1:1,off=dir?-3.38:3.32,[x,z,a]=along(bx.seg,dir?L-9:9,off)
 let c={x,z,h:a+Math.PI*dir,steer:0,v:0,model:m.id,assist:false},lowest=0,drop=0
 for(let n=0;n<8600&&Math.hypot(c.x-x,c.z-z)<L-19;n++){
  const y=c.elev||0
  driveStep(c,m,.0125,n*.0125,{f:c.v<5.54?1:0,steer:0,hand:false})
  lowest=Math.min(lowest,c.elev)
  drop=Math.max(drop,Math.abs(y-c.elev))
 }
 const d=Math.hypot(c.x-x,c.z-z)
 console.log(m.short,dir,d.toFixed(2),lowest.toFixed(2),drop.toFixed(4),c.x.toFixed(1),c.z.toFixed(1))
 if(!(d>L-20&&lowest< -6.3&&drop<.05&&Math.abs(c.elev)<.1))process.exitCode=1
}
for(let p of pois.slice(-2)){
 console.log(p[0],p[3],p[4],road(p[3],p[4],.92),hits(p[3],p[4],1))
 assert(!hits(p[3],p[4],1)&&road(p[3],p[4],.92))
}
