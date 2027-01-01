import * as T from './vendor/three.core.js'
import {plinth} from './tanks.js?v=2.22.61'

const V=(x,y,z)=>new T.Vector3(x,y,z)
const up=V(0,1,0),Z=V(0,0,1)

// Collision stays authoritative. This frame is only the starting direction
// for finding the visible skin, including the inset between crate beams.
export function faceAt({box:b,at:a}){
 if(!b)return up.clone()
 if(b.incline){
  const cross=b.transverse
  const top=b.top-.5*Math.abs(b.incline)-b.incline*(cross?a.x-b.x:a.z-b.z)
  if(Math.abs(a.y-top)<.004)return V(cross?b.incline:0,1,cross?0:b.incline).normalize()
 }
 if(Math.abs(a.y-b.top)<.004&&!b.incline)return up.clone()
 if(Math.abs(a.y-b.y)<.004&&b.y>.004)return V(0,-1,0)
 if(b.type==='tank'&&Math.abs(a.y-b.y-plinth)<.004)return up.clone()
 if(b.type==='drum'||b.type==='tank'&&a.y>b.y+plinth){
  const n=V(a.x-b.x,0,a.z-b.z)
  if(n.lengthSq()>.00001)return n.normalize()
 }
 return Math.min(Math.abs(a.x-b.minX),Math.abs(a.x-b.maxX))<.006?
  V(Math.sign(a.x-b.x)||1,0,0):V(0,0,Math.sign(a.z-b.z)||1)
}

function visible(node){
 for(;node;node=node.parent)if(!node.visible)return false
 return true
}

// A hit can lie on several coplanar triangles or straddle a curved seam.
// Clip each receiving triangle in the stamp's local frame. All generated
// vertices stay on the original plane, apart from a sub-millimetre lift.
function cut(input,axis,sign,limit){
 const output=[]
 let a=input.at(-1),p=axis.dot(a)*sign-limit
 for(const b of input){
  const q=axis.dot(b)*sign-limit
  if((p>0)!==(q>0))output.push(a.clone().lerp(b,p/(p-q)))
  if(q<=0)output.push(b)
  a=b;p=q
 }
 return output
}
function project(triangles,center,n,size,angle,tile,owner,floor){
 const u=V().crossVectors(Math.abs(n.y)<.94?up:Z,n).normalize().applyAxisAngle(n,angle)
 const v=V().crossVectors(n,u)
 const reach=size*.5,span=Math.max(floor?.011:.006,reach*.218)
 const axes=[[u,reach],[v,reach],[n,span]]
 const points=[],uv=[],normals=[],indices=[]
 // Adjacent materials and other LODs may be only millimetres apart.
 for(const [a,b,c,normal,o] of triangles){
  if(!floor&&o!==owner||normal.dot(n)<.55)continue
  let ring=[a.clone().sub(center),b.clone().sub(center),c.clone().sub(center)]
  for(const [axis,limit] of axes){
   ring=cut(ring,axis,1,limit)
   if(ring.length<3)break
   ring=cut(ring,axis,-1,limit)
   if(ring.length<3)break
  }
  if(ring.length<3)continue
  const j=points.length/3
  for(const p of ring){
   uv.push((tile%8+.5+.975*p.dot(u)/size)/8,1-((tile>>3)+.5-.975*p.dot(v)/size)/4)
   p.add(center).addScaledVector(n,.00084)
   points.push(p.x,p.y,p.z)
   normals.push(normal.x,normal.y,normal.z)
  }
  const cross=V(),ab=V()
  for(let i=2;i<ring.length;i++){
   ab.subVectors(ring[i-1],ring[0])
   if(cross.subVectors(ring[i],ring[0]).cross(ab).lengthSq()>1e-16)indices.push(j,j+i-1,j+i)
  }
 }
 if(indices.length&&points.length<=3072)return {center,n,size,points,normals,uv,indices,tile}
}

