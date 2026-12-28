import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {loadArt} from '../tools/framebench.cjs'
import {cleanSurface} from '../tools/mesh.mjs'
import {galleryItems} from '../dist/loadout.js?v=2.22.11'
import {viewmodel} from '../dist/models.js?v=2.22.11'
import {paint} from '../dist/geo.js?v=2.22.11'
import {dress} from '../dist/collection.js?v=2.22.11'
import {fullMask} from '../dist/attachments.js?v=2.22.11'
import * as T from '../dist/vendor/three.core.js'

globalThis.document={createElement:()=>createCanvas(1,1)}
const art=await loadArt(),m=dress(paint(art),art)
assert(m.airframe.map?.isTexture)
assert.equal(m.airframe.map,m.airGlass.map)
assert.notEqual(m.airframe.roughness,m.airGlass.roughness)
const polymer=m.shellac.map
assert(polymer.isCanvasTexture&&polymer.colorSpace===T.SRGBColorSpace)
assert.equal(polymer.image.width,512)
assert.equal(polymer.image.height,512)
assert.equal(polymer.wrapS,T.RepeatWrapping)
assert.equal(polymer.wrapT,T.RepeatWrapping)
assert.notEqual(polymer,m.blued.map)
assert(m.shellac.metalness<.03&&m.shellac.roughness>m.blued.roughness)
const saved=[m.blued,m.walnut,m.shellac].map(o=>[o.roughness,o.roughnessMap])
const roles=new Map(),face=new T.Triangle()
for(const id of galleryItems)for(const level of [1,2]){
 const prop=viewmodel(id,m,false,level,fullMask(id)),d=prop.userData
 const used=new Set(),throwable=new Set(),shell=new Set()
 assert.equal(d.ball.visible,false)
 d.ball.traverse(o=>{
  if(!o.isMesh)return
  throwable.add(o)
  const mat=o.material
  if(mat.name==='shellac'){
   assert.equal(mat.userData.surface,'mould')
   assert.equal(mat.map,polymer)
  }
  if(mat.name==='edge')assert.equal(mat.userData.surface,'satin')
  if(mat.userData.surface)shell.add(mat.userData.surface)
 })
 assert.deepEqual(shell,new Set(['mould','satin']))
 d.ball.userData.parts.ring.traverse(o=>{
  if(o.isMesh)assert.equal(o.material.userData.surface,'satin')
 })
 prop.traverse(o=>{
  if(!o.isMesh||throwable.has(o))return
  const mat=o.material,role=mat.userData.surface
  if(mat.userData.atlas)assert(!role)
  if(!role)return
  used.add(role)
  const base=m[mat.name]
  assert.notEqual(base,mat)
  assert.equal(mat.map,base.map)
  assert.equal(mat.bumpMap,base.bumpMap)
  assert.equal(mat.metalness,base.metalness)
  const map=mat.roughnessMap
  assert(map.isDataTexture&&map.generateMipmaps&&map.colorSpace===T.NoColorSpace)
  assert.equal(map.image.data.length,4096)
  assert.equal(map.wrapS,T.RepeatWrapping)
  assert.equal(map.wrapT,T.RepeatWrapping)
  assert(map.image.data.filter((v,i)=>i%4===1).every(v=>v*mat.roughness/255>.09&&v*mat.roughness/255<.72))
  if(roles.has(role))assert.equal(roles.get(role),mat)
  roles.set(role,mat)
 })
 for(const part of [d.left,d.right,...d.accessories])part.traverse(o=>{if(o.isMesh)assert(!o.material.userData.surface)})
 if([0,5].includes(id))assert.equal(used.size,0)
 else assert(used.has(id===14?'oxide':id===9?'satin':'blue'))
 if([1,3,6,7].includes(id))assert(used.has('grain'))
 if([2,13,15,17,18,19,20].includes(id))assert(used.has('mould'))
 for(const {part,g} of m.assets['gear'+id+'_'+level]){
  const ix=g.index.array,pos=g.attributes.position
  for(let k=0;k<ix.length;k+=3){
   face.setFromAttributeAndIndices(pos,ix[k],ix[k+1],ix[k+2])
   assert(face.getArea()>0,[id,level,part,k].join(' '))
  }
 }
}
assert.deepEqual(saved,[m.blued,m.walnut,m.shellac].map(o=>[o.roughness,o.roughnessMap]))
assert.equal(roles.size,5)
const tiles=[...roles.values()].map(mat=>Buffer.from(mat.roughnessMap.image.data).toString('base64'))
assert.equal(new Set(tiles).size,5)

for(const id of [10,11]){
 const blade=viewmodel(id,m,true)
 const roles=new Set()
 blade.traverse(o=>{
  if(!o.isMesh)return
  const mat=o.material
  assert.equal(mat.userData.surface,mat.name==='edge'?'bevel':'handle')
  assert(mat.roughnessMap.isDataTexture)
  roles.add(mat.userData.surface)
 })
 assert.deepEqual(roles,new Set(['bevel','handle']))
}

// A collapsed face, an exact duplicate, a UV seam and a second chunk
// touching the first. Keep authored winding and culling ranges.
const xyz=[[0,0],[1,0],[2,0],[0,1],[1,0],[1,0],[0,0],[1,0],[0,1]]
const buf=Buffer.alloc(xyz.length*16)
xyz.forEach(([x,y],i)=>{buf.writeInt16LE(x,i*16);buf.writeInt16LE(y,i*16+2)})
buf.writeInt16LE(799,5*16+12)
const [p,i,c]=cleanSurface(buf,[0,1,2,0,1,3,3,4,5,0,5,3,6,7,8],new Float32Array([0,0,0,1,0,6,0,12,0,0,0,2,6,3,12,3]))
assert.equal(p.length,7*16)
assert.equal(p.readInt16LE(3*16+12),799)
assert.deepEqual([...i],[0,1,2,0,3,2,4,5,6])
assert.deepEqual([...c],[0,0,0,1,0,4,0,6,0,0,0,2,4,3,6,3])
console.log('Five finishes, blade, handle, grenade, atlas and accessory isolation, UV seams and all firearm triangle areas passed.')
