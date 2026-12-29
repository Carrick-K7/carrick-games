import assert from 'node:assert/strict'
import {makePort,zones,free,clear,dist,Navigation} from '../dist/world.js?v=2.22.31'
import {positions} from '../dist/spawn.js?v=2.22.31'
import {deckAt} from '../dist/layout.js?v=2.22.31'
import {stations} from '../dist/matches.js?v=2.22.31'
const map=makePort(),permanent=map.filter(x=>x.type!=='freight'),nav=new Navigation(map)
let count=0
for(const q of zones){
 const south=positions(q.south),north=positions(q.north),flow=nav.flow(q)
 const goals=q.id==='B'?[q,...stations]:[q]
 for(const p of [...south,...north]){
  assert(free(map,p.x,p.z,.72))
  assert(deckAt(p.x,p.z)<.01)
  assert(flow[nav.idx(p.x,p.z)]<65535)
  assert(goals.every(g=>dist(g,p)>55))
 }
 for(const a of south)for(const b of north){
  for(const y of [1.61,2.96])assert(!clear(permanent,a,b,y,y),q.id+' exposed')
  count++
 }
}
assert.equal(count,7350)
console.log(count,'opposing spawn pairs behind permanent cover, including at jump height')
