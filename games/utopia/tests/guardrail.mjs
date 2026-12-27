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
