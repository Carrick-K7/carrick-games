// Measure the apron as rendered. All unused positions are occupied in
// this stress test. The other 21 full-sized buses include both mirrors.
import assert from 'node:assert/strict'
import {db,round,saveReport,runLoop} from './qa/service-check.mjs'
import {gradeContact} from './qa/grade-contact.mjs'
import {mirrorGap} from './qa/hubs-envelope.mjs'
import {batok} from './dist/sg-bukit-batok.js'
import {busTrip} from './dist/sg-net.js'
const {face,stands,reserve,id}=batok
const scene=gradeContact(),all=[...stands,...reserve],trials=[]
assert.equal(all.length,22)
const ramp=db.roads[52778].deck
// Project the whole roof rectangle into the garage ramp frame. Test
// its vertices and every edge meeting a slab edge. Sampling only the
// middle and both ends would miss a low point inside a long roof edge.
function headroom(c){
 const [,x,z,u,v]=ramp[0],C=Math.cos(c.h),S=Math.sin(c.h)
 const roof=[[-6.06,-1.29],[6.06,-1.29],[6.06,1.29],[-6.06,1.29]].map(([m,n])=>{
  const X=c.x+S*m+C*n-x,Z=c.z-C*m+S*n-z
  return [X*u+Z*v,X*v-Z*u]
 })
 const d=[]
 for(const [i,[a,b]] of roof.entries()){
  const [A,B]=roof[(i+1)%4]
  if(Math.abs(b)<=2.51)d.push(a)
  for(const edge of [-2.51,2.51]){
   if((b-edge)*(B-edge)<0)d.push(a+(A-a)*(edge-b)/(B-b))
  }
 }
 if(!d.length)return Infinity
 const first=Math.min(...d),last=Math.max(...d)
 let height=Infinity
 for(const [,,,,,length,lo,hi,start] of ramp){
  if(last<start||first>start+length)continue
  assert(hi<=lo)
  const t=Math.min(1,(last-start)/length)
  height=Math.min(height,lo+(hi-lo)*t-.32)
 }
 return height
}
const inside=(u,v)=>u>=-83&&u<=60&&v>=-43&&v<=76
let poses=0,pairs=0,overlaps=0,clearance=Infinity
for(const l of db.lines)for(const [i,k] of l[3].entries())if(k===id){
 const from=Math.max(0,i-1),through=from+1
 for(const auto of [true,false]){
  const b=busTrip(l),s=b.list[i].stand,tag=[l[0],l[1],i,+auto].join('/')
  let gap=Infinity,neighbour=null,underBridge=false
  const row=runLoop(b,{auto,night:auto,dt:1/60,from,through,traffic(c){
   const [u,v]=face.uv(c.x,c.z)
   if(!inside(u,v))return Infinity
   assert(Math.abs(c.elev-.073)<.01,tag+' left the ground')
   poses++
   if(s.endOn&&u>39&&v<0){
    const y=headroom(c)
    if(y<Infinity){
     clearance=Math.min(clearance,y)
     underBridge=true;overlaps++
    }
   }
   for(const q of all){
    if(q===s||(q.x-c.x)**2+(q.z-c.z)**2>18**2)continue
    const m=mirrorGap(c,q)
    pairs++
    assert(m>.2,tag+' overlaps '+q.label+' at '+[u,v]+' by '+m)
    if(m<gap){gap=m;neighbour=q.label}
   }
   return Infinity
  },sample(c){
   const [u,v]=face.uv(c.x,c.z)
   if(!inside(u,v))return
   scene.sample(c,c.travel,tag)
  }})
  assert.deepEqual(row.fail,[],tag)
  assert.deepEqual(row.blocked,[],tag)
  assert.equal(row.calls.length,2,tag)
  if(s.endOn)assert(underBridge,tag)
  trials.push({tag,stand:s.label,neighbour,gap:neighbour?round(gap):null})
 }
}
const mesh=scene.measure()
const margin=Math.min(...trials.filter(t=>t.neighbour).map(t=>t.gap))
console.log('Bukit Batok apron',poses,'frames',pairs,'pairs',margin,'m margin',overlaps,'garage probes',
 round(clearance),'m clearance',mesh.samples,'wheel projections',mesh.gaps.length,'misses')
assert(trials.length===64&&poses>90000&&pairs>190000&&overlaps>1000&&clearance>4.92)
assert(mesh.samples>120000)
assert.deepEqual(mesh.gaps,[])
saveReport({trials,poses,pairs,margin,overlaps,clearance,mesh})
