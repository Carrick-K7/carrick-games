// Reuse deterministic openings to check AI movement around fixed cover.
// Usage: node tools/gaps.mjs [numberOfRuns] [firstRunIndex]
import assert from 'node:assert/strict'
import {Round} from '../dist/sim.js'
import {dist} from '../dist/world.js'
const runs=Number(process.argv[2]||20),offset=Number(process.argv[3]||0)
if(!Number.isInteger(runs)||runs<1||!Number.isInteger(offset)||offset<0)throw Error('Expected a positive run count and nonnegative start')
for(let i=offset;i<offset+runs;i++){
 const seed=2437+i*971,format=i%4,team=(i%2+Math.floor(i/4))%2
 let shots=0
 const r=new Round({team,format,level:1,seed},key=>{
  assert.notEqual(key,'break')
  if(key==='shot')shots++
 })
 const cover=r.boxes.filter(b=>['panel','crate','drum'].includes(b.type))
 const before=structuredClone(cover),reached=[new Set(),new Set()]
 for(let j=0;j<1800&&!r.over;j++){
  r.update(1/60,{})
  for(const a of r.units)if(a.i&&a.hp>0&&dist(a,a.objective||r.zone)<(a.objective||r.zone).r+4)reached[a.team].add(a.lane)
 }
 assert.deepEqual(cover,before)
 assert(shots>0)
 console.log({seed,format,team,shots,lanesAtObjective:reached.map(s=>s.size),unchanged:cover.length})
}
