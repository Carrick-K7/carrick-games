import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {Round} from '../dist/sim.js?v=2.22.47'
import {Display} from '../dist/render.js?v=2.22.47'
import {roofs} from '../dist/roofs.js?v=2.22.47'
import {loadArt} from '../tools/framebench.cjs'

Object.assign(globalThis,{Path2D,document:{createElement:()=>createCanvas(1,1)},
 innerWidth:480,innerHeight:300,devicePixelRatio:1})
const cfg={quality:0,shake:0,fov:66,kit:0,seed:271}
const r=new Round(cfg),{p}=r,art=await loadArt()
art.meshes.hands1_2=art.meshes.hands1_1 // Compact pack before detail arrives.
const v=new Display(createCanvas(1,1),null,art,r,cfg)
const draw=()=>v.draw(r,1/60)
const visible=()=>v.vm.children.filter(o=>o.isGroup&&o.visible)
const glove=side=>v.climber.getObjectByName('sleeve'+side)
const position=side=>glove(side).matrixWorld.elements.slice(12,15)

// Guns, knives and the separately rendered launcher must all return without
// an extra load or an orphaned first-person prop.
for(const {ladder} of roofs){
 const {x,z,s}=ladder
 Object.assign(p,{x,z:z+s*.84,yaw:s>0?0:Math.PI,pitch:.16})
 for(const [slot,launcher] of [[0,false],[2,false],[0,true]]){
  Object.assign(r,{slot,launcher})
  draw()
  const held=visible()
  assert.equal(held.length,1)
  p.climb={ladder,blend:1};p.y=.6
  draw()
  assert(!v.held&&!v.flare.visible&&v.climber.visible)
  assert.deepEqual(visible(),[])
  const atRest=['L','R'].map(position)
  // While the left arm reaches for a new rung, the right wrist remains
  // fixed in world space. Turning the camera never moves a glove.
  p.y+=.12;p.yaw+=.09
  draw()
  assert(position('L')[1]>atRest[0][1]+.18)
  assert(position('R').every((v,i)=>Math.abs(v-atRest[1][i])<1e-6))
  p.y=.6;p.yaw-=.09
  draw()
  assert.deepEqual(['L','R'].map(position),atRest)
  p.climb=null;draw()
  assert(!v.climber.visible)
  assert.deepEqual(visible(),held)
 }
}
const soldier=r.units[16]
r.launcher=false
Object.assign(p,{x:0,y:0,z:0,yaw:0,pitch:0})
r.units=[p,soldier]
Object.assign(soldier,{x:.5,y:0,z:-2,yaw:1.2,tracking:.76})
draw()
const tube=v.s.children.find(o=>o.name==='Shouldered launcher')
assert(tube.visible&&!v.s.children.some(o=>o.visible&&/^(gear|Formation )/.test(o.name)))
soldier.tracking=0
draw()
assert(!tube.visible&&v.s.children.some(o=>o.visible&&/^gear/.test(o.name)))
r.launcher=true;r.rounds=1;draw()
const [launcher]=visible()
assert(launcher.getObjectByName('sleeveL')&&launcher.getObjectByName('sleeveR'))
assert.equal(visible().length,1)
p.hp=0;draw()
assert(!launcher.visible)
console.log('Both ladders anchor field gloves and restore the held weapon after descent.')
