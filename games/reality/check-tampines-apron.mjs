import assert from 'node:assert/strict'
import {db,round,saveReport,runLoop} from './qa/service-check.mjs'
import {gradeContact} from './qa/grade-contact.mjs'
import {mirrorGap} from './qa/hubs-envelope.mjs'
import {tampines,tampinesConcourse} from './dist/sg-tampines.js'
import {busTrip} from './dist/sg-net.js'
import {line} from './dist/sg-stand-plan.js'

// All calls, including three loop turns, with every other bus stand
// occupied. Sample the walking strips independently of any bus timer.
const scene=gradeContact(),trials=[]
let frames=0,pairs=0,checks=0
for(const site of [tampines,tampinesConcourse]){
 const {id,stands,face}=site
 const inner=site===tampines?
  (u,v)=>u>=-100&&u<=90&&v>=-74&&v<111:
  (u,v)=>u>=50&&u<190&&v>=372&&v<=451
 const route=[...site.lines.flat(),...stands.flatMap(s=>[
  ...s.apron,...line([s.front,s.wait,s.exit].map(p=>[p.x,p.z]))
 ])]
 const ways=route.map(leg=>{
  const n=Math.ceil(leg.length/.125)
  return {leg,points:Array.from({length:n+1},(_,j)=>leg.at(j*leg.length/n,0))}
 })
 for(const l of db.lines)for(const [i,k]of l[3].entries())if(k===id){
  const from=Math.max(0,i-1),through=Math.min(l[3].length-1,i+1)
  for(const auto of [true,false]){
   const b=busTrip(l),s=b.list[i].stand,tag=[l[0],l[1],i,+auto].join('/')
   let gap=Infinity,walk=Infinity,near,peer
   const row=runLoop(b,{auto,night:auto,dt:1/60,from,through,traffic(c){
    const [u,v]=face.uv(c.x,c.z)
    if(!inner(u,v))return Infinity
    assert(Math.abs(c.elev-.073)<.01,tag+' level')
    frames++
    for(const p of stands){
     if(s===p||(p.x-c.x)**2+(p.z-c.z)**2>18**2)continue
     pairs++
     const d=mirrorGap(c,p)
     if(d<gap){gap=d;peer=[p.label,round(u),round(v)]}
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
    if(inner(u,v))scene.sample(c,c.travel,tag)
   }})
   assert.deepEqual(row.fail,[],tag)
   assert.deepEqual(row.blocked,[],tag)
   assert.equal(row.calls.length,through-from+1,tag)
   assert(gap>.2&&walk>.1,tag+' '+[gap,walk,peer,near].join(','))
   trials.push({tag,id,stand:s.label,gap:Number.isFinite(gap)?round(gap):null,peer,walk:round(walk),near})
  }
 }
}
const gap=Math.min(...trials.flatMap(t=>t.gap==null?[]:[t.gap]))
const walk=Math.min(...trials.map(t=>t.walk))
const mesh=scene.measure()
console.log('Tampines aprons',frames,'frames',pairs,'pairs',gap,'m,',checks,'pedestrian pairs',
 walk,'m,',mesh.samples,'wheel projections',mesh.gaps.length,'misses')
assert.equal(trials.length,120)
assert(frames>75000&&pairs>70000&&checks>8000000)
assert(mesh.samples>180000)
assert.deepEqual(mesh.gaps,[])
saveReport({frames,pairs,checks,gap,walk,trials,mesh})
