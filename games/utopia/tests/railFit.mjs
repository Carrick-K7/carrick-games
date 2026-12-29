import assert from 'node:assert/strict'
import * as T from 'three'
import { Kit, labels, shapes, distantCanopies, horizonCanopies } from '../src/kit.ts'
import { ways,bearer,fastener } from '../src/permanentWay.ts'
import { rail } from '../src/map.ts'
import { stops, railY, northPoint } from '../src/northLine.ts'
import { riverRail } from '../src/riverRail.ts'
import { shafts, halfCycle, liftY, widthAt, links, beltSpeed } from '../src/stationAccess.ts'
import { liftCars, liftDoor, orientation } from '../src/liftCabin.ts'

const V=(...v)=>new T.Vector3(...v)
const material=new T.MeshBasicMaterial()
const ray=new T.Raycaster()
let checks=0,maxDrop=0,area=0
// Cast against the actual front-facing rail faces. Only the branch has
// a one-millimetre local setback to keep the two crossing heads distinct.
for(const {id,q} of ways){
  for(const name of [id,distantCanopies.get(id),horizonCanopies.get(id)]){
    const geo=shapes[name],p=geo.attributes.position
    const m=new T.Mesh(geo,material)
    for(let i=0;i<geo.index.count;i+=3){
      const tri=new T.Triangle(...[0,1,2].map(j=>V().fromBufferAttribute(p,geo.index.getX(i+j))))
      assert(tri.getArea()>1e-8)
      area+=tri.getArea()
    }
    const n=Math.ceil((q.to-q.from)/1.137)
    for(let j=0;j<n;j++){
      const u=q.from+(q.to-q.from)*(j+.137)/n
      const a=q.loop?rail(u):northPoint(u,q.dir)
      const h=q.loop?5.35:railY+.045
      for(const s of [-1,1]){
        const x=a.x+s*q.gauge*Math.sin(a.a),z=a.z+s*q.gauge*Math.cos(a.a)
        ray.set(V(x,h+.1,z),V(0,-1,0))
        const hit=ray.intersectObject(m,false)[0]
        assert(hit,'missing tread at '+u)
        const drop=h-hit.point.y
        assert(drop>-.000003 && drop<(q.dir<0?.001003:.000003),'running level '+drop)
        maxDrop=Math.max(maxDrop,drop)
        checks++
      }
    }
  }
}
console.log('PASS rail heads, every gauge, branch and distance',{checks,maxDrop,area})
const kit=new Kit(null,true)
function meshList(k){
  const parts=[]
  for(const b of k.buckets.values())for(let j=0;j<b.mat.length;j+=16){
    const mesh=new T.Mesh(shapes[b.kind],material)
    mesh.matrixWorld.fromArray(b.mat,j)
    const pos=V().setFromMatrixPosition(mesh.matrixWorld)
    parts.push({mesh,pos,fx:b.fx.slice(j/4,j/4+4)})
  }
  return parts
}

const k=new Kit(null)
riverRail(k)
const parts=meshList(k)
let signs=0,portals=0
for(const st of stops){
  const w=widthAt(st.index)
  const around=parts.filter(({pos})=>Math.abs(pos.x-st.x)<w+2&&Math.abs(pos.z-st.z)<13&&pos.y>railY)
  const meshes=around.map(p=>p.mesh)
  for(const side of [-1,1]){
    const x=st.x+side*w
    for(const z of [-4.42,6.39]){
      for(const face of [-1,1]){
        const target=around.find(({fx,pos,mesh})=>fx[0]===5 &&
          Math.abs(pos.x-x-side)<.17 && Math.abs(pos.z-st.z-z)<.01 &&
          mesh.matrixWorld.elements[8]*face*side>.98)
        assert(target,st.name+' missing face')
        assert.equal(labels[target.fx[1]],st.name)
        for(const h of [-.38,0,.38])for(const u of [-.42,0,.42]){
          const point=V(u,h,0).applyMatrix4(target.mesh.matrixWorld)
          const eye=point.clone().add(V(side*face*.725,0,0))
          ray.set(eye,point.sub(eye).normalize())
          const hit=ray.intersectObjects(meshes,false)[0]
          assert(hit?.object===target.mesh,st.name+' lettering behind structure '+[side,z,face,u,h])
          signs++
        }
      }
    }
    for(const z of [-9.891,1.36]){
      for(const dh of [.51,.89,1.19])for(const dz of [-.15,0,.15]){
        ray.set(V(x,railY+dh,st.z+z+dz),V(side,0,0))
        assert((ray.intersectObjects(meshes,false)[0]?.distance??Infinity)>1.426,st.name+' exit blocked')
        portals++
      }
    }
  }
}
for(const link of links){
  const dy=link.high-link.low,n=Math.round(link.run/.202)
  const steps=parts.filter(({pos,fx})=>fx[0]===22&&Math.abs(pos.x-link.x)<.6&&pos.z>=link.z&&pos.z<link.z+link.run)
  assert.equal(steps.length,n*4)
  for(const {fx,pos} of steps){
    assert(Math.abs(Math.abs(fx[1]*Math.hypot(dy,link.run)/n)-beltSpeed)<.000001)
    assert(Math.sign(fx[1])===Math.sign((pos.x-link.x)*link.side))
    for(const f of [-.5,-.28,0,.25,.5]){
      const z=pos.z+f*fx[3]-link.z
      const y=pos.y+f*fx[2]-link.high
      assert(Math.abs(y+z*dy/link.run)<.077)
    }
  }
}
console.log('PASS river signs, concourse exits and moving steps',{signs,portals,links:links.length})

