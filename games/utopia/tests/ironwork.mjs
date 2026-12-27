import assert from 'node:assert/strict'
import * as T from 'three'
import { manhole, grate } from '../src/ironwork.ts'
import { Kit, shapes } from '../src/kit.ts'
import { BlockGrid } from '../src/street.ts'

const material = new T.MeshBasicMaterial()
for (const side of [-1, 1]) {
  const kit = new Kit(material, false, true)
  const frame = kit.at(18.2, 0, -40.5, side * .83).base.clone()
  const local = frame.clone().invert()
  manhole(kit, side)
  assert(kit.base.equals(frame) && !kit.near)
  kit.near = true
  grate(kit, side)
  assert(kit.base.equals(frame) && kit.near)
  assert.equal(new BlockGrid(kit).cells.size, 0)

  const meshes = [], p = new T.Vector3()
  let triangles = 0
  for (const { kind, mat, near } of kit.buckets.values()) {
    assert(near)
    const g = shapes[kind], pos = g.attributes.position
    for (let offset = 0; offset < mat.length; offset += 16) {
      const m = new T.Mesh(g, material)
      m.matrixWorld.fromArray(mat, offset).premultiply(local)
      meshes.push(m)
      triangles += (g.index?.count ?? pos.count) / 3
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld)
        assert(Math.abs(p.x) < .29 && p.y > 0 && p.y < .102)
        const z = side * p.z
        assert((z > 1.8 && z < 2.7) || (z > 2.82 && z < 3.02), 'edge paint or kerb overlap')
      }
    }
  }
  assert(triangles < 540 && kit.buckets.size <= 2)

  // Trace the top surface in road space. Test an actual gap between
  // transverse ribs and the raised wave casting instead of their colours.
  const top = (x, z) => new T.Raycaster(new T.Vector3(x, 1, z * side), new T.Vector3(0, -1, 0))
    .intersectObjects(meshes, false)[0]?.point.y
  assert(top(.03, 2.138) > top(0, 2.1))
  assert(top(.03, 2.95) > .078 && top(.03, 2.95) < top(0, 2.95) - .01)
  assert(top(.03, 2.92) > top(.03, 2.95))
  assert.equal(top(0, 2.76), undefined)

  kit.flush()
  const visible = () => [...kit.buckets.values()].filter(b => b.mesh.visible).length
  kit.detail(new T.Vector3(18, 1, -41), 88)
  assert.equal(visible(), kit.buckets.size)
  kit.detail(new T.Vector3(18, 140, -41), 88)
  assert.equal(visible(), 0)
}
console.log('PASS street castings, road contact, paint and kerb clearance, slots and distance tiers')
