import assert from 'node:assert/strict'
import * as T from '../dist/vendor/three.module.js'
import {Round} from '../dist/sim.js?v=2.22.49'
import {Display} from '../dist/render.js?v=2.22.49'
import {infantry} from '../dist/collection.js?v=2.22.49'
import {squadArms} from '../dist/squad.js?v=2.22.49'
import {loadArt} from '../tools/framebench.cjs'

const art=await loadArt(),m={assets:art.meshes}
for(const {material} of Object.values(m.assets).flat())m[material]??=new T.MeshStandardMaterial({name:material})
const pending=[],linked=[],ready=[],queried=[]
const programs=Array.from({length:3},(_,i)=>({
 isReady(){queried.push(i);return i!==1}
}))
let materialIndex=0
let lost=false,parallel=true
const gl={
 extensions:{has:k=>parallel&&k==='KHR_parallel_shader_compile'},
 getContext:()=>({isContextLost:()=>lost}),
 properties:{get:material=>{
  if(!material.alphaHash)return {}
  return {currentProgram:programs[materialIndex++%3]}
 }},
 compile:(mesh,cam,scene)=>linked.push({mesh,cam,scene})
}
function screen(soft=false){
 const s=new T.Scene()
 return Object.assign(Object.create(Display.prototype),{soft,s,gl,materials:m,
  issued:squadArms(s,m,soft),rocketry:{mount:new T.Group()},
  vm:new T.Scene(),cam:new T.PerspectiveCamera(),lens:new T.PerspectiveCamera(),
  guns:new Map(),mods:{},cfg:{quality:2},upgradeFinish(){assert.fail('Inactive finish download')},triedDetail:new Set(),
  contacts:{stamps:{},batch:{metal:[{}]}},flare:{},frags:[{}],army:infantry(s,m,soft)
 })
}
function advance(v,frames,breakthrough=false){
 for(let i=0;i<frames;i++){
  v.frame=(v.frame||0)+1
  v.prepareShaders(11,breakthrough)
 }
}
function idle(ms){
 assert.equal(pending.length,1)
 const checks=queried.length,n=linked.length+checks
 const before=new Set(v.s.children)
 pending.shift()({timeRemaining:()=>ms})
 assert(linked.length+queried.length<=n+1)
 if(queried.length===checks)return
 const samples=v.s.children.filter(mesh=>!before.has(mesh)&&mesh.material?.alphaHash)
 assert(samples.length<=1)
 for(const sample of samples){
  const original=linked.find(e=>e.mesh.material===sample.material)
  assert(original&&original.mesh!==sample)
  assert.equal(original.mesh.geometry,sample.geometry)
  assert.equal(original.mesh.skeleton,sample.skeleton)
  assert(!sample.castShadow&&sample.visible&&!sample.frustumCulled)
  // A zero linear part gives every vertex the same projected position.
  assert(sample.matrix.elements.slice(0,12).every(n=>n===0))
  assert(!original.mesh.scale.equals(sample.scale))
  ready.push(queried.at(-1))
  sample.onAfterRender()
  assert(!sample.parent)
 }

}
globalThis.document={hidden:false}
advance(screen(),60) // requestIdleCallback unavailable
globalThis.requestIdleCallback=(fn,options)=>{assert(options.timeout<=100);pending.push(fn)}
advance(screen(true),60)
parallel=false;advance(screen(),60);parallel=true
const v=screen()
advance(v,1)
assert.equal(pending.length,0)
advance(v,13)
assert.equal(linked.length,0)
idle(0)
assert.equal(linked.length,0)
lost=true;advance(v,12);idle(20);lost=false
document.hidden=true;advance(v,12);idle(20);document.hidden=false
assert.equal(linked.length,0)
advance(v,12);idle(0)
assert.equal(linked.length,1)
for(let i=0;i<64;i++){
 advance(v,10)
 if(!pending.length)break
 idle(20)
}
advance(v,90)
assert.equal(pending.length,0)
assert(!v.combatShaders&&!v.linkQueued)
assert(materialIndex>programs.length)
assert.deepEqual(queried,[0,1,2])
assert.deepEqual(ready,[0,2])
// A later switch into Breakthrough warms the held and world variants
// without ever creating a second held model or rebuilding the scene.
assert(!v.launcherPrepared)
const n=linked.length
for(let i=0;i<6;i++){
 advance(v,10,true)
 if(pending.length)idle(20)
}
assert(v.launcherPrepared&&!v.combatShaders)
assert.deepEqual(linked.slice(n),[
 {mesh:v.rocketry.mount,cam:v.lens,scene:v.vm},
 {mesh:v.rocketry.mount,cam:v.cam,scene:v.s}
])
const knife=v.equip(11)
assert.equal(v.guns.size,1)
assert(knife.userData.melee&&!knife.visible&&!knife.userData.ball.visible)
assert(!v.triedDetail.size)
for(const mesh of [knife,v.flare])assert(linked.some(p=>p.mesh===mesh&&p.scene===v.vm&&p.cam===v.lens))
for(const mesh of [v.contacts.stamps,v.contacts.batch.metal[0],v.frags[0]])assert(linked.some(p=>p.mesh===mesh&&p.scene===v.s&&p.cam===v.cam))
for(const mesh of v.issued.reserve()){
 assert(linked.some(p=>p.mesh===mesh&&p.cam===v.cam&&p.scene===v.s))
}
const [batch,near]=v.issued.reserve()
const glass=v.issued.reserveLens()
assert.equal(glass,v.issued.reserveLens())
assert(!glass.visible&&glass.name==='gear20_1')
assert.equal(v.s.children.filter(o=>o.name==='gear20_1').length,1)
assert(batch.isInstancedMesh&&batch.count===0&&!near.visible)
assert(near.name==='gear5_1')
assert.equal(v.s.children.filter(o=>o.name==='gear5_1').length,1)
assert(linked.some(p=>p.mesh===near&&p.cam===v.lens&&p.scene===v.vm))
assert(!linked.some(p=>p.mesh===batch&&p.scene===v.vm))
const live=linked.filter(p=>p.mesh.isSkinnedMesh&&!p.mesh.material.alphaHash)
assert(live.length>=6&&live.every(p=>p.cam===v.cam&&p.scene===v.s))
assert.equal(new Set(live.map(p=>p.mesh.material)).size,live.length)
const actor=live[0].mesh.parent
assert(live.every(p=>p.mesh.parent===actor))
assert(!actor.visible)
assert.equal([...v.army.reserveSkin()].length,0)
assert.equal([...screen(true).army.reserveSkin()].length,0)
const r=new Round({format:3,team:0,seed:118})
const a=r.units.find(a=>a.i&&a.voice===14)
Object.assign(a,{team:r.team,hp:100,x:0,y:0,z:-35,yaw:.14,pitch:.02,immune:0,phase:.91})
r.units=[r.p,a];r.boxes=[];r.fallen=[]
const camera=new T.PerspectiveCamera(66,1.7,.04,180)
camera.position.y=1.6;camera.updateMatrixWorld()
const original=v.s.children.length
v.army(r,camera)
assert(actor.visible&&Number.isFinite(a.markerY))
assert.equal(v.s.children.length,original)
r.units=[r.p];v.army(r,camera);assert(!actor.visible)
const other=screen()
a.z=-4;r.units.push(a);other.army(r,camera)
assert.equal([...other.army.reserveSkin()].length,0)
const fading=linked.filter(p=>p.mesh.material?.alphaHash)
assert(fading.some(p=>p.mesh.isSkinnedMesh)&&fading.some(p=>!p.mesh.isSkinnedMesh))
const reserved=v.s.children.filter(o=>o.name==='Fallen')
assert.equal(reserved.length,2)
assert(reserved.every(o=>!o.visible))
const reused=[...v.army.reserveFallen()]
assert.deepEqual(reused.map(o=>o.uuid),fading.map(p=>p.mesh.uuid))
assert.equal(v.s.children.filter(o=>o.name==='Fallen').length,2)
assert(!m.uniform.alphaHash&&!m.rubber.alphaHash)
// Explicit high quality can use a full 1440p buffer. Adaptive quality must
// keep its original ceiling, and extremely large displays stay bounded.
for(const [quality,width,height,expected] of [
 [2,2560,1440,[2560,1440]],[2,3840,2160,[2560,1440]],[1,2560,1440,[1794,1009]]
]){
 Object.assign(globalThis,{innerWidth:width,innerHeight:height})
 const screen=Object.assign(Object.create(Display.prototype),{
  cfg:{quality},resolution:{reset(){}},gl:{shadowMap:{},setSize:(w,h)=>assert.deepEqual([w,h],expected)},
  cam:new T.PerspectiveCamera(),lens:new T.PerspectiveCamera()
 })
 screen.resize()
 assert.equal(screen.cam.aspect,width/height)
}
// A shadow compilation must relinquish both the fog and the target in
// its own idle slice. A context error cannot leave the scene pointed at
// the depth buffer. No material is installed on a real soldier.
function depthPrimer(fail){
 const screenView=screen()
 const depthMap={},screenTarget={},fog=new T.FogExp2(0x123456,.01)
 screenView.sun=new T.DirectionalLight()
 screenView.sun.shadow.map=depthMap
 screenView.viewKey=new T.DirectionalLight()
 const handMap=screenView.viewKey.shadow.map={}
 screenView.s.fog=fog
 const source=new T.SkinnedMesh(new T.BufferGeometry(),new T.MeshStandardMaterial({map:new T.Texture()}))
 screenView.army={*reserveSkin(){yield source},*reserveFallen(){}}
 let target=screenTarget
 const stages=[],resolved=[],checked=[]
 screenView.gl={...gl,
  shadowMap:{enabled:true},
  properties:{get(){
   const id=stages.length
   return {currentProgram:{
    isReady(){checked.push(id);return id!==1},
    getUniforms(){resolved.push(id)}
   }}
  }},
  setRenderTarget:t=>{target=t},getRenderTarget:()=>target,
  compile(mesh,camera,scene){
   if(!mesh.material?.isMeshDepthMaterial)return
   assert.equal(scene,mesh.isSkinnedMesh?screenView.s:screenView.vm)
   assert.equal(scene.fog,null)
   assert.equal(target,mesh.isSkinnedMesh?depthMap:handMap)
   assert.equal(camera,(mesh.isSkinnedMesh?screenView.sun:screenView.viewKey).shadow.camera)
   assert.equal(mesh.material.depthPacking,T.RGBADepthPacking)
   assert.equal(mesh.material.side,T.BackSide)
   assert.equal(mesh.material.map,source.material.map)
   assert.equal(mesh.geometry,source.geometry)
   assert(!mesh.parent)
   stages.push(!!mesh.isSkinnedMesh)
   if(fail===stages.length)throw Error('interrupted')
  }
 }
 function run(){
  for(let j=0;j<100;j++){
   const before=checked.length+stages.length
   advance(screenView,6)
   if(pending.length)pending.shift()({timeRemaining:()=>5})
   assert(checked.length+stages.length<=before+1)
   assert.equal(screenView.s.fog,fog)
   assert.equal(target,screenTarget)
   if(!screenView.combatShaders)break
  }
 }
 if(fail)assert.throws(run,/interrupted/)
 else run()
 assert.equal(screenView.skinDepth.map,null)
 assert.equal(screenView.s.fog,fog)
 assert.equal(target,screenTarget)
 assert(source.material.isMeshStandardMaterial)
 assert.deepEqual(stages,fail===1?[true]:[true,false])
 assert.deepEqual(checked,fail?[]:[0,1,2])
 assert.deepEqual(resolved,fail?[]:[0,2])
}
// A near weapon uses the same material on two cameras. The second link
// must not hide the first. An unloaded variant cannot be polled again.
function weaponPrimer(){
 const v=screen(),ordered=[],queried=[]
 const row=id=>({isReady(){queried.push(id);return true},getUniforms(){ordered.push(id)}})
 const base=row(0),world=row(1),held=row(2)
 const programs=[base,...Array.from({length:9},(_,i)=>row(i+3))],mesh=new T.Mesh()
 v.issued={*reserve(){yield mesh}}
 v.army={*reserveSkin(){},*reserveFallen(){}}
 v.gl={...gl,info:{programs},compile(o,camera){
  if(o===mesh)programs.push(camera===v.cam?world:held)
 }}
 for(let j=0;j<80;j++){
  advance(v,6)
  if(!pending.length)continue
  const start=ordered.length
  pending.shift()({timeRemaining:()=>20})
  assert(ordered.length-start<=4)
  if(ordered.length===1&&programs.includes(held))programs.splice(programs.indexOf(held),1)
  if(!v.combatShaders)break
 }
 assert(!v.combatShaders)
 assert.deepEqual(queried,[1,0,3,4,5,6,7,8,9,10,11])
 assert.deepEqual(ordered,queried)
}
// An empty opening uses a live pool slot and the two weapon programs
// linked while the world was prepared. Read a late result exactly once,
// give up on an unavailable one, and never query a discarded variant.
function emptyField(){
 const v=screen(),seen=[],read=[]
 const mock=(id,delay=0)=>({
  isReady(){seen.push(id);return --delay<0},
  getUniforms(){read.push(id)}
 })
 const hand=mock('hand',2),world=mock('world'),skin=mock('skin')
 const gone=mock('gone'),busy=mock('busy',Infinity)
 const links=[hand,world,gone,busy,skin]
 const sleeve=new T.SkinnedMesh(),mesh=new T.Mesh(),cached=new Map()
 cached.set(mesh.material,{programs:new Map([['world',world],['hand',hand],['gone',gone],['busy',busy]])})
 cached.set(sleeve.material,{currentProgram:skin})
 v.openingSkin=[sleeve]
 v.issued={*reserve(){yield mesh}}
 v.army={*reserveSkin(){assert.fail('Duplicate reserve')},*reserveFallen(){}}
 v.gl={...gl,info:{programs:links},properties:{get:m=>cached.get(m)},compile(o){
  assert(o!==sleeve&&o!==mesh,'Opening program compiled twice')
 }}
 for(let i=0;i<400;i++){
  const before=seen.length
  advance(v,1)
  if(pending.length)pending.shift()({timeRemaining:()=>10})
  if(read.length&&links.includes(gone))links.splice(links.indexOf(gone),1)
  assert(seen.length-before<=1)
  if(i===12)assert.deepEqual(read,['world','skin','hand'])
  if(i===60)assert.equal(v.openingSkin,null)
 }
 assert(!v.combatShaders&&!v.linkQueued&&!pending.length)
 assert.deepEqual(read,['world','skin','hand'])
 assert(!seen.includes('gone'))
 const count=id=>seen.filter(value=>value===id).length
 assert.equal(count('hand'),3)
 assert(count('busy')>2&&count('busy')<=42)
}
emptyField()
weaponPrimer()
depthPrimer(false)
depthPrimer(1)
depthPrimer(2)
console.log('Idle combat shader work is bounded, optional and reuses invisible field rigs.')
