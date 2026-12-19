import assert from 'node:assert/strict'
import {groups,marksmen,longarms,sidearms,blades,hotKey,nextKey,cycleChoice,loadout,equipped,choose} from '../dist/loadout.js?v=2.7.0'
import {Round} from '../dist/sim.js?v=2.7.0'
import {action,Tape} from '../dist/tape.js?v=2.7.0'
import {nextSet} from '../dist/matches.js?v=2.7.0'
import {kits} from '../dist/world.js?v=2.7.0'
import {sourceName} from '../dist/confirmation.js?v=2.7.0'
import {detailFor} from '../dist/preparation.js?v=2.7.0'
import {cues} from '../dist/cues.js?v=2.7.0'
const tick=(r,n,k={})=>{for(let i=0;i<n;i++)r.update(1/60,{...k})}
const solo=(config={},event)=>{
 const r=new Round({seed:62,...config},event)
 r.units=[r.p]
 return r
}
assert.deepEqual(equipped({kit:2,sidearm:9}),[2,0,9,10])
assert.deepEqual(equipped({kit:8,alternate:8,sidearm:2,blade:9}),[5,8,3,10])
let count=0
for(const sn of marksmen)for(const long of longarms)for(const side of sidearms)for(const blade of blades){
 const set=[sn,long,side,blade],cfg=loadout()
 for(const id of set)assert(choose(cfg,id))
 assert.equal(cfg.kit,long)
 assert.deepEqual(equipped(cfg),set)
 assert(choose(cfg,sn));assert.deepEqual(equipped(cfg),set)
 if(count%2)choose(cfg,long)
 assert(!choose(cfg,4))
 const r=solo(cfg)
 assert.equal(r.activeKit,cfg.kit)
 assert(!r.chooseKit(11))
 const mags=r.supply.slice()
 for(let i=0;i<4;i++){
  const id=set[i]
  assert.equal(cycleChoice(cfg,i,-1),groups[i][(groups[i].indexOf(id)+groups[i].length-1)%groups[i].length])
  action(r,null,hotKey[i])
  tick(r,21)
  assert.equal(r.number,i+1)
  assert.equal(r.activeKit,id)
  assert.equal(r.visualKit,id)
  assert.equal(nextKey(r,1),hotKey[(i+1)%4])
  assert.equal(nextKey(r,-1),hotKey[(i+3)%4])
  tick(r,1,{tap:true})
  if(i<3)mags[r.slot]--
  assert.deepEqual(r.supply,mags)
 }
 assert.equal(r.shots,3)
 r.refill();assert(!r.reload)
 action(r,null,'slot2');tick(r,22)
 assert.equal(r.supply[r.mag],kits[long].mag-1)
 assert.equal(r.swing,0)
 count++
}
assert.equal(count,40)
for(const name of ['sleeve','cloth','clasp','brush','timber','dirt'])assert(cues.entries[name]?.length,name)
for(const blade of blades){
 assert.equal(await detailFor(blade),null)
 const events=[]
 const r=solo({blade},(k,e)=>events.push([k,e]))
 action(r,null,'slot4');tick(r,22)
 action(r,null,'inspect');tick(r,10)
 assert(r.inspectTime>0)
 const dummy={...r.p,i:16,name:'Echo',team:1,immune:0}
 Object.assign(r.p,{yaw:0,pitch:0})
 dummy.x=r.p.x;dummy.z=r.p.z-1.4
 r.units.push(dummy)
 const play=(n,k={})=>{for(let j=0;j<n;j++)r.player(1/60,k)}
 play(1,{tap:true});assert(!r.inspectTime)
 play(9);assert.equal(dummy.hp,100)
 play(10);assert.equal(dummy.hp,40)
 play(20);assert.equal(dummy.hp,40)
 play(1,{tap:true});play(14);assert.equal(dummy.hp,0)
 assert.equal(events.filter(([k])=>k==='contact').length,2)
 const result=events.find(([k])=>k==='kill')[1]
 assert.equal(result.source,blade);assert.equal(sourceName(result.source),kits[blade].name)
 assert(!result.head)
 // No contact through a solid prop or after cancelling a pose.
 dummy.hp=100
 r.boxes=[{minX:dummy.x-1,maxX:dummy.x+1,minZ:dummy.z+.5,maxZ:dummy.z+.9,y:-1,top:12}]
 r.meleeContact();assert.equal(dummy.hp,100)
 r.boxes=[];play(25);play(1,{tap:true});action(r,null,'slot3');play(20)
 assert(!r.swing);assert.equal(dummy.hp,100)
}
{
 const r=solo()
 action(r,null,'slot4');tick(r,25)
 r.inspect();r.throw();assert(!r.inspectTime&&r.throwTime>0)
 r.vehicle.x=r.p.x;r.vehicle.z=r.p.z
 r.enter();assert(r.p.ride);assert.equal(r.mag,4)
 r.enter();assert.equal(r.number,4);assert(!r.throwTime)
}
for(const format of [0,1,2]){
 const r=new Round({format,seed:63})
 r.time=8;r.damage(r.p,r.units[r.rules.size],120)
 assert(!r.p.hp)
 for(const id of [2,7,9,11])assert(r.chooseKit(id))
 assert(!r.chooseKit(4))
 if(format===2){r.pauseLeft=.1;nextSet(r,.11)}
 else tick(r,306)
 assert(r.p.hp>0)
 assert.deepEqual(equipped(r),[2,7,9,11])
 assert.equal(r.activeKit,7)
 assert.equal(r.supply[2],kits[2].mag)
 const tape=new Tape({...loadout(r),format,seed:83}),a=solo(tape.cfg),b=solo(tape.cfg)
 for(let i=0;i<170;i++){
  const op={0:'slot1',26:'slot2',54:'slot3',79:'slot4',103:'inspect',158:'slot2'}[i]
  if(op)tape.action(a,op)
  const keys={tap:[24,49,75,131].includes(i)}
  tape.capture(a,keys);a.update(1/60,keys)
  b.update(1/60,tape.read(b,i))
  const state=g=>[g.activeKit,g.supply,g.inspectTime,g.swing,g.shots]
  assert.deepEqual(state(a),state(b))
 }
}
console.log('Four slots OK. 40 kits, two hand props, ammo, transport, respawns and replays in all three modes.')

