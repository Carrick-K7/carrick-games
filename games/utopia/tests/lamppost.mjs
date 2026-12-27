import assert from 'node:assert/strict'
import * as T from 'three'
import { Kit, shapes } from '../src/kit.ts'
import { lamp, litterBin } from '../src/lamppost.ts'
import { BlockGrid } from '../src/street.ts'
import { Footpaths } from '../src/footpaths.ts'
import { atmosphere } from '../src/atmosphere.ts'

const material = new T.ShaderMaterial()
for (const side of [-1, 1]) {
  const k = new Kit(material, false, true)
  const pose = k.at(24, 0, -33, side * .59).base.clone()
  const world = (x, y, z) => new T.Vector3(x, y, side * z).applyMatrix4(pose)
  lamp(k, side)
  assert(k.base.equals(pose) && !k.near)
  k.near = true
  litterBin(k, side)
  assert(k.base.equals(pose) && k.near)
  const legacy = new Kit(material)
  legacy.base.copy(pose)
  legacy.box(0, 1.55, side * 3.41, .093, 3.1, .093, 0)
  legacy.box(0, .5, side * 4.92, .44, .62, .42, 0)
  const blocks = new BlockGrid(k), route = new Footpaths([blocks])
  assert.deepEqual(blocks.cells, new BlockGrid(legacy).cells)
  for (let lane = 0; lane < 4; lane++) {
    const z = 3.79 + lane * .117
    assert(route.clear(world(-2, .232, z), world(2, .232, z), .232))
  }
  const frame = pose.clone().invert(), point = new T.Vector3()
  let far = 0, details = 0
  for (const { kind, mat, near } of k.buckets.values()) {
    const g = shapes[kind], pos = g.attributes.position
    const triangles = (g.index?.count ?? pos.count) / 3
    for (let j = 0; j < mat.length; j += 16) {
      const m = new T.Matrix4().fromArray(mat, j).premultiply(frame)
      if (!near) {
        far += triangles
        continue
      }
      details += triangles
      const bounds = new T.Box3()
      for (let i = 0; i < pos.count; i++) {
        point.fromBufferAttribute(pos, i).applyMatrix4(m)
        point.z *= side
        bounds.expandByPoint(point)
      }
      // Leave the existing mast alone at umbrella height. The brace
      // must pass over the canopy, and the bin stays outside the walk.
      if (bounds.min.y > 2.1) continue
      assert(bounds.max.y < .91)
      assert(bounds.max.z < 3.53 || (bounds.min.z > 4.67 && bounds.max.z < 5.17))
    }
  }
  assert(far <= 36 && details > 0 && details < 600)
  k.flush()
  k.detail(world(0, 1, 4), 80)
  for (const b of k.buckets.values()) assert(b.mesh.visible)
  k.detail(world(120, 1, 4), 80)
  for (const b of k.buckets.values()) assert.equal(b.mesh.visible, !b.near)

  // Exercise the real halo and ground pool extractor, including its
  // shape and height filters. A decorative rim must not double the glow.
  const weather = new T.Group(), animate = atmosphere({ weather, u: {} }, k)
  const lights = weather.children.filter(b => b.geometry.instanceCount === 1)
  assert.equal(lights.length, 2)
  for (const obj of lights) {
    const p = point.fromBufferAttribute(obj.geometry.attributes.lamp, 0)
    assert(p.distanceTo(world(0, 2.97, 2.76)) < 1e-5)
  }
  for (const minutes of [765, 1100, 765]) {
    animate({ cars: [], people: [], minutes })
    assert(lights.every(obj => obj.visible === (minutes === 1100)))
  }
}
console.log('PASS mirrored street lights, bin and mast collisions, four lanes, night glow and detail levels')
