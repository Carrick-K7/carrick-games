import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import * as T from '../dist/vendor/three.core.js'
import {loadArt} from '../tools/framebench.cjs'
import {chartAudit} from '../tools/chart-audit.mjs'
import {bladeViews} from '../tools/study-views.mjs'
import {viewmodel} from '../dist/models.js?v=2.22.40'
import {paint} from '../dist/geo.js?v=2.22.40'
import {dress} from '../dist/collection.js?v=2.22.40'
import {finish} from '../dist/finish.js?v=2.22.40'

globalThis.document={createElement:()=>createCanvas(1,1)}
const art=await loadArt(),m=dress(paint(art),art)
finish(m)
const v=(...args)=>new T.Vector3(...args)
const shared=[m.edge,m.blued].map(src=>[src.map,src.roughnessMap,src.onBeforeCompile])
const studies=bladeViews()
assert.equal(new Set(studies.map(s=>s.name)).size,66)
for(const id of [10,11]){
 const subject=viewmodel(id,m,true),meshes=[]
 subject.userData.sweep.rotation.set(0,0,0)
 subject.updateMatrixWorld(true)
 subject.traverse(o=>{if(o.isMesh)meshes.push(o)})
 assert(meshes.length<=6)
 const record=chartAudit(meshes.map(o=>({g:o.geometry})))
 assert.equal(record.collapsed,0)
 assert.equal(record.unmapped,0)
 assert.equal(record.overTwoAreaFraction,0)
 assert(record.worstMappedRatio<1.74)
 const ranges=new Set()
 for(const {geometry,material} of meshes){
  const {position,normal,finishBand}=geometry.attributes,I=geometry.index.array
  assert(position.count<=7800)
  for(let i=0;i<I.length;i+=3){
   const [a,b,c]=[I[i],I[i+1],I[i+2]]
   const A=v().fromBufferAttribute(position,a)
   const plane=v().fromBufferAttribute(position,b).sub(A).cross(v().fromBufferAttribute(position,c).sub(A))
   const sum=v()
   for(const j of [a,b,c]){
    const u=v().fromBufferAttribute(normal,j)
    assert(Math.abs(u.length()-1)<1e-5)
    sum.add(u)
   }
   assert(plane.dot(sum)>0)
  }
  if(material.name!=='edge'){
   assert(!finishBand)
   continue
  }
  assert(material.userData.phase)
  assert(finishBand.normalized&&finishBand.count===position.count)
  for(let i=0;i<position.count;i++){
   const [a,b,c]=v().fromBufferAttribute(finishBand,i).toArray()
   assert(a>=.1&&a<b&&b<c&&c<.5)
   ranges.add(Math.round(b*255))
  }
 }
 assert.equal(ranges.size,4)
 assert.equal(new Set(studies.filter(s=>s.gun===id&&s.action==='turn').map(s=>s.variant)).size,3)
 if(id===11){
  for(let j=0;j<96;j++)for(const r of [.016,.03]){
   const a=j*Math.PI/48
   const ray=new T.Raycaster(v(-.207+r*Math.cos(a),.006+r*Math.sin(a),.08),v(0,0,-1),0,.16)
   assert.equal(ray.intersectObject(subject,true).length>0,r===.03,'finger ring at '+j)
  }
 }
 console.log(id,record.triangles,'triangles, peak chart stretch',record.worstMappedRatio)
}
for(const [i,src] of [m.edge,m.blued].entries()){
 const after=[src.map,src.roughnessMap,src.onBeforeCompile]
 for(const j of after.keys())assert.equal(shared[i][j],after[j])
}
