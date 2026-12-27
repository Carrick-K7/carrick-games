import assert from 'node:assert/strict'
import { Matrix4, Vector3 } from 'three'
import { makeLot } from '../src/city.ts'
import { highrise } from '../src/highrise.ts'
import { Kit, shapes } from '../src/kit.ts'
import { rand } from '../src/math.ts'
import { cooling, plantedRail, roofRail, roofTurn, skybridge, skylight, sunshade } from '../src/towerDetails.ts'

const v = new Vector3(), origin = new Vector3()
const near = new Vector3(0, 26, 9), far = new Vector3(0, 1148, 0)
const matrix = new Matrix4()

// Render only the upper storeys so changes below the podium do not alter
// this test. Office heights include partial growth and short towers.
let checked = 0
for (let design = 0; design < 6; design++) {
  for (const height of [8, 14, 23, 26, 37, 45, 54]) {
    const lot = { ...makeLot('tower', 0, 0, 49, 0, height), design }
    const k = new Kit(null, false, true), random = rand(lot.seed)
    const count = Math.max(2, Math.round((height - 2.64) / 5.97))
    let calls = 0
    highrise(k, lot, () => (calls++, random()))
    assert.equal(calls, 1 + (design === 3 ? 14 : design === 5 ? (3 * count + 2) * 7 : 0))
    assert(k.base.equals(new Matrix4()) && !k.near)
    k.flush()
    let top = -Infinity, bottom = Infinity, pieces = 0
    for (const b of k.buckets.values()) {
      if (b.near && (b.kind === 'b' || b.kind === 'c')) pieces += b.mat.length / 16
      const p = shapes[b.kind].attributes.position
      for (let i = 0; i < b.mat.length; i += 16) {
        matrix.fromArray(b.mat, i)
        assert(matrix.elements.every(Number.isFinite))
        for (let j = 0; j < p.count; j++) {
          v.fromBufferAttribute(p, j).applyMatrix4(matrix)
          assert(Math.max(Math.abs(v.x), Math.abs(v.z)) < 4.3)
          // The two roof gardens have seed-dependent tree heights.
          if ((design !== 3 && design !== 5) || !b.kind.startsWith('shape')) top = Math.max(top, v.y)
          bottom = Math.min(bottom, v.y)
        }
      }
    }
    assert(pieces >= 7 && pieces <= 200)
    assert(bottom >= 2.27, 'upper decoration extends into lobby')
    assert(top >= height && top <= height + [2.731, 3.58, 1.056, .78, .326, 1.251][design])
    const detail = [...k.buckets.values()].filter(b => b.near && (b.kind === 'b' || b.kind === 'c'))
    for (const [eye, quality, visible] of [[near, 150, true], [far, 150, false], [near, 0, false], [near, 87, true]]) {
      k.detail(eye, quality)
      assert(detail.every(b => b.mesh.visible === visible))
    }
    checked++
  }
}

// Test member endpoints in the building's own frame, including a diagonal lot.
const k = new Kit(null)
function pieces(draw) {
  k.reset()
  const frame = k.at(81, 0, -47, 2.692).base.clone()
  draw()
  assert(k.base.equals(frame) && !k.near)
  const inverse = frame.invert(), blocks = []
  for (const b of k.buckets.values())
    for (let i = 0; i < b.mat.length; i += 16) {
      const m = new Matrix4().fromArray(b.mat, i).premultiply(inverse)
      blocks.push({
        near: b.near,
        center: origin.clone().applyMatrix4(m),
        ends: [-.5, .5].map(y => new Vector3(0, y, 0).applyMatrix4(m)),
        m,
      })
    }
  return blocks
}
const rail = pieces(() => roofRail(k, 0))
const posts = rail.filter(p => Math.abs(p.center.y - .417) < .001)
assert.equal(posts.length, 24)
for (const post of posts) {
  const foot = post.ends[0].clone().applyAxisAngle(new Vector3(0, 1, 0), -roofTurn)
  const radius = Math.hypot(foot.x / 3.75, foot.z / 2.59)
  assert(foot.y < .14 && radius > .93 && radius < .96)
  const above = post.ends[1]
  const joints = rail.flatMap(p => p.ends.filter(e => e.distanceTo(above) < .004))
  assert.equal(joints.length, 3, 'two handrail sections meet every post')
}
for (const s of [-1, 1]) {
  const rails = pieces(() => plantedRail(k, s, 0))
  assert.equal(rails.filter(p => Math.abs(p.center.z) > 2.55 && Math.abs(p.center.x) < 3).length, 6)
  assert(rails.every(p => s * p.center.x > 1.9))
}

const bridge = pieces(() => skybridge(k, 0))
assert.equal(bridge.filter(p => p.ends.every(e => Math.abs(e.y) > .703)).length, 8)
assert(bridge.every(p => Math.abs(p.center.z) > 1.97 && Math.abs(p.center.z) < 2.105))
for (const slope of [1.3132, 2.7832, 6]) {
  const panes = pieces(() => skylight(k, 0, slope)).filter(p => !p.near)
  assert.equal(panes.length, 6)
  for (const { m } of panes)
    for (const x of [-.5, .5]) {
      v.set(x, 0, 0).applyMatrix4(m)
      const roof = -.465 * slope + v.x * .93 * slope / 6.35
      assert(Math.abs(v.y - roof - .059) < 1e-5)
    }
}
for (const a of [.29, 1.67, 2.37]) {
  const fins = pieces(() => sunshade(k, a, 7.5, 0, 1.6))
  assert(fins.every(p => p.ends[0].y < .1 && Math.hypot(p.center.x, p.center.z) < 4))
}
const fans = pieces(() => cooling(k, 0))
assert.equal(fans.filter(p => Math.abs(p.center.y - .498) < .001 && p.center.x > .5).length, 12)
console.log('PASS tower roofline, setbacks, terrace rails, trusses, skylights, mechanical fans and detail', checked)
