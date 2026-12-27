import assert from 'node:assert/strict'
import { makeLot, residentsAt, sample as city } from '../src/city.ts'
import { offset, sampleAt } from '../src/curves.ts'
import { between, edges, len, nodes, sample, tideBridge, yieldsToMain } from '../src/map.ts'
import { dist } from '../src/math.ts'
import { gate, parseRoads, sampleStreets } from '../src/planning.ts'
import { snapshot, parse, restoreCity } from '../src/save.ts'
import { choices, shortest, Simulation } from '../src/simulation.ts'

const link = (x, z) => ({ a: gate, b: { x, z } })
const line = [link(480, -484)]
const cross = sampleStreets()
const state = (w) => snapshot(w, new Set(), 2, false)
const load = (w) => restoreCity(parse(JSON.stringify(state(w))))
const edit = (w, roads) => restoreCity({ ...state(w), roads }, w)
const start = (roads, lots = []) => new Simulation(lots, 204, 0, [], undefined, roads)
const at = (w, x, z = -484) => w.network.nodes.find((n) => n.x === x && n.z === z)
const old = start([])
const oldTraffic = old.drivers.save(old)
const original = [...nodes[118].drives]
const east = start(line)
const south = start([link(360, -424)])
const west = east.network.nodes[118]
const head = at(east, 360)
const end = at(east, 480)
const corner = at(south, 360)
const tail = at(south, 360, -424)
assert.notEqual(west, nodes[118])
assert.deepEqual(nodes[118].drives, original)
assert.equal(east.network.edges.length, edges.length + 2)
assert.equal(old.network.edges, edges)
assert.equal(old.network.nodes, nodes)
assert.equal(head.id, corner.id)
assert.equal(end.id, tail.id)
assert.equal(len(head, end), 120)
assert.equal(len(corner, tail), 60)
assert.equal(east.deliveryLane(head, end).span, 120)
assert.equal(south.deliveryLane(corner, tail).span, 60)
assert.equal(east.deliveryLane(head, end).span, 120)
assert.equal(between(head, end).a, head)
assert.equal(between(head, west).bridge, true)
assert.equal(shortest(west, end), head)
assert.equal(shortest(head, west), west)
assert.equal(choices({ from: nodes[117], to: west }).straight, head)
assert(yieldsToMain(west, head))
const middle = sample(west, head, tideBridge.span / 2)
assert(middle.y > 2 && east.network.onBridge(middle))
assert(!old.network.onBridge(middle))
assert(Math.abs(east.network.highway(middle.x, middle.z) - middle.y) < 0.01)
const after = start([])
assert.deepEqual(after.drivers.save(after), oldTraffic)
console.log(
  'PASS independent cities, stable original junctions, bridge grade and instance-specific lane lengths',
)

// Split the road under a moving car. The same numeric lane now describes a
// different place, so both current position and destination must be remapped.
const c = east.cars.find((v) => !v.parking && !east.reserved(v) && v.kind === 0)
Object.assign(c, { from: head, to: end, next: head, goal: end, run: 88, turn: -1, speed: 3 })
east.positionCar(c)
const split = edit(east, cross)
const car = split.cars[c.id]
assert(dist(c, car) < 0.001)
assert.equal(car.from, at(split, 420))
assert.equal(car.to, at(split, 480))
assert.equal(car.goal, at(split, 480))
assert(Math.abs(car.run - 28) < 0.001)
const reloaded = load(split)
for (const v of split.cars) {
  const restored = reloaded.cars[v.id]
  assert(dist(v, restored) < 0.001)
  assert.equal(v.goal.id, restored.goal.id)
}
const joined = edit(split, line)
assert(dist(c, joined.cars[c.id]) < 0.001)
const removed = edit(joined, [])
for (const v of removed.cars) {
  assert(v.from.drives.includes(v.to.id) && v.to.drives.includes(v.next.id))
  assert(!v.from.custom && !v.to.custom)
}
const damaged = state(split).traffic
damaged[c.id].n = split.network.nodes.length
assert.equal(split.drivers.restore(split, damaged), false)
assert.equal(car.to, at(split, 480))
console.log(
  'PASS moving traffic on split, restored, merged and removed roads, invalid routes rejected atomically',
)

