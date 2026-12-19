import {createCanvas} from '@napi-rs/canvas'
import assert from 'node:assert/strict'
globalThis.document={getElementById(){return null},createElement(){return createCanvas(1,1)}};
const {setCollector}=await import('./dist/render.js');
const {initPaint}=await import('./dist/paint.js');
const {makeCity,road,pois,hits,along}=await import('./dist/city.js');
const {makeActors,population,simulateTraffic,traffic,itineraries,vehicleParts}=await import('./dist/actors.js');
const {fleet}=await import('./dist/motors.js');
const {approaches,controllers,phase,approaching}=await import('./dist/signals.js')
setCollector(map=>map);initPaint();makeCity();makeActors();population()
let covered=0
for(let m of fleet){
 let v=vehicleParts(m.id),lo=[99,99,99],hi=[-99,-99,-99],cnt=0, bodyHalfWidth=0
 assert(Math.abs(v[2].z-v[1].z-m.base)<1e-7)
 for(let p of v){
  for(let [id,b] of p.mesh){
   assert.equal(b.length%24,0);assert(b.every(Number.isFinite));cnt+=b.length/24;
   for(let i=0;i<b.length;i+=8){
    for(let k=0;k<3;k++){
     if(p.name==="左右后视镜"||p.name==="出租顶灯")continue;let x=b[i+k]+[p.x,p.y||0,p.z][k]
     if(p===v[0]&&k===0) bodyHalfWidth=Math.max(bodyHalfWidth,Math.abs(x))
     lo[k]=Math.min(x,lo[k]);hi[k]=Math.max(x,hi[k])
    }
   }
  }
 }
 console.log(m.title,lo,hi,hi.map((x,i)=>Math.round(1000*(x-lo[i]))),cnt)
 // Dimensions describe the body. S 680 wheel faces protrude 6.5 mm per side.
 assert.equal(Math.round(2000*bodyHalfWidth),m.dim[1])
 assert.deepEqual([2,0,1].map(i=>Math.round(1000*(hi[i]-lo[i]))),[m.dim[0], m.id===4?1934:m.dim[1], m.dim[2]]);
 for(let p of pois)for(let a of [-1,0,1]){
  let x=p[3]+(m.L-m.W)*a*Math.sin(p[5]),z=p[4]-(m.L-m.W)*a*Math.cos(p[5]);
  assert(road(x,z,.94*m.W)&&!hits(x,z,m.W))
 }
 for(let sig of approaches){
  // Select a point on the final approach after any preceding, closely spaced stop line.
  const dist=[48,32,19,11,5,2].find(k=>{
   const d=sig.stop+m.L+k
   return approaching({x:sig.x-d*sig.s,z:sig.z+d*sig.c,h:sig.h},0,m.L)?.sig===sig
  })
  assert(dist,'could not target '+sig.key)
  const d=sig.stop+m.L+dist;
  let c={h:sig.h,x:sig.x-d*sig.s,z:sig.z+d*sig.c,v:Math.min(15,Math.sqrt(6*(dist-1)))}
  covered++
  const stage=sig.hub.steps[sig.axis+Number(approaching(c,0,m.L).left&&sig.left)];
  const t=2*sig.hub.cycle-sig.hub.offset+stage.start+stage.length+4;
  // M097 gives the player control of braking. Test the live signal and stop-line
  // geometry at the front bumper for every model instead of calling retired stopSpeed.
  for(const remaining of [dist, 1, .01, 0, -.3]) {
   const offset=sig.stop+m.L+remaining
   const car={...c,x:sig.x-offset*sig.s,z:sig.z+offset*sig.c}
   const seen=approaching(car,t,m.L)
   assert.equal(seen?.sig.key,sig.key,'signal at '+sig.key)
   assert.equal(seen.status,2,'red at '+sig.key)
   assert(Math.abs(seen.d-remaining)<1e-6,'bumper distance at '+sig.key)
   assert.equal(car.v,c.v,'signal observation must not brake the player')
  }

 }
}
console.log('Passed red-light approaches',covered)
let checks=0;
for(let ctrl of controllers)for(let t=0;t<ctrl.cycle;t+=.25){
 const ss=approaches.filter(s=>s.hub===ctrl);
 let open=new Set();
 for(let sig of ss){
  const p=phase(sig,t),l=phase(sig,t,true);
  if(!p.status)open.add(sig.axis);if(!l.status&&sig.left)open.add(sig.axis+1);
  assert(!(p.ped&&(p.status===0||l.status===0)));checks++
 }
 assert(open.size<=1)
}
const active=new Set(traffic.flatMap(c=>c.stops.map(s=>s.sig.key)))
console.log({checks,controlled:active.size,approaches:approaches.length,missing:approaches.filter(s=>!active.has(s.key)).map(s=>s.w.n),peds:approaches.map(s=>s.pedLamps?.length||0).join('')})
let violations=0,total=0,through=0,braked=0;
for(let j=1;j<=3200;j++){
 const before=traffic.map(a=>a.at),t=j/10
 simulateTraffic(.1,t,{x:1e4,z:1e4,h:0})
 for(let [i,q] of traffic.entries())for(let s of q.stops){
  if(q.v<.07&&Math.abs(s.at-q.at-q.half)<2)braked++;
  if(before[i]+q.half>=s.at||q.at+q.half<s.at)continue;
  let p=phase(s.sig,t);
  if(p.status===2&&q.commit!==s)violations++;
  if(!p.status)through++;
  total++
 }
}
console.log({violations,total,through,braked});assert(!violations&&braked&&through)
