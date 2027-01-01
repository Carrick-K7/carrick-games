import assert from 'node:assert/strict'
import {Round} from '../dist/sim.js?v=2.22.60'
import {Tape,action} from '../dist/tape.js?v=2.22.60'
import {nextSet} from '../dist/matches.js?v=2.22.60'
import {kits} from '../dist/world.js?v=2.22.60'

const step=(r,n=22)=>{for(let i=0;i<n;i++)r.update(1/60)}
function field(format=0){
 const r=new Round({seed:482,format})
 r.time=10;r.boxes=[]
 Object.assign(r.p,{x:0,z:0,y:0,yaw:0})
 r.bot=()=>{}
 return r
}
function fallen(r,id,ammo){
 const a=r.units.find(u=>u.i&&u.voice===id&&u.hp>0)
 Object.assign(a,{x:0,y:0,z:-1.35,ammo})
 r.damage(a,r.p,200)
 assert.equal(a.hp,0)
}
{
 const r=field()
 r.supply[0]=4;r.reserve[0]=0;r.frags=0
 fallen(r,0,7)
 assert.equal(r.drops.length,1)
 assert.equal(r.nearbyDrop().mag,7)
 for(const key of ['throwTime','swap','reload','ads','pauseLeft']){
  r[key]=1;r.pickup();r[key]=0
 }
 r.p.ride=true;r.pickup();r.p.ride=false
 r.p.y=3;r.pickup();r.p.y=0
 r.p.x=3;r.pickup();r.p.x=0
 r.boxes=[{minX:-1,maxX:1,minZ:-1,maxZ:-.9,y:0,top:2}]
 r.pickup();r.boxes=[]
 assert.equal(r.reserve[0],0)
 action(r,null,'pickup');action(r,null,'pickup')
 assert.equal(r.drops.length,0)
 assert.deepEqual([r.supply[0],r.reserve[0],r.frags],[4,7,0])
 r.refill();step(r,120)
 assert.deepEqual([r.supply[0],r.reserve[0],r.frags],[11,0,0])
 fallen(r,8,0);assert.equal(r.drops.length,0)
}
for(const id of [7,13]){
 const live=field(),replay=field(),tape=new Tape(live.config)
 for(const r of [live,replay]){
  r.supply[0]=13;r.reserve[0]=22
  fallen(r,id,6)
 }
 for(let i=0;i<5;i++){
  action(live,tape,'pickup')
  for(let f=0;f<24;f++){
   tape.capture(live,{})
   replay.update(1/60,tape.read(replay,tape.frames.length-1))
   live.update(1/60)
  }
  for(const r of [live,replay]){
   assert.equal(r.activeKit,i%2?0:id)
   assert.equal(r.pendingKit,0)
   const [gun]=r.drops
   assert.equal(gun.id,i%2?id:0)
   assert.equal(r.supply[0]+r.reserve[0]+gun.mag+gun.spare,41)
  }
  assert.deepEqual(replay.drops,live.drops)
 }
 live.p.z=-6;live.vehicle.x=0;live.vehicle.z=-6
 live.supply[4]=3;live.reserve[4]=4
 live.damage(live.p,live.units[16],120);step(live,320)
 assert.equal(live.kit,0)
 assert.equal(live.supply[0],kits[0].mag)
 assert.deepEqual([live.supply[4],live.reserve[4]],[3,4])
}
{
 const r=field()
 fallen(r,2,6);r.pickup()
 assert.deepEqual(r.items,[0,2,10]);assert.equal(r.sniper,2)
 assert.equal(r.supply[1],6);assert.equal(r.reserve[1],0)
 step(r);r.pickup()
 assert.deepEqual(r.items,[0,3,10])
 r.time+=46;step(r,1)
 assert.equal(r.drops.length,0)
}
{
 const r=field(2)
 r.dropGun(r.p,7,1)
 nextSet(r,1/60)
 assert.equal(r.drops.length,0)
}
{
 const r=new Round({seed:985}),bot=r.units[16]
 r.time=9
 Object.assign(bot,{x:0,z:3,y:0,yaw:0,fire:0,ammo:1,spare:0,think:5,target:r.p})
 Object.assign(r.p,{x:0,z:0,y:0,immune:120})
 r.boxes=[];r.units=[r.p,bot]
 let shots=0
 r.event=(k,e)=>{if(k==='shot'&&e.a===bot)shots++}
 step(r,90)
 assert.equal(shots,1);assert.equal(bot.ammo,0)
}
console.log('Spent magazines, conserved swaps, obstacles, loadout restoration, AI, tapes and set cleanup passed.')
