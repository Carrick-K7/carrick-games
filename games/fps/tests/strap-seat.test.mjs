// Compare the upper strap ring to the back surface in chest space.
// The rigid body has no outside pocket, so its anchor sits farther in.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {unpack,infantry} from '../dist/collection.js?v=2.22.63'
import {characterPose} from '../dist/motion.js?v=2.22.63'
import * as T from '../dist/vendor/three.core.js'

function models(name){
 const raw=gunzipSync(readFileSync(new URL('../dist/art/'+name+'.bin',import.meta.url)))
 return unpack(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length))
}
const assets=models('field-units')
assets.recon2=assets.recon1
const full=models('recon')
const source=assets.recon1.filter(p=>p.part.startsWith('strap'))
assert.equal(source.length,2)
const m={assets}
for(const k of ['unit',...Object.values(assets).flat().map(p=>p.material)])m[k]=new T.MeshStandardMaterial({name:k})
const vertex=(g,i)=>new T.Vector3().fromBufferAttribute(g.attributes.position,i)
const shell=[]
for(const p of assets.recon0.filter(m=>m.part==='chest')){
 const g=p.g
 for(let i=0;i<g.index.count;i+=3){
  const v=[0,1,2].map(k=>vertex(g,g.index.getX(i+k)))
  if(v.some(q=>q.z>.13))shell.push(v)
 }
}
const ray=new T.Ray(new T.Vector3(),new T.Vector3(0,0,-1)),hit=new T.Vector3()
function depth(p){
 ray.origin.set(p.x,p.y,.5)
 let front=-Infinity
 for(const [a,b,c] of shell){
  if(ray.intersectTriangle(a,b,c,false,hit))front=Math.max(front,hit.z)
 }
 return front-p.z
}
const scene=new T.Scene()
assert.deepEqual(source.map(p=>p.part).sort(),['strap-1','strap1'])
infantry(scene,m,false,{})
let frames=0,checks=0
for(const {part,g} of source){
 const sign=part==='strap1'?1:-1
 const straps=scene.children.filter(o=>o.isInstancedMesh&&o.material.name==='weave'&&o.geometry.index.count===g.index.count&&sign*o.geometry.attributes.position.getX(0)>0)
 assert.equal(straps.length,2)
 assert.equal(straps[0].geometry,straps[1].geometry)
 const far=straps[0].geometry
 assert.notEqual(far,g)
 const original=full.recon1.find(p=>p.part===part).g
 for(const key of ['position','normal','uv','color']){
  assert.deepEqual(g.attributes[key].array,original.attributes[key].array)
 }
 assert.deepEqual(g.index.array,far.index.array)
 for(const key of ['color','uv'])assert.deepEqual(g.attributes[key].array,far.attributes[key].array)
 const [x,y,z,r,start,n,base,count]=far.userData.chunks
 const bound=new T.Sphere(new T.Vector3(x,y,z),r)
 assert.deepEqual([start,n,base,count],[0,g.attributes.position.count,0,g.index.count])
 const high=Array.from({length:g.attributes.position.count},(_,i)=>vertex(g,i))
 const low=high.map((_,i)=>vertex(far,i))
 const upper=Math.max(...high.map(v=>v.y)),lower=Math.min(...high.map(v=>v.y))
 const roots=low.filter((_,i)=>high[i].y>upper-.001)
 assert.equal(roots.length,16)
 // The free end remains in exactly the same place, independent of pose.
 for(const [i,v] of high.entries()){
  if(v.y<=(lower+upper)*.5)assert(v.distanceTo(low[i])<1e-6)
  assert(bound.distanceToPoint(low[i])<1e-6)
  assert(Math.abs(new T.Vector3().fromBufferAttribute(far.attributes.normal,i).length()-1)<1e-5)
  assert(far.boundingSphere.distanceToPoint(low[i])<1e-6)
 }
 const a={i:1,x:0,y:0,z:-10,phase:0,swing:[0,0],turn:0,duck:0}
 let min=Infinity,max=-Infinity,miss=0
 for(let i=0;i<=24;i++)for(const turn of [-1.3,0,1.3])for(const swing of [.032,.16,.34,.58,.74]){
  a.phase=i/24
  a.swing.fill(swing)
  a.turn=turn
  a.duck=i%2
  const j=characterPose(a,4+i/60,1.12,.02,0,1)
  const transform=j.chest.clone().invert().multiply(j[part])
  for(const p of roots){
   const gap=depth(p.clone().applyMatrix4(transform))
   min=Math.min(min,gap)
   max=Math.max(max,gap)
   if(gap<0)miss++
   checks++
  }
  frames++
 }
 assert.equal(miss,0)
 assert(min>.001&&max<.045,`${part} anchor depth range ${min} to ${max}`)
}
assert.equal(frames,750)
assert.equal(checks,12000)
console.log({frames,checks})
