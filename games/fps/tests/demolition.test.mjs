import assert from 'node:assert/strict'
import {Round} from '../dist/sim.js?v=2.22.46'
import {checkMatch,stations} from '../dist/matches.js?v=2.22.46'
import {deckAt} from '../dist/layout.js?v=2.22.46'
import {galleries} from '../dist/gallery.js?v=2.22.46'
import {roofs} from '../dist/roofs.js?v=2.22.46'
import {free} from '../dist/world.js?v=2.22.46'
import {Tape} from '../dist/tape.js?v=2.22.46'

const [A,B]=stations,step=1/60
function game(team=0){
 const events=[]
 const r=new Round({format:2,team,seed:46,kit:0},(k,data)=>events.push({k,...data}))
 r.time=5
 return {r,events,of:name=>events.filter(e=>e.k===name)}
}
const put=(u,p)=>Object.assign(u,{x:p.x,y:deckAt(p.x,p.z,p.y),z:p.z})
const unique=r=>assert.equal([r.carrier,r.dropped,r.planted].filter(Boolean).length,1)
{
 const {r,of}=game(),[p,ally]=r.units,enemy=r.units[5]
 assert.equal(r.carrier,p);unique(r)
 put(ally,A);checkMatch(r,6)
 assert.equal(r.channel,0);assert.equal(r.focus,null);assert.equal(of('plantStart').length,0)
 // The road beside the elevated dispatch station is outside the plant area.
 put(p,{x:22,z:46});checkMatch(r,4)
 assert.equal(r.channel,0);assert.equal(r.focus,null)
 // A team member occupying the first site cannot mask the carrier on B.
 put(p,B);checkMatch(r,1.5)
 assert.equal(r.focus,B);assert.equal(r.operator,p);assert.equal(r.channel,1.5)
 put(enemy,B);checkMatch(r,3)
 assert(r.contest);assert.equal(r.operator,null);assert.equal(r.channel,1.5)
 put(enemy,A);checkMatch(r,.5)
 assert.equal(r.channel,2);assert.equal(of('plantStart').length,1)
 p.z+=10;checkMatch(r,1)
 assert.equal(r.channel,0);assert.equal(r.operator,null)
 put(p,B);checkMatch(r,3.98)
 assert(!r.sent);assert.equal(of('plantStart').length,2)
 r.damage(p,enemy,150)
 assert.equal(r.carrier,null);assert.equal(r.operator,null);assert.equal(r.channel,0)
 assert.equal(of('bombDrop')[0].a,p);assert.deepEqual(of('bombDrop')[0].position,r.dropped)
 unique(r)
 // Dead allies and nearby defenders cannot take the bomb.
 put(enemy,B);put(ally,B);r.damage(ally,enemy,150)
 checkMatch(r,1);assert.equal(of('bombPickup').length,0);unique(r)
 put(r.units[2],B);r.units[2].x+=1
 put(r.units[3],B);r.units[3].x+=.3
 checkMatch(r,.05)
 const next=r.units[3]
 assert.equal(r.carrier,next);assert.equal(of('bombPickup').length,1)
 assert.equal(of('bombPickup')[0].a,next);assert.equal(r.retriever,null);unique(r)
 assert.equal(r.channel,0);assert(r.contest)
 put(enemy,A);checkMatch(r,3.99);assert(!r.sent);assert.equal(r.operator,next)
 checkMatch(r,.01)
 assert(r.sent);assert.equal(r.station,B);assert.equal(r.left,40);assert.equal(r.operator,null)
 assert.equal(of('transfer')[0].a,next);assert.equal(next.captures,1);unique(r)
 assert.deepEqual(r.planted,{x:next.x,y:next.y,z:next.z})
 for(const a of r.units)if(a.team===r.attack)r.damage(a,enemy,150)
 checkMatch(r,1);assert(!r.pauseLeft);assert.equal(of('bombDrop').length,1)
 r.left=0;checkMatch(r,0);checkMatch(r,.5)
 assert.deepEqual(r.scores,[1,0]);assert.equal(of('set').length,1)
 r.update(3.1);unique(r);assert.equal(r.carrier,ally)
 assert.equal(r.operator,null);assert.equal(r.station,null)
}
{
 const {r,of}=game(1),attacker=r.carrier
 assert.equal(attacker.team,0);assert.notEqual(attacker,r.p)
 put(attacker,A);checkMatch(r,4);unique(r)
 attacker.z+=15;put(r.p,A);checkMatch(r,2.5)
 assert.equal(r.operator,r.p);assert.equal(of('defuseStart')[0].a,r.p)
 put(attacker,A);checkMatch(r,6)
 assert.equal(r.channel,2.5);assert.equal(r.operator,null)
 attacker.z+=15;r.p.z-=15;checkMatch(r,1)
 assert.equal(r.channel,0);assert.equal(r.operator,null)
 const ally=r.units[1]
 put(ally,A);checkMatch(r,1)
 // Entering as a second defender neither interrupts nor accelerates a teammate.
 put(r.p,A);checkMatch(r,5.99);assert.equal(r.operator,ally);assert(!r.pauseLeft)
 checkMatch(r,.01);assert.equal(ally.captures,1);assert.equal(r.p.captures,0)
 assert.deepEqual(r.scores,[0,1]);assert.equal(r.operator,null)
}
{
 const {r,of}=game(),{r:replay}=game(),tape=new Tape(r.config)
 for(const round of [r,replay]){
  round.supply[0]--
  round.inspect();assert(round.inspectLeft>0)
  put(round.p,A)
 }
 for(let i=0;i<240;i++){
  if(i===1){
   for(const op of ['inspect','load','toss','slot2','fireMode'])tape.action(r,op)
   r.fire()
  }
  const held={fire:true,tap:true}
  r.aim=true;tape.capture(r,held)
  r.update(step,held);replay.update(step,tape.read(replay,i))
  for(const round of [r,replay]){
   assert.equal(round.shots,0);assert(!round.aim&&!round.inspectLeft&&!round.reload&&!round.swap&&!round.throwTime)
   assert.equal(round.frags,2);assert.equal(round.slot,0);assert(!round.isSingle)
   if(i<239){assert.equal(round.operator,round.p);assert(!round.sent)}
  }
 }
 assert(r.sent&&replay.sent);assert.equal(of('plantStart').length,1);assert.equal(of('transfer').length,1)
 assert.deepEqual(r.planted,replay.planted);assert.equal(r.left,40)
 r.update(step,{fire:true});assert.equal(r.shots,1)
}
for(const action of ['refill','throw']){
 const {r}=game()
 r.supply[0]--;r[action]();put(r.p,A);r.update(step)
 assert(r.reload||r.throwTime);assert.equal(r.operator,null);assert.equal(r.channel,0)
 for(let i=0;i<240&&!r.operator;i++)r.update(step)
 assert.equal(r.operator,r.p);assert(!r.throwTime&&!r.reload)
}
{
 const {r}=game(),a=r.p
 const box=r.boxes.find(b=>b.type==='crate'&&b.z>60&&Math.abs(b.x)<10)
 Object.assign(a,{x:box.x,y:box.top,z:box.z})
 r.damage(a,r.units[5],150)
 const {x,y,z}=r.dropped
 assert(free(r.boxes,x,z,.31,y));assert(Math.hypot(x-box.x,z-box.z)<4)
 assert.notEqual(r.nav.flow(A)[r.nav.idx(x,z,y)],65535)
 const first=r.retriever
 r.damage(first,r.units[5],150)
 assert(r.retriever&&r.retriever!==first)
 put(r.retriever,r.dropped);checkMatch(r,0);unique(r);assert(r.carrier)
}
// Real pathfinding, including upper floors. Isolate one bot and a distant
// defender so gunfights don't decide whether the route is usable.
for(const p of [galleries[0].targets[0],galleries[0].flights[0].point(4),...roofs.map(roof=>roof.goal)]){
 const {r,of}=game(),ally=r.units[1],enemy=r.units[5]
 r.units=[r.p,ally,enemy]
 put(r.p,p);r.damage(r.p,enemy,150)
 assert.equal(r.retriever,ally);assert.equal(r.dropped.y,r.p.y)
 Object.assign(ally,{x:p.x,y:0,z:p.z})
 checkMatch(r,.1);assert.equal(r.carrier,null)
 put(ally,A)
 for(let i=0;i<60*65&&!r.sent;i++){
  Object.assign(enemy,{x:0,y:0,z:-126})
  r.update(step)
  if(r.operator===ally)assert(!ally.flash)
 }
 assert.equal(of('bombPickup').length,1);assert.equal(of('bombPickup')[0].a,ally)
 assert(r.sent);unique(r);assert.equal(of('transfer')[0].a,ally)
}
console.log('Demolition · unique carrier, recovery routes, plant, defuse, action locks and replay passed')
