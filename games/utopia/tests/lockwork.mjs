import { stile, crossbar, drip } from '../src/porchKit.ts'
import assert from 'node:assert/strict'
import * as T from 'three'
import { closeCastings, distantCanopies, Kit, shapes } from '../src/kit.ts'
import { escutcheon, doorLever } from '../src/doorLever.ts'
import { rowFront, poolFront, villaFront } from '../src/houseFront.ts'
import { sample } from '../src/city.ts'
import { unit, unitCount } from '../src/units.ts'
import { design } from '../src/designs.ts'
import { room } from '../src/interiors.ts'

const material = new T.MeshBasicMaterial({side:T.DoubleSide})
assert(closeCastings.has(escutcheon))
const reduced = distantCanopies.get(escutcheon)
assert(shapes[reduced].index.count < shapes[escutcheon].index.count / 3)
const ray = new T.Raycaster(), negative = new T.Vector3(0,0,-1)
for(const id of [escutcheon,reduced]){
  const g = shapes[id]
  const mesh = new T.Mesh(g, material)
  mesh.scale.set(146,146,24)
  mesh.updateMatrixWorld()
  const bounds = new T.Box3().setFromObject(mesh)
  assert(Math.abs(bounds.min.z)<.001 && Math.abs(bounds.max.z-24)<.001)
  assert(Math.abs(bounds.max.x-73)<1 && Math.abs(bounds.max.y-73)<1)
  function hit(x,y){
    ray.set(new T.Vector3(x,y,30), negative)
    return ray.intersectObject(mesh)
  }
  // The circular mouth, stem and two through bores must stay open.
  for (const [x,y] of [[0,12],[12,12],[-12,12],[0,-30],[-43,0],[43,0]])
    assert.equal(hit(x,y).length,0,id+' bore '+x+' '+y)
  for(const [x,y,z] of [[13,-23,20],[-13,-23,20],[48,0,17],[-48,0,17],[0,62,24]])
    assert(Math.abs(hit(x,y)[0].point.z-z)<.001)
}

const k = new Kit(new T.ShaderMaterial(),false,true)
const mat = new T.Matrix4()
function* pieces() {
  for(const b of k.buckets.values()){
    const g = shapes[b.kind]
    if(!g.boundingBox)g.computeBoundingBox()
    for(let i=0;i<b.mat.length;i+=16){
      mat.fromArray(b.mat,i)
      yield {kind:b.kind,box:g.boundingBox.clone().applyMatrix4(mat),fx:b.fx[i/4]}
    }
  }
}
let count = 0, clearance = Infinity
function clearanceAtDoor(){
  const all = [...pieces()]
  const plate = all.find(p=>p.kind===escutcheon).box
  const leaf = all.find(p=>p.kind==='b' && p.fx===56).box
  assert(Math.abs(leaf.max.z-plate.min.z)<1e-6)
  // Include the handle collar and keep its footprint off the panel trim.
  const mid = plate.getCenter(new T.Vector3()).x
  let found = 0
  for(const p of all){
    if(p.kind!=='b' || Math.abs(p.box.max.z-leaf.max.z-.013)>1e-5) continue
    if(p.box.max.y<plate.min.y || p.box.min.y>plate.max.y) continue
    const gap=Math.max(p.box.min.x-mid,mid-p.box.max.x)-.043
    if(gap < .17){
      clearance=Math.min(clearance,gap)
      assert(gap>.00799)
      found++
    }
  }
  assert.equal(found,1)
  count++
}
for(const l of sample().filter(l=>l.kind==='flats' && room(l))){
  const floors=l.h>5.6?3:2
  for(let j=0;j<unitCount(l);j++){
    k.reset()
    const u=unit(l,j)
    rowFront(k,l,j,u.x,u.w,u.front,l.h-(design(l)%2?.34:1.12),floors,0x316774,0x565e71)
    for(const shaped of [stile,crossbar,drip]){
      const pieces=[...k.buckets.values()].filter(b=>b.kind===shaped&&b.mat.length)
      assert(pieces.length)
      for(const {fx} of pieces)for(let i=0;i<fx.length;i+=4){
        assert.deepEqual(fx.slice(i,i+3),[92,5,shaped===stile?1:0])
      }
    }
    clearanceAtDoor()
  }
}
assert.equal(count,250)
k.reset()
poolFront(k,0,0x983114)
clearanceAtDoor()
for(const w of [5.7,6.4,7]){
  k.reset()
  villaFront(k,{},w,6,0x356233)
  clearanceAtDoor()
}
k.reset()
doorLever(k,0,0,0,1)
k.flush()
const b=[...k.buckets.values()].find(b=>b.kind===escutcheon && b.mat.length)
for(const distance of [1,19,1,26,4]){
  k.detail(new T.Vector3(0,0,distance),100)
  assert.equal(b.mesh.visible,true)
  assert.equal(b.mesh.geometry,distance>9?b.reduced:b.full)
}
console.log('PASS drilled plates, keyway, head seats, door trim and casting LOD', {count,clearance})
