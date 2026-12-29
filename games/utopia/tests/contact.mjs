import assert from 'node:assert/strict'
import { Box3, Matrix4, Vector3 } from 'three'
import { civicKinds, makeLot, sample } from '../src/city.ts'
import { building } from '../src/architecture.ts'
import { cafePose } from '../src/cafeArt.ts'
import { design } from '../src/designs.ts'
import { Simulation } from '../src/simulation.ts'
import { lotAngle } from '../src/curves.ts'
import { outsole } from '../src/footwear.ts'
import { Kit, shapes } from '../src/kit.ts'
import { pedestrian } from '../src/residents.ts'
import { Rooms } from '../src/venues.ts'

// Read the top edges of the actual floorboards (including their pitch).
// A bounding box of an inclined board would report its highest point everywhere.
function lobby(l, local) {
  const model = new Kit(null), boards = [], solids = []
  building(model, l)
  for (const { kind, mat } of model.buckets.values()) {
    const g = shapes[kind]
    if (!g.boundingBox) g.computeBoundingBox()
    for (let i = 0; i < mat.length; i += 16) {
      const m = new Matrix4().fromArray(mat, i).premultiply(local)
      const box = g.boundingBox.clone().applyMatrix4(m)
      if (box.max.y > .3 && box.min.y < 1.36) solids.push(box.expandByScalar(-.004))
      if (kind !== 'b' || box.max.y < .21 || box.max.y > .3) continue
      const a = new Vector3(-.5, .5, 0).applyMatrix4(m), b = new Vector3(.5, .5, 0).applyMatrix4(m)
      boards.push({ box, a, b })
    }
  }
  const ground = ({ x, z }) => {
    let y = -Infinity
    for (const { box, a, b } of boards)
      if (x >= a.x && x <= b.x && z >= box.min.z && z <= box.max.z)
        y = Math.max(y, a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x))
    return y
  }
  return { solids, ground }
}

const actor = new Kit(null), m = new Matrix4(), point = new Vector3(), bounds = new Box3()
let poses = 0, interrupted = 0
function follow(l, worker, departures, fromCounter = false) {
  const local = new Matrix4().makeRotationY(lotAngle(l)).setPosition(l.x, 0, l.z).invert()
  const { solids, ground } = lobby(l, local)
  for (const leaveAt of departures) {
    const rooms = new Rooms()
    const p = { ...worker, at: l, work: l, visit: undefined }
    rooms.enter(p, 620)
    for (let step = 0; p.visit && step < 800; step++) {
      // Move from greeting at the till to packing at the far end of the counter.
      if (step === 335 && l.kind === 'shop') rooms.orders.set(l.id, 7)
      if (step === Math.round(leaveAt / .04)) {
        if (!p.visit.still) interrupted++
        if (fromCounter) {
          const { x, z, a } = cafePose({ stage: 'idle', u: 0, t: leaveAt, stock: 0, seats: [], wet: false })
          Object.assign(p.visit, { x, z, a })
        }
        rooms.leave(p)
      }
      rooms.advance(p, .04, 620)
      const v = p.visit
      if (!v || v.z > 1.82) continue
      const label = [l.kind, l.id, leaveAt, step, v.phase, v.x, v.z].join(' / ')
      const obstacles = solids.filter(box => box.distanceToPoint(point.set(v.x, .76, v.z)) < .65)
      actor.reset()
      pedestrian(actor, p, 4, false, step * .04)
      let contact = Infinity
      for (const { kind, mat } of actor.buckets.values()) {
        const g = shapes[kind], vertices = g.attributes.position
        if (!g.boundingBox) g.computeBoundingBox()
        if (kind !== outsole && !obstacles.length) continue
        for (let i = 0; i < mat.length; i += 16) {
          m.fromArray(mat, i).premultiply(local)
          bounds.copy(g.boundingBox).applyMatrix4(m)
          if (kind !== outsole && !obstacles.some(box => bounds.intersectsBox(box))) continue
          for (let j = 0; j < vertices.count; j++) {
            point.fromBufferAttribute(vertices, j).applyMatrix4(m)
            if (kind === outsole) contact = Math.min(contact, point.y - ground(point))
            for (const box of obstacles)
              if (box.containsPoint(point)) assert.fail('furniture intersection at ' + label + ' / ' + point.toArray())
          }
        }
      }
      assert(contact >= 0 && contact < .006, 'sole gap ' + contact + ' at ' + label)
      poses++
    }
    assert(!p.visit, l.kind + ' failed to leave')
  }
}
// Interrupt each leg of entry as well as completing a normal shift.
for (const [turn, kind] of civicKinds.entries()) {
  const l = makeLot(kind, 58.75, -114, 64010, turn)
  follow(l, { id: 1 + turn, age: 32, walk: turn * .83, clothes: 0x6496bb }, [1.8, 2.48, 4.26, 5.67, 10])
}
assert.equal(interrupted, 16)

// Follow the actual noodle shop worker past both shelves and through a
// change of duty. The other shops share the aisle but have different stock.
const city = new Simulation(sample(), 1100)
const ma = city.people.find(p => p.name === '马雨桐')
assert.equal(ma.work.id, 2092)
assert.equal(design(ma.work), 5)
follow(ma.work, ma, [2.48, 17])
for (let i = 1; i <= 8; i++) {
  if (i === 5) continue
  const worker = city.people.find(p => p.id === (i % 2 ? 300 : 267))
  follow(city.lots.find(l => l.kind === 'shop' && design(l) === i), worker, [17])
}
const clinics = city.lots.filter(l => l.kind === 'clinic')
assert.equal(clinics.length, 7)
for (const l of clinics) {
  const before = interrupted
  // 2.48s interrupts a stride. At 17s the clinician is at rest.
  follow(l, ma, [2.48, 17])
  assert.equal(interrupted - before, 1, 'one in-motion departure per clinic ' + l.id)
}
// Also test the first stride away from the dedicated breakfast pose.
const { worker, shop } = city.breakfast
follow(shop, worker, [1.8, 2.48, 4.26, 5.67, 17])
follow(shop, worker, [17], true)
assert.equal(interrupted, 22 + clinics.length - 1)
console.log('PASS civic, shop, cafe and clinic staff shoe contact and clear aisles', { poses, interrupted })
