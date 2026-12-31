import assert from 'node:assert/strict'
import * as T from 'three'
import { Kit, shapes, distantCanopies } from '../src/kit.ts'
import { west, east } from '../src/map.ts'
import { concrete, outline, capStone, mooring, ring, cleat } from '../src/breakwater.ts'
import rough from '../src/mooring.json' with { type:'json' }
import reduced from '../src/mooringFar.json' with { type:'json' }

const close=(x,y,t=.00002)=>assert(Math.abs(x-y)<t,[x,y])
const surface=new T.MeshBasicMaterial({side:T.DoubleSide})
const p=new T.Vector3(),v=new T.Vector3(),caster=new T.Raycaster()
let rays=0,welds=0,corners=0,minBolt=Infinity,clips=0
function probe(mesh,x,y,z,u,v,w){
  rays++
  caster.set(new T.Vector3(x,y,z),new T.Vector3(u,v,w).normalize())
  return caster.intersectObject(mesh,false)[0]
}
function solid(g){
  const a=g.attributes.position,e=new Map()
  const vertex=i=>p.fromBufferAttribute(a,g.index.getX(i)).toArray().join(',')
  let volume=0
  for(let i=0;i<g.index.count;i+=3){
    const [a,b,c]=[0,1,2].map(k=>p.fromBufferAttribute(g.attributes.position,g.index.getX(i+k)).clone())
    volume+=a.dot(v.crossVectors(b,c))
    for(let j=0;j<3;j++){
      const f=vertex(i+j),t=vertex(i+(j+1)%3)
      assert.notEqual(f,t)
      const key=[f,t].sort().join('/')
      if(e.has(key))assert.equal(e.get(key),t+'>'+f)
      e.set(key,e.has(key)?null:f+'>'+t)
    }
  }
  assert(volume>0,volume)
  assert([...e.values()].every(x=>x===null))
  welds+=e.size
}

let caps=0,joins=0
const seen=[]
for(const coast of [west,east]){
  const kit=new Kit(null,false,true)
  concrete(kit,coast)
  const kind=[...kit.buckets.values()][0].kind
  seen.push(kind)
  const mesh=new T.Mesh(shapes[kind],surface)
  solid(mesh.geometry)
  const path=outline(coast)
  const uv=mesh.geometry.attributes.uv
  for(const [i,a] of path.entries()){
    const b=path[(i+1)%path.length],ux=(b.x-a.x)/a.length,uz=(b.z-a.z)/a.length
    corners++
    const n=Math.ceil(a.length/1.8)
    for(let j=0;j<n;j++){
      const block=capStone(path,i,j,n)
      solid(block)
      caps++
      // The two top corners lie on lines parallel to the wall. The
      // end clearance is measured along the local direction of travel.
      const pos=block.attributes.position
      for(const side of [0,1])for(const edge of [0,1]){
        const index=5*4+[0,1,3,2][side+2*edge]
        const t=(j+edge)/n,d=-.61+(side?.093:-.093)
        const corner=t===0?a:t===1?b:null
        const u=(b.x-a.x)/a.length,v=(b.z-a.z)/a.length
        close(pos.getX(index),a.x+t*(b.x-a.x)+(corner?.dx??-v)*d+u*(edge?-.003:.003))
        close(pos.getZ(index),a.z+t*(b.z-a.z)+(corner?.dz??u)*d+v*(edge?-.003:.003))
        close(pos.getY(index),.12)
        joins++
      }
    }
    close(uv.getX(i*4),a.distance,.0001)
    close(uv.getX(i*4+2),a.distance+a.length,.0001)
    close(-uz*a.dx+ux*a.dz,1)
    close(-uz*b.dx+ux*b.dz,1)
    for(const d of [-.833,-.417,.05,.425,.827])for(const t of [.0002,.5,.9998]){
      const x=(a.x+a.dx*d)*(1-t)+(b.x+b.dx*d)*t
      const z=(a.z+a.dz*d)*(1-t)+(b.z+b.dz*d)*t
      close(probe(mesh,x,.4,z,0,-1,0).point.y,.015)
    }
    for(const y of [-1.3,-.89,-.444,-.148])
      close(probe(mesh,(a.x+b.x)/2+uz*2,y,(a.z+b.z)/2-ux*2,-uz,0,ux).distance,1.15,.00005)
  }
  const again=new Kit(null,false,true)
  concrete(again,coast)
  assert.deepEqual([...again.buckets.keys()],[...kit.buckets.keys()])
}
assert.notEqual(...seen)

