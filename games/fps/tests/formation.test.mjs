import assert from 'node:assert/strict'
import * as T from '../dist/vendor/three.core.js'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {unpack} from '../dist/collection.js?v=2.22.52'
import {squadArms} from '../dist/squad.js?v=2.22.52'
import {carryFor} from '../dist/carry.js?v=2.22.52'
import {galleryItems} from '../dist/loadout.js?v=2.22.52'

const m={assets:{}}
for(const archive of ['kit','addons']){
 const raw=gunzipSync(readFileSync(new URL('../dist/art/'+archive+'.bin',import.meta.url)))
 Object.assign(m.assets,unpack(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength)))
}
for(const {material} of Object.values(m.assets).flat()){
 m[material]??=new T.MeshStandardMaterial({name:material})
}
const scene=new T.Scene(),arms=squadArms(scene,m,false)
const actor={ammo:1,flash:0},joints={arms:new T.Matrix4().makeRotationY(.19)}
const vector=new T.Vector3(),matrix=new T.Matrix4()
function points(group){
 const coords=[]
 group.updateMatrixWorld(true)
 group.traverseVisible(mesh=>{
  if(!mesh.isMesh)return
  const p=mesh.geometry.attributes.position
  for(let i=0;i<p.count;i++)coords.push(vector.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld).clone())
 })
 return coords
}
let worst=0,checks=0,total=0
for(const id of galleryItems){
 const hold=carryFor(id)
 const draw=lod=>{
  arms.begin()
  arms.attach(actor,{hold,lod,feed:0},joints)
  arms.end()
  const shown=scene.children.filter(o=>o.visible&&/^(gear|Formation )/.test(o.name))
  assert.equal(shown.length,1)
  return shown[0]
 }
 const close=draw(3),reference=points(close)
 const group=draw(1)
 assert.equal(group.count,1)
 group.getMatrixAt(0,matrix)
 assert(group.matrixWorld.equals(new T.Matrix4()))
 for(let n=0;n<16;n++)assert(Math.abs(matrix.elements[n]-close.matrix.elements[n])<1e-6)
 const g=group.geometry,{position,normal,color}=g.attributes
 assert.equal(position.count,normal.count)
 assert.equal(position.count,color.count)
 const remote=[]
 for(let i=0;i<position.count;i++){
  assert(Math.abs(vector.fromBufferAttribute(normal,i).length()-1)<1e-5)
  assert(vector.fromBufferAttribute(color,i).toArray().every(x=>x>=0&&x<=1))
  remote.push(vector.fromBufferAttribute(position,i).applyMatrix4(matrix).clone())
 }
 for(let i=0;i<g.index.count;i+=3){
  const [a,b,c]=[0,1,2].map(j=>remote[g.index.getX(i+j)])
  const tri=new T.Triangle(a,b,c)
  assert(tri.getArea()>1e-8)
  const n=vector.fromBufferAttribute(normal,g.index.getX(i)).transformDirection(matrix)
  assert(n.dot(tri.getNormal(new T.Vector3()))>.99999)
  total++
 }
 // Support along a full ring and both elevation bands, in identical bind space.
 for(const pitch of [-.92,0,.92])for(let j=0;j<24;j++){
  const a=j*Math.PI/12
  const dir=vector.set(Math.cos(a)*Math.cos(pitch),Math.sin(pitch),Math.sin(a)*Math.cos(pitch))
  const support=list=>list.reduce((s,v)=>Math.max(s,v.dot(dir)),-Infinity)
  const delta=Math.abs(support(reference)-support(remote))
  worst=Math.max(worst,delta)
  checks++
 }
 assert.equal(draw(2),group)
}
assert.equal(checks,17*72)
// Under a pixel in bind space at the closest reference boundary.
assert(worst<.009)
console.log({checks,worst,total})
