// Sweep the fixed street-level approach from exit D past B to all six
// queues against the moving vehicle, including its rear swing and mirrors.
import assert from 'node:assert/strict'
import {db,round,saveReport,runLoop} from './qa/service-check.mjs'
import {gradeContact} from './qa/grade-contact.mjs'
import {mirrorGap} from './qa/hubs-envelope.mjs'
import {sengkang} from './dist/sg-sengkang.js'
import {busTrip} from './dist/sg-net.js'
import {line} from './dist/sg-stand-plan.js'

const {face,stands,reserve,id}=sengkang
const scene=gradeContact(),all=[...stands,...reserve],trials=[]
const path=[...sengkang.lines.flat(),...stands.flatMap(s=>[
 ...s.apron,...line([s.front,s.wait,s.exit].map(p=>[p.x,p.z]))
])]
const ways=path.map(leg=>{
 const n=Math.ceil(leg.length/.115),points=[]
 for(let j=0;j<=n;j++)points.push(leg.at(leg.length*j/n,0))
 return {leg,points}
})
assert.equal(all.length,15)
for(const [i,s]of all.entries())for(const p of all.slice(i+1))assert(mirrorGap(s,p)>.2)
let frames=0,pairs=0,checks=0
for(const l of db.lines)for(const [i,k]of l[3].entries())if(k===id){
 const from=Math.max(0,i-1),through=Math.min(l[3].length-1,i+1)
 for(const auto of [true,false]){
  const b=busTrip(l),s=b.list[i].stand,tag=[l[0],l[1],i,+auto].join('/')
  let gap=Infinity,walk=Infinity,near
  const row=runLoop(b,{auto,night:auto,dt:1/60,from,through,traffic(c){
   const [u,v]=face.uv(c.x,c.z)
   if(u< -37||u>66||v< -28||v>28)return Infinity
   assert(Math.abs(c.elev-.073)<.01,tag+' left street level')
   frames++
   for(const p of all){
    if(s===p||(p.x-c.x)**2+(p.z-c.z)**2>18**2)continue
    pairs++
    gap=Math.min(gap,mirrorGap(c,p))
   }
   const C=Math.cos(c.h),S=Math.sin(c.h)
   for(const {leg,points}of ways){
    const [a,d]=leg.uv(c.x,c.z)
    if(Math.abs(d)>9||a< -9||a>leg.length+9)continue
    for(const [x,z]of points){
     const X=x-c.x,Z=z-c.z
     const margin=Math.max(Math.abs(X*S-Z*C)-6.53,Math.abs(X*C+Z*S)-1.6)-.21
     if(margin<walk){walk=margin;near=[...face.uv(x,z),u,v,c.h].map(round)}
     checks++
    }
   }
   return Infinity
  },sample(c){
   const [u,v]=face.uv(c.x,c.z)
   if(u>=-37&&u<=66&&v>=-28&&v<=28)scene.sample(c,c.travel,tag)
  }})
  assert.deepEqual(row.fail,[],tag)
  assert.deepEqual(row.blocked,[],tag)
  assert.equal(row.calls.length,through-from+1,tag)
  trials.push({tag,stand:s.label,gap:Number.isFinite(gap)?round(gap):null,walk:round(walk),near})
 }
}
const margin=Math.min(...trials.flatMap(t=>t.gap==null?[]:[t.gap]))
const publicGap=Math.min(...trials.map(t=>t.walk))
const mesh=scene.measure()
console.log('Sengkang apron',frames,'frames',pairs,'pairs',margin,'m,',checks,'pedestrian pairs',
 publicGap,'m,',mesh.samples,'wheel projections',mesh.gaps.length,'misses')
assert.equal(trials.length,44)
assert(frames>70000&&pairs>120000&&checks>4000000)
assert(margin>.2&&publicGap>.1,JSON.stringify(trials.filter(t=>t.walk<=.1||t.gap!=null&&t.gap<=.2)))
assert(mesh.samples>54000)
assert.deepEqual(mesh.gaps,[])
saveReport({frames,pairs,checks,margin,publicGap,trials,mesh})
