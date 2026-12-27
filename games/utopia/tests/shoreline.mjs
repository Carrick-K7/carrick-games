import assert from 'node:assert/strict'
import * as T from 'three'
import { Kit, shapes } from '../src/kit.ts'
import { Breakers } from '../src/leisure.ts'
import { inside } from '../src/map.ts'
import { clamp } from '../src/math.ts'
import { beachOutline } from '../src/places.ts'
import { shoreline } from '../src/shoreline.ts'
import { sea } from '../src/water.ts'

function edgeDistance(p) {
  let d = Infinity
  for (const [i, [x, z]] of beachOutline.entries()) {
    const [X, Z] = beachOutline[(i + 1) % beachOutline.length]
    const u = X - x, v = Z - z
    const t = clamp(((p.x - x) * u + (p.z - z) * v) / (u * u + v * v))
    d = Math.min(d, Math.hypot(p.x - x - u * t, p.z - z - v * t))
  }
  return d
}

const kit = new Kit(null, false, true)
shoreline(kit)
assert(!kit.near && kit.base.equals(new T.Matrix4()))
const batches = Array.from(kit.buckets.values())
const [sand] = batches.filter(b => !b.near)
const decor = batches.filter(b => b.near)
assert.deepEqual(sand.fx, [19, 0, 0, 0])
const mesh = new T.Mesh(shapes[sand.kind])
const { position, normal } = mesh.geometry.attributes
const v = new T.Vector3(), down = new T.Vector3(0, -1, 0)
const ground = p => new T.Raycaster(new T.Vector3(p.x, 1, p.z), down).intersectObject(mesh, false)[0]
for (const [x, z] of beachOutline) {
  // Sample just inside the walkable rim at every bend.
  const p = { x: x + (150 - x) * .001, z: z + (150 - z) * .001 }
  assert(Math.abs(ground(p).point.y - .02) < 1e-5)
}
for (let i = 0; i < position.count; i++) {
  v.fromBufferAttribute(position, i)
  if (v.y < sea - .14) continue
  assert(normal.getY(i) > .7, 'vertical beach face exposed on a low wave')
  if (v.y < .019) assert(!inside(v, beachOutline) && edgeDistance(v) < 2.26)
}

let shells = 0, triangles = 0
const m = new T.Matrix4(), p = new T.Vector3()
for (const { kind, mat } of decor) {
  const shell = shapes[kind].attributes.position
  for (let i = 0; i < mat.length; i += 16) {
    shells++
    triangles += shell.count / 3
    m.fromArray(mat, i)
    p.setFromMatrixPosition(m)
    const hit = ground(p)
    assert(hit.point.distanceTo(p) < 1e-5)
    assert(hit.face.normal.dot(v.set(0, 1, 0).transformDirection(m)) > .999)
    let low = Infinity, high = -Infinity
    for (let j = 0; j < shell.count; j++) {
      v.fromBufferAttribute(shell, j).applyMatrix4(m)
      assert(v.y < 0 && !inside(v, beachOutline), 'shell entered dry beach')
      const height = v.sub(p).dot(hit.face.normal)
      low = Math.min(low, height)
      high = Math.max(high, height)
    }
    assert(low < 0 && high > .004, 'floating or buried shell')
  }
}
assert(shells > 0 && triangles < 6000 && decor.length <= 6)
kit.flush()
kit.detail(new T.Vector3(150, 180, 212), 0)
assert(sand.mesh.visible && decor.every(b => !b.mesh.visible))
kit.detail(new T.Vector3(159, .86, 218), 90)
assert(decor.some(b => b.mesh.visible))

const keys = new Set()
for (const mode of ['dive', 'surf', 'ski']) {
  const b = new Breakers()
  b.reset(mode, 0)
  for (let i = 0; i < 3600; i++) {
    b.control(mode, 1 / 60, keys, i / 60)
    assert(!inside(b, beachOutline) && edgeDistance(b) > 2.26 + 2)
  }
}
console.log('PASS walkable strand, low tide, tilted shells, distant culling and three guided routes', shells, triangles)
