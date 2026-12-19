import assert from 'node:assert/strict'
import {Simulation} from '../src/simulation.ts'
import {sample} from '../src/city.ts'
const w=new Simulation(sample(),951,3)
assert(w.drivers.owners.size>90)
const occupied=new Set()
for (const c of w.cars) {
 const owner=w.drivers.book[c.id].owner
 if(owner) {
   assert(!occupied.has(owner.id));occupied.add(owner.id)
   assert.equal(w.drivers.owners.get(owner.id),c)
 }
}
for(let i=0;i<150;i++){
 w.step(1)
 for (const p of w.people) if(p.cab) {
   const c=p.cab, o=c.ev?.order??w.drivers.book[c.id].order
   assert.equal(o.p,p)
   assert(!p.at&&!p.visit)
   if(o.aboard)assert(p.hidden&&Math.hypot(c.x-p.x,c.z-p.z)<1)
 }
 if(w.fleet.cabs.some(c=>c.ev.order?.aboard))break
}
const a=w.drivers.save(w)
const u=new Simulation(structuredClone(w.lots),w.minutes,w.weather,w.profiles.map(p=>({home:p.home?.id,job:p.work?.id,log:p.log})))
assert(u.drivers.restore(u,JSON.parse(JSON.stringify(a))))
for(const c of w.cars){
 const o=c.ev?.order??w.drivers.book[c.id].order
 if(o)assert.equal(u.profiles[o.p.id].cab?.id,c.id)
}
u.step(1)
console.log('PASS households, rider identity, traffic resume',occupied.size)
