import assert from 'node:assert/strict'
import { Box3, BufferGeometry, DoubleSide, Matrix4, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { Kit, shapes, distantCanopies } from '../src/kit.ts'
import { landscape } from '../src/landscape.ts'
import { earth, ironArc, head, pin, socket, stoneLip } from '../src/treeGuard.ts'
import { tree, wood } from '../src/botany.ts'
import { thin } from '../src/civicObjects.ts'

const close=(x,y,eps=.000006)=>assert(Math.abs(x-y)<eps,[x,y])
const mat=new MeshBasicMaterial({side:DoubleSide})
const down=new Vector3(0,-1,0)
let rays=0,min=Infinity,inner=Infinity,openings=0
for(const id of [ironArc,distantCanopies.get(ironArc)]){
  // Work in physical millimetres. Probe the openings longitudinally and
  // sample both diameters of the shoulder without consulting the CAD solid.
  const g=shapes[id].clone().scale(1860,62,1860)
  const mesh=new Mesh(g,mat)
  const ray=new Raycaster()
  const probe=(x,y,z,d)=>{
    ray.set(new Vector3(x,y,z),d)
    rays++
    return ray.intersectObject(mesh,false)[0]
  }
  for(let i=0;i<48;i++){
    const a=i*Math.PI/24+.013,d=new Vector3(Math.cos(a),0,Math.sin(a))
    for(const [h,r,shaft] of [[22,12,9.5],[52,24,20.5]]){
      const distance=probe(661,h,0,d).distance
      assert(Math.abs(distance-r)<1.1,[distance,r])
      min=Math.min(min,distance-shaft)
    }
    const t=(i-23.5)*Math.PI/300
    const r=probe(0,32,0,new Vector3(Math.cos(t),0,Math.sin(t))).distance
    assert(Math.abs(r-441)<2.3,r)
    inner=Math.min(inner,r/2000)
  }
  assert(!probe(661,86,0,down))
  for(const sign of [-1,1]){
    const theta=sign*Math.PI/24,u=Math.cos(theta),v=Math.sin(theta)
    for(const [centre,width] of [[556,71],[781,98]]){
      for(const dx of [-44,-22,0,22,44]){
        for(const dz of [-14,0,14]){
          const t=centre+dx
          assert(!probe(t*u-dz*v,96,t*v+dz*u,down),'blocked slot')
        }
      }
      for(const d of [-1,1]){
        const hit=probe(centre*u,31,centre*v,new Vector3(-v*d,0,u*d))
        close(hit.distance,width*.5,.02)
      }
      openings++
    }
    for(const r of [464,657,900])close(probe(r*u,102,r*v,down).point.y,62,.002)
  }
}
assert(min>1.99,min)
const city=new Kit(null,false,true)
landscape(city,true)
function list(k,id){
  const a=[]
  for(const b of k.buckets.values())if(b.kind===id)
    for(let i=0;i<b.mat.length;i+=16)a.push(new Matrix4().fromArray(b.mat,i))
  return a
}
const bases=list(city,earth),parts=list(city,ironArc),pins=list(city,pin),caps=list(city,head)
const roots=list(city,wood).map(m=>[m,new Vector3(0,-.5,0).applyMatrix4(m)])
assert.equal(bases.length,10)
for(const a of [parts,pins,caps])assert.equal(a.length,120)
const position=m=>new Vector3().setFromMatrixPosition(m)
// Probe the assembled scene rather than the casting alone. An intact deck
// at .175 would still pass a slot test on the isolated iron mesh.
assert.equal(list(city,socket).length,10)
const promenade=bases.map(m=>({c:position(m),hits:[[],[]]}))
const limits=new Box3(),pose=new Matrix4()
// A single mesh can span the entire street grid. Restrict the large
// meshes to triangles whose world-space extent reaches this tree pit.
function localFaces(g,pose,c){
  const p=g.attributes.position,n=g.index?.count??p.count
  if(n<45000)return g
  const indices=[],v=new Vector3(),box=new Box3()
  for(let i=0;i<n;i+=3){
    box.makeEmpty()
    for(let j=i;j<i+3;j++)box.expandByPoint(v.fromBufferAttribute(p,g.index?.getX(j)??j).applyMatrix4(pose))
    if(box.min.y>.196||box.max.y<.14||box.min.x>c.x+.5||box.max.x<c.x-.5||
      box.min.z>c.z+.5||box.max.z<c.z-.5)continue
    for(let j=i;j<i+3;j++)indices.push(g.index?.getX(j)??j)
  }
  if(!indices.length)return
  return new BufferGeometry().setAttribute('position',p).setIndex(indices)
}
for(const b of city.buckets.values()){
  const shape=shapes[b.kind]
  if(!shape.boundingBox)shape.computeBoundingBox()
  for(let j=0;j<b.mat.length;j+=16){
    pose.fromArray(b.mat,j)
    limits.copy(shape.boundingBox).applyMatrix4(pose)
    if(limits.max.y<.14||limits.min.y>.196||limits.min.x>43.9||limits.max.x<42.8)continue
    for(const {c,hits} of promenade){
      if(c.z+.5<limits.min.z||c.z-.5>limits.max.z)continue
      const full=localFaces(shape,pose,c)
      for(const [lod,meshes] of hits.entries()){
        const id=(lod&&distantCanopies.get(b.kind))||b.kind
        const mesh=id===b.kind?full:localFaces(shapes[id],pose,c)
        if(!mesh)continue
        const obj=new Mesh(mesh,mat)
        obj.matrixWorld.copy(pose)
        obj.name=b.kind
        meshes.push(obj)
      }
    }
  }
}
let clearSlots=0,aprons=0
for(const {c,hits} of promenade)for(const meshes of hits){
  const probe=(r,a)=>{
    const point=new Vector3(c.x+r*Math.cos(a),.196,c.z+r*Math.sin(a))
    return new Raycaster(point,down,0,.061).intersectObjects(meshes,false)[0]
  }
  for(let i=0;i<24;i++){
    const angle=(i+.5)*Math.PI/12
    for(const r of [.278,.3905]){
      const hit=probe(r,angle)
      assert.equal(hit?.object.name,earth,'a paving slab or another mesh masks the soil')
      close(hit.point.y,.147)
      clearSlots++
    }
    for(const [r,kind,h] of [[.45,ironArc,.178],[.48,socket,.175]]){
      const hit=probe(r,angle)
      assert.equal(hit?.object.name,kind)
      close(hit.point.y,h)
      aprons++
    }
  }
}
assert.equal(clearSlots,960)
assert.equal(aprons,960)
let seated=0,minGap=Infinity
for(const base of bases){
  const c=position(base),p=new Vector3(0,.5,0).applyMatrix4(base)
  close(c.x,43.35)
  close(p.y,.147)
  const near=m=>position(m).distanceTo(c)<.51
  const around=parts.filter(near)
  assert.equal(around.length,12)
  const dirs=new Set()
  for(const m of around){
    close(position(m).y,p.y)
    close(new Vector3(0,1,0).applyMatrix4(m).y,.178)
    const bore=new Vector3(661/1860,48/62,0).applyMatrix4(m)
    const shaft=pins.filter(near).find(n=>new Vector3(0,.5,0).applyMatrix4(n).distanceTo(bore)<.000005)
    const cap=caps.filter(near).find(n=>new Vector3(0,-.5,0).applyMatrix4(n).distanceTo(bore)<.000005)
    assert(shaft&&cap)
    close(new Vector3(0,.5,0).applyMatrix4(cap).y,.1765)
    const phase=Math.atan2(bore.z-c.z,bore.x-c.x)*6/Math.PI
    close(phase,Math.round(phase),.0001)
    dirs.add(Math.round(phase+12)%12)
    seated++
  }
  assert.equal(dirs.size,12)
  const trees=roots.filter(([,pt])=>pt.distanceTo(p)<.02)
  assert.equal(trees.length,1)
  const [[treePose,root]]=trees
  close(root.y,.14)
  assert(root.y<p.y)
  for(const id of [wood,distantCanopies.get(wood)].filter(Boolean)){
    const g=shapes[id],pos=g.attributes.position
    for(let i=0;i<pos.count;i++){
      const v=new Vector3().fromBufferAttribute(pos,i).applyMatrix4(treePose)
      if(v.y<=.39)minGap=Math.min(minGap,inner-Math.hypot(v.x-c.x,v.z-c.z))
    }
  }
}
assert(minGap>.01,minGap)
// At the largest permitted street-tree diameter and 36 trunk inclinations,
// verify the four inner edges with actual sidewall and root vertices.
let square=Infinity
for(const side of [-1,1])for(let i=0;i<36;i++){
  const sample=new Kit(null,false,true)
  stoneLip(sample,4.72*side)
  tree(sample,0,4.71*side,3.88,()=>i/36,.34)
  const kerbs=list(sample,thin)
  assert.equal(kerbs.length,6)
  const t=list(sample,wood)[0]
  for(const pose of kerbs){
    const b=new Box3().setFromBufferAttribute(shapes[thin].attributes.position).applyMatrix4(pose)
    assert(b.min.y<.385&&b.max.y>.385)
    assert(b.min.x>=-.67&&b.max.x<=.67)
    assert(Math.max(Math.abs(b.min.z-4.72*side),Math.abs(b.max.z-4.72*side))<.505)
    const pos=shapes[wood].attributes.position
    for(let j=0;j<pos.count;j++){
      const v=new Vector3().fromBufferAttribute(pos,j).applyMatrix4(t)
      if(v.y<.75)square=Math.min(square,b.distanceToPoint(v))
    }
  }
}
assert(square>.14,square)
console.log('PASS slotted street castings, shoulder, stem embedment, tree-ring recess and stone beds',
 {openings,rays,min,inner,seated,minGap,square,clearSlots,aprons})