// Keep the packed part ranges. A yard full of identical boxes has one
// mesh per material, so only expand the instance named by the hit.
function ranges(list,o,world){
 if(o.geometry?.index&&!o.material.transparent)list.push({o,world,scale:world.getMaxScaleOnAxis()})
}
export class Receivers{
 constructor(scene,map){
  this.fixed=[];this.props=new Map()
  this.load=map.cargo;this.freight=[]
  this.trucks=new Map(map.trucks.map(o=>[o.userData.hull.index,o]))
  scene.updateMatrixWorld(true)
  const visit=o=>{
   if(o===map.sectors.group||o===map.points.group||o.userData.hull||o.isLOD)return
   if(o===this.load){
    o.traverse(child=>{if(child.isMesh)ranges(this.freight,child,child.matrixWorld)})
    return
   }
   const list=o.userData.covers
   if(list){
    for(let i=0;i<list.length;i++){
     const id=list[i].index,parts=this.props.get(id)||[],m=new T.Matrix4()
     o.getMatrixAt(i,m)
     ranges(parts,o,m.premultiply(o.matrixWorld))
     this.props.set(id,parts)
    }
   }else if(o.isMesh&&!o.isInstancedMesh&&o.geometry.userData.chunks)ranges(this.fixed,o,o.matrixWorld)
   for(const c of o.children)visit(c)
  }
  visit(scene)
  this.ground=[]
  // The two paint levels are 7 and 9 mm above the pavement. Lay the
  // same continuous mark on the apron and on the clipped stripe faces.
  ranges(this.ground,map.ground,map.ground.matrixWorld)
  for(const o of map.guides.children)ranges(this.ground,o,o.matrixWorld)
 }
 stamp(e,size,angle,tile,eye){
  const {at,box:b}=e
  // A hit on mobile armor has no fixed contact patch in the scene.
  if(!b&&(e.surface!=='dirt'||Math.abs(at.y)>.005))return
  const target=V(at.x,at.y,at.z),n=faceAt(e)
  const car=this.trucks.get(b?.index),inst=this.props.get(b?.index)
  // The cabinet face sits 28 cm behind the controls. Pump manifolds
  // extend 40 cm forward of their mounting plate. Do not attach to a
  // neighbouring pipe in front of the collision envelope.
  const station=b?.type==='crate'&&b.area!==undefined
  // Follow the incoming sight line through the collision inset. Simply
  // moving along the face normal displaces oblique hits on the screen.
  const along=eye&&b?eye.clone().sub(target).normalize():n
  const axis=along.dot(n)>.19?along:n
  const depthScale=1/axis.dot(n)
  const cutOff=car?.58:station?.44:b?.type==='block'?.405:b?.type==='drum'?.257:.21
  const back=Math.min(cutOff*depthScale,.9)
  const front=Math.min((car?.28:b?.incline?.18:.125)*depthScale,.37)
  let sources=this.fixed
  if(car){
   sources=[]
   car.traverseVisible(o=>{if(o.isMesh)ranges(sources,o,o.matrixWorld)})
  }else if(!b)sources=this.ground
  else if(b.type==='freight'){
   this.load.updateMatrixWorld(true)
   sources=this.freight
  }else if(inst&&b.type!=='container')sources=inst
  const ray=new T.Ray(target.clone().addScaledVector(axis,front),axis.clone().negate())
  const a=V(),c=V(),d=V(),center=V(),normal=V(),s=V(),t=V()
  const triangles=[],pn=V()
  let best=front+back,owner
  const collect=({o,world,scale})=>{
   if(!visible(o))return
   const g=o.geometry,ch=g.userData.chunks,pos=g.attributes.position,idx=g.index.array
   for(let i=0;i<(ch?ch.length:8);i+=8){
    if(ch){
     s.fromArray(ch,i).applyMatrix4(world)
     if(s.distanceToSquared(target)>(ch[i+3]*scale+back+size)**2)continue
    }
    const first=ch?ch[i+6]:0,end=ch?first+ch[i+7]:idx.length
    const radius=back+size
    for(let j=first;j<end;j+=3){
     a.fromBufferAttribute(pos,idx[j]).applyMatrix4(world).sub(target)
     c.fromBufferAttribute(pos,idx[j+1]).applyMatrix4(world).sub(target)
     d.fromBufferAttribute(pos,idx[j+2]).applyMatrix4(world).sub(target)
     if(Math.max(a.x,c.x,d.x)<-radius||Math.min(a.x,c.x,d.x)>radius||
      Math.max(a.y,c.y,d.y)<-radius||Math.min(a.y,c.y,d.y)>radius||
      Math.max(a.z,c.z,d.z)<-radius||Math.min(a.z,c.z,d.z)>radius)continue
     T.Triangle.getNormal(a,c,d,normal)
     if(normal.dot(n)<.24)continue
     a.add(target);c.add(target);d.add(target)
     if(ray.intersectTriangle(a,c,d,true,t)){
      const depth=t.distanceTo(ray.origin)
      if(depth<best){best=depth;center.copy(t);pn.copy(normal);owner=o}
     }
     triangles.push([a.clone(),c.clone(),d.clone(),normal.clone(),o])
    }
   }
  }
  for(const row of sources)collect(row)
  if(inst&&inst!==sources)for(const row of inst)collect(row)
  if(!owner)return
  const mark=project(triangles,center,pn,size,angle,tile,owner,!b)
  if(mark){
   Object.assign(mark,{owner,b,armor:b?.armor===0})
   if(sources===this.freight)mark.attached=owner.matrixWorld.clone()
  }
  return mark
 }
}

