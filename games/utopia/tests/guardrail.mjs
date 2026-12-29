import assert from 'node:assert/strict'
import * as T from 'three'
import { Kit, iron, shapes } from '../src/kit.ts'
import { BlockGrid } from '../src/street.ts'
import { guardPost } from '../src/guardrail.ts'

const material = new T.ShaderMaterial()
const mast = new Kit(material), vertex = new T.Vector3()
for (const bridge of [true, false]) for (const s of [-1, 1]) {
  const z = s * (bridge ? 4.53 : 3.04)
  const k = new Kit(material, false, true)
  const frame = k.at(35, 2.32, -39.6, -0.0674).base.clone()
  const here = frame.clone().invert()
  for (const offset of bridge ? [undefined] : [undefined, 0, -9]) {
    const x = offset ?? 0
    // Compare with the pre-existing post, including the district's wider profile.
    mast.reset()
    mast.base.copy(frame)
    if (bridge) mast.box(x, 0.43, z, 0.084, 0.51, 0.084, iron)
    else if (offset !== undefined) mast.box(x, 0.438, z, 0.093, 0.621, 0.112, iron)
    else mast.box(x, 0.435, z, 0.096, 0.626, 0.088, iron)
    for (let j = 0; j < 6; j++) {
      k.reset()
      k.base.copy(frame)
      guardPost(k, z, j, bridge, offset)
      assert(k.base.equals(frame) && !k.near)
      assert.deepEqual(new BlockGrid(k).cells, new BlockGrid(mast).cells)
      const ray = new T.Ray(new T.Vector3(x, bridge ? 0.664 : 0.61, 0), new T.Vector3(0, 0, s))
      const hit = []
      let triangles = 0
      for (const b of k.buckets.values()) {
        const g = shapes[b.kind]
        const pos = g.attributes.position
        for (let i = 0; i < b.mat.length; i += 16) {
          const m = new T.Matrix4().fromArray(b.mat, i).premultiply(here)
          triangles += (g.index?.count ?? pos.count) / 3
          const bounds = new T.Box3()
          for (let n = 0; n < pos.count; n++) {
            vertex.fromBufferAttribute(pos, n).applyMatrix4(m)
            bounds.expandByPoint(vertex)
            // Keep even the angled pieces inside the kerb, outside the traffic
            // stripe and clear of the outermost pedestrian line and lift gap.
            assert(Math.abs(vertex.x - x) < 0.11)
            assert(Math.abs(vertex.z - z) < 0.095)
            assert(vertex.y > 0.11 && vertex.y < 0.79)
          }
          if (ray.intersectBox(bounds, vertex)) hit.push({ distance: Math.abs(vertex.z), fx: b.fx[i / 4] })
        }
      }
      assert.equal(hit.sort((a, b) => a.distance - b.distance)[0].fx === 3, j % 3 === 1,
        'reflector missing or hidden behind its frame')
      assert(triangles <= 108 && k.buckets.size <= 2, 'guard post detail budget')
    }
  }
  k.flush()
  k.detail(new T.Vector3(35, 3, -40), 70)
  assert([...k.buckets.values()].every(b => b.mesh.visible))
  k.detail(new T.Vector3(240, 3, -40), 70)
  assert([...k.buckets.values()].every(b => b.mesh.visible !== b.near))
  k.near = true
  guardPost(k, z, 0, bridge)
  assert(k.near)
}
console.log('PASS guardrail clearance, unchanged collision footprints, inward reflectors and distance tiers')

const {corrugation,rolledRail,endCap,fasteners}=await import('../src/guardrail.ts')
const profile=shapes[rolledRail]
profile.computeBoundingBox()
assert(Math.abs(profile.boundingBox.min.x+.5)<1e-7 && Math.abs(profile.boundingBox.max.x-.5)<1e-7)
const caster=new T.Raycaster()
const mesh=new T.Mesh(profile,new T.MeshBasicMaterial())
let bearings=0
for(const s of [-1,1])for(const len of [.67,5.219,27.006,84.132]){
  const test=new Kit(material,false,true)
  const z=3.04*s
  test.add(rolledRail,0,0,z,len,1,1,0x3c7577,[36,.392])
  for(const a of [-1,1])endCap(test,a*(len/2-.039),z)
  fasteners(test,0,z)
  assert(!test.near)
  assert.equal(new BlockGrid(test).cells.size,0)
  mesh.scale.set(len,1,1)
  mesh.position.z=z
  mesh.updateMatrixWorld()
  for(const a of [-1,1])for(let i=1;i<16;i++)for(let j=0;j<9;j++){
    const y=.451+.258*(i+.381)/16
    const line=corrugation.filter(([q])=>q*a>0).sort((p,q)=>p[1]-q[1])
    const u=line[i][0]*.619+line[i+1][0]*.381
    caster.set(new T.Vector3((j-4)*.121*len,y,z+a*.309),new T.Vector3(0,0,-a))
    const [hit]=caster.intersectObject(mesh,false)
    assert(hit && Math.abs(hit.point.z-z-u)<1e-6,'opening in rolled beam')
    assert(Math.abs(hit.point.z-z)<.068)
    bearings++
  }
}
console.log('PASS both faces of the W-beam, rail ends, clear markings and unchanged traffic obstacles',{bearings})
