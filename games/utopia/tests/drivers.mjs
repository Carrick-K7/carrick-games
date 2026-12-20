import assert from 'node:assert/strict'
import { Simulation } from '../src/simulation.ts'
import { sample } from '../src/city.ts'
import { snapshot, parse, restoreCity } from '../src/save.ts'
import { unitCount } from '../src/units.ts'
import { nodes } from '../src/map.ts'

const w = new Simulation(sample(), 235, 3)
w.supply.setWeather(w, 3)

function checkCity(world) {
  const households = new Set(),
    passengers = new Set(),
    spaces = new Set()
  const bookings = []
  assert(world.drivers.owners.size > 90)
  for (const c of world.cars) {
    const r = world.drivers.book[c.id]
    if (c.parking) {
      assert(!spaces.has(c.parking.space))
      spaces.add(c.parking.space)
      assert(world.parking.taken.has(c.parking.space))
    }
    if (r.owner) {
      const key = r.owner.home.id + '-' + (r.owner.id % unitCount(r.owner.home))
      assert(!households.has(key))
      households.add(key)
      assert.equal(world.drivers.owners.get(r.owner.id), c)
    }
    const o = c.ev?.order ?? r.order
    if (!o) continue
    assert(world.reserved(c) && !c.delivery && !c.parking)
    const p = o.p
    assert.equal(p.cab, c)
    assert(!passengers.has(p.id) && !p.at && !p.visit && !p.ride && p !== world.trip.owner)
    assert(!world.rooms.visitors.has(p))
    passengers.add(p.id)
    assert.equal(p.hidden, o.aboard)
    if (o.aboard) {
      assert.equal(p.x, c.x)
      assert.equal(p.z, c.z)
      if (!c.ev) assert.equal(c.onboard, p)
    }
    const mode = c.ev ? 'robotaxi' : r.stops ? 'bus' : c.kind === 1 ? 'taxi' : 'family'
    if (mode === 'family') assert.equal(r.owner, p)
    bookings.push([mode + (o.aboard ? '-ride' : '-wait'), c.id, p.id, o.pickup.id, o.drop.id, p.goal.id])
  }
  assert.equal(passengers.size, world.people.filter((p) => p.cab).length)
  assert.equal(households.size, world.drivers.owners.size)
  return bookings
}
function state(world) {
  return parse(JSON.stringify(snapshot(world, new Set(), 2, true)))
}
const checks = new Set()
let malformed,
  alighted = false
const codes = ['bus', 'family', 'taxi', 'robotaxi'].flatMap((n) => [n + '-ride', n + '-wait'])
for (let second = 0; second < 1800; second++) {
  w.step(1)
  const before = checkCity(w)
  const first = before.filter((row) => !checks.has(row[0]))
  if (!first.length) continue
  for (const [key] of first) checks.add(key)
  const data = state(w)
  const after = restoreCity(data)
  assert.deepEqual(checkCity(after), before)
  for (const c of w.cars) {
    const d = after.cars[c.id]
    assert(Math.hypot(d.x - c.x, d.z - c.z) < 0.001, 'moved car ' + c.id)
    assert.equal(after.drivers.book[c.id].owner?.id, w.drivers.book[c.id].owner?.id)
  }
  assert.equal(after.drivers.changes, w.drivers.changes)
  assert.equal(after.drivers.trips, w.drivers.trips)
  if (before.length >= 2) malformed = data.traffic
  for (const [, id] of before) {
    after.mount(after.cars[id])
    assert.equal(after.driver, null)
  }
  const city = restoreCity(state(after))
  assert.deepEqual(checkCity(city), before)
  const autonomous = city.supply.state.rides,
    privateTrips = city.drivers.trips
  city.setTime(500)
  assert.deepEqual(checkCity(city), [])
  assert.equal(city.supply.state.rides, autonomous)
  assert.equal(city.drivers.trips, privateTrips)
  const bus = first.find(([kind]) => kind === 'bus-ride')
  if (bus) {
    const [, id, rider, , drop] = bus
    const p = after.profiles[rider],
      c = after.cars[id],
      r = after.drivers.book[id]
    const stop = c.goal
    assert.equal(stop.id, drop)
    for (let i = 0; i < 2000 && p.cab === c; i++) after.step(0.1)
    assert.notEqual(p.cab, c)
    assert(!c.onboard && !r.order)
    assert.equal(c.goal, nodes[r.stops[r.stop]])
    assert.equal(r.previous, drop)
    alighted = true
  }
  after.step(0.1)
  checkCity(after)
  if (checks.size === codes.length) break
}
assert.deepEqual([...checks].sort(), codes.sort())
assert(alighted)
assert(malformed)
const fresh = new Simulation(sample(), 235, 3)
const initial = fresh.drivers.save(fresh)
for (const damage of [
  (rows) => {
    rows[0].n = nodes.length
  },
  (rows) => {
    rows.find((r) => r.a).a.i = 999999
  },
  (rows) => {
    const [a, b] = rows.filter((r) => r.a)
    b.a.i = a.a.i
  },
  (rows) => {
    const [a, b] = rows.filter((r) => r.q)
    Object.assign(b, { q: a.q, f: a.f, t: a.t, n: a.n })
  },
]) {
  const rows = structuredClone(malformed)
  damage(rows)
  assert.equal(fresh.drivers.restore(fresh, rows), false)
  assert.deepEqual(fresh.drivers.save(fresh), initial)
}
const empty = new Simulation([], 0, 0)
for (const world of [empty, w]) {
  const truck = world.cars[16]
  assert(world.reserved(truck))
  world.mount(truck)
  assert.equal(world.driver, null)
  assert(!world.drivers.book[truck.id].order && !world.drivers.book[truck.id].owner)
}
console.log(
  'PASS unique owners, reserved vehicles, eight rider states, bus alighting, repeated JSON restore, seek and damaged traffic',
)
