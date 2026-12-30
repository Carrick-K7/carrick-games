import assert from 'node:assert/strict'
import { Box3, Matrix4, Vector3 } from 'three'
import { Kit, distantCanopies, fineFoliage, shapes } from '../src/kit.ts'
import { varieties } from '../src/wildflowers.ts'
import { meadow, variety } from '../src/meadow.ts'
import { harvest } from '../src/village.ts'

const k = new Kit(null, false, true)
const frame = k.at(-103.15, 0, -76).base.clone()
for (let i = 0; i < 2; i++) {
  k.near = !!i
  meadow(k, 0, .372, 4.71, .86, .28, i, 0x708f46, true)
  meadow(k, 0, .372, -4.71, .86, .28, i)
  assert.equal(k.near, !!i)
  assert(k.base.equals(frame))
}
assert.equal(k.buckets.size, 2)
const [flowers, grass] = k.buckets.values()
const palette=varieties[variety(k,0,4.71)].palette
for (const b of [flowers, grass]) {
  assert(b.near && fineFoliage.has(b.kind))
  assert.equal(b.mat.length, 32, 'one shared planted mesh per patch')
  assert.deepEqual(b.fx, [4, 1, 0, 1, 4, 1, 0, 1])
  const g = shapes[distantCanopies.get(b.kind)], { position, normal, uv } = g.attributes
  assert(g.index.count / 3 <= 152)
  const points = Array.from({ length: position.count }, (_, j) => {
    const p = new Vector3().fromBufferAttribute(position, j)
    assert(new Vector3().fromBufferAttribute(normal, j).length() > .1)
    assert(uv.getX(j) >= 0 && uv.getX(j) <= 1)
    // Sine and cosine may both hit one. Include this full wind displacement
    // for every rotation of the bed, including its .01 offset towards the kerb.
    const wind = Math.SQRT2 * .062 * Math.max(p.y, 0)
    assert(.86 * Math.hypot(p.x, p.z) + wind < .495)
    if (p.y <= 0) assert(wind === 0 && Math.hypot(p.x, p.z) < .3)
    return p
  })
  for (let j = 0; j < g.index.count; j += 6) {
    const [a, b, c, d, e, f] = g.index.array.slice(j, j + 6)
    assert.deepEqual([a, b, c], [d, f, e])
    const edge = points[b].clone().sub(points[a])
    assert(edge.cross(points[c].clone().sub(points[a])).length() > 1e-6)
  }
  const tones = new Set(points.map((_, j) => uv.getY(j)))
  assert.deepEqual([...tones], b === flowers ? [0, ...palette] : [0])
  const world = new Matrix4().fromArray(b.mat)
  const bounds = new Box3().setFromPoints(points.map(p => p.clone().applyMatrix4(world)))
  assert(bounds.min.y < .385 && bounds.min.y > .195 && bounds.max.y < .678)
  for (const tone of palette) {
    if (!tones.has(tone)) continue
    const center = points.find((_, j) => uv.getY(j) === tone && uv.getX(j) === 0)
    const tips = points.filter((_, j) => uv.getY(j) === tone && uv.getX(j) === 1)
    assert.equal(tips.length, 5)
    const stems = points.filter((p, j) => uv.getY(j) === 0 && p.distanceTo(center) < .007)
    assert.equal(stems.length, 4)
    assert(stems[0].clone().lerp(stems[1], .5).distanceTo(center) < 1e-6)
  }
}
k.flush()
for (const [eye, expected] of [[-75, true], [100, false], [-75, true]]) {
  k.detail(new Vector3(-103, 1, eye), 80)
  for (const b of k.buckets.values()) assert.equal(b.mesh.visible, expected)
}

// Four crop families occupy the same 12 rows, with 18 distinct plants per row.
const field = new Kit(null, true)
for (const t of [60, 126, 196, 226]) for (const z of [-26.5, 26.5]) {
  field.reset()
  harvest(field, t, { x: -310, y: 2, z })
  const crops = [...field.buckets.values()].filter(b => b.fx[0]===4 && b.fx[1]>=6)
  for(let type=6;type<=9;type++){
    const rows=crops.filter(b=>b.fx[1]===type)
    assert.equal(rows.reduce((count, patch) => count + patch.mat.length / 16, 0), 2 * 12 * 9 * 2)
  }
  assert(![...field.buckets.values()].some(b => b.kind === distantCanopies.get(flowers.kind)))
}
console.log('PASS grass, five-petal wildflowers, rooted stems, street clearance, near culling and crops')
