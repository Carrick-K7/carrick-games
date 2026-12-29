import assert from 'node:assert/strict'
import * as T from '../dist/vendor/three.module.js'
import {handShadows} from '../dist/geo.js?v=2.22.38'
import {contactLight,orientLights,anchorSun,sizeDepth} from '../dist/relight.js?v=2.22.38'
import {Display} from '../dist/render.js?v=2.22.38'
import {loadArt} from '../tools/framebench.cjs'
import {fittingViews,handViews} from '../tools/study-views.mjs'
import {pickAttachment} from '../dist/attachments.js?v=2.22.38'
import {equipment} from '../dist/loadout.js?v=2.22.38'

const {meshes}=await loadArt(),m={assets:meshes}
for(const {material} of Object.values(meshes).flat())m[material]??=new T.MeshStandardMaterial({name:material})
const lens=new T.PerspectiveCamera(),cam=new T.PerspectiveCamera()
const view=Object.assign(Object.create(Display.prototype),{
 soft:false,vm:new T.Scene(),lens,cam,gl:{},sun:new T.DirectionalLight(),viewKey:new T.DirectionalLight(),
 bounce:new T.DirectionalLight(),ambient:new T.HemisphereLight(),materials:m,mods:{},cfg:{quality:2},
 guns:new Map(),saveData:true
})
const dir=new T.Vector3(-43,58,-82)
const key=view.viewKey
key.position.copy(dir);view.sun.position.copy(dir)
view.vm.add(key)
contactLight(view.vm,key)
const sh=key.shadow
assert(key.castShadow&&sh.mapSize.x===sh.mapSize.y&&sh.mapSize.x>=1024)
const q=new T.Quaternion()
for(let i=0;i<32;i++){
 const a=i*Math.PI/16
 cam.rotation.set(.81*Math.sin(a*2),a,.19*Math.sin(a),'YXZ')
 orientLights(view,q)
 view.vm.updateMatrixWorld(true);sh.updateMatrices(key)
 assert(sh.camera.up.distanceTo(view.ambient.position)<1e-12)
 const v=key.position.clone().sub(key.target.position)
 assert(v.applyQuaternion(cam.quaternion).distanceTo(dir)<1e-9)
 for(const z of [-1.4,-.91,-.39,-.04])for(const x of [-.24,.31])for(const y of [-.5,.09]){
  const p=new T.Vector3(x,y,z).project(sh.camera)
  assert(Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))<1)
 }
}

// A snapped world patch may move by whole texels only. Its direction and
// the independently sized near shadow stay invariant at district edges.
const sun=view.sun
sun.shadow.mapSize.set(2048,2048)
Object.assign(sun.shadow.camera,{left:-82,right:82,top:107,bottom:-107,near:1,far:239})
sun.shadow.camera.updateProjectionMatrix()
const at=new T.Vector3(9,3,-7)
let previous
for(let j=-9;j<=9;j++)for(let i=-4;i<=4;i++){
 const changed=anchorSun(sun,24*i,24*j)
 assert(changed)
 assert.equal(anchorSun(sun,24*i+10.9,24*j-11),false)
 sun.target.updateMatrixWorld(true);sun.updateMatrixWorld(true)
 sun.shadow.updateMatrices(sun)
 sameDirection(sun.position.clone().sub(sun.target.position))
 const now=at.clone().applyMatrix4(sun.shadow.matrix).multiplyScalar(2048)
 if(previous)for(const axis of ['x','y']){
  const diff=now[axis]-previous[axis]
  assert(Math.abs(diff-Math.round(diff))<1e-7)
 }
 previous=now
}
function sameDirection(v){assert(v.distanceTo(dir)<1e-10)}
let disposed=0
const relink=[]
const map=sh.map={setSize(...size){relink.push(size)},dispose(){disposed++}}
for(const q of [2,2,1,1,2,0,0])sizeDepth(key,q,2048)
assert.deepEqual(relink,[[2048,2048],[1536,1536],[2048,2048]])
assert.equal(sh.map,null)
assert.equal(disposed,1)
sizeDepth(key,2,8192)
assert.equal(sh.mapSize.x,3072)
assert.notEqual(sh.map,map)
// The resource is shared, the shadow flags belong to a specific instance.
const solid=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial())
const copy=solid.clone(),glass=solid.clone()
glass.material=new T.MeshStandardMaterial({transparent:true,opacity:.24})
const group=new T.Group()
group.add(solid,glass);handShadows(group)
assert(solid.castShadow&&solid.receiveShadow)
assert(!copy.castShadow&&!copy.receiveShadow&&!glass.castShadow&&!glass.receiveShadow)
let fitted=0
function check(gun){
 let count=0
 gun.traverse(o=>{
  if(!o.isMesh)return
  const mat=o.material
  if(mat.transparent||mat.isMeshBasicMaterial||['lume','coating','glass','airGlass','mark'].includes(mat.name)){
   assert(!o.castShadow&&!o.receiveShadow)
  }else{
   assert(o.castShadow&&o.receiveShadow,o.name+' '+mat.name)
   count++
  }
 })
 assert(count>4)
}
const poses=handViews()
assert.equal(poses.length,32)
assert.equal(new Set(poses.map(v=>v.name)).size,poses.length)
for(const id of equipment)check(view.equip(id))
for(const v of fittingViews()){
 const id=v.gun
 view.mods[id]=pickAttachment(id,0,v.socket,v.fitting)
 assert(view.mods[id])
 check(view.equip(id))
 view.mods[id]=0
 check(view.equip(id))
 fitted++
}
assert.equal(fitted,42)
console.log('Near-depth coverage, sun alignment and independent shadow flags for all hands and 42 fitted optics and accessories passed.')
