import assert from 'node:assert/strict'
import * as T from '../dist/vendor/three.core.js'
import {Pack} from '../dist/geo.js?v=2.22.48'
import {roofs,roofAt} from '../dist/roofs.js?v=2.22.48'
import {roofArt} from '../dist/roof-art.js?v=2.22.48'
import {roomAt} from '../dist/layout.js?v=2.22.48'
import {scatterApron,wearFlecks,detailAreas} from '../dist/port.js?v=2.22.48'
import {accessViews} from '../tools/study-views.mjs'

const g=new Pack()
roofArt(g,{},()=>{})
const assets=Object.fromEntries([...g.bins.keys()].map(key=>[key,new T.MeshBasicMaterial()]))
const model=g.build(assets,true)
assert.equal(model.children.length,8)
const v=new T.Vector3(),c=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3()
let total=0
for(const {geometry:m} of model.children){
 const p=m.attributes.position,i=m.index
 const rows=m.userData.chunks
 for(let k=0;k<rows.length;k+=8){
  c.fromArray(rows,k)
  for(let j=rows[k+4];j<rows[k+4]+rows[k+5];j++)
   assert(v.fromBufferAttribute(p,j).distanceTo(c)<rows[k+3]+.0001,'outside packed radius')
 }
 for(let j=0;j<i.count;j+=3){
  v.fromBufferAttribute(p,i.array[j])
  a.fromBufferAttribute(p,i.array[j+1]).sub(v)
  b.fromBufferAttribute(p,i.array[j+2]).sub(v)
  assert(a.cross(b).lengthSq()>1e-16,'zero area in roof art')
 }
 total+=i.count/3
}
// Two close-up batches in total. The rail and the walkable parts
// remain in the static pack. Check the zoom and the hysteresis band.
const areas=detailAreas(),scene=new T.Group(),core=new Pack()
roofArt(core,assets,()=>{},areas)
areas.build(scene,assets)
assert.equal(scene.children.length,2)
assert(scene.children.every(o=>o.children.length===1&&o.children[0].material===assets.flat))
const saved=scene.children.reduce((n,o)=>n+o.children[0].geometry.index.count/3,0)
const fixed=[...core.bins.values()].reduce((n,v)=>n+v.indices/3,0)
assert.equal(fixed+saved,total)
assert(saved>30000&&fixed<34000)
const cam=new T.PerspectiveCamera(66,16/9,.02,450)
const seen=(z,left,right,fov=66)=>{
 cam.position.set(roofs[0].x,7,z);cam.fov=fov;cam.updateProjectionMatrix()
 const changed=scene.children.some((obj,i)=>obj.visible!==[left,right][i])
 assert.equal(areas.update(cam,1440),changed)
 assert.deepEqual(scene.children.map(o=>o.visible),[left,right])
 assert(!areas.update(cam,1440))
}
seen(18,true,false)
seen(82,true,false)
seen(105,false,false)
seen(82,false,false)
seen(68,true,false)
seen(157,false,false)
seen(157,true,true,16)
seen(157,false,false)

const ray=new T.Raycaster()
let checks=0
function distance(x,y,z,dy,dz){
 ray.set(new T.Vector3(x,y,z),new T.Vector3(0,dy,dz))
 ray.far=1.5
 const hit=ray.intersectObject(model)[0]
 assert(hit,'missing surface at '+[x,y,z])
 checks++
 return hit.distance
}
for(const {ladder:l,plant,h} of roofs){
 for(let i=1;i<=20;i++)for(const dx of [-.28,-.154,0,.154,.28]){
  const d=distance(l.x+dx,.3*i,l.z+.84*l.s,0,-l.s)
  assert(Math.abs(d-.496)<.002,'grip drift '+[i,dx,d])
 }
 for(const dx of [-.45,.45]){
  for(let i=0;i<=12;i++){
   const d=distance(l.x+dx,h+1.45,l.z+l.s*(-.49+i*.81/12),-1,0)
   assert(d>=.373&&d<.47,'open handhold '+d)
  }
 }
 for(const u of plant){
  for(let i=0;i<8;i++)for(const r of [.235,.378,.519,.66,.794,.861]){
   const angle=Math.PI*(i+.5)/4
   const d=distance(u.x+r*Math.cos(angle),h+u.h+.4,u.z+r*Math.sin(angle),-1,0)
   assert(d>=.4&&d<.43,'broken guard ring '+d)
  }
 }
}
// Noise from unrelated allocations must not move the aggregate or scuffs.
function sample(){
 const part=new Pack(),marks=[]
 scatterApron(part)
 wearFlecks({fillRect(...args){marks.push([this.fillStyle,...args])}},226,434)
 return {parts:part.bins.get('flat').parts.map(p=>[p.r,p.gc,p.b,...p.matrix.elements]),marks}
}
const first=sample()
for(let i=0;i<17;i++)new T.MeshStandardMaterial()
assert.deepEqual(first,sample())
assert.equal(first.marks.length,9000)
assert(first.parts.length>600&&first.parts.length<=714)
for(const [r,g,b,...m] of first.parts){
 assert.equal(roomAt(m[12],m[14]),-1)
 assert(!roofAt(m[12],m[14]))
 assert(m[13]-.5*m[5]<0&&m[13]+.5*m[5]<.036)
 assert.equal(m[1]+m[9],0)
}
const shots=accessViews()
assert.equal(new Set(shots.map(f=>f.name)).size,52)
assert(shots.every(f=>f.pose.every(Number.isFinite)))
console.log(total,'roof triangles,',saved,'culled at distance,',checks,'contact and clearance probes,',first.parts.length,'aggregate pieces and',first.marks.length,'wear marks')
