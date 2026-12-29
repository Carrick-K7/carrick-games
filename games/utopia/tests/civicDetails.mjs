import { civicParts } from '../src/civicObjects.ts'
import assert from 'node:assert/strict'
import { Box3, Matrix4, Vector3 } from 'three'
import { building } from '../src/architecture.ts'
import { cushionTop } from '../src/childhood.ts'
import { civicKinds, makeLot } from '../src/city.ts'
import { schoolClock } from '../src/civicDetails.ts'
import { civicInside } from '../src/civicInside.ts'
import { lotAngle } from '../src/curves.ts'
import { street, walkable } from '../src/interiors.ts'
import { Kit, shapes } from '../src/kit.ts'
import { pedestrian } from '../src/residents.ts'
import { furnish } from '../src/sectionRooms.ts'
import { BlockGrid } from '../src/street.ts'
import { Rooms } from '../src/venues.ts'

function pieces(k, inverse = new Matrix4()) {
  const all = []
  for (const b of k.buckets.values()) {
    const g = shapes[b.kind]
    if (!g.boundingBox) g.computeBoundingBox()
    const triangles = (g.index?.count ?? g.attributes.position.count) / 3
    assert(b.fx.every(Number.isFinite))
    for (let i = 0; i < b.mat.length; i += 16) {
      const matrix = new Matrix4().fromArray(b.mat, i).premultiply(inverse)
      assert(matrix.elements.every(Number.isFinite))
      const bounds = g.boundingBox.clone().applyMatrix4(matrix)
      all.push({ detail:civicParts.has(b.kind),bounds, matrix, triangles, near: b.near, style: b.fx[i / 4] })
    }
  }
  return all
}
const localFrame = l => new Matrix4().makeRotationY(lotAngle(l)).setPosition(l.x, 0, l.z).invert()
const sum = parts => parts.reduce((n, p) => n + p.triangles, 0)
const doorway = new Box3(new Vector3(-.7, .226, 1.99), new Vector3(.7, 2.02, 4.29))
const envelope = new Box3(new Vector3(-4.3, -.011, -4.3), new Vector3(4.3, 6, 4.3))
const clocks = new Kit(null, true)
let clockCases = 0
for (const kind of ['hospital', 'school']) {
  for (let turn = 0; turn < 4; turn++) {
    // Includes the rotated coordinate frame in the north of the city.
    const l = makeLot(kind, 58.75, turn % 2 ? -114 : -56.25, 64010, turn)
    const k = new Kit(null, false, true)
    building(k, l)
    const parts = pieces(k, localFrame(l))
    assert(!k.near && k.base.equals(new Matrix4()))
    for (const { bounds } of parts) {
      assert(envelope.containsBox(bounds), kind + ' extends beyond its lot')
      assert(!doorway.intersectsBox(bounds), kind + ' blocked the doorway')
    }
    const grid = new BlockGrid(k)
    assert(!grid.intersects(street(l, 0, 4.6), street(l, 0, .08), .24, .105))
    assert(parts.some(p => p.style === 16 && p.near), 'missing canopy light')
    const base = parts.filter(p=>!p.detail)
    const detail = parts.filter(p=>p.detail)
    assert(sum(base) < 8000 && sum(parts.filter(p => !p.near)) < 1800)
    assert([...k.buckets.values()].filter(b=>!civicParts.has(b.kind)).length <= 10)
    assert(detail.length > 0 && detail.every(p=>p.near))
    assert(sum(detail)<135000 && k.buckets.size<=28)
    k.flush()
    for (const [height, visible] of [[7, true], [1120, false]]) {
      k.detail(new Vector3(l.x, height, l.z), 150)
      for (const b of k.buckets.values()) if (b.near) assert.equal(b.mesh.visible, visible)
    }

    clocks.reset()
    schoolClock(clocks, { ...l, growth: { progress: .8 } }, 612)
    assert.equal(pieces(clocks).length, 0)
    for (const minutes of [0, 180, 195, 390, 825.5, 1439]) {
      clocks.reset()
      schoolClock(clocks, l, minutes)
      const hands = pieces(clocks, localFrame(l))
      assert.equal(hands.length, kind === 'school' ? 2 : 0)
      for (const { matrix } of hands) {
        const root = new Vector3(0, -.5, 0).applyMatrix4(matrix)
        const tip = new Vector3(0, .5, 0).applyMatrix4(matrix)
        assert(Math.abs(root.x) < 1e-6 && Math.abs(root.y - 4.6) < 1e-6)
        assert(root.z > 2.98 && root.z < 3.04)
        const length = tip.distanceTo(root)
        assert(length > .29 && length < .46)
        const angle = Math.atan2(tip.x, tip.y - 4.6)
        const expected = 2 * Math.PI * minutes / (length < .35 ? 720 : 60)
        assert(Math.cos(angle - expected) > .999999)
      }
      if (hands.length) clockCases++
    }
  }
}