// Take the north turn by hand and let the real turning curve return the car
// from the end of the branch. Retain speed and position continuity.
const x = at(split, 420),
  north = at(split, 420, -544)
Object.assign(car, { from: at(split, 360), to: x, next: at(split, 480), goal: north, run: 49, turn: -1 })
split.positionCar(car)
split.mount(car)
assert.equal(split.driver, car)
assert(split.steer('left'))
assert.equal(car.next, north)
split.throttle = 1
let turn = false
for (let i = 0; i < 1200 && car.from !== north; ++i) {
  const p = { x: car.x, z: car.z }
  split.drive(car, 1 / 30)
  if (car.action === '路口掉头') turn = true
  assert(dist(car, p) < 0.3)
}
assert(turn && car.from === north && car.to === x)
assert(split.hasDirectCabRoute(car, x, at(split, 480)))
assert(!split.occupied.has(north.id))
console.log('PASS steering, physical dead-end turn, passenger routing and junction release')

const home = makeLot('villa', 385, -494.5, 990001)
const existing = start(cross, city())
existing.connect([...existing.lots, home])
const resident = existing.people.find((p) => p.home === home)
assert(resident && residentsAt.get(home) === 1)
const again = load(existing)
assert.equal(again.profiles[resident.id].home.id, home.id)
assert.deepEqual(
  again.profiles.map((p) => p.home?.id),
  existing.profiles.map((p) => p.home?.id),
)
existing.rooms.drop(resident)
const from = existing.network.nodes[118]
Object.assign(resident, {
  ...offset(from.center, from.yaw, 3.95, 3.95),
  y: 0.24,
  node: from,
  at: undefined,
  ride: undefined,
  wait: 0,
  route: [],
  back: [],
})
existing.plan(resident, true, home)
assert(resident.route.some((p) => p.x > 310 && p.x < 320))
let height = 0
for (let i = 0; i < 3000 && resident.route.length; i++) {
  existing.walk(resident, 0.1, true)
  height = Math.max(height, resident.y)
}
assert(height > 2.48)
assert.equal(resident.at, home)
assert.equal(resident.node, at(existing, 360))
console.log(
  'PASS new household, stable home on reload, resident crossing the graded bridge and entering the new lot',
)

const shop = { ...makeLot('shop', 475, -473.5, 990002, 2), design: 0 }
const service = start(parseRoads([link(520, -484)]), [shop])
assert(service.breakfast.dispatch(service))
let next = service
let changed = false
for (let i = 0; i < 550 && next.breakfast.phase !== 'unload'; i++) {
  next.step(1)
  if (!changed && next.breakfast.truck.x > 394 && next.breakfast.phase === 'drive') {
    const roads = parseRoads([link(520, -484), { a: { x: 420, z: -484 }, b: { x: 420, z: -544 } }])
    const after = edit(next, roads)
    assert.equal(after.breakfast.cargo, next.breakfast.cargo)
    assert(dist(after.breakfast.truck, next.breakfast.truck) < 0.001)
    next = load(after)
    changed = true
  }
}
assert(changed)
assert.equal(next.breakfast.phase, 'unload')
const truck = next.breakfast.truck
assert.equal(truck.id, 16)
assert(dist(shop, truck) < 14)
assert(dist(sampleAt(next.deliveryLane(truck.from, truck.to), truck.run), truck) < 0.001)
next.mount(truck)
assert.equal(next.driver, null)
next.step(12)
assert(next.breakfast.cold > 0)
for (const b of next.breakfast.batch) assert.equal(b.truck + b.cold + b.served + b.loss, b.total)
console.log(
  'PASS cold-chain delivery on a long block, live rerouting, load, stock conservation and driver lock',
)