let phases=0,gateRays=0,glides=0
for(const [i,l] of shafts.entries()){
  const half=halfCycle(l),{yaw,lower,upper}=orientation(i)
  for(let j=0;j<128;j++){
    const t=j*2*half/128-l.offset,y=liftY(l,t)
    const {open,high}=liftDoor(l,t)
    assert(open>=0 && open<=1)
    if(y>l.base+.0001 && y<l.top-.0001){
      assert.equal(open,0)
      glides++
    }
    phases++
    if(j%4!==0)continue
    kit.reset()
    liftCars(kit,t,l.x,l.z)
    const parts=meshList(kit).filter(p=>p.pos.distanceToSquared(V(l.x,p.pos.y,l.z))<2)
    assert(parts.length>20)
    const world=new T.Matrix4().makeRotationY(yaw).setPosition(l.x,y,l.z)
    const inv=world.clone().invert()
    for(const {mesh} of parts){
      const local=inv.clone().multiply(mesh.matrixWorld)
      const g=mesh.geometry
      if(!g.boundingBox)g.computeBoundingBox()
      const b=g.boundingBox.clone().applyMatrix4(local)
      for(const dir of ['x','z'])assert(b.max[dir]<.766 && b.min[dir]>-.766)
      assert(b.min.y>-.139 && b.max.y<l.top+1.887-y)
    }
    const meshes=parts.map(p=>p.mesh)
    const eye=V(0,.782,0).applyMatrix4(world)
    ray.set(eye,V(0,-1,0))
    assert(Math.abs(ray.intersectObjects(meshes,false)[0].point.y-y)<.003)
    const a=yaw+(high?upper:lower)
    for(const shift of [-.163,0,.163]){
      const start=eye.clone().add(V(shift*Math.cos(a),0,-shift*Math.sin(a)))
      ray.set(start,V(Math.sin(a),0,Math.cos(a)))
      const d=ray.intersectObjects(meshes,false)[0]?.distance??Infinity
      if(open>.91)assert(d>.96,'lift threshold blocked')
      if(!open && shift)assert(d<.77,'moving doors did not close')
      gateRays++
    }
  }
}
assert(glides>0 && gateRays===shafts.length*96)
console.log('PASS car envelope and both landings',{shafts:shafts.length,phases,glides,gateRays})

// Check the spring as assembled on each side of both gauges. At this
// radius the rail foot slopes from -.072 down to -.083. The sprung toe
// sits against it and the rear ends bury into the anchor shoulder.
{
  const k=new Kit(null,false,true)
  const t=new T.Vector3()
  let probes=0,gap=Infinity,frames=0,closest=Infinity,worst=-Infinity,furthest=0
  for(const gauge of [.67,.68]) {
    k.reset()
    bearer(k,0,gauge)
    for(const b of k.buckets.values())if(b.kind===fastener){
      for(let j=0;j<b.mat.length;j+=16) {
        const m=new T.Matrix4().fromArray(b.mat,j)
        const p=shapes[b.kind].attributes.position
        const rail=m.elements[14]
        assert(Math.abs(Math.abs(rail)-gauge)<1e-5)
        let toe=Infinity
        for(let u=0;u<p.count;u++){
          t.fromBufferAttribute(p,u).applyMatrix4(m)
          const z=Math.abs(t.z-rail)
          if(z<=.071)toe=Math.min(toe,t.y-(-.072-.011*(z-.021)/.05))
          gap=Math.min(gap,z-.042)
          furthest=Math.max(furthest,z)
          assert(t.y<-.039 && t.y>-.098)
          probes++
        }
        closest=Math.min(closest,toe)
        worst=Math.max(worst,toe)
        frames++
      }
    }
  }
  assert.equal(frames,8)
  assert(gap>.01 && furthest<.151,[gap,furthest])
  assert(closest>=0&&worst<.00001,[closest,worst])
  console.log('PASS spring return, toe and head clearance',{probes,frames,gap,closest,worst,furthest})
}
