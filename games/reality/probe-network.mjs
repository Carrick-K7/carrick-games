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
console.log('platforms',platforms.length,'stops',new Set(platforms.map(s=>s.name)).size)
for(const [i,m] of markets.entries()){let [x,z,h]=m.drive;console.log(m.name,'drive',road(x,z,.98),hits(x,z,1.3),inside(x,z,1.2),'walk',Array.from({length:16},(_,d)=>{const [x,z]=marketDoor(i,d+.2);return +hits(x,z,.35)}).join(''))}
const {assignments}=await import('./dist/bus-fleet.js')
for(let r of routes)for(const m of assignments[r.no]){
 let fails=[],off=0,k=0,stops=r.stops.filter(p=>!clearance(p.x,p.z,p.h,m)).map(p=>p.name)
 for(let i=0;i<=r.length;i+=1){
  let [x,z,h]=pose(r,i)
  if(!road(x,z,.6))off++
  if(!clearance(x,z,h,m)){
   k++;if(!fails.length||i-fails.at(-1)[0]>26)fails.push([i,x|0,z|0,inside(x,z,2)?'blk':'out'])
  }
 }
 if(k||off||stops.length)process.exitCode=1
 console.log(r.no,m.code,r.rev,'bad',k,'off',off,'stops',stops.join(','),fails.map(t=>t.slice(1).join()).join(' / '))
}
