// Check visible triangles instead of socket metadata or overlapping
// bounding boxes. Query both ways so thin fittings crossing a broad flat
// surface are accepted without a vertex on the exact contact edge.
import assert from 'node:assert/strict'
import {loadArt} from '../tools/framebench.cjs'
import {galleryItems} from '../dist/loadout.js?v=2.22.10'
import {sockets,variantsFor,pickAttachment} from '../dist/attachments.js?v=2.22.10'
import {viewmodel} from '../dist/models.js?v=2.22.10'
import {fitModel,setLegs} from '../dist/mounts.js?v=2.22.10'
import {paint} from '../dist/geo.js?v=2.22.10'
import {dress} from '../dist/collection.js?v=2.22.10'
import {Triangle,Vector3,Box3,Matrix4,Ray} from '../dist/vendor/three.core.js'
import {createCanvas} from '@napi-rs/canvas'
globalThis.document={createElement:()=>createCanvas(1,1)}
const art=await loadArt(),m=dress(paint(art),art)
const tmp=new Vector3(),hit=new Vector3(),line=new Ray()
const index=new WeakMap()
function tree(g){
 if(index.has(g))return index.get(g)
 const pos=g.attributes.position,I=g.index.array,list=[]
 for(let i=0;i<I.length;i+=3){
  const face=new Triangle().setFromAttributeAndIndices(pos,I[i],I[i+1],I[i+2])
  if(face.getArea()>1e-10)list.push({face,center:face.getMidpoint(new Vector3())})
 }
 function divide(q){
  const box=new Box3()
  for(const {face:f} of q)box.expandByPoint(f.a).expandByPoint(f.b).expandByPoint(f.c)
  if(q.length<10)return {box,faces:q.map(o=>o.face)}
  const {x,y,z}=box.getSize(tmp),k=x>y&&x>z?'x':y>z?'y':'z'
  q.sort((a,b)=>a.center[k]-b.center[k])
  const mid=q.length>>1
  return {box,a:divide(q.slice(0,mid)),b:divide(q.slice(mid))}
 }
 const value=divide(list)
 index.set(g,value)
 return value
}
const a=new Vector3(),b=new Vector3(),c=new Vector3()
function crossing(node,size){
 if(!line.intersectsBox(node.box))return false
 if(node.faces)return node.faces.some(f=>line.intersectTriangle(f.a,f.b,f.c,false,hit)&&hit.distanceToSquared(line.origin)<=size)
 return crossing(node.a,size)||crossing(node.b,size)
}
function segment(a,b,root){
 line.origin.copy(a)
 line.direction.subVectors(b,a)
 const size=line.direction.lengthSq()
 line.direction.normalize()
 return crossing(root,size)
}
function cut(src,dst){
 if(!new Box3().setFromObject(src).intersectsBox(new Box3().setFromObject(dst)))return false
 const matrix=new Matrix4().copy(dst.matrixWorld).invert().multiply(src.matrixWorld)
 const root=tree(dst.geometry)
 const P=src.geometry.attributes.position,I=src.geometry.index.array
 for(let k=0;k<I.length;k+=3){
  a.fromBufferAttribute(P,I[k]).applyMatrix4(matrix)
  b.fromBufferAttribute(P,I[k+1]).applyMatrix4(matrix)
  c.fromBufferAttribute(P,I[k+2]).applyMatrix4(matrix)
  if(segment(a,b,root)||segment(b,c,root)||segment(c,a,root))return true
 }
 return false
}
let count=0
const covered=new Set()
for(const id of galleryItems)for(const level of [1,2]){
 const gun=viewmodel(id,m,true,level)
 for(const {bit} of sockets[id])for(const {key,bit:active} of variantsFor(id,bit)){
  if(!active)continue
  const mask=pickAttachment(id,0,bit,key)
  fitModel(gun,m,mask)
  const d=gun.userData,part=d.accessories[0]
  assert.equal(part.name,key)
  covered.add(id===0&&key==='extended'?'curve':key)
  for(const open of key==='pod'?[0,.5,1]:[0]){
   setLegs(d,open)
   gun.updateMatrixWorld(true)
   const sub=[],body=[]
   // A leg brushing the barrel cannot stand in for a mounted support.
   const fixed=key==='pod'&&d.stand?d.parts.support:part
   fixed.traverseVisible(o=>{if(o.isMesh)sub.push(o)})
   part.visible=false
   gun.traverseVisible(o=>{if(o.isMesh)body.push(o)})
   part.visible=true
   assert(sub.some(u=>body.some(v=>cut(u,v)||cut(v,u))),[id,level,key,open].join(' '))
   if(key==='prism'){
    assert(Math.abs(part.position.y+.048-d.cy)<1e-6)
    const glass=sub.filter(o=>o.material.name==='coating')
    const ray=new Ray(new Vector3(0,d.cy,.4),new Vector3(0,0,-1))
    assert(glass.length)
    for(const pane of glass)assert(ray.intersectsBox(new Box3().setFromObject(pane)))
   }
  }
  fitModel(gun,m,0)
  assert.equal(part.parent,null)
  count++
 }
}
assert.equal(covered.size,34)
assert.equal(count,562)
console.log(count,'socket pairs, all 33 variants and the curved magazine touch the weapon at both levels.')