// The child head sits lower against the chair back. Staff animate their
// fingers along the counter, where a centre-point route check misses clipping.
function checkPose(p, solids) {
  const actor = new Kit(null), point = new Vector3(), matrix = new Matrix4()
  const obstacles = solids.map(box => box.clone().expandByScalar(-.004))
  for (const t of [0, .47, 1.26]) {
    actor.reset()
    pedestrian(actor, p, 4, false, t)
    for (const b of actor.buckets.values()) {
      const positions = shapes[b.kind].attributes.position
      for (let i = 0; i < b.mat.length; i += 16) {
        matrix.fromArray(b.mat, i)
        for (let j = 0; j < positions.count; j++) {
          point.fromBufferAttribute(positions, j).applyMatrix4(matrix)
          if (obstacles.some(box => box.containsPoint(point)))
            assert.fail(p.action + ' intersects furniture at ' + point.toArray())
        }
      }
    }
  }
}

let samples = 0, seated = 0
for (const kind of civicKinds) {
  const l = makeLot(kind, 0, 0, 1), model = new Kit(null)
  civicInside(model, kind)
  const parts = pieces(model)
  const solids = parts.map(p => p.bounds).filter(b => b.max.y > .3 && b.min.y < 1.36)
  function clear(x, z) {
    const body = new Box3(new Vector3(x - .15, .3, z - .15), new Vector3(x + .15, 1.36, z + .15))
    assert(!solids.some(b => b.intersectsBox(body)), kind + ' furniture at ' + [x, z])
    samples++
  }
  {
    for (let x = -56; x <= 56; x++)
      for (let z = -26; z <= 39; z++)
        if (walkable(l, x / 20, z / 20)) clear(x / 20, z / 20)
    for (let i = 0; i < 5; i++) {
      const k = new Kit(null)
      furnish(k, null, l, 0, 0, i % 4, i === 4)
      const cutaway = pieces(k)
      const board = cutaway.some(({ matrix: { elements: m } }) =>
        m[12] === -.9 && m[13] === 1.6 && m[14] === -2.02)
      assert.equal(board, i === 0 || i === 3, 'wall fixtures must follow the rear wall')
      assert(cutaway.some(({ bounds }) => bounds.containsPoint(new Vector3(.21, 1.16, -.808))))
    }
  }
  // Follow the actual service and seating routes, then compare the rendered
  // supports with the resident pose instead of hardcoding a chair height.
  const rooms = new Rooms()
  for (const id of [1, 2, 3]) {
    const employee = id === 1
    const p = { at: l, id, clothes: 0x6496bb, work: employee ? l : undefined, age: id === 2 ? 9 : 32, walk: 0 }
    rooms.enter(p, 620)
    for (let step = 0; step < 240; step++) {
      rooms.advance(p, .05, 620)
      if (!p.visit.seated) clear(p.x, p.z)
    }
    const v = p.visit
    assert(v.still && v.seated === !employee)
    checkPose(p, solids)
    const support = Math.max(...parts.filter(({ bounds: b }) =>
      b.min.x < p.x && b.max.x > p.x && b.min.z < p.z && b.max.z > p.z).map(p => p.bounds.max.y))
    if (employee) assert(Math.abs(support - (p.y - .004)) < 1e-6)
    else {
      assert(Math.abs(support - cushionTop(v)) < 1e-6)
      seated++
    }
  }
}
console.log('PASS civic envelopes, front doors, cutaways, LOD and postures', { clockCases, samples, seated })
