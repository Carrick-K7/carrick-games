import assert from 'node:assert/strict'
import * as T from 'three'
import { Kit, shapes } from '../src/kit.ts'
import { roomFront } from '../src/interiors.ts'
import { makeLot } from '../src/city.ts'
import { cafeArm, cafePose } from '../src/cafeArt.ts'

function cafe(lot, cutaway = false) {
  const kit = new Kit(null)
  const shop = { ...makeLot('shop', 0, 0, lot), design: 0 }
  roomFront(kit, shop, 6.4, 2.59, 0xac5341, cutaway ? { rear: true, left: true, right: false } : undefined)
  return kit
}

function fixture(kit, x, y, z) {
  const target = new T.Vector3(x, y, z)
  for (const bucket of kit.buckets.values()) {
    for (let i = 0; i < bucket.mat.length; i += 16) {
      const matrix = new T.Matrix4().fromArray(bucket.mat, i)
      const center = new T.Vector3().setFromMatrixPosition(matrix)
      if (center.distanceTo(target) > 1e-6) continue
      assert(bucket.near)
      const mesh = new T.Mesh(shapes[bucket.kind], new T.MeshBasicMaterial({ side: T.DoubleSide }))
      mesh.applyMatrix4(matrix)
      mesh.updateMatrixWorld()
      return mesh
    }
  }
  assert.fail(`Missing fixture at ${target.toArray()}`)
}

const housing = (lot, cutaway) => fixture(cafe(lot, cutaway), 0.205, 1.266, -0.929)
const machine = housing(19, false)
const geometry = machine.geometry
assert.equal(housing(19, true).geometry, geometry)
assert.equal(housing(20, false).geometry, shapes.round)
assert.notEqual(geometry, shapes.round)
const bounds = new T.Box3().setFromObject(machine)
assert(bounds.getSize(new T.Vector3()).distanceTo(new T.Vector3(0.777, 0.176, 0.488)) < 1e-6)

// Separate vertices at hard creases must still form a closed, outward-facing shell.
const indices = geometry.index.array
const point = (i) => new T.Vector3().fromBufferAttribute(geometry.attributes.position, i)
const normal = (i) => new T.Vector3().fromBufferAttribute(geometry.attributes.normal, i)
const edges = new Map()
for (let i = 0; i < indices.length; i += 3) {
  const [a, b, c] = indices.slice(i, i + 3)
  const face = point(b).sub(point(a)).cross(point(c).sub(point(a)))
  assert(face.dot(normal(a).add(normal(b)).add(normal(c))) > 0)
  for (const [u, v] of [[a, b], [b, c], [c, a]]) {
    const key = [point(u).toArray().join(), point(v).toArray().join()].sort().join('/')
    edges.set(key, (edges.get(key) ?? 0) + 1)
  }
}
assert([...edges.values()].every((n) => n === 2))

// Check the actual contact planes after the instance transform.
const hit = (origin, direction) => {
  const ray = new T.Raycaster(new T.Vector3(...origin), new T.Vector3(...direction))
  return ray.intersectObject(machine, false)[0].point
}
for (const x of [0.142, 0.372]) {
  for (let i = 0; i < 32; i++) {
    const a = i * Math.PI / 16
    const dial = [x + 0.044 * Math.cos(a), 1.258 + 0.044 * Math.sin(a), 0]
    assert(Math.abs(hit(dial, [0, 0, -1]).z + 0.685) < 1e-5)
    const head = [x + 0.061 * Math.cos(a), 0.8, -0.993 + 0.061 * Math.sin(a)]
    assert(Math.abs(hit(head, [0, 1, 0]).y - 1.178) < 1e-5)
  }
}
// The lip must sit on the lid and both ends of the handle meet the tapered body.
const rack = cafe(19, false)
const lid = fixture(rack, 0.205, 1.358, -0.929)
const lidTop = new T.Box3().setFromObject(lid).max.y
for (let i = 0; i < 3; i++) {
  const x = 0.001 + i * 0.209
  const cup = fixture(rack, x, 1.48392, -0.967)
  const handle = fixture(rack, x + 0.084, 1.424, -0.967)
  const box = new T.Box3().setFromObject(cup)
  assert(Math.abs(box.min.y - lidTop) < 1e-6)
  const { position, uv } = handle.geometry.attributes
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(-1, 0, 0))
  for (const end of [0, 1]) {
    let overlap = -Infinity
    for (let j = 0; j < position.count; j++) {
      if (uv.getX(j) !== end) continue
      const point = new T.Vector3().fromBufferAttribute(position, j).applyMatrix4(handle.matrixWorld)
      ray.ray.origin.set(point.x + 0.1, point.y, point.z)
      const front = ray.intersectObject(cup, false)[0]
      if (front) overlap = Math.max(overlap, front.point.x - point.x)
    }
    assert(overlap > 0 && overlap < 0.01, `Handle ${i}, end ${end}, overlap ${overlap}`)
  }
}

// Sweep both arms through the actual animation against the as-rendered lower surface.
const arms = new Kit(null)
const matrix = new T.Matrix4()
const vertex = new T.Vector3()
const up = new T.Raycaster(new T.Vector3(), new T.Vector3(0, 1, 0))
let samples = 0
for (const stage of ['brew', 'serve']) {
  for (let i = 0; i <= 100; i++) {
    const u = i / 100
    const pose = cafePose({ stage, u, t: 3 * u, lot: 19, stock: 0, seats: [], wet: false, worker: 3 })
    for (const h of [0.923, 1, 1.038]) {
      arms.reset()
      arms.at(pose.x, pose.y, pose.z, pose.a).base.scale(new T.Vector3(h, h, h))
      for (const side of [-1, 1]) cafeArm(arms, pose.hands, side, 0, 1)
      for (const bucket of arms.buckets.values()) {
        const positions = shapes[bucket.kind].attributes.position
        for (let j = 0; j < bucket.mat.length; j += 16) {
          matrix.fromArray(bucket.mat, j)
          for (let k = 0; k < positions.count; k++) {
            vertex.fromBufferAttribute(positions, k).applyMatrix4(matrix)
            if (!bounds.containsPoint(vertex)) continue
            up.ray.origin.set(vertex.x, 0, vertex.z)
            const surface = up.intersectObject(machine, false)[0]
            if (!surface) continue
            samples++
            assert(vertex.y <= surface.point.y + 1e-6, `arm clips housing at ${stage} ${u}, scale ${h}`)
          }
        }
      }
    }
  }
}
assert(samples > 0, 'Expected brewing motion to reach into the rear pocket')
console.log('PASS espresso casting, shared geometry, closed surface, dial, brewer, cups, handles and hand clearance')
