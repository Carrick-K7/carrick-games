import assert from 'node:assert/strict'
import * as T from 'three'
import { Footpaths } from '../src/footpaths.ts'
import { Kit, shapes } from '../src/kit.ts'
import { pedestrian } from '../src/residents.ts'
import { shelter } from '../src/shelter.ts'
import { BlockGrid } from '../src/street.ts'

// Sweep a tall walker's raised canopy along the entire lane. The close
// umbrella has the tallest tip, but the simpler cone reaches farther out
// when the walker turns. Measure both, including intermediate headings.
const actor = new Kit(null), envelope = new T.Box3()
const vertex = new T.Vector3(), transform = new T.Matrix4()
for (const distance of [2, 23, 55]) for (let i = 0; i < 24; i++) {
  actor.reset()
  const walker = {
    id: 182, age: 40, clothes: 0x237944, x: 0, y: 0.24, z: 0, ox: 0, oz: 0,
    a: i * Math.PI / 12, speed: 0.97, walk: 0,
  }
  pedestrian(actor, walker, distance ** 2, true, 0)
  for (const { kind, mat } of actor.buckets.values()) {
    const pos = shapes[kind].attributes.position
    for (let j = 0; j < mat.length; j += 16) {
      transform.fromArray(mat, j)
      for (let n = 0; n < pos.count; n++) {
        vertex.fromBufferAttribute(pos, n).applyMatrix4(transform)
        if (vertex.y > 1.4) envelope.expandByPoint(vertex)
      }
    }
  }
}
assert(envelope.max.y > 2.01 && envelope.min.z < -0.82 && envelope.max.z > 0.82)
envelope.expandByVector(new T.Vector3(2, 0.01, 0.01))

for (const side of [-1, 1]) {
  const kit = new Kit(new T.ShaderMaterial(), false, true)
  const frame = kit.at(31, 0, 27, side * 0.47).base.clone()
  const point = (x, z) => new T.Vector3(x, 0.232, side * z).applyMatrix4(frame)
  shelter(kit, side)
  assert(kit.base.equals(frame) && !kit.near)
  const blocks = new BlockGrid(kit), paths = new Footpaths([blocks])
  const sweeps = []
  for (let lane = 0; lane < 4; lane++) {
    const z = 3.79 + lane * 0.117
    assert(paths.clear(point(-2, z), point(2, z), 0.232), 'blocked sidewalk')
    sweeps.push(envelope.clone().translate(new T.Vector3(0, 0, side * z)))
  }
  assert(blocks.hit(point(0.417, 4.93), 0.232), 'seat must block pedestrians')
  assert(blocks.hit(point(-0.751, 5.06), 0.232), 'lightbox must block pedestrians')

  // Check the actual vertices too. Thin panels and curved shells need not
  // contribute to the collision grid, but must clear heads and umbrellas.
  const toRoad = frame.clone().invert(), m = new T.Matrix4(), p = new T.Vector3()
  const parts = [...kit.buckets.values()], bounds = new T.Box3()
  let low = 0, close = 0, slats = 0
  for (const b of parts) {
    const pos = shapes[b.kind].attributes.position
    for (let off = 0; off < b.mat.length; off += 16) {
      m.fromArray(b.mat, off).premultiply(toRoad)
      bounds.makeEmpty()
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i).applyMatrix4(m)
        bounds.expandByPoint(p)
        assert(Math.abs(p.x) < 1.69 && side * p.z <= 5.3 && side * p.z >= 4)
        if (p.y < 1.53) assert(side * p.z > 4.4, 'part intrudes into the through path')
      }
      if (b.near && b.fx[off/4] === 97) {
        const top = b.fx[off/4+1] === 8
        if (top) {
          assert(Math.abs(bounds.min.y-.5425) < .00001)
          assert(bounds.max.y>.587&&bounds.max.y<.588)
        } else {
          // The two back slats touch the plane of the smoked-glass panel.
          assert(Math.abs(side*(side>0 ? bounds.max.z : bounds.min.z)-5.16)<.00001)
        }
        slats++
      }
      for (const box of sweeps)
        assert(!box.intersectsBox(bounds), 'umbrella intersects ' + b.kind + ' at ' + bounds.getCenter(p).toArray())
      if (b.near) close++
      else low++
    }
  }
  assert.equal(slats,5)
  assert(low <= 16 && close > 0 && close <= 32)
  // Keep a distant stop in the same scene. A shared city-wide bounding
  // sphere would prevent the far canopy from switching to its coarse mesh.
  shelter(kit.at(280, 0, 27), -side)
  kit.flush()
  const roof = parts.find((b) => !b.near && b.reduced && b.kind.startsWith('shape'))
  assert(roof && roof.full.index.count > roof.reduced.index.count)
  for (const geometry of [roof.full, roof.reduced]) {
    const pos = geometry.attributes.position
    let edge = -Infinity, crown = -Infinity
    for (let i = 0; i < pos.count; i++) {
      if (Math.abs(pos.getX(i)) < 0.01) crown = Math.max(crown, pos.getY(i))
      if (Math.abs(pos.getX(i)) > 0.49) edge = Math.max(edge, pos.getY(i))
    }
    assert(Number.isFinite(edge) && crown > edge + 1, 'lost curved profile')
  }
  kit.detail(point(0, 0), 80)
  assert(roof.mesh.geometry === roof.full && parts.every(b => b.mesh.visible))
  const away = [...kit.buckets.values()].find(b => b !== roof && b.kind === roof.kind)
  assert(away && away.mesh.geometry === away.reduced)
  kit.detail(point(0, -130), 80)
  assert(roof.mesh.geometry === roof.reduced && parts.every(b => b.mesh.visible !== b.near))
}
console.log('PASS mirrored shelters, four walking lanes, umbrella sweeps, seat and lightbox collisions, arch and detail levels')
