import assert from 'node:assert/strict'
import { Matrix4, Raycaster, ShaderMaterial, Vector3 } from 'three'
import { departmentStore } from '../src/departmentStore.ts'
import { Kit, labels, shapes } from '../src/kit.ts'

const shader = new ShaderMaterial()
for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
  const k = new Kit(shader, false, true).at(-105, 0, -31, angle)
  const frame = k.base.clone(), inverse = frame.clone().invert()
  departmentStore(k, () => assert.fail('the next random number belongs to the service roof'))
  assert(k.base.equals(frame) && !k.near)
  k.flush()
  const pieces = [...k.buckets.values()]
  let top = 0, baseCount = 0, triangles = 0
  const m = new Matrix4(), v = new Vector3()
  for (const b of pieces) {
    const g = shapes[b.kind], points = g.attributes.position
    triangles += (g.index?.count ?? points.count) / 3 * b.mesh.count
    if (!b.near) baseCount += b.mesh.count
    for (let i = 0; i < b.mat.length; i += 16) {
      m.fromArray(b.mat, i).premultiply(inverse)
      for (let j = 0; j < points.count; j++) {
        v.fromBufferAttribute(points, j).applyMatrix4(m)
        assert(v.y >= 0.18 && Math.abs(v.x) < 6.7 && v.z > -6.4 && v.z < 7.4)
        if (v.y < 1.8) assert(v.z < 6.7, 'pedestrian clearance below the canopy')
        top = Math.max(top, v.y)
      }
    }
  }
  assert(top > 9 && top <= 9.6)
  assert(baseCount <= 40 && triangles < 8500)

  // Check the actual frontmost surface, including the simplified atrium at distance.
  const world = (x, y, z) => new Vector3(x, y, z).applyMatrix4(frame)
  function street(x, y, z) {
    const eye = world(x, y, z)
    k.detail(eye, 87)
    const objects = k.root.children.filter(o => o.visible)
    return (px, py, pz) => {
      const ray = new Raycaster(eye, world(px, py, pz).sub(eye).normalize())
      const hit = ray.intersectObjects(objects, false)[0]
      assert(hit)
      const b = pieces.find(b => b.mesh === hit.object)
      return {
        kind: b.kind, near: b.near, fx: b.fx[4 * hit.instanceId],
        label: labels[b.fx[4 * hit.instanceId + 1]], z: hit.point.applyMatrix4(inverse).z,
      }
    }
  }
  for (const distance of [13, 100]) {
    const look = street(0, 1.32, distance)
    assert(pieces.filter(b => b.near).every(b => b.mesh.visible === (distance === 13)))
    for (const x of [-0.54, 2.13, 4.79]) {
      const panel = look(x, 5.67, 6.637)
      assert(panel.fx === 5 && panel.label === '晴屿百货' && !panel.near)
    }
  }

  const lobby = street(0, 1.12, 9.5)
  for (const x of [-0.108, 0.108]) {
    const handle = lobby(x, 0.805, 6.222)
    assert(handle.near && handle.kind === 'c' && handle.z > 6.22)
  }
  for (const x of [-4.615, -1.825]) {
    const bag = street(-3.21, 1.07, 8.71)(x, 0.87, 5.98)
    assert(bag.near && bag.kind === 'round' && bag.z > 6)
  }
  for (const [x, y] of [[2.615, 1.347], [3.825, 1.177]]) {
    const shade = street(3.21, 1.07, 8.71)(x, y, 5.979)
    assert(shade.near && shade.fx === 3 && shade.z > 6)
  }
}
console.log('Department store footprint, canopy clearance, signage, street displays and distance detail passed.')
