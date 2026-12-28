import assert from 'node:assert/strict'
import {Round,redeployTime} from '../dist/sim.js?v=2.22.13'
import {kits,galleryItems,trace,free,move,zones} from '../dist/world.js?v=2.22.13'
import {longarms} from '../dist/loadout.js?v=2.22.13'
import {coast} from '../dist/harbour.js?v=2.22.13'
import {dispatch} from '../dist/elevation.js?v=2.22.13'
import {Tape,action} from '../dist/tape.js?v=2.22.13'
import {Confirmation} from '../dist/confirmation.js?v=2.22.13'
import {scoreScene} from '../dist/score.js?v=2.22.13'
const r=new Round({seed:534}),{nav,boxes}=r
assert.equal(zones.length,6)
assert.equal(nav.w*nav.h,(2*coast.x+1)*(2*coast.z+1))
const distance=nav.flow(zones[0])
const connected=(x,z)=>{assert.ok(free(boxes,x,z,.38),'blocked '+x+' '+z);assert.ok(distance[nav.idx(x,z)]<65535,'unreachable '+x+' '+z)}
for(const q of zones){
 connected(q.x,q.z)
 for(const pt of [q.south,q.north])connected(...pt)
}
connected(dispatch.east-2,dispatch.z)
for(const x of [-105,105])for(const z of [4-coast.z,coast.z-4])connected(x,z)
for(const i of [-1,1]){
 const a={x:106*i,y:0,z:(coast.z-3)*i};move(boxes,a,i*3,i*6,.34)
 assert.equal(Math.abs(a.x),coast.x-.34);assert.equal(Math.abs(a.z),coast.z-.34)
}
const unindexed=boxes.slice()
for(let i=0;i<5000;i++){
 const args=[r.rand(-108,108),r.rand(.1,7),r.rand(-coast.z,coast.z),r.rand(-1,1),r.rand(-.42,.42),r.rand(-1,1),r.rand(1,233)]
 const difference=Math.abs(trace(unindexed,...args)-trace(boxes,...args))
 assert.ok(difference<1e-7,'trace '+args.join(' '))
}
console.log('All objectives, spawn lines, bridges and corner access routes are connected. 5,000 indexed traces matched full geometry.')
// Firing into cover must leave local and full navigation fields untouched.
{
 const ref=new Round({seed:534}), live=new Round({seed:534})
 const samples=zones.map((z,i)=>[z,i%2?80:65535])
 const original=samples.map(([z,d])=>live.nav.flow(z,d))
 const props=live.boxes.filter(b=>['panel','crate','drum'].includes(b.type))
 assert(props.length>100)
 for(const b of props)live.explode(b,live.p,8,1000)
 for(const [i,[z,d]] of samples.entries()){
  assert.strictEqual(live.nav.flow(z,d),original[i])
  assert.deepEqual(live.nav.flow(z,d),ref.nav.flow(z,d))
 }
 const load=live.load
 load.falling=ref.load.falling=true;live.nav.rebuild(load);ref.nav.rebuild()
 for(const [z,d] of samples)assert.deepEqual(live.nav.flow(z,d),ref.nav.flow(z,d))
 console.log('Checked fixed navigation at',props.length,'cover positions and the freight landing.')
}
const tick=1/60
const state=r=>[r.kit,r.secondary,r.pendingKit,r.pendingSecondary,r.p.hp,r.supply,r.reserve]
for(const id of galleryItems){
 const tape=new Tape({seed:71,kit:1,level:1,team:0})
 const live=new Round(tape.cfg),replay=new Round(tape.cfg)
 for(const game of [live,replay]){
  assert.equal(scoreScene(game),'opening')
  assert.ok(!game.chooseKit(id))
  game.time=12;game.units=[game.p,game.units[16]]
  game.bot=()=>{}
  assert.equal(scoreScene(game),'field')
  game.damage(game.p,game.units[1],125)
  assert.equal(scoreScene(game),'deploy')
  assert.ok(!game.chooseKit(12)&&!game.chooseKit(4)&&!game.chooseKit(-1))
 }
 for(let i=0;i<redeployTime*60+6;i++){
  if(i===1)action(live,tape,5)
  if(i===101)action(live,tape,0)
  if(i===125)action(live,tape,9)
  if(i===redeployTime*60-2)action(live,tape,id)
  tape.capture(live,{})
  live.update(tick,{})
  replay.update(tick,tape.read(replay,i))
  if(i<299){assert.equal(live.kit,1);assert.equal(live.secondary,3);assert.equal(live.p.hp,0)}
  assert.deepEqual(state(live),state(replay))
 }
 const [primary,secondary]=longarms.includes(id)?[id,9]:[0,id]
 assert.equal(live.kit,primary);assert.equal(live.secondary,secondary)
 assert.equal(live.p.hp,100);assert.equal(live.slot,0)
 assert.deepEqual(live.supply.slice(0,2),[kits[primary].mag,kits[secondary].mag])
 assert.deepEqual(live.reserve.slice(0,2),[kits[primary].mag*5,kits[secondary].mag*5])
 assert.equal(live.gun.name,kits[primary].name)
 assert.equal(live.ads,0)
}
console.log('All 17 firearm overrides, last-moment choices, inventory resets and replay identity passed.')
const fx=new Confirmation(),events=[]
const game=new Round({seed:644},(k,e)=>{
 if(k==='kill'&&e.a===game.p&&e.v!==game.p){fx.register(game.time,e);events.push(e)}
})
game.time=7
game.damage(game.units[16],game.p,20)
assert(!fx.live(game.time))
game.damage(game.units[16],game.p,100)
game.damage(game.units[16],game.p,100)
game.damage(game.units[17],game.p,100,true)
game.damage(game.units[18],game.units[3],110)
assert.equal(events.length,2);assert(fx.head);assert(!('points' in game.p))
game.time+=5.01
game.damage(game.units[19],game.p,100)
assert(fx.live(game.time));assert(!fx.head)
assert.equal(events.length,3)
console.log('Kill, headshot, assist isolation, repeated damage, brief confirmations passed.')