// Upload the clipped fragments together, only when membership changes.
// The CPU rasterizer needs one culling sphere and index range per hit.
export function copyMarks(mesh,marks){
 const g=mesh.geometry
 let vertices=0
 for(const a of marks)if(a.shown)vertices+=a.points.length/3
 if(!vertices){mesh.visible=false;g.setDrawRange(0,0);g.userData.chunks=new Float32Array();return}
 if(!g.index||g.attributes.position.count<vertices){
  if(g.index)g.dispose()
  const capacity=Math.max(512,2**Math.ceil(Math.log2(vertices)))
  for(const [key,amount] of [['position',3],['normal',3],['uv',2]]){
   g.setAttribute(key,new T.BufferAttribute(new Float32Array(capacity*amount),amount).setUsage(T.DynamicDrawUsage))
  }
  g.setIndex(new T.BufferAttribute(new Uint16Array(3*capacity),1).setUsage(T.DynamicDrawUsage))
 }
 const {position,normal,uv}=g.attributes,index=g.index,groups=[]
 let j=0,k=0
 for(const a of marks)if(a.shown){
  const len=a.points.length/3
  groups.push(a.center.x,a.center.y,a.center.z,a.size,j,len,k,a.indices.length)
  position.array.set(a.points,j*3);normal.array.set(a.normals,j*3);uv.array.set(a.uv,j*2)
  for(const i of a.indices)index.array[k++]=i+j
  j+=len
 }
 for(const attr of [position,normal,uv,index]){
  attr.clearUpdateRanges()
  attr.addUpdateRange(0,attr===index?k:attr.itemSize*j)
  attr.needsUpdate=true
 }
 g.userData.chunks=new Float32Array(groups)
 g.setDrawRange(0,k);mesh.visible=true
}
export function updateMarks(group,t){
 let i=0,dirty=group.dirty
 for(const m of group.marks){
  if(m.b?.dead||m.armor!==(m.b?.armor===0)||t-m.t>=32){dirty=true;continue}
  // The hoist and the load separate. Transform the mark by the same
  // rigid motion as its face, retaining the depth bias during the roll.
  if(m.attached){
   m.owner.updateWorldMatrix(true,false)
   const pose=m.owner.matrixWorld
   if(!pose.equals(m.attached)){
    const motion=new T.Matrix4().multiplyMatrices(pose,m.attached.invert()),p=V()
    m.center.applyMatrix4(motion);m.n.transformDirection(motion)
    for(let j=0;j<m.points.length;j+=3){
     p.fromArray(m.points,j).applyMatrix4(motion).toArray(m.points,j)
     p.fromArray(m.normals,j).transformDirection(motion).toArray(m.normals,j)
    }
    m.attached.copy(pose);dirty=true
   }
  }
  const shown=visible(m.owner)
  if(m.shown!==shown){m.shown=shown;dirty=true}
  group.marks[i++]=m
 }
 group.marks.length=i
 if(dirty)copyMarks(group.stamps,group.marks)
 group.dirty=false
}