// Work from actual assembly transforms in millimetres. Clip each torus
// triangle by the four sides of the saddle before testing the bore.
function clip(points,axis,sign,bound){
  const r=[]
  for(let i=0;i<points.length;i++){
    const a=points[i],b=points[(i+1)%points.length]
    const u=sign*a[axis]-bound,v=sign*b[axis]-bound
    if(u<=0)r.push(a)
    if((u>0)!==(v>0))r.push(a.clone().lerp(b,u/(u-v)))
  }
  return r
}
const row=new Kit(null,false,true)
cleat(row,0)
for(const [id,tag] of [[mooring,-2],[ring,-3]]){
  const bucket=[...row.buckets.values()].find(b=>b.kind===id)
  assert.deepEqual(bucket.fx,[49,tag,0,1],'hardware must not select wheel or rail-bearing paint')
}
const pose=id=>new T.Matrix4().fromArray([...row.buckets.values()].find(b=>b.kind===id).mat)
assert(!row.near)
const mm=new T.Matrix4().makeScale(336,336,137).multiply(pose(mooring).invert()).multiply(pose(ring))
const clearance=[],bearing=[]
for(const [i,data] of [rough,reduced].entries()){
  const geom=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(data.position,3)).setIndex(data.index).scale(336,336,137)
  const metal=new T.Mesh(geom,surface)
  for(const x of [-122,122])for(const y of [-69,69]){
    for(const [z,shaft,radius] of [[16,10,12],[24.5,19.8,22]])for(let j=0;j<48;j++){
      const a=j*Math.PI/24
      const d=probe(metal,x,y,z,Math.cos(a),Math.sin(a),0).distance
      close(d,radius,.2)
      minBolt=Math.min(minBolt,d-shaft)
    }
    assert(!probe(metal,x,y,72,0,0,-1))
    close(probe(metal,x+17,y,72,0,0,-1).point.z,23,.001)
  }
  assert(!probe(metal,-50,0,86,1,0,0))
  // Roll radii are checked against their actual XYZ sections, independently
  // of the CAD solid. The tighter bore at x=0 also provides a conservative
  // bound for a triangle that straddles the rounded entrance.
  for(const side of [-1,1]){
    const x=37.7*side
    close(probe(metal,40*side,0,150,0,0,-1).point.z,31,.32)
    close(probe(metal,x,0,150,0,0,-1).point.z,133+Math.sqrt(16-3.7**2),.61)
    close(probe(metal,x,0,86,0,0,1).distance,31.8-Math.sqrt(1.8**2-1.5**2),.39)
  }
  let margin=Infinity,radial=Infinity
  const hoop=shapes[i?distantCanopies.get(ring):ring]
  for(let j=0;j<hoop.index.count;j+=3){
    let polygon=[0,1,2].map(k=>new T.Vector3().fromBufferAttribute(hoop.attributes.position,hoop.index.getX(j+k)).applyMatrix4(mm))
    for(const sign of [-1,1]){
      polygon=clip(polygon,'x',sign,38)
      polygon=clip(polygon,'y',sign,51)
    }
    for(const [vertex,a] of polygon.entries()){
      // Cross sections are convex along X. Compare to the tessellated
      // bore at the middle of its span, avoiding rays on the end face.
      const r=probe(metal,0,0,86,0,a.y,a.z-86).distance
      const radius=Math.hypot(a.y,a.z-86)
      margin=Math.min(margin,r-radius)
      const x=T.MathUtils.clamp(a.x,-37.999,37.999)
      const local=probe(metal,x,0,86,0,a.y,a.z-86).distance
      radial=Math.min(radial,local-radius)
      clips++
      // With rounded lips the closest point can lie between ring
      // vertices. Intersect each cut edge with sections across the lip.
      const b=polygon[(vertex+1)%polygon.length]
      if(Math.max(radius,Math.hypot(b.y,b.z-86))<28.4)continue
      for(const sign of [-1,1])for(let k=0;k<=40;k++){
        const plane=sign*Math.min(37.999,36+k*.05)
        if((plane-a.x)*(plane-b.x)>=0)continue
        const h=a.clone().lerp(b,(plane-a.x)/(b.x-a.x))
        const lip=probe(metal,h.x,0,86,0,h.y,h.z-86).distance
        radial=Math.min(radial,lip-Math.hypot(h.y,h.z-86))
      }
    }
  }
  assert(margin>.20&&margin<1.1,[i,margin])
  assert(radial>.20&&radial<1.6,[i,radial])
  clearance.push(margin)
  bearing.push(radial)
}
assert(minBolt>1.84&&clips>400)
console.log('PASS oriented shoreline, cap ends, wall height, bolt and ring seats',{corners,caps,joins,rays,welds,minBolt,clips,clearance,bearing})
