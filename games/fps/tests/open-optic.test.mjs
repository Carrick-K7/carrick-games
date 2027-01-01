import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {boxUV,collect,unpack} from '../dist/collection.js?v=2.22.54'
import * as T from '../dist/vendor/three.core.js'
import {chartAudit} from '../tools/chart-audit.mjs'
import {reliefChart} from '../tools/mesh.mjs'

// Reproject all dominant planes, negative coordinates and equal-axis ties.
for(const [base,tip,axis] of [
 [[0,4,0],[0,0,8],0],[[0,0,8],[4,0,0],1],[[4,0,0],[0,4,0],2],
 [[1,1,0],[0,0,-8],1],[[1,1,0],[0,1,1],2],[[1,0,1],[0,-8,0],2]
]){
 const origin=[-2,2,6],face=[origin,...[base,tip].map(v=>v.map((x,i)=>x+origin[i]))],ids=[0,1,2]
 const uv=new Float32Array(6)
 const baked=reliefChart(8192,24).chart(face,[ids])
 boxUV(Float32Array.from(face.flat(),x=>x/8192),ids,24,uv)
 assert.deepEqual([...uv],ids.flatMap(i=>baked(0,i)))
 assert.deepEqual([...uv],face.flatMap(p=>[1,2].map(d=>p[(axis+d)%3]*24/8192)))
}
for(const d of [0,3,4.5,514,-1,NaN])assert.throws(()=>boxUV([],[],d,[]),/scale/)

function decode(name){
 const b=gunzipSync(readFileSync(new URL('../dist/art/'+name+'.bin',import.meta.url)))
 return unpack(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength))
}
const assets=decode('addons'),field=decode('field-gear')
const m={assets,blued:new T.MeshStandardMaterial({name:'blued'}),rubber:{normalMap:new T.DataTexture()}}
let cached
for(const level of [1,2]){
 const key='addon_vmx_'+level
 assert.deepEqual(assets[key].map(p=>p.part),['body','riser'])
 const audit=chartAudit(assets[key])
 assert.equal(audit.collapsed,0)
 assert.equal(audit.unmapped,0)
 assert.equal(audit.overTwoAreaFraction,0)
 assert(audit.worstMappedRatio<=Math.sqrt(3)+1e-6)
 assert(Math.sqrt(audit.uvArea/audit.area)>=24/Math.pow(3,.25))
 if(level===1)assert.deepEqual(audit,chartAudit(field[key]))
 for(const {g} of assets[key]){
  const chunks=g.userData.chunks,position=g.attributes.position,normal=g.attributes.normal
  for(let i=0;i<position.count;i++){
   const n=new T.Vector3().fromBufferAttribute(normal,i)
   assert(Math.abs(n.length()-1)<.045)
  }
  for(let i=0;i<chunks.length;i+=8){
   const center=new T.Vector3().fromArray(chunks,i)
   for(let j=chunks[i+4];j<chunks[i+4]+chunks[i+5];j++)
    assert(center.distanceTo(new T.Vector3().fromBufferAttribute(position,j))<=chunks[i+3]+.0003)
  }
 }
 const pane=collect(m,key,true)
 pane.traverse(o=>{
  if(!o.isMesh)return
  const mat=o.material
  cached??=mat
  assert.equal(cached,mat)
  assert.notEqual(mat,m.blued)
  assert.equal(mat.normalMap,m.rubber.normalMap)
  assert.equal(mat.map,null)
  assert(mat.userData.powder&&!mat.userData.surface)
  const tile=mat.roughnessMap
  assert(tile.generateMipmaps&&tile.wrapS===T.RepeatWrapping&&tile.wrapT===T.RepeatWrapping)
  assert.equal(tile.colorSpace,T.NoColorSpace)
  assert.equal(tile.image.width,64)
  const levels=new Set(tile.image.data.filter((_,i)=>i%4===1))
  assert(levels.size>=11)
  for(const v of levels)assert(v*mat.roughness/255>.4&&v*mat.roughness/255<.61)
 })
 console.log(key,audit.vertices,'vertices',audit.triangles,'faces, worst stretch',audit.worstMappedRatio.toFixed(3))
}
assert.equal(m.blued.roughnessMap,null)
assert(!m.blued.userData.powder)
for(const id of ['micro','reflex','holo','prism']){
 const other=collect(m,'addon_'+id+'_2',true)
 other.traverse(o=>{if(o.isMesh&&o.material?.name==='blued')assert.equal(o.material,m.blued)})
}
