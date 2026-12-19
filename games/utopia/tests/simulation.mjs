import { moon } from '../src/curves.ts'
import { between } from '../src/map.ts'
import { fleet } from '../src/fleet.ts'
import { Simulation } from '../src/simulation.ts'
import { sample, check, makeLot } from '../src/city.ts'
import { rail, length, stations, highway, nodes, edges, signalized, green } from '../src/map.ts'
import { dist } from '../src/math.ts'
import { fresh, parse } from '../src/save.ts'
import assert from 'node:assert/strict'
const lots = sample()
assert.equal(lots.length, 432)
for (let l of lots) assert.equal(check(l, lots), '')
assert.ok(check(makeLot('park', 0, 0, 999), lots))
assert.ok(check(makeLot('tower', -15, -1, 999), lots))
assert.ok(check(makeLot('twin', 35, -32, 999), lots))
assert.equal(check(makeLot('park', -15, -1, 999), []), '')
assert.deepEqual(parse(JSON.stringify(fresh())).buildings, lots)
assert.throws(() => parse('{"format":"TINY-01","buildings":[null]}'))
for (let d = 0; d <= length; d += 0.3) {
  const step = dist(rail(d), rail(d + 0.25))
  assert.ok(Math.abs(step - 0.25) < 0.01)
}
const controlled = nodes.filter(signalized)
assert.equal(controlled.length, 14)
assert.equal(
  controlled.reduce((a, n) => a + n.next.length, 0),
  54,
)
for (const n of nodes) {
  for (let sec = 0; sec < 26; sec += 0.25) {
    const ew = green(n, sec, true),
      ns = green(n, sec, false)
    if (signalized(n)) assert.ok(!ew || !ns)
    else assert.ok(ew && ns, 'unlit junction with a hidden red light')
  }
}
let localCrossings = 0,
  yields = 0
const sim = new Simulation(lots),
  v = sim.cars.map(() => 0),
  p = sim.people.map(() => 0)
let bad = 0,
  closest = 20,
  badPair = [],
  near = 0,
  stopped = 0,
  minFlow = 106,
  minRail = 1000,
  offRoad = 0
const roundVisits = new Set(),
  cornerVisits = new Set(),
  bridgeTrips = new Set(),
  pavement = new Set()
const visits = sim.trains.map(() => new Set())
const buses = sim.cars.filter((c) => c.shuttle)
assert.equal(buses.length, 2)
const busStops = buses.map(() => [])
let collisions = 0,
  first = null
