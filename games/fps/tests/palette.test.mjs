import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from '../dist/vendor/three.module.js'
import {infantry,unpack} from '../dist/collection.js?v=2.22.49'
import {Pack} from '../dist/geo.js?v=2.22.49'
import {Round} from '../dist/sim.js?v=2.22.49'

// Structural coatings recede. Direction markers, lamps and equipment keep
// their own colours, even if they reuse a painted surface's base swatch.
const paint=new Pack(),rust=0xbd502c
for(const material of ['plate','light'])paint.box(0,2,0,1,1,1,rust,material)
paint.box(1,2,0,1,1,1,0xeeb047,'plate')
const color=(mesh,i=0)=>new T.Color().fromBufferAttribute(mesh.geometry.attributes.color,i)
const contrast=c=>Math.max(c.r,c.g,c.b)-Math.min(c.r,c.g,c.b)
const [steel,lamp]=paint.build({},true).children
const [prop]=paint.build({}).children
assert.ok(contrast(color(steel))<contrast(color(prop))*.6)
assert.ok(contrast(color(steel,24))>contrast(color(prop,24))*.75)
assert.equal(color(lamp).getHex(),rust)
assert.equal(color(prop).getHex(),rust)

const file=gunzipSync(readFileSync(new URL('../dist/art/recon.bin',import.meta.url)))
const assets=unpack(file.buffer.slice(file.byteOffset,file.byteOffset+file.length)),models={assets}
for(const {material} of Object.values(assets).flat())models[material]??=new T.MeshStandardMaterial({name:material})
const r=new Round({seed:112}),actor=r.units[16]
r.units=[r.p,actor]
Object.assign(actor,{x:0,y:0,z:0,team:1})
const cam=new T.PerspectiveCamera(66,1.78,.065,140)
for(const soft of [true,false]){
 const scene=new T.Scene(),draw=infantry(scene,models,soft)
 const visible=()=>{
  const list=[]
  scene.traverseVisible(o=>{if(o.isMesh)list.push(o)})
  return list
 }
 for(const team of [0,1])for(const distance of [2,7,17,35,63,112]){
  r.boxes=[];r.team=team;r.time+=1
  cam.position.set(0,1.6,distance);cam.lookAt(0,1,0);cam.updateMatrixWorld()
  draw(r,cam)
  const parts=visible()
  for(const key of ['uniform','cloth','unit']){
   const mat=parts.find(o=>o.material.name===key)?.material
   assert.ok(mat,key+' at '+distance)
   const {r:red,b:blue}=mat.color
   assert.ok(team===actor.team?blue>red*1.8:red>blue*1.8)
   assert.ok(mat.depthTest&&mat.depthWrite&&mat.fog&&!mat.transparent)
   assert.equal(models[key].color.getHex(),0xffffff)
  }
  if(distance>10){
   r.boxes=[{minX:-1,maxX:1,minZ:3,maxZ:4,y:0,top:4}]
   draw(r,cam)
   assert.equal(visible().length,0)
  }
 }
}
console.log('Port finishes, faction colours at all detail levels and occlusion passed.')
