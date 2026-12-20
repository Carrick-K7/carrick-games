import assert from 'node:assert/strict'
import {Round} from '../dist/sim.js?v=2.13.0'
import {kits,mobility} from '../dist/world.js?v=2.13.0'
import {cast,castPose,fuseLeft} from '../dist/handling.js?v=2.13.0'
import {equipment,knifeTime} from '../dist/loadout.js?v=2.13.0'
import {Tape} from '../dist/tape.js?v=2.13.0'

const dt=1/60
function solo(cfg={}){
 const r=new Round({seed:295,...cfg})
 r.time=10;r.units=[r.p];r.boxes=[]
 Object.assign(r.p,{x:0,z:0,y:0,yaw:0,pitch:0})
 return r
}
function tick(r,n,keys={}){
 for(let i=0;i<n;i++)r.update(dt,{...keys})
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<.0001,a+' vs '+b)

// Compare real distances after acceleration, including diagonal movement.
const gunIds=equipment.filter(id=>!kits[id].melee).sort((a,b)=>kits[a].weight-kits[b].weight)
assert.equal(gunIds.length,9)
assert.equal(mobility(kits[10]),1)
assert.ok(mobility(kits[0])>.69&&mobility(kits[0])<.75)
assert.ok(mobility(kits[2])<.65&&mobility(kits[7])<.56)
for(const sprint of [false,true]){
 let last=Infinity
 for(const id of [10,...gunIds]){
  const r=solo({kit:id,secondary:id})
  r.select(r.items.indexOf(id))
  assert.equal(r.activeKit,id)
  const keys={KeyW:true,ShiftLeft:sprint}
  tick(r,60,keys)
  const z=r.p.z
  tick(r,60,keys)
  const speed=z-r.p.z
  close(speed,(sprint?8.6:5.45)*mobility(r.gun))
  assert.ok(speed<last,kits[id].name)
  last=speed
  if(!sprint){tick(r,60,{KeyW:true,KeyD:true});close(r.p.moving,speed)}
 }
}
for(const blade of [10,11]){
 const r=solo({blade})
 r.select(2);tick(r,20)
 assert.equal(r.visualKit,blade);assert.equal(r.inspectLeft,0)
 assert.ok(r.time-r.changedAt<knifeTime.drawCatch)
 tick(r,1,{tap:true})
 assert.equal(r.swing,knifeTime.duration)
}
{
 const tape=new Tape({seed:295}),live=solo(),other=solo()
 tape.action(live,'toss')
 for(let i=0;i<100;i++){
  const keys={KeyG:i<78}
  tape.capture(live,keys);live.update(dt,keys);other.update(dt,tape.read(other,i))
  close(live.throwTime,other.throwTime);close(fuseLeft(live),fuseLeft(other))
  assert.equal(live.grenades.length,other.grenades.length)
  if(i===77){
   close(cast.duration-live.throwTime,cast.pin)
   close(fuseLeft(live),cast.fuse+cast.release-78*dt)
   assert.equal(live.frags,2);assert.equal(live.grenades.length,0)
  }
  if(i===89){
   const [g]=live.grenades
   close(g.x,castPose(cast.release)[0]);assert.ok(g.x>0)
   close(g.t,cast.fuse-1);close(g.t,other.grenades[0].t)
   assert.equal(live.frags,1);assert.equal(fuseLeft(live),0)
  }
 }
}
{
 const r=solo()
 r.throw();tick(r,45,{KeyG:true})
 r.select(2);assert.equal(r.slot,0)
 const left=fuseLeft(r)
 r.damage(r.p,{...r.p,i:16,team:1},200)
 assert.equal(r.frags,1);assert.equal(r.cook,0)
 assert.equal(r.grenades.length,1);close(r.grenades[0].t,left)
 tick(r,120);assert.equal(r.grenades.length,0)
}
{
 const r=solo(),events=[]
 r.event=k=>events.push(k)
 r.throw();tick(r,160,{KeyG:true})
 assert.equal(r.cook,0);assert.equal(r.frags,1)
 assert.equal(r.grenades.length,0);assert.ok(r.p.hp<100)
 assert.equal(events.filter(k=>k==='boom').length,1)
 assert.ok(!events.includes('toss'))
}
console.log('Held weapon mobility, knife draw interruption, grenade timing, drop and replay passed.')
