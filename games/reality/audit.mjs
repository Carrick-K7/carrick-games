// Geometry checks run against the same local data and collision functions as the client.
import assert from 'node:assert/strict';
import {createCanvas} from '@napi-rs/canvas';
globalThis.document={getElementById(){return null},createElement(){return createCanvas(1,1)}};
const {setCollector}=await import('./dist/render.js');
const {initPaint}=await import('./dist/paint.js');
const {finalize}=await import('./dist/geo.js');
const {makeCity,road,pois,street,hits,along,inside,footLevel}=await import('./dist/city.js');
const {makeActors,population,simulateTraffic,traffic,itineraries}=await import('./dist/actors.js');
const {roads,buildings,stats,bridges}=await import('./dist/geodata.js');
setCollector(map=>map);
initPaint();makeCity();let tiles=finalize();makeActors();population();
for(let b of tiles)for(let [k,arr] of b.mesh){
 assert(arr.every(Number.isFinite));assert.equal(arr.length%24,0)
}
const sampled=[];
for(const p of pois){
 const [name,u,v,x,z,h]=p;
 assert(road(x,z),name);assert(!hits(x,z,.9),name);
 for(let l of [-1.35,1.35])assert(road(x+l*Math.sin(h),z-l*Math.cos(h)));
 sampled.push([name,street(x,z)])
}
let obstructed={},n=0,major=0,narrow=0;
for(const w of roads){
 for(let i=1;i<w.seg.lengthM;i+=1){
  const [x,z]=along(w.seg,i);if(!inside(x,z,2))continue;
  n++;assert(road(x,z));
  if(hits(x,z,.87,(w.level?.(i)||0)+.82)){
   const k=w.n||w.k;obstructed[k]=(obstructed[k]||0)+1;
   if(w.k==='primary')major++;
   const offset=[.4,-.4,.7,-.7,.95,-.95,1.23,-1.23].find(m=>[-2,-1,0,1,2].every(t=>{
    const [u,v]=along(w.seg,i+t,m);return road(u,v,.87)&&!hits(u,v,.87)
   }));
   if(offset===undefined)narrow++
  }
 }
}
let index=new Set(buildings.map(b=>b.id));
assert.equal(index.size,stats.osm+stats.remote);
for(let i=0;i<360;i++){
 simulateTraffic(.1,i*.1,{x:pois[0][3],z:pois[0][4],h:pois[0][5]},null);
 for(let q of traffic)assert(Number.isFinite(q.x+q.z+q.v))
}
console.log({itineraries:itineraries.map(t=>[t.name,Math.round(t.len)]),vehicles:traffic.length,sampled,buildings:index.size,points:n,obstructed,major,noClearOffset:narrow});
