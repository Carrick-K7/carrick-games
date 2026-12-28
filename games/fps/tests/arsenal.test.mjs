import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from '../dist/vendor/three.module.js'
import {galleryItems,groupIndex} from '../dist/loadout.js?v=2.22.10'
import {kits} from '../dist/world.js?v=2.22.10'
import {Round} from '../dist/sim.js?v=2.22.10'
import {Tape} from '../dist/tape.js?v=2.22.10'
import {profile,readProfile} from '../dist/profile.js?v=2.22.10'
import {fullMask,sockets,variantsFor,pickAttachment,customize} from '../dist/attachments.js?v=2.22.10'
import {loadPlan,seatAt} from '../dist/handling.js?v=2.22.10'
import {viewmodel,Carriage,poseHands} from '../dist/models.js?v=2.22.10'
import {unpack} from '../dist/collection.js?v=2.22.10'

const additions=[14,15,16,17,18,19,20]
const marksman=id=>id===18||id===19
const maskFor=id=>sockets[id].reduce((mask,{bit})=>pickAttachment(id,mask,bit,variantsFor(id,bit).at(-1).key),0)
const mods=Object.fromEntries(additions.map(id=>[id,maskFor(id)]))
const cfg={mute:false,kit:16,secondary:18,sidearm:9,blade:11,alternate:18,mods,
 volume:80,music:0,feedback:80,brightness:60,sens:50,quality:1,shake:1,fps:0,fov:63,format:0,team:0,level:1}
const zero={played:0,wins:0,downs:0}
const archive=profile(cfg,{...zero,assists:0,seconds:0,deaths:0,byMode:[zero,zero,zero,zero]})
const {settings}=readProfile(JSON.stringify(archive))
assert.deepEqual(settings,cfg)
assert(Object.values(mods).every(mask=>mask>65535))

// The standard full field carries every available gun. A drop only contains
// what the downed actor still had loaded, including on an extended build.
{
 const r=new Round({...settings,seed:470})
 assert.deepEqual(new Set(r.units.slice(1).map(a=>a.voice)),new Set(galleryItems))
 for(const id of additions){
  const actor=r.units.find(a=>a.i&&a.voice===id)
  Object.assign(actor,{ammo:6,immune:-1})
  r.damage(actor,r.p,200)
  assert.equal(r.drops.at(-1).id,id)
  assert.equal(r.drops.at(-1).mag,6)
  assert.equal(r.drops.at(-1).spare,0)
 }
}
const states=r=>[r.activeKit,r.mods,r.gun.mask,r.gun.mag,r.supply,r.reserve,r.shots,r.inspectTime,r.reload,r.cycleLeft,r.frags]
function session(id){
 const side=marksman(id),slot=side?1:0
 assert.equal(groupIndex(id),slot)
 const tape=new Tape({...settings,seed:842,kit:side?16:id,secondary:side?id:19})
 const live=new Round(tape.cfg),replay=new Round(tape.cfg)
 for(const r of [live,replay]){
  r.units=[r.p];r.time=12;r.boxes=[]
  r.supply[slot]=4;r.reserve[slot]=2;r.frags=0
 }
 const command=op=>tape.action(live,op)
 function tick(n,keys={}){
  for(let i=0;i<n;i++){
   tape.capture(live,keys)
   live.update(1/60,{...keys})
   replay.update(1/60,tape.read(replay,tape.frames.length-1))
  }
  assert.deepEqual(states(live),states(replay))
 }
 return {tape,live,replay,command,tick,slot}
}
for(const id of additions){
 const {live:r,command,tick,slot}=session(id)
 if(slot)command('slot2')
 command('inspect');tick(23)
 assert(r.inspectLeft>0&&r.activeKit===id)
 assert.equal(r.gun.mask,mods[id])
 assert(!r.chooseMods(id,fullMask(id)))
 tick(1,{tap:true})
 assert.equal(r.inspectLeft,0)
 assert.equal(r.shots,1)
 assert.equal(r.isSingle,marksman(id))
 assert(!r.cycling&&!r.pendingCase)
 // A partial reserve stays untouched until the actual seat cue. Abort a
 // split second before, then interrupt immediately after on the second pass.
 command('load');command('inspect')
 assert.equal(r.inspectLeft,0)
 const seat=Math.ceil(r.loadPlan.span*seatAt*60)
 tick(seat-1)
 assert.deepEqual([r.supply[slot],r.reserve[slot]],[3,2])
 command('slot3');tick(22)
 assert.equal(r.reload,0)
 command(slot?'slot2':'slot1');tick(22)
 command('load');tick(seat)
 assert(r.reload>0)
 assert.deepEqual([r.supply[slot],r.reserve[slot]],[5,0])
 command('slot3');tick(22)
 command(slot?'slot2':'slot1');tick(22)
 command('inspect');tick(12)
 assert(r.inspectLeft>0)
 tick(42,{fire:true})
 assert.equal(r.inspectLeft,0)
 assert.equal(r.shots,marksman(id)?2:6)
 assert.equal(r.supply[slot]+r.reserve[slot]+r.shots,6)
 assert.equal(r.frags,0)
}
for(const id of additions){
 const {live,replay,command,tick,slot}=session(id)
 const other=marksman(id)?(id===18?19:18):(id===16?14:16)
 const drop=(id,n,spare=0)=>{for(const r of [live,replay])r.dropGun(r.p,id,n,spare)}
 // Same model: credit the remaining rounds once. A replacement's surplus
 // goes into reserve when the picked-up magazine exceeds the saved build.
 drop(id,3,1)
 command('pickup');command('pickup');tick(1)
 assert.deepEqual([live.supply[slot],live.reserve[slot]],[4,6])
 const cap=kits[other].mag
 drop(other,cap+3,4)
 command('pickup');tick(22)
 assert.equal(live.activeKit,other)
 assert.equal(live.gun.mask,mods[other])
 assert.deepEqual([live.supply[slot],live.reserve[slot]],[cap,7])
 command('pickup');tick(22)
 assert.equal(live.activeKit,id)
 assert.equal(live.gun.mask,mods[id])
 assert.deepEqual([live.supply[slot],live.reserve[slot],live.frags],[4,6,0])
 assert.equal(live.drops[0].mag+live.drops[0].spare,cap+7)
}
for(const id of [16,18,19,20]){
 // Change feed capacity at deployment, never in the middle of a life.
 const {live,replay,command,tick,slot}=session(id)
 for(const r of [live,replay])r.damage(r.p,{i:16,team:1,name:'Test',kills:0},200)
 tick(90)
 const expanded=pickAttachment(id,mods[id],16,sockets[id][4].key)
 command({id,mask:expanded});tick(1)
 assert.equal(live.arsenal[id].mag,kits[id].mag)
 command('respawnNow');tick(3)
 assert.equal(live.mods[id],expanded)
 const capacity=customize(id,expanded).mag
 assert(capacity>kits[id].mag)
 assert.deepEqual([live.supply[slot],live.reserve[slot]],[capacity,5*capacity])
}