function touch(a, b) {
  const u = Math.cos(a.a - b.a),
    v = Math.sin(a.a - b.a)
  const [, la, wa] = fleet[a.kind],
    [, lb, wb] = fleet[b.kind]
  const x = a.x - b.x,
    z = a.z - b.z
  function separated(angle, along, across, len, width) {
    const X = Math.cos(angle),
      Z = Math.sin(angle)
    return (
      Math.abs(x * X - z * Z) * 2 > along + len * Math.abs(u) + width * Math.abs(v) ||
      Math.abs(x * Z + z * X) * 2 > across + len * Math.abs(v) + width * Math.abs(u)
    )
  }
  return !(separated(a.a, la, wa, lb, wb) || separated(b.a, lb, wb, la, wa))
}
for (let i = 0; i < Math.ceil(990 / 0.65 / 0.1); i++) {
  const before = sim.people.map((o) => ({ x: o.x, z: o.z }))
  sim.step(0.1)
  buses.forEach((c, j) => {
    if (c.wait <= 0) return
    const station = c.to.x === 183 ? 'air' : 'town'
    const last = busStops[j].at(-1)
    if (last !== station) busStops[j].push(station)
    assert.ok(
      station === 'air'
        ? Math.hypot(c.x - 276.44, c.z + 10.25) < 0.3
        : Math.hypot(c.x - 93.25, c.z - 45.44) < 0.3,
    )
  })
  for (const id of sim.crossing) {
    assert.ok(!sim.occupied.has(id), 'car and pedestrian reserved the same intersection')
    if (!signalized(nodes[id])) localCrossings++
  }
  let flow = 0
  for (let a of sim.cars) {
    const e = between(a.from, a.to)
    assert.ok(!e?.walkOnly)
    if (a.turn > 0) {
      if (a.to.rotary) {
        roundVisits.add(a.to.id)
        assert.ok(dist(a, a.to.center) > 4.5, 'cut across landscaped island')
      }
      if (a.to.fillet) cornerVisits.add(a.to.id)
    }
    if (e && moon(e.a, e.b) && a.run > 40 && a.run < 80) bridgeTrips.add(a.id)
    if (a.action === '等红灯') assert.ok(signalized(a.to))
    if (a.action === '礼让行人' && !signalized(a.to)) yields++
    if (a.speed > 0.1) flow++
    v[a.id] += a.speed * 0.1
    if (!Number.isFinite(a.x + a.z + a.y)) bad++
    for (let j = a.id + 1; j < sim.cars.length; j++) {
      const b = sim.cars[j]
      if (Math.abs(a.x - b.x) > 5 || Math.abs(a.z - b.z) > 5) continue
      let d = Math.hypot(a.x - b.x, a.z - b.z, a.y - b.y)
      if (d < closest) {
        closest = d
        badPair = [i, a.id, b.id, a.x, a.z, b.x, b.z]
      }
      if (d < 1.55) near++
      if (d < 4.65 && Math.abs(a.y - b.y) < 1.55 && touch(a, b)) {
        collisions++
        first ??= [i, ...[a, b].map((c) => [c.id, c.kind, c.from.id, c.to.id, c.run, c.x, c.z, c.turn, c.a])]
      }
    }
  }
  for (const a of sim.people) {
    if (a.z > 23 && a.z < 35 && Math.abs(a.x + 90) < 4.5) pavement.add(a.id)
    p[a.id] += dist(before[a.id], a)
    if (!Number.isFinite(a.x + a.z + a.y)) bad++
    if (!a.speed) stopped++
  }
  for (const train of sim.trains) {
    if (train.hold > 0) visits[train.id].add(train.station)
    for (const b of sim.trains)
      if (b !== train && ((!train.north && !b.north) || train.north === b.north))
        minRail = Math.min(minRail, dist(train, b))
  }
  if (i % 10 === 0) minFlow = Math.min(minFlow, flow)
}
console.log('Street coverage', {
  rotaries: roundVisits.size,
  curvedCorners: cornerVisits.size,
  moonBridgeCars: bridgeTrips.size,
  promenadeWalkers: pavement.size,
})
assert.equal(roundVisits.size, nodes.filter((n) => n.rotary).length)
assert.equal(cornerVisits.size, nodes.filter((n) => n.fillet).length)
assert.ok(bridgeTrips.size > 2 && pavement.size > 0)
assert.ok(visits.every((s, i) => s.size === (i < 3 ? 3 : 5)))
console.log('A1 stops', JSON.stringify(busStops))
assert.ok(busStops.every((v) => v.length >= 4))
assert.equal(bad, 0)
assert.equal(near, 0)
assert.equal(collisions, 0, JSON.stringify(first))
const empty = new Simulation([])
assert.deepEqual(
  sim.people.map((a) => a.name),
  empty.profiles.map((a) => a.name),
)
assert.ok(minRail > 27)
assert.ok(localCrossings > 0 && yields > 0)
assert.ok(minFlow >= 15)
assert.ok(v.every((t) => t > 5))
// Remote workers need not leave their homes simply to satisfy a movement quota.
const still = sim.people.filter((a) => p[a.id] <= 1)
assert.ok(still.every((a) => a.home && (a.at || a.route.length) && a.log.length))
assert.ok(still.length < sim.people.length * 0.14)
assert.ok(stopped > 0)
sim.speed = 0
const t0 = sim.t
sim.step(2)
assert.equal(sim.t, t0)
sim.speed = 4
sim.locked = true
const m = sim.minutes
sim.step(0.25)
assert.equal(m, sim.minutes)
assert.ok(Math.abs(sim.t - t0 - 1) < 0.0001)
console.log(
  JSON.stringify({
    plots: lots.length,
    roadSegments: edges.length,
    intersections: nodes.length,
    signalized: controlled.length,
    localCrossingSamples: localCrossings,
    yieldSamples: yields,
    track: length,
    stops: visits.map((s) => s.size),
    minRail,
    minFlow,
    closest,
    collisions,
    first,
    near,
    badPair,
    minDriving: Math.min(...v),
    minWalking: Math.min(...p),
  }),
)
