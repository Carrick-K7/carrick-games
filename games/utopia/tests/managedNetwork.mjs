import assert from 'node:assert/strict'
import { deck, protectedRoad } from '../src/bridges.ts'
import { makeLot } from '../src/city.ts'
import { margin, sampleAt } from '../src/curves.ts'
import { between, createRoadNetwork, green, greenEnd, nodes, signalized } from '../src/map.ts'
import { dist } from '../src/math.ts'
import { emptyMobility, trafficSample } from '../src/mobility.ts'
import { cost, routing, shortest, speedFactor } from '../src/roadRouting.ts'
import { parse, restoreCity, snapshot } from '../src/save.ts'
import { Simulation } from '../src/simulation.ts'

const { roads, mobility } = trafficSample()
const home = makeLot('villa', 445, -473.5, 910801, 2)
const w = new Simulation([home], 600, 0, [], undefined, roads, mobility)
const network = w.network
const at = (x, z) => network.nodes.find((n) => n.x === x && n.z === z)
const cross = at(420, -484),
  end = at(520, -484),
  west = at(360, -484)
const north = at(420, -544),
  south = at(420, -424)
const up = at(480, -544),
  down = at(480, -424)
const rapid = between(cross, end)
const viaduct = between(up, down)
assert(rapid.rapid && !rapid.raised)
assert(north.footbridge && cross.footbridge && end.footbridge)
assert.equal(new Set([north.footbridge, cross.footbridge, end.footbridge]).size, 3)
assert.equal(speedFactor(cross, end), 1.45)
assert(cost(cross, end) < rapid.span)
assert(viaduct.raised && !viaduct.rapid)
assert(up.drives.includes(down.id) && down.drives.includes(up.id))
assert(!up.next.includes(down.id) && !down.next.includes(up.id))
assert.equal(speedFactor(up, down), 1.7)
assert.equal(w.route({ from: north, to: up, goal: south }), down)
assert.equal(shortest(up, down), north)
assert.equal(routing(network).routeDist[up.id][down.id], 240)
assert.equal(network.hub({ x: 479, z: -473.5 }), end)
assert.equal(network.highway(480, -484), 0)
assert.equal(at(480, -484), undefined)
for (const [a, b] of [
  [up, down],
  [down, up],
]) {
  const lane = w.deliveryLane(a, b)
  assert.equal(sampleAt(lane, margin(a)).y, 0)
  assert.equal(sampleAt(lane, lane.span - margin(b)).y, 0)
  for (let d = 30; d <= lane.span - 30; d++) assert(sampleAt(lane, d).y > 6.74)
}
console.log('PASS separated ground and elevated paths, time costs, approach gradients and surface frontage')

// A bridge reallocates the pedestrian interval, but both changes of direction
// retain a full all-red second. Measure all 26 seconds away from the boundaries.
function times(n, network) {
  let ew = 0,
    ns = 0,
    stopped = 0
  for (let i = 0; i < 26; ++i) {
    const t = i + 0.25 - n.id * 2.1
    const horizontal = green(n, t, true, network)
    const vertical = green(n, t, false, network)
    assert(!(horizontal && vertical))
    if (horizontal) ew++
    else if (vertical) ns++
    else stopped++
  }
  return [ew, ns, stopped]
}
assert(signalized(cross, network) && signalized(south, network))
assert(!signalized(north, network))
assert.deepEqual(times(cross, network), [16, 8, 2])
assert.deepEqual(times(south, network), [8, 8, 10])
const original = nodes.find((n) => signalized(n) && !n.footbridge)
const managed = (mode) =>
  createRoadNetwork([], {
    ...emptyMobility(),
    signals: [{ ...original.center, mode }],
  })
const eastGreen = managed('east'),
  northGreen = managed('north')
