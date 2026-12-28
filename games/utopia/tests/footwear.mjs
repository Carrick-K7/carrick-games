import assert from 'node:assert/strict'
import * as T from 'three'
import { Kit, shapes } from '../src/kit.ts'
import { drawFoot, laces, outsole, sock, upper } from '../src/footwear.ts'
import { wear } from '../src/woven.ts'

const k = new Kit(null)
const vec = new T.Vector3(), ref = new T.Matrix4()
for (const name of [laces, outsole, sock, upper]) {
  const mesh=shapes[name], n=mesh.attributes.normal, v=mesh.attributes.position
  mesh.computeBoundingBox()
  for(let i=0;i<v.count;i++) {
    assert(Math.abs(vec.fromBufferAttribute(n,i).length()-1)<1e-4)
    vec.fromBufferAttribute(v,i)
    assert(Math.abs(vec.z)<=.057 && vec.x>=-.0581 && vec.x<=.1221)
    assert(vec.y>=-.07801)
  }
}
assert.equal(shapes[laces].index.count,6*16*(6*7+2*6))
const rows = shape => k.buckets.get(shape)?.mat ?? []
for(const shod of [false,true]) for(const close of [false,true]) {
  for(let i=0;i<=48;i++){
    const pitch=-.16*i/48
    k.reset()
    drawFoot(k,.107,.149,.073,pitch,shod,0x364553,close)
    ref.makeRotationZ(pitch).setPosition(.107,.149,.073)
    for(const [part,seen,finish] of [
      [sock,!shod,wear.sock],[outsole,shod,wear.sole],[upper,shod,wear.upper],[laces,shod&&close,wear.cotton],
    ]) {
      assert.equal(rows(part).length,seen?16:0)
      if(!seen)continue
      assert.equal(k.buckets.get(part).fx[0],finish)
      const m=new T.Matrix4().fromArray(rows(part))
      m.elements.forEach((a,j)=>assert(Math.abs(a-ref.elements[j])<1e-7))
    }
    if(!shod)assert.deepEqual([...k.buckets.values()].filter(b=>b.mat.length).map(b=>b.kind),[sock])
  }
}

// Every strand starts and ends in the vamp. Its midline clears the leather
// and the upper strand passes above the lower one at each crossing.
const shoe=new T.Mesh(shapes[upper]), cords=shapes[laces].attributes.position
const ray=new T.Raycaster(), dir=new T.Vector3(-.54,-.84,0).normalize()
const point=new T.Vector3(), end=new T.Vector3()
const distance=(row,step)=>{
  point.set(0,0,0)
  for(let j=0;j<7;j++)point.add(end.fromBufferAttribute(cords,row*17*8+step*8+j))
  point.divideScalar(7)
  ray.set(end.copy(point).addScaledVector(dir,-.048),dir)
  const hit=ray.intersectObject(shoe)[0]
  assert(hit)
  return hit.distance-.048
}
for(let j=0;j<3;j++){
  for(let r of [j,j+3]){
    for(const i of [0,16])assert(distance(r,i)<.0002)
    for(const i of [5,8,11])assert(distance(r,i)>.002)
  }
  assert(distance(j+3,8)-distance(j,8)>.0044)
}
console.log('PASS curved last, 196 shoe and sock poses, bound laces and crossovers')
