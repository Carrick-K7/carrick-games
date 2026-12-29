import assert from 'node:assert/strict'
import * as T from 'three'
import { Kit, shapes, distantCanopies } from '../src/kit.ts'
import { cableLine, gondola, gauge, hanger, returnRope } from '../src/places.ts'
import { rollerPart, rim, ropeKnots, ropeRadius, curveCount, gradient, haul, drive,
  saddles, cableCars, jawPath, halfStep, jawSpan } from '../src/ropeway.ts'

const V=(...v)=>new T.Vector3(...v)
const at=p=>V(p.x,p.y,p.z)
const span=Math.hypot(49,34)
function instances(k,kind){
  const found=[]
  for(const b of k.buckets.values())if(b.kind===kind)
    for(let j=0;j<b.mat.length;j+=16)found.push(new T.Matrix4().fromArray(b.mat,j))
  return found
}
const ray=new T.Raycaster(),mat=new T.MeshBasicMaterial()
const k=new Kit(mat)
haul(k)
const runs=instances(k,'pole')
assert.equal(runs.length,2*(ropeKnots.length-1+curveCount))
let cast=0,drift=0
// Measure the centreline against the submitted cylinders in world space.
// A fixed tessellation across the lower platform break misses the cable.
function along(v){
  const matrix=runs.shift()
  const p=V(0,-.5,0).applyMatrix4(matrix),q=V(0,.5,0).applyMatrix4(matrix)
  const a=v(0),b=v(1)
  assert(Math.min(p.distanceTo(a)+q.distanceTo(b),p.distanceTo(b)+q.distanceTo(a))<1e-8)
  assert(Math.abs(V(1,0,0).setFromMatrixColumn(matrix,0).length()-2*ropeRadius)<1e-9)
  for(let j=1;j<32;j++)drift=Math.max(drift,v(j/32).distanceTo(a.clone().lerp(b,j/32)))
}
for(const side of [-1,1])for(let j=1;j<ropeKnots.length;j++){
  const a=ropeKnots[j-1],b=ropeKnots[j]
  along(s=>at(cableLine(a+(b-a)*s,side)))
}
for(const end of [0,1])for(let i=0;i<curveCount;i++)along(s=>at(returnRope(end,Math.PI*(i+s)/curveCount)))
assert(drift<.00039,drift)
let contact=0,mounts=0
for(const u of [.25,.5,.75])for(const side of [-1,1]){
  const kit=new Kit(mat)
  saddles(kit,u,side)
  const list=instances(kit,rollerPart)
  assert.equal(list.length,3)
  for(const [i,m] of list.entries()){
    const x=(i-1)*.302,v=u-x/span,a=gradient(v)
    const c=V(x,cableLine(v,0).y-cableLine(u,0).y,side*gauge)
    const centre=V(0,0,.5).applyMatrix4(m)
    const normal=V(Math.sin(a),-Math.cos(a),0)
    assert(centre.clone().addScaledVector(normal,.123).distanceTo(c)<1e-9)
    mounts++
    // The axle is a +Z casting, not a unit primitive centred on the origin.
    // Test both actual meshes through the groove and across both flanges.
    for(const id of [rollerPart,distantCanopies.get(rollerPart)]){
      const mesh=new T.Mesh(shapes[id],mat)
      mesh.matrixWorld.copy(m)
      for(const z of [-.037,-.018,-.009,0,.009,.018,.037]){
        ray.set(c.clone().addScaledVector(normal,.02).add(V(0,0,z)),normal.clone().negate())
        const hit=ray.intersectObject(mesh,false)[0]
        assert(hit)
        cast++
        const dist=hit.distance-.02
        if(!z)contact=Math.max(contact,Math.abs(dist-ropeRadius))
        assert(dist>.005&&Math.hypot(dist,z)>=ropeRadius-.00055,[id,z,dist])
        if(Math.abs(z)>.03)assert(dist<.009)
      }
    }
  }
}
assert(contact<.001,contact)
const terminal=new Kit(mat)
drive(terminal)
const [m]=instances(terminal,rim)
let wheel=0
for(const id of [rim,distantCanopies.get(rim)]){
  const mesh=new T.Mesh(shapes[id],mat)
  mesh.matrixWorld.copy(m)
  for(let j=0;j<144;j++){
    const a=2*Math.PI*(j+.173)/144
    const dir=V(Math.cos(a),0,Math.sin(a))
    ray.set(dir.clone().multiplyScalar(gauge).add(V(0,4.273,0)),dir.clone().negate())
    const h=ray.intersectObject(mesh,false)[0]
    assert(h)
    wheel=Math.max(wheel,Math.abs(h.distance-ropeRadius))
    cast++
  }
}
assert(wheel<.003, wheel)
let split=0,shoe=0,jaws=0
for(let n=0;n<19000;n++){
  const t=n*76/19000
  const i=n%8
  for(const d of [-1,1]){
    const chain=jawPath(t,i,d)
    const p=chain[0],q=chain.at(-1)
    assert(at(q).distanceTo(at(gondola(t+d*halfStep,i)))<1e-9)
    const length=Math.hypot(p.x-q.x,p.z-q.z)
    assert(Math.abs(length-jawSpan)<.00002)
    if(chain.length===3)split++
    let pivot=0
    for(let j=1;j<chain.length;j++){
      const a=at(chain[j-1]),b=at(chain[j])
      const dt=Math.hypot(a.x-b.x,a.z-b.z)/jawSpan
      for(let r=1;r<=9;r++){
        const real=at(gondola(t+d*halfStep*(pivot+r*.1*dt),i))
        shoe=Math.max(shoe,real.distanceTo(a.clone().lerp(b,.1*r)))
      }
      pivot+=dt
    }
    jaws++
  }
}
assert(split>0&&shoe<.001, [split,shoe])
let cabins=0
for(const t of [0,.01,5,9.5,20,34,37.99,38,43,71,75.99]){
  const cars=new Kit(mat,true)
  cableCars(cars,t)
  for(const b of cars.buckets.values())assert(b.mat.every(Number.isFinite))
  const pins=instances(cars,'c').map(m=>V().setFromMatrixPosition(m))
  for(let i=0;i<8;i++){
    const a=at(gondola(t,i))
    for(const y of [1.072,hanger-.096])assert(pins.some(p=>p.distanceTo(a.clone().add(V(0,y,0)))<1e-8))
    cabins++
  }
}
console.log('PASS flanges, return wheels, kinks, tension line and cabin pivots',
  {mounts,cast,drift,contact,wheel,jaws,split,shoe,cabins})
