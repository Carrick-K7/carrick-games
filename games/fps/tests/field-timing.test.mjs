import assert from 'node:assert/strict'
import {Round} from '../dist/sim.js?v=2.22.20'
import {kits,mobility} from '../dist/world.js?v=2.22.20'
import {cast,castPose,fuseLeft} from '../dist/handling.js?v=2.22.20'
import {equipment,knifeTime} from '../dist/loadout.js?v=2.22.20'
import {Tape} from '../dist/tape.js?v=2.22.20'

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
assert.equal(gunIds.length,17)
for(const id of [10,11])assert.equal(mobility(kits[id]),1)
// Ratios shown in the armoury, from sidearm through heavy machine gun.
for(const [id,percent] of [[3,94],[1,88],[0,84],[2,75],[7,68]]){
 assert.equal(Math.round(mobility(kits[id])*100),percent,kits[id].name)
}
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
  close(speed,(sprint?8.9:5.65)*mobility(r.gun))
  assert.ok(speed<last,kits[id].name)
  last=speed
  if(!sprint){tick(r,60,{KeyW:true,KeyD:true});close(r.p.moving,speed)}
 }
}
// Switching mid-sprint changes the pace of the held weapon only.
{
 const r=solo({kit:0,secondary:2,blade:11}),run={forward:1,run:true}
 for(const [slot,ratio] of [[0,.84],[2,1],[1,.749],[0,.84]]){
  r.select(slot)
  tick(r,60,run)
  close(r.p.moving,8.9*ratio)
 }
 r.toggleLauncher()
 tick(r,60,run)
 close(r.p.moving,8.9*.70)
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
   close(fuseLeft(live),4)
   assert.equal(live.frags,2);assert.equal(live.grenades.length,0)
  }
  if(i===89){
   const [g]=live.grenades
   close(g.x,castPose(cast.release)[0]);assert.ok(g.x>0)
   close(g.t,3.8);close(g.t,other.grenades[0].t)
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
 tick(r,272);assert.equal(r.grenades.length,1)
 tick(r,1);assert.equal(r.grenades.length,0)
}
{
 const r=solo(),events=[]
 r.event=(k,e)=>{if(k!=='boom'||e.source==='frag')events.push(k)}
 r.throw();tick(r,317,{KeyG:true})
 close(fuseLeft(r),dt);assert.equal(r.frags,2)
 tick(r,1,{KeyG:true})
 assert.equal(r.cook,0);assert.equal(r.frags,1)
 assert.equal(r.grenades.length,0);assert.ok(r.p.hp<100)
 assert.equal(events.filter(k=>k==='boom').length,1)
 assert.ok(!events.includes('toss'))
}
for(const hold of [0,36,167,298]){
 const r=solo(),events=[]
 r.event=(k,e)=>{if(k==='boom'&&e.source==='frag')events.push(r.time)}
 r.throw();tick(r,hold,{KeyG:true});tick(r,317-hold)
 assert.deepEqual(events,[])
 tick(r,1)
 assert.equal(events.length,1)
 close(events[0]-10-cast.pin,5)
}
// Browsing delays only this player's deployment. The simulation, AI and
// match clock advance identically on replay, even past the respawn time.
{
 const tape=new Tape({seed:295,format:1})
 const live=new Round(tape.cfg),other=new Round(tape.cfg)
 for(const r of [live,other]){
  r.time=10;r.damage(r.p,r.units[r.rules.size],200)
  r.units[1].hp=0;r.units[1].dead=2
 }
 for(let i=0;i<300;i++){
  const k={editLoadout:i>=115}
  tape.capture(live,k);live.update(dt,k);other.update(dt,tape.read(other,i))
 }
 for(const r of [live,other]){
  assert.equal(r.p.hp,0);close(r.p.dead,0);close(r.left,475)
  assert.equal(r.units[1].hp,100)
  r.chooseKit(1);r.respawnNow();tick(r,1)
  assert.equal(r.p.hp,100);assert.equal(r.activeKit,1)
 }
}
console.log('Held weapon mobility, knife draw interruption, five-second grenade fuse, live deployment and replay passed.')
