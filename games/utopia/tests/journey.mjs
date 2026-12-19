import assert from 'node:assert/strict'
import { Simulation } from '../src/simulation.ts'
import { sample } from '../src/city.ts'
import { snapshot, parse, restoreCity } from '../src/save.ts'
import { garages } from '../src/parking.ts'
import { diary } from '../src/routines.ts'
const w = new Simulation(sample())
assert.equal(w.trip.start(w), '')
const { car: c, owner: p, slot } = w.trip,
  source = c.parking.space
const log = []
for (let i = 0; i < 2400; i++) {
  w.step(0.2)
  if (w.trip.phase !== log.at(-1)) {
    console.log(Math.round(w.t), w.trip.phase, p.action, p.dest, c.parking?.phase)
    log.push(w.trip.phase)
  }
  if (i % 350 === 349) console.log('route', c.from.id, c.to.id, c.goal.id, c.run, p.x, p.z)
  assert.equal(w.people.filter((a) => a.id === p.id).length, 1)
  assert.equal(w.trip.owner, p)
  if (w.trip.phase === 'rail') assert.ok(p.hidden && Math.abs(w.trip.train.x - p.x) < 0.05)
  if (w.trip.phase === 'away') break
}
assert.deepEqual(log, ['walk', 'drive', 'transfer', 'wait', 'rail', 'bridge', 'hall', 'gate', 'away'])
assert.equal(c.parking.space, slot)
assert.equal(slot.garage, garages[0])
assert.notEqual(slot, source)
assert.equal(w.parking.taken.size, w.cars.filter((c) => !!c.parking).length)
console.log(diary(p, w.lots))
const s = parse(JSON.stringify(snapshot(w, new Set(), 2, true)))
const connected = restoreCity(s)
assert.equal(connected.trip.car.id, c.id)
assert.equal(connected.trip.owner.id, p.id)
assert.equal(connected.trip.car.parking.space, slot)
assert(!connected.trip.owner.cab && !connected.trip.owner.visit && !connected.trip.owner.ride)
assert.equal(connected.parking.taken.size, connected.cars.filter((c) => c.parking).length)
assert.equal(restoreCity(parse(JSON.stringify(snapshot(connected, new Set(), 2, true)))).trip.slot, slot)
const u = new Simulation(s.buildings, s.time, s.weather, s.profiles)
u.trip.restore(u, s.away)
assert.equal(u.trip.owner.id, p.id)
assert.equal(u.trip.returnAt, w.trip.returnAt)
assert.equal(u.trip.owner.dest, '舟岚市')
assert.equal(u.trip.car.parking.space.garage, garages[0])
u.speed = 0
u.step(3)
assert.equal(u.trip.remaining, w.trip.remaining)
u.speed = 4
for (let i = 0; i < Math.ceil(425 / 0.65 / 0.8) + 3; i++) u.step(0.2)
assert.equal(u.trip.phase, 'idle')
console.log('Transfer and return OK')

// Let every parked east-side vehicle leave in ordinary traffic. Booking a
// flight must still work, without teleporting a car or borrowing an occupied one.
const empty = new Simulation(sample())
empty.supply.setWeather(empty, 0)
const hasEastCar = () => empty.cars.some((c) => c.parking?.space.garage === garages[1])
for (let i = 0; i < 600 && hasEastCar(); i++) empty.step(1)
assert(!hasEastCar())
const originalSpaces = new Set(empty.parking.taken)
const positions = empty.cars.map((c) => [c.x, c.z])
assert.equal(empty.trip.start(empty), '')
assert.equal(empty.trip.phase, 'pickup')
assert.equal(empty.parking.taken.size, originalSpaces.size + 2)
assert.deepEqual(
  empty.cars.map((c) => [c.x, c.z]),
  positions,
)
empty.trip.release(empty)
assert.deepEqual(empty.parking.taken, originalSpaces)
assert.equal(empty.trip.start(empty), '')
const { pickup, car, owner, slot: destination } = empty.trip
assert.equal(pickup.garage, garages[1])
assert.equal(destination.garage, garages[0])
assert(!car.ev && !car.delivery && !car.parking && empty.reserved(car))
empty.mount(car)
assert.equal(empty.driver, null)
let atEast = false
for (let i = 0; i < 4000 && empty.trip.phase !== 'away'; i++) {
  const { x, z } = car
  empty.step(0.2)
  assert(Math.hypot(x - car.x, z - car.z) < 2.5, 'transfer car jumped')
  assert(!car.onboard && !empty.drivers.book[car.id].order)
  assert(!owner.cab && !owner.ride && !owner.at && !owner.visit)
  if (empty.trip.phase === 'pickup') assert(!owner.hidden)
  if (car.parking?.space === pickup && car.parking.phase === 'park') atEast = true
  if (empty.trip.phase === 'drive') assert(atEast)
}
assert(atEast && empty.trip.phase === 'away')
assert.equal(car.parking.space, destination)
assert.equal(empty.parking.taken.size, empty.cars.filter((c) => c.parking).length)
console.log('PASS empty east garage, cancellation, pickup and airport transfer')