const m={assets:{}}
for(const file of ['kit','arms','addons',...additions.map(id=>'portrait'+id)]){
 const raw=gunzipSync(readFileSync(new URL('../dist/art/'+file+'.bin',import.meta.url)))
 Object.assign(m.assets,unpack(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength)))
}
for(const {material} of Object.values(m.assets).flat())m[material]??=new T.MeshStandardMaterial({name:material})
for(const id of additions)for(const level of [1,2])for(const mask of [0,mods[id],fullMask(id)]){
 const model=viewmodel(id,m,false,level,mask),d=model.userData
 assert.equal(d.level,level)
 const gun=customize(id,mask),plan=loadPlan(id,gun,0,2)
 const carry=new Carriage(),base={gun,visualGun:gun,activeKit:id,visualKit:id,p:{hp:100,moving:0,vy:0},
  mag:0,supply:[0],ads:0,scopeMix:0,swap:0,throwTime:0,inspectTime:0,recoil:0,sprint:0,actionTime:0}
 const pose=f=>{
  poseHands(model,{...base,time:f*plan.span,reload:plan.span*(1-f),loadPlan:plan,reloadEmpty:true},carry)
  model.traverseVisible(o=>assert(o.matrixWorld.elements.every(Number.isFinite),id+' • '+level+' • '+f+' • '+o.name))
 }
 const pack=d.parts.pack
 if(id===15||id===19)assert(new T.Box3().setFromObject(pack).getCenter(new T.Vector3()).z>0)
 pose(.12);assert(pack.visible&&!d.newPack.visible)
 pose(.309)
 if(id===17){
  assert(pack.position.z>.17&&Math.abs(pack.position.y)<.001)
  pose(.347);assert(pack.position.y>.057)
 }else assert(pack.position.y<-.025)
 pose(.56);assert(!pack.visible&&d.newPack.visible)
 if(id===20){
  assert(d.parts.lid.rotation.x<-.95)
  assert(!d.belt.some(link=>link.visible))
  assert.equal(d.parts.factoryLens.parent,d.parts.lid)
 }
 pose(seatAt)
 assert(d.newPack.position.length()<.001)
 assert(d.newPack.quaternion.angleTo(new T.Quaternion())<.001)
 if(id===20)assert.equal(d.belt.filter(link=>link.visible).length,2)
 pose(.805)
 pose(1)
 assert(pack.visible&&!d.newPack.visible&&pack.position.length()===0)
 if(id===20)assert.equal(Math.abs(d.parts.lid.rotation.x),0)
 const shot={...base,time:2.033,lastShot:2,lastArm:id,supply:[1],reload:0,shells:[{id,at:2.018,seed:1}]}
 poseHands(model,shot,carry)
 assert(d.shells[0].o.visible)
 const point=d.shells[0].o.position
 assert(Number.isFinite(point.x+point.y+point.z))
 if(id===17)assert(point.y<0)
 if(id===15||id===19)assert(point.z>0)
}
console.log('17-gun roster, alternate builds, conserved partial loads, deployment, replay and articulated feed paths passed.')
