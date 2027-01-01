import assert from 'node:assert/strict'
import {Round} from '../dist/sim.js?v=2.22.62'
import {Tape,action} from '../dist/tape.js?v=2.22.62'
import {fullMask,customize,withSight,opticChoices} from '../dist/attachments.js?v=2.22.62'
import {checkMatch} from '../dist/matches.js?v=2.22.62'
import {outcome} from '../dist/outcome.js?v=2.22.62'
import {tricks} from '../dist/tricks.js?v=2.22.62'
import {knifeTime} from '../dist/loadout.js?v=2.22.62'
import {Group,Vector3} from '../dist/vendor/three.module.js'
import {flourish} from '../dist/blade-art.js?v=2.22.62'

for(const format of [0,1,2,3]){
 const tape=new Tape({seed:40524,kit:6,sidearm:3,mods:{3:1},format})
 const live=new Round(tape.cfg),replay=new Round(tape.cfg)
 for(const r of [live,replay]){
  r.bot=()=>{}
  assert.equal(r.chooseMods(6,1),false)
  r.time=7;r.damage(r.p,r.units[r.rules.size],171)
  assert.equal(r.p.hp,0)
  assert.equal(r.chooseMods(6,-1),false)
  assert.equal(r.chooseMods(6,256),false)
  assert.equal(r.chooseMods(0,1),false)
  assert.equal(r.chooseMods(10,0),false)
  if(format===2){
   r.left=0;checkMatch(r,0)
   assert.equal(r.pauseLeft,3)
  }
 }
 const lens=opticChoices(0).at(-1).code
 const mask=withSight(0,fullMask(0),lens)
 const secondary=format%2?2:9
 const steps=(format===2?live.pauseLeft:live.p.dead)*60
 for(let i=0;i<steps+3;i++){
  if(i===0){
   for(const op of [{id:3,mask:0},0,{id:0,mask:fullMask(0)},9,{id:9,mask:fullMask(9)},2,{id:2,mask:fullMask(2)},secondary,11])action(live,tape,op)
   assert.equal(live.pendingSecondary,secondary)
   assert.equal(live.pendingSidearm,9)
   assert.equal(live.chooseMods(secondary===2?9:2,0),false)
   assert.deepEqual(live.mods,{3:1})
   assert.equal(live.kit,6)
   assert.equal(live.secondary,3)
   assert.equal(live.arsenal[0].mask,undefined)
  }
  if(i===steps-2)action(live,tape,{id:0,mask})
  tape.capture(live,{})
  live.update(1/60,{})
  replay.update(1/60,tape.read(replay,i))
  for(const key of ['mods','pendingMods','items','kit','secondary','supply','reserve','pending','blade'])assert.deepEqual(replay[key],live[key])
 }
 assert.equal(live.p.hp,100)
 assert.equal(live.kit,0);assert.equal(live.blade,11)
 assert.deepEqual(live.mods,{0:mask,2:fullMask(2),9:fullMask(9)})
 assert.deepEqual(live.items,[0,secondary,11])
 assert.equal(live.activeKit,0)
 assert.equal(live.supply[0],customize(0,mask).mag)
 assert.equal(live.reserve[0],5*live.supply[0])
 assert.equal(live.gun.mask,mask)
 assert.equal(live.supply[1],customize(secondary,fullMask(secondary)).mag)
 assert.deepEqual(tape.cfg.mods,{3:1})
 assert.equal(live.chooseMods(0,0),false)
 for(const winner of [live.team,1-live.team,-1]){
  live.end(winner)
  const end=outcome(live,false,'')
  assert.equal(end.state,live.win?'victory':live.draw?'draw':'loss')
  assert.equal(!!end.badge,live.win)
  assert.match(end.content,/回看本局/)
  assert.match(end.content,/再战一局/)
  assert.match(end.content,/返回大厅/)
  assert.doesNotMatch(end.content,/NaN|undefined|Infinity/)
  assert.match(outcome(live,true,'').content,/重新播放/)
 }
}
// At a minute boundary the time shown for the last playable step differs
// from the time shown once the last step has finished.
{
 const r=new Round({format:3,seed:703})
 for(let i=0;i<28800;i++){
  if(i===28799)assert.match(outcome(r,false,'').content,/<time>07:59<\/time>/)
  r.time+=1/60
 }
 for(const replay of [true,false])assert.match(outcome(r,replay,'').content,/<time>08:00<\/time>/)
}
for(const id of [10,11]){
 const d={id,profile:new Group(),free:new Group(),edge:new Group()}
 const samples=[]
 for(const variant of tricks[id].keys()){
  const track=[]
  for(let i=0;i<=120;i++){
   flourish(d,i*knifeTime.inspect/120,variant)
   const p=new Vector3(id===10?-.108:-.207,id===10?0:.006,0)
   const ring=p.clone().applyEuler(d.profile.rotation).add(d.profile.position)
   if(id===10)assert.ok(ring.distanceTo(p.clone().add(new Vector3(.101,0,0)))<.0001)
   track.push([d.profile.rotation.z,d.profile.rotation.y,d.free.rotation.z])
   if(!i||i===120){
    assert.ok(d.profile.position.distanceTo(new Vector3(.101,0,0))<.0001)
    for(const part of [d.profile,d.edge,d.free])assert.ok(1-Math.abs(part.quaternion.w)<1e-7)
   }
  }
  for(const other of samples)assert.ok(track.some((v,i)=>v.some((angle,k)=>Math.abs(Math.sin((angle-other[i][k])/2))>.81)))
  samples.push(track)
 }
 assert.equal(samples.length,3)
}
console.log('Four match types, queued attachments, last-tick replay, outcomes and six blade paths passed.')
