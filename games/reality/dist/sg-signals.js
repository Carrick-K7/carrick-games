// Several OSM signal nodes can mark different carriageways at one crossing.
// Group close heads before deriving a cycle, including those on opposite
// sides of the former 110 m grid. Timing and amber are game assumptions.
import {nearRoad} from './sg-net.js'
import {atPioneerBox,pioneerBox} from './sg-ntu-turns.js'
const {sin,cos,abs,atan2,floor,round,hypot}=Math
const node=(x,z)=>round(x*10)+round(z*10)*1000000
const groups=new Map()
let prepared
function offset(x,z){
 return (floor(x/110)*33+floor(z/110)*19)%46
}
export function indexSignals(signals){
 if(prepared===signals)return
 prepared=signals
 groups.clear()
 const entries=[],cells=new Map(),pioneer=[]
 for(const s of signals){
  const [x,z]=s
  if(atPioneerBox(x,z)){pioneer.push(s);continue}
  const i=floor(x/52),j=floor(z/52)
  let best,d=52
  for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++){
   for(const entry of cells.get(a+b*10000)||[]){
    const distance=hypot(x-entry.x,z-entry.z)
    if(distance<d){best=entry;d=distance}
   }
  }
  if(!best){
   const key=i+j*10000
   best={x,z,heads:[]}
   if(!cells.has(key))cells.set(key,[])
   cells.get(key).push(best);entries.push(best)
  }
  best.heads.push(s)
 }
 if(pioneer.length)entries.push({heads:[...pioneer,pioneerBox.light],centre:pioneerBox.light})
 for(const {heads,centre} of entries){
  let dx=0,dz=0,s=0,c=0
  for(const [x,z] of heads){
   dx+=x;dz+=z
   // At an oblique crossroads both axes should remain stable across
   // drifting lane tangents. A fourth harmonic folds all four arms onto
   // the same axis without treating the sign of a way as its priority.
   const road=nearRoad(x,z,1,true)
   if(road){s+=sin(4*road.h);c+=cos(4*road.h)}
  }
  const [x,z]=centre||[dx/heads.length,dz/heads.length]
  const group={x,z,axis:atan2(s,c)*.25,offset:offset(x,z)}
  for(const p of heads)groups.set(node(...p),group)
 }
}
export const signalGroup=(x,z)=>groups.get(node(x,z))
export function signalPhase(x,z,h,time){
 const group=signalGroup(x,z)
 const across=abs(sin(h-(group?.axis||0)))>Math.SQRT1_2
 const phase=(time+(group?.offset??offset(x,z))+460+(across?23:0))%46
 return phase<18?2:phase<21?1:0
}
