import assert from 'node:assert/strict'
import {Round} from '../dist/sim.js?v=2.22.49'
import {formats,stations,checkMatch,chooseLane} from '../dist/matches.js?v=2.22.49'
import {deckAt} from '../dist/layout.js?v=2.22.49'
import {Tape} from '../dist/tape.js?v=2.22.49'
const game=(format,team=0,seed=46)=>new Round({format,team,seed,kit:0,secondary:5})
for(const [i,count]of [32,16,10,32].entries()){
 const r=game(i)
 assert.equal(r.units.length,count)
 assert.ok(r.units.every(u=>Number.isFinite(u.x+u.y+u.z)))
 assert.equal(r.rules,formats[i])
 assert.ok(i?r.vehicle.hp===0:r.vehicle.hp>0)
 assert.equal(r.units.filter(u=>u.team===0).length,count/2)
 assert.equal(r.boxes.length,game(0).boxes.length)
 const another=game(i),tape=new Tape(another.config)
 assert.equal(tape.cfg.format,i)
 for(let n=0;n<250;n++){
  if(!n)tape.action(r,'slot2')
  const k={KeyW:n<180,fire:n%9===0,KeyQ:n<34}
  tape.capture(r,k);r.update(1/60,k);another.update(1/60,tape.read(another,n))
  if(n===20){assert.equal(r.activeKit,5);assert.equal(another.activeKit,5)}
 }
 const state=r=>[r.time,r.channel,r.progress,r.scores,r.carrier?.i,r.operator?.i,r.dropped,r.planted,r.units.map(a=>[a.x,a.z,a.lane,a.hp])]
 assert.deepEqual(state(r),state(another))
}
{
 const teams=new Set()
 for(let seed=1;seed<=16;seed++){
  const r=game(0,0,seed),actors=r.units.slice(1,16)
  for(const a of actors)r.plan(a)
  assert.equal(new Set(actors.map(a=>a.lane)).size,4)
  teams.add(actors.map(a=>a.lane).join(','))
  for(const a of actors){
   assert.equal(chooseLane(r,a),a.lane)
   assert.notEqual(chooseLane(r,a,true),a.lane)
  }
 }
 assert.ok(teams.size>=12)
 console.log('Openings',teams.size,'distinct assignments, 240 forced route changes')
}
{
 const r=game(1),v=r.units[8]
 r.time=6
 r.damage(r.p,v,110);r.damage(r.p,v,110)
 assert.deepEqual(r.scores,[0,1]);assert.equal(r.p.dead,3);assert(r.chooseKit(8));assert(r.chooseKit(3))
 for(let j=0;j<182;j++)r.update(1/60)
 assert(r.p.hp>0);assert.equal(r.kit,8);assert.equal(r.secondary,3)
 r.scores=[59,40];r.damage(v,r.p,120);r.update(1/60)
 assert(r.over&&r.win&&!r.draw)
 const d=game(1);d.left=.001;d.update(.02);assert(d.over&&d.draw)
}
const put=(a,s)=>Object.assign(a,{x:s.x,y:deckAt(s.x,s.z),z:s.z})
for(const point of stations){
 const r=game(2),v=r.units[5]
 assert.equal(r.carrier,r.p);put(r.p,point)
 checkMatch(r,3.3);assert(!r.sent);assert.equal(r.operator,r.p)
 put(v,point);checkMatch(r,1);assert(r.contest&&!r.sent)
 v.z-=15;checkMatch(r,.71);assert(r.sent);assert.equal(r.station.id,point.id)
 r.time=17;r.damage(r.p,v,110);assert.equal(r.p.hp,0);r.chooseKit(6)
 r.update(1/60);assert.equal(r.p.hp,0)
 put(v,point);checkMatch(r,7.01);assert.equal(r.scores[1],1);assert(r.pauseLeft>0)
 r.update(3.1);assert.equal(r.set,2);assert.equal(r.carrier,r.units[1]);assert.equal(r.planted,null);assert.equal(r.kit,6);assert.equal(r.p.hp,100);assert(!r.sent)
}
{
 const r=game(2,1)
 for(let i=0;i<6;i++){
  r.left=0;checkMatch(r,0);r.update(3.1)
 }
 assert.equal(r.set,7);assert.equal(r.attack,1);assert.equal(r.carrier,r.p);assert.equal(r.scores[1],6)
 put(r.p,stations[1]);checkMatch(r,4.1);assert(r.sent)
 r.left=0;checkMatch(r,.01)
 assert(r.over&&r.win);assert.equal(r.scores[1],7)
}
// Run both new modes with normal AI and empty player inputs until a real result.
for(const format of [1,2]){
 const r=game(format,0,280)
 for(let j=0;j<30*2150&&!r.over;j++)r.update(1/30)
 assert.ok(r.over);assert(r.scores.some(x=>x===r.rules.cap)||r.left===0)
 assert(r.units.every(u=>Number.isFinite(u.x+u.y+u.z+u.hp)))
 console.log(r.rules.title,r.scores,r.set,'rounds elapsed',Math.round(r.time))
}
{
 const r=game(2);r.time=22;r.damage(r.p,r.units[6],150)
 assert.equal(r.watchingAlly,null)
 r.time+=.9;assert.equal(r.watchingAlly,null);r.update(.2)
 const a=r.watchingAlly
 assert(a.i>0&&a.hp>0&&a.team===r.team)
 r.followAlly(-1);assert.notEqual(r.watchingAlly,a)
 r.followAlly(1);assert.equal(r.watchingAlly,a)
 r.damage(a,r.units[8],140);assert.notEqual(r.watchingAlly,a)
 for(const u of r.units)if(u.team===r.team)u.hp=0
 assert.equal(r.watchingAlly,null)
 r.pauseLeft=.1;r.update(.11)
 assert.equal(r.watchingAlly,null);assert.equal(r.p.hp,100)
}
