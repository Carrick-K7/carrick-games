import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {loadArt} from '../tools/framebench.cjs'
import {carryFor} from '../dist/carry.js?v=2.22.10'
import {Group,MeshStandardMaterial,Vector3} from '../dist/vendor/three.module.js'
import {demolitionArt} from '../dist/demolition-art.js?v=2.22.10'
import {characterPose,bind} from '../dist/motion.js?v=2.22.10'
import {Round} from '../dist/sim.js?v=2.22.10'
import {checkMatch,stations} from '../dist/matches.js?v=2.22.10'
import {Interface} from '../dist/hud.js?v=2.22.10'
import {deckAt} from '../dist/layout.js?v=2.22.10'

Object.assign(globalThis,{innerWidth:1330,innerHeight:820,devicePixelRatio:1,Path2D})
const s=new Group(),vm=new Group(),lens={aspect:1.6}
const materials={assets:(await loadArt()).meshes}
for(const part of [...materials.assets.hands1_1,...materials.assets.hands1_2])materials[part.material]=new MeshStandardMaterial({name:part.material})
const animate=demolitionArt({s,vm,materials,lens})
const [world]=s.children,[held]=vm.children
const hud=new Interface(createCanvas(1,1),false),labels=[]
const view={project:()=>[0,0,false]}
hud.c.fillText=t=>labels.push(String(t))
const read=r=>{
 labels.length=0
 hud.draw(r,view,16,{})
 return labels.join(' ')
}
const r=new Round({format:2,team:0,seed:515})
const {x,z}=stations[0]
assert.equal(r.carrier,r.p)
assert.match(read(r),/你携带炸弹/)
assert(!animate(r)&&!world.visible&&!held.visible)
Object.assign(r.p,{x,z,y:deckAt(x,z)})
const progress=seconds=>{
 checkMatch(r,seconds)
 assert(animate(r)&&held.visible&&!world.visible)
 assert.match(read(r),/正在安装/)
 return held.position.y
}
const start=progress(.1)
const guard=held.getObjectByName('Key guard'),key=held.getObjectByName('Actuator')
const thumb=held.getObjectByName('thumbR')
assert.equal(Math.abs(guard.rotation.x),0)
assert(held.getObjectByName('sleeveL')&&!world.getObjectByName('sleeveL'))
const middle=progress(1.9)
assert(guard.rotation.x< -2.8)
// Check the tip against each of the eight presses in the case's local space.
for(const aspect of [.54,1.78]){
 lens.aspect=aspect
 for(let i=0;i<8;i++){
  r.channel=4*(.16+.68*(i+.5)/8)
  assert(animate(r))
  held.updateMatrixWorld()
  const tip=new Vector3(-.036,-.051,-.031).applyMatrix4(thumb.matrixWorld)
  held.worldToLocal(tip)
  assert(tip.distanceTo(key.position.clone().add(new Vector3(0,0,.014)))<.00001)
  assert(Math.abs(key.position.z-.053)<1e-6)
 }
}
r.channel=2
const end=progress(1.85)
assert(middle>start+.15&&middle>end+.15)
checkMatch(r,.16)
assert(!animate(r)&&world.visible&&!held.visible)
assert.equal(world.position.x,r.planted.x)
assert.match(read(r),/已安装/)
const defender=r.units.find(a=>a.team===1)
r.p.x+=16
Object.assign(defender,{x,z,y:deckAt(x,z)})
checkMatch(r,1)
assert.equal(r.operator,defender)
assert.doesNotMatch(read(r),/正在拆除/)
assert(!animate(r)&&world.visible)
// In the close-up rig both wrists must reach the case, with the rifle
// slung behind the operator, regardless of the direction of the site.
for(const yaw of [0,.68,Math.PI]){
 defender.yaw=yaw;defender.duck=1
 animate(r)
 const actor={...defender,hold:carryFor(defender.voice),operating:true,lod:3,progress:r.channel/7}
 const joints=characterPose(actor,r.time,yaw,-.48,0,0)
 for(const key of ['hand1','hand-1']){
  const at=bind[key].clone().applyMatrix4(joints[key])
  assert(Math.abs(at.distanceTo(world.position)-.205)<.00001)
 }
 const sling=bind.arms.clone().applyMatrix4(joints.arms)
 assert(sling.distanceTo(world.position)>.5)
}
r.team=1;r.p=defender
assert.match(read(r),/正在拆除/)
assert(animate(r)&&!world.visible)
checkMatch(r,6)
assert(!animate(r)&&!held.visible&&!world.visible)

// Only the attacking side sees a recovery marker. A new match reuses
// the display but must not inherit the objective prop.
const next=new Round({format:2,team:1,seed:515})
assert(!animate(next)&&world.visible)
assert(world.position.toArray().every(Number.isFinite))
assert.doesNotMatch(read(next),/携带|护送/)
const a=next.carrier
next.time=3
next.damage(a,next.p,200)
assert(next.dropped)
assert(!animate(next)&&world.visible&&world.position.y>next.dropped.y)
assert.doesNotMatch(read(next),/拾取|掉落/)
next.team=0
assert.match(read(next),/掉落/)
assert(!animate(new Round({format:1,seed:515}))&&!world.visible&&!held.visible)
assert.equal(s.children.length,1)
assert.equal(vm.children.length,1)
