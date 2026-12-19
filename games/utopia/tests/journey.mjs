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
