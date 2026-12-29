import assert from 'node:assert/strict'
import { Matrix4, Vector3 } from 'three'
import { Kit, shapes, distantCanopies } from '../src/kit.ts'
import { tree, wood, palm } from '../src/botany.ts'
import { treeBed } from '../src/meadow.ts'
import { landscape } from '../src/landscape.ts'

const k = new Kit(null, false, true), v = new Vector3()
const check = (mesh, max) => {
  const { position, normal } = mesh.attributes
  assert(mesh.index.count / 3 <= max)
  for (let i = 0; i < normal.count; i++) {
    assert(Math.abs(v.fromBufferAttribute(normal, i).length() - 1) < 1e-5)
    assert(v.fromBufferAttribute(position, i).length() < .89)
  }
}
for (const [name, budget] of [['boulder', 256], ['cobble', 80]]) {
  const mesh = shapes[name]
  check(mesh, budget)
  const edges = new Map(), indices = mesh.index.array
  for (let i = 0; i < indices.length; i++) {
    const a = indices[i], b = indices[i % 3 === 2 ? i - 2 : i + 1]
    const pair = Math.min(a, b) * 1000 + Math.max(a, b)
    edges.set(pair, (edges.get(pair) ?? 0) + (a < b ? 1 : -1))
  }
  assert([...edges.values()].every(n => !n), 'open rock seam')
}
k.add('boulder', 0, -.55, 0, 2.1, 1.68, 1.79, 0xb3aa97, 60)
k.flush()
const [rock] = k.buckets.values()
assert(rock.mesh.boundingSphere)
for (const z of [1, 124, 4]) {
  k.detail(new Vector3(0, .48, z), 87)
  assert.equal(rock.mesh.geometry === rock.reduced, z === 124)
}

const street = new Kit(null)
treeBed(street, 0, .371)
const [ring] = street.buckets.values()
const patch = shapes[ring.kind].attributes.position, m = new Matrix4().fromArray(ring.mat)
assert.deepEqual(ring.fx, [4, 1, 0, 2])
let inside = Infinity, outside = 0
for (let i = 0; i < patch.count; i++) {
  const drift = .36 * .062 * Math.SQRT2 * Math.max(0, patch.getY(i))
  v.fromBufferAttribute(patch, i).applyMatrix4(m)
  const r = Math.hypot(v.x, v.z)
  inside = Math.min(inside, r - drift)
  outside = Math.max(outside, r + drift)
}
assert(outside < .435, 'leaves cross the planter lip')
let reach = 0
for (let i = 0; i < 64; i++) {
  street.reset()
  tree(street, 0, 0, 3.88, () => i / 64, .34)
  const trunk = street.buckets.get(wood)
  m.fromArray(trunk.mat)
  const p = shapes[wood].attributes.position
  for (let j = 0; j < p.count; j++) {
    v.fromBufferAttribute(p, j).applyMatrix4(m)
    if (v.y < 1) reach = Math.max(reach, Math.hypot(v.x, v.z))
  }
}
assert(reach + .01 < inside, 'grass enters bark')
street.reset()
palm(street, 12, 33, 4.38, () => .47)
const stems = [...street.buckets.values()].filter(b => b.mat.length && b.fx[0] === 23)
assert.equal(stems.length, 2)
for (const b of stems) {
  check(shapes[b.kind], 4400)
  check(shapes[distantCanopies.get(b.kind)], 422)
}
const low = new Vector3(0, .5, 0).applyMatrix4(m.fromArray(stems[0].mat))
const high = new Vector3(0, -.5, 0).applyMatrix4(m.fromArray(stems[1].mat))
assert(low.distanceTo(high) < .024)

const city = new Kit(null)
landscape(city)
let rocks = 0, borders = 0
for (const b of city.buckets.values()) for (let i = 0; i < b.fx.length; i += 4) {
  if (b.kind === 'boulder') {
    assert.equal(b.fx[i], 60)
    rocks++
  }
  if (b.kind === ring.kind) borders++
}
assert(rocks > 1000 && borders > 1000)
console.log('PASS boulder profile, waterline material, palm joints and planter clearance', { rocks, borders, inside, reach })
