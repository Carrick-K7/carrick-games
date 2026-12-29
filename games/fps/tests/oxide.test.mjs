import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createCanvas} from '@napi-rs/canvas'
import {decodeModels} from '../dist/collection.js?v=2.22.33'
import {viewmodel} from '../dist/models.js?v=2.22.33'
import {Raster} from '../dist/raster.js?v=2.22.33'
import * as T from '../dist/vendor/three.core.js'

const m={assets:{}}
for(const key of ['kit','portrait14','arms','addons']){
 const file=readFileSync(new URL('../dist/art/'+key+'.bin',import.meta.url))
 Object.assign(m.assets,await decodeModels(file.buffer.slice(file.byteOffset,file.byteOffset+file.length)))
}
for(const {material} of Object.values(m.assets).flat())m[material]??=new T.MeshStandardMaterial({name:material,vertexColors:true})
const shared=m.blued
shared.metalness=.59;shared.roughness=.348
const normal=shared.normalMap=new T.DataTexture(),rough=shared.roughnessMap=new T.DataTexture()
const raster=new Raster(createCanvas(1,1),null)
raster.setSize(560,254)
const camera=new T.PerspectiveCamera(19,560/254,.015,12)
camera.position.set(-.37,.20,.53)
camera.lookAt(0,0,0)
let finish
for(const level of [1,2])for(const studio of [true,false]){
 const gun=viewmodel(14,m,studio,level,129)
 let body
 gun.traverse(mesh=>{
  if(!mesh.isMesh)return
  if(mesh.parent===gun.userData.parts.body&&mesh.material.name==='blued')body=mesh
  else assert(!mesh.material.userData.satin)
 })
 const mat=body.material
 assert(mat.userData.satin)
 finish??=mat
 assert.equal(mat,finish)
 assert.notEqual(mat,shared)
 assert.equal(mat.normalMap,normal)
 assert.equal(mat.metalness,shared.metalness)
 assert.equal(mat.color.getHex(),shared.color.getHex())
 assert.equal(shared.roughnessMap,rough)
 assert.equal(shared.roughness,.348)
 const map=mat.roughnessMap
 assert(map.isDataTexture&&map.generateMipmaps)
 assert.equal(map.colorSpace,T.NoColorSpace)
 assert.equal(map.wrapT,T.RepeatWrapping)
 assert.equal(map.wrapS,T.RepeatWrapping)
 assert.equal(map.image.data.length,32*32*4)
 const levels=new Set(map.image.data.filter((v,i)=>i%4===1))
 assert(levels.size>=11&&Math.max(...levels)*mat.roughness/255<.55&&Math.min(...levels)*mat.roughness/255>.09)
 if(!studio)continue
 // Identical mesh, angle and lighting. A different finish must leave the
 // silhouette untouched, including the center of the projected sight.
 const scene=new T.Scene()
 gun.position.z=.107
 scene.add(gun)
 function render(material){
  body.material=material
  raster.clearDepth();raster.buf.fill(0);raster.render(scene,camera)
  return raster.buf.slice()
 }
 const original=render(shared),coated=render(mat)
 assert.deepEqual(render(mat),coated)
 let changed=0
 for(let i=0;i<original.length;i++){
  assert.equal(original[i]>>>24,coated[i]>>>24)
  if(original[i]!==coated[i])changed++
 }
 assert(changed>1000)
}
viewmodel(15,m,true,1,129).traverse(o=>{if(o.isMesh)assert(!o.material.userData.satin)})
console.log('M4A1 satin roughness isolated across both detail levels and first-person rigs. CPU coverage unchanged.')
