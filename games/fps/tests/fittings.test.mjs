// Check visible triangles instead of socket metadata or overlapping
// bounding boxes. Query both ways so thin fittings crossing a broad flat
// surface are accepted without a vertex on the exact contact edge.
import assert from 'node:assert/strict'
import {loadArt} from '../tools/framebench.cjs'
import {galleryItems} from '../dist/loadout.js?v=2.22.43'
import {sockets,variantsFor,pickAttachment} from '../dist/attachments.js?v=2.22.43'
import {viewmodel} from '../dist/models.js?v=2.22.43'
import {fitModel,setLegs} from '../dist/mounts.js?v=2.22.43'
import {paint} from '../dist/geo.js?v=2.22.43'
import {dress} from '../dist/collection.js?v=2.22.43'
import {Triangle,Vector3,Box3,Matrix4,Ray,Raycaster} from '../dist/vendor/three.core.js'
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

// Each cross-slot pair is checked against the other visible meshes, not
// against a nominal mounting position. Use the same LODs as the field and
// the rack, and include the folded and deployed legs.
const gaps=[]
for(const level of [1,2]){
 let pairs=0,poses=0
 for(const id of galleryItems){
  const gun=viewmodel(id,m,true,level)
  const slots=sockets[id].map(({bit})=>variantsFor(id,bit).filter(part=>part.bit))
  for(let i=0;i<slots.length;i++)for(let j=0;j<i;j++){
   for(const u of slots[j])for(const v of slots[i]){
    const key=[id,level,u.key,v.key].join('/')
    const mask=pickAttachment(id,pickAttachment(id,0,u.bit,u.key),v.bit,v.key)
    fitModel(gun,m,mask)
    const d=gun.userData
    assert.equal(d.accessories.length,2,key)
    const pair=[u,v].map(part=>d.accessories.find(a=>a.name===part.key))
    assert(pair.every(Boolean),key)
    for(const open of u.key==='pod'||v.key==='pod'?[0,.5,1]:[0]){
     setLegs(d,open)
     gun.updateMatrixWorld(true)
     const parts=pair.map(item=>{
      const list=[]
      item.traverseVisible(o=>{if(o.isMesh)list.push(o)})
      return list
     })
     assert(parts.every(q=>q.length),key)
     assert(!parts[0].some(a=>parts[1].some(b=>cut(a,b)||cut(b,a))),key+'/'+open)
     // The cheek cover must actually sit on the stock wrap, not just
     // be high enough to pass the penetration test. Probe all four feet.
     if(v.key==='cheek'&&['loops','pouch'].includes(u.key)){
      for(const s of [-1,1])for(const z of [-.034,.034]){
       const at=pair[1].localToWorld(new Vector3(s*.024,-.030,z))
       const down=new Raycaster(at.clone().add(new Vector3(0,.01,0)),new Vector3(0,-1,0))
       const up=new Raycaster(at.clone().add(new Vector3(0,-.01,0)),new Vector3(0,1,0))
       const seat=down.intersectObjects(parts[0],false)[0],foot=up.intersectObjects(parts[1],false)[0]
       assert(seat&&foot,key+' missing seat')
       const gap=foot.point.y-seat.point.y
       assert(gap>=0&&gap<.001,key+' unsupported '+gap)
       gaps.push(gap)
      }
     }
     poses++
    }
    pairs++
   }
  }
 }
 assert.equal(pairs,1917)
 assert.equal(poses,2337)
 console.log('Level',level,pairs,'cross-slot pairs,',poses,'clear poses')
}
assert.equal(gaps.length,32)
console.log(gaps.length,'contacts with largest seam (mm)',Math.max(...gaps)*1000)