assert.deepEqual(times(original, eastGreen), [11, 5, 10])
assert.deepEqual(times(original, northGreen), [5, 11, 10])
assert.equal(greenEnd(original, true), 8)
assert.deepEqual(times(original, eastGreen), [11, 5, 10])
assert.deepEqual(times(original, createRoadNetwork()), [8, 8, 10])
const untreated = createRoadNetwork(roads)
assert(
  !signalized(
    untreated.nodes.find((n) => n.x === 420 && n.z === -484),
    untreated,
  ),
)
assert.equal(untreated.edges.filter((e) => e.custom && (e.raised || e.rapid)).length, 0)
console.log('PASS independent signal timings in both districts, pedestrian windows and all-red clearance')

const car = w.cars.find((v) => !w.reserved(v) && !v.parking && v.kind === 0)
w.mount(car)
w.throttle = 1
Object.assign(car, {
  from: west,
  to: cross,
  next: end,
  goal: end,
  run: w.deliveryLane(west, cross).span - margin(cross),
  turn: -1,
  speed: 0,
  wait: 0,
})
w.positionCar(car)
w.t = 26 * 20 + 17.5 - cross.id * 2.1
w.drive(car, 0.05)
assert.equal(car.action, '等红灯')
assert(!w.junctionBusy(cross.id))
w.t += 9
w.drive(car, 0.05)
assert(w.junctionBusy(cross.id))
for (let i = 0; i < 220 && car.turn >= 0; i++) w.drive(car, 0.05)
assert(car.from === cross && car.to === end)
for (let i = 0; i < 50; i++) w.drive(car, 0.05)
assert(car.speed > car.limit * 1.3)
assert.equal(car.action, rapid.rapid)

Object.assign(car, { from: up, to: down, next: south, goal: south, run: margin(up), speed: 4, turn: -1 })
w.positionCar(car)
const below = sampleAt(w.deliveryLane(up, down), 60)
w.walker = { x: below.x, z: below.z }
let climb = false,
  descent = false,
  clearance = false
for (let i = 0; i < 700 && car.turn < 0; ++i) {
  const prev = { ...car }
  w.drive(car, 0.04)
  assert(dist(prev, car) < 0.55 && Math.abs(car.y - prev.y) < 0.22)
  if (car.slope > 0.05) climb = true
  if (car.slope < -0.05) descent = true
  if (!clearance && car.run >= 60) {
    assert(car.y > 6.8 && car.speed > car.limit * 1.5)
    assert.equal(car.action, '高架行驶')
    const saved = parse(JSON.stringify(snapshot(w, new Set(), 2, false)))
    const resumed = restoreCity(saved)
    const copy = resumed.cars[car.id]
    assert(between(copy.from, copy.to).raised)
    assert(Math.abs(copy.y - car.y) < 0.001 && dist(copy, car) < 0.001)
    assert.deepEqual(times(resumed.network.nodes[cross.id], resumed.network), [16, 8, 2])
    clearance = true
  }
}
assert(climb && descent && clearance && car.turn >= 0)
console.log('PASS actual signal stop and release, rapid travel, car above a pedestrian, save at deck height')

// Cross the east arm from the north pavement, use both lifts and arrive at
// the front door without visiting a single street-level point on the lanes.
const p = w.people.find((p) => p.home === home)
w.rooms.drop(p)
Object.assign(p, {
  x: cross.x + 3.94,
  z: cross.z - 3.94,
  y: 0.24,
  node: cross,
  wait: 0,
  at: undefined,
  ride: undefined,
  route: [],
  back: [],
})
w.plan(p, true, home)
assert.equal(p.route.filter((q) => q.shaft).length, 2)
assert(p.route.some((q) => q.bridge === cross.footbridge && q.level === deck))
assert(!p.route.some((q) => q.cross === cross.id))
let overhead = false
for (let i = 0; i < 2000 && p.route.length; i++) {
  w.t += 0.04
  w.walk(p, 0.04)
  if (protectedRoad(p, network)) {
    assert.equal(p.y, deck)
    overhead = true
  }
}
assert(overhead && p.at === home)
console.log('PASS resident itinerary across an upgraded rapid road via two lifts and a protected deck')
