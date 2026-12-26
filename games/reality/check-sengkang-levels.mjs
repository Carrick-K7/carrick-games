import assert from 'node:assert/strict'
import {saveReport} from './qa/service-check.mjs'
import {profiles} from './qa/hubs-profile.mjs'
import {tiles,distTo} from './dist/sg-net.js'
import {sengkang} from './dist/sg-sengkang.js'

const levels=profiles(()=>{
 const stc=[...tiles.values()].flatMap(t=>t.metro||[]).find(t=>t.code==='STC')
 const door=stc.doors.find(p=>p.letter==='B')
 const c=Math.cos(stc.a),s=Math.sin(stc.a)
 const where=(key,u,v,...expected)=>({key,x:stc.x+c*u-s*v,z:stc.z+s*u+c*v,expected,origin:stc})
 const lower=where('B',door.u-6,door.v,.043)
 // The public path must end at the actual lower landing, not on a
 // road or in the elevated rail shell at the centre of the station.
 const [x,z]=sengkang.paths.at(-1).at(-1)
 assert(distTo({x,z},lower)<.45)
 return [
  lower,
  ...Array.from({length:36},(_,j)=>where('B-'+(j+1),door.u-5+(j+.5)*10/36,door.v,6.03*(j+1)/36)),
  where('mezzanine',door.u+6,door.v,6.03),
  where('LRT',0,0,7.07,8.37,9.555),
  ...sengkang.stands.map(t=>({key:t.label,x:t.wait.x,z:t.wait.z,origin:t,expected:[.13,6.16]}))
 ]
})
for(const p of levels)for(const target of p.expected){
 assert(p.heights.some(h=>Math.abs(h-target)<.019),JSON.stringify(p))
 if(target<=6.03)assert(!p.heights.some(h=>h>target+.18&&h<target+1.95),JSON.stringify(p))
}
console.log('Sengkang',levels.length,'probes. B landing, 36 risers, mezzanine, LRT slab, track deck, platform and all queues')
saveReport(levels)
