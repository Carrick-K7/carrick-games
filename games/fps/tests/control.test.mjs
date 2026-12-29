import assert from 'node:assert/strict'
import {Round} from '../dist/sim.js?v=2.22.36'
import {control,updateControl} from '../dist/control.js?v=2.22.36'
import {sideName} from '../dist/matches.js?v=2.22.36'
import {positions} from '../dist/spawn.js?v=2.22.36'
import {dist,free,clear} from '../dist/world.js?v=2.22.36'
import {galleries} from '../dist/gallery.js?v=2.22.36'
import {outcome} from '../dist/outcome.js?v=2.22.36'
const log=[]
const round=(team=0)=>new Round({seed:123,team,format:3},(kind,e)=>{if(kind==='control')log.push(e)})
const put=(a,q)=>Object.assign(a,{x:q.x,z:q.z,y:q.y??0,hp:100})
const r=round(),other=round(1),[A,B,C]=r.zones
assert.equal(sideName(r),'蓝队');assert.equal(sideName(other),'红队')
assert.equal(r.p.yaw,Math.PI/2);assert.equal(other.p.yaw,-Math.PI/2)
assert.equal(r.rules,control);assert.equal(r.units.length,32)
assert.equal(r.zones.length,3)
const map=r.boxes.filter(b=>b.type!=='freight')
const [west,east]=control.bases.map(positions)
for(const p of [...west,...east]){
 assert(free(map,p.x,p.z,.72))
 for(const q of r.zones){
  assert(dist(p,q)>55)
  assert(r.nav.flow(q)[r.nav.idx(p.x,p.z)]<65535)
  assert(!clear(map,p,q,1.61,1.61))
 }
}
for(const a of west)for(const b of east)for(const y of [1.61,2.96])assert(!clear(map,a,b,y,y))
const attacker=r.units[16],ally=r.units[1]
put(r.p,A);put(ally,B);put(attacker,C)
updateControl(r,5.99);assert.equal(log.length,0)
updateControl(r,.01);assert.deepEqual(r.zones.map(q=>q.owner),[0,0,1])
assert.equal(r.p.captures,1);assert.equal(attacker.captures,1)
assert.equal(log.length,3);assert(other.zones.every(q=>q.owner===-1))
const [home,enemy]=r.scores
updateControl(r,2);assert.deepEqual(r.scores,[home+2,enemy+1])
put(attacker,galleries[0].targets[0])
updateControl(r,2)
assert(A.contested);assert.deepEqual(r.held,[1,1]);assert.equal(A.fill,0)
r.p.hp=0;updateControl(r,2);assert(!A.contested);assert.equal(A.fill,.5);assert.equal(A.owner,0)
put(r.p,A);updateControl(r,2);assert.equal(A.fill,.5);assert.equal(r.local,A)
r.p.hp=0;updateControl(r,2);assert.equal(A.owner,-1);assert.equal(log.at(-1).neutral,true)
updateControl(r,6);assert.equal(A.owner,1);assert.equal(attacker.captures,2)
put(attacker,C);put(r.p,A)
updateControl(r,1);assert.equal(A.fill,.25)
r.p.hp=0;updateControl(r,4);assert.equal(A.fill,0)
assert(!r.local);assert.equal(A.owner,1)
const score=[...r.scores]
r.time=10;r.damage(ally,attacker,130)
assert.deepEqual(r.scores,score);assert(ally.dead>0)
r.scores=[243,299];r.tick=0;updateControl(r,2)
assert(r.over&&!r.win&&!r.draw);assert.equal(r.scores[1],300)
assert(outcome(r,false).content.includes('占领'))
for(const [x,y] of [[0,0],[54,32],[33,63]]){
 const m=round(1);m.left=.001;m.scores=[x,y];m.update(1/60)
 assert(m.over);assert.equal(m.draw,x===y);assert.equal(m.win,y>x)
}
const tie=round()
tie.scores=[299,299];tie.zones[0].owner=0;tie.zones[2].owner=1
updateControl(tie,2);assert(tie.draw&&tie.over)
console.log('3 simultaneous objectives, two-storey contests, flag transfers, capture credit, map separation and both win conditions passed.')
// Play to completion with a stationary human. Verify both sides actually
// navigate, fight and get upstairs while the full simulation is running.
const live=round(1),visited=new Set(),up=new Set()
for(let i=0;i<30*481&&!live.over;i++){
 live.update(1/30)
 if(i%15===0)for(const a of live.units)if(a.i&&a.hp>0&&a.objective){
  if(dist(a,a.objective)<a.objective.r)visited.add(a.team+a.objective.id)
  if(a.y>=3.79&&dist(a,a.objective)<a.objective.r)up.add(a.team+a.objective.id)
 }
}
assert(live.over&&live.scores.every(n=>n>0))
assert.equal(visited.size,6);assert(up.size>=3)
console.log('Live game',live.scores,'captured sectors',Array.from(visited),'upper deck',Array.from(up))
