import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {loadArt} from '../tools/framebench.cjs'
import {viewmodel} from '../dist/models.js?v=2.22.37'
import {paint} from '../dist/geo.js?v=2.22.37'
import {dress} from '../dist/collection.js?v=2.22.37'
globalThis.document={createElement:()=>createCanvas(1,1)}
const art=await loadArt(),m=dress(paint(art),art)

const vec=(attr,i)=>[attr.getX(i),attr.getY(i),attr.getZ(i)]
let pairs=0,samples=0
for(const level of [1,2])for(const id of [14,3]){
 const gun=viewmodel(id,m,false,level)
 const d=gun.userData
 gun.position.set(.21,-.13,-.24)
 gun.rotation.set(.42,-.48,.16)
 for(const [j,arm] of [d.right,d.left].entries()){
  const g=arm.children.find(o=>o.material.name==='cloth').geometry
  const {position:p,normal:n,uv}=g.attributes,rest=p.array.slice()
  const c=g.userData.chunks
  // Both folded rows are part of the continuous panel. Find its paired
  // edges without relying on a particular packing order or tessellation.
  assert.equal(c.length,8)
  assert.equal(c[5],p.count)
  const pts=new Map(),seam=[]
  for(let i=0;i<p.count;i++){
   const key=vec(p,i).join()
   if(pts.has(key)){
    const k=pts.get(key)
    assert.equal(Math.abs(uv.getX(i)-uv.getX(k)),1)
    assert.equal(uv.getY(i),uv.getY(k))
    assert.deepEqual(vec(n,i),vec(n,k))
    seam.push([i,k])
   }else pts.set(key,i)
  }
  assert(seam.length>=(level===1?17:37))
  pairs+=seam.length
  for(let f=0;f<64;f++){
   const t=2*Math.PI*f/64
   d.sleeves[j](Math.sin(2*t),Math.cos(t),gun,(1+Math.sin(t))*.5)
   for(const [i,k] of seam){
    assert.deepEqual(vec(p,i),vec(p,k))
    samples++
   }
  }
  assert(p.array.every(Number.isFinite))
  assert.notDeepEqual(p.array,rest)
  d.sleeves[j](0,0,gun,0)
  assert.deepEqual(p.array,rest)
 }
}
console.log(pairs,'seam pairs,',samples,'matched displacements with smooth normals and an exact neutral pose')
