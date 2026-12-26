import assert from 'node:assert/strict'
import {
  emptyMobility,
  hasDeck,
  isRapid,
  mobilityReason,
  normalizeRapid,
  parseMobility,
  streetSections,
  toggleRapid,
  trafficSample,
} from '../src/mobility.ts'
import { fixedLights, trafficColor, trafficDescription, TrafficFlow } from '../src/trafficFlow.ts'
import { clearOfStreets, frontages, layStreet, parseRoads } from '../src/planning.ts'
import { createRoadNetwork, greenEnd } from '../src/map.ts'
import { Simulation } from '../src/simulation.ts'
import { fresh, parse, restoreCity, snapshot } from '../src/save.ts'

const { roads, mobility: m } = trafficSample()
const decode = (o, lots = []) => parseMobility(o, roads, lots, fixedLights)
const rapid = m.rapid[0],
  raised = m.raised[0]
assert.deepEqual(decode(), emptyMobility())
assert.deepEqual(decode(m), m)
for (const bad of [
  null,
  {},
  [],
  { ...m, bridges: Array(300).fill(m.bridges[0]) },
  { ...m, bridges: [{ x: 399, z: -484 }] },
  { ...m, bridges: [{ x: 370, z: -484 }] },
  { ...m, bridges: [{ x: 480, z: -484 }] },
  { ...m, bridges: [{ x: 400, z: -514 }] },
  { ...m, signals: [{ ...m.signals[0], mode: 'wrong' }] },
  { ...m, signals: [{ x: 480, z: -484, mode: 'east' }] },
  { ...m, rapid: [{ a: rapid.b, b: rapid.a }] },
  { ...m, rapid: [{ a: rapid.a, b: { x: 520, z: -544 } }] },
  { ...m, raised: [{ a: raised.a, b: { x: 480, z: -484 } }] },
  { ...m, raised: [{ a: { x: 420, z: -544 }, b: { x: 420, z: -424 } }] },
  { ...m, raised: [{ a: { x: 490, z: -564 }, b: { x: 490, z: -424 } }] },
  { ...m, raised: [raised, { a: { x: 490, z: -544 }, b: { x: 490, z: -424 } }] },
  { ...m, rapid: [{ a: { x: 420, z: -534 }, b: { x: 520, z: -534 } }] },
  { ...m, rapid: [{}] },
])
  assert.throws(() => decode(bad), Error, JSON.stringify(bad))
for (const k of Object.keys(m)) assert.throws(() => decode({ ...m, [k]: [...m[k], m[k][0]] }))
const blocked = { x: 475, z: -473.5 }
assert.throws(() => decode(m, [blocked]), /地块/)
const noFlyover = frontages(roads, [])
const pads = frontages(roads, [], m.raised)
assert(pads.length && pads.length < noFlyover.length)
assert(pads.every((p) => clearOfStreets(p, m.raised)))
assert(mobilityReason(parseRoads([]), m, [], fixedLights))

// A newly built T must not silently downgrade either half of an express road.
// That would allow a pedestrian to cross illegally after editing or loading.
const split = { x: 450, z: -484 }
const edit = layStreet(roads, [], split, { x: 450, z: -514 })
assert.equal(edit.reason, '')
const next = normalizeRapid(edit.roads, m)
assert.equal(next.rapid.length, 2)
assert(hasDeck(next, split))
assert.deepEqual(parseMobility(m, edit.roads, [], fixedLights), next)
const part = toggleRapid(next, edit.roads, next.rapid[0])
assert(!isRapid(part, next.rapid[0]) && isRapid(part, next.rapid[1]) && hasDeck(part, split))
assert.equal(streetSections(roads, m).length, roads.length + 2)
assert.deepEqual(roads, parseRoads(roads))
const w = new Simulation([], 650, 0, [], undefined, roads, m)
const load = restoreCity(parse(JSON.stringify(snapshot(w, new Set(), 2, true))))
assert.deepEqual(load.mobility, m)
assert.deepEqual(load.roads, roads)
const blank = new Simulation([])
const light = blank.network.nodes.find((n) => fixedLights.includes(n.center) && !n.footbridge)
blank.retime({ ...emptyMobility(), signals: [{ ...light.center, mode: 'east' }] })
assert.equal(greenEnd(light, true, blank.network), 11)
assert.equal(greenEnd(light, true, createRoadNetwork()), 8)
assert.equal(greenEnd(light, true, w.network), 8)
blank.retime(emptyMobility())
assert.equal(greenEnd(light, true, blank.network), 8)
console.log(
  'PASS traffic zoning, invalid imports, split expressway, signals scoped to each city and save round trip',
)

const edge = w.network.edges.find((e) => e.rapid && e.custom)
const traffic = new TrafficFlow()
const car = { from: edge.a, to: edge.b, speed: 0, limit: 10, turn: -1 }
const queue = Array.from({ length: 7 }, () => ({ ...car }))
const sim = {
  t: 0,
  network: w.network,
  cars: [...queue, { ...car, parking: true }, { ...car, delivery: true }, { ...car, wait: 1 }],
  breakfast: { offroad: true },
}
traffic.measure(sim)
const f = traffic.busy
assert.equal(f.count, 7)
assert.equal(f.queue, 7)
assert.equal(trafficDescription(f), '拥堵')
assert.equal(trafficColor(f), 0xff4a37)
assert.match(traffic.summary, /7 辆在途 · 7 辆排队 · 1 段拥堵/)
const score = f.score
for (const c of queue) c.speed = 14.5
traffic.measure(sim)
assert.equal(f.score, score)
sim.t = 2
traffic.measure(sim)
assert.equal(trafficDescription(f), '缓行')
assert.equal(f.queue, 0)
sim.t = 20
traffic.measure(sim)
assert.equal(trafficDescription(f), '畅通')
assert.equal(f.pace, 1)
sim.cars = []
sim.t += 1
traffic.measure(sim)
assert.equal(trafficDescription(f), '空闲')
assert(!traffic.busy)
traffic.measure(blank)
assert(!traffic.byEdge.has(edge))
console.log(
  'PASS live congestion, rapid limits, parking and delivery exclusions, paused clock, decay and graph replacement',
)

// Visit the two decks in ordinary live traffic from a real save, with no
// artificial change to a vehicle's position or the delivery truck's task.
const initial = restoreCity(fresh())
const opened = restoreCity({ ...snapshot(initial, new Set(), 2, true), ...trafficSample() }, initial)
const locations = opened.cars.map((c) => [c.x, c.y, c.z])
const tours = opened.drivers.tourInterchange(opened)
assert.equal(tours.length, 2)
assert(tours.every((c) => !opened.reserved(c) && !c.parking && !c.shuttle && c.id !== 16))
assert.deepEqual(
  opened.cars.map((c) => [c.x, c.y, c.z]),
  locations,
)
const resumed = restoreCity(parse(JSON.stringify(snapshot(opened, new Set(), 2, true))))
assert(resumed.drivers.book[tours[0].id].viaRamp)
let high = 0,
  fast = 0
for (let i = 0; i < 290 && (!high || !fast); i++) {
  resumed.step(1)
  for (const { id } of tours) {
    const c = resumed.cars[id],
      e = resumed.network.byKey.get(c.from.id * 1024 + c.to.id)
    if (e?.raised && c.y > 6.5) high++
    if (e?.custom && e.rapid && c.y < 1) fast++
  }
}
assert(high && fast)
console.log('PASS traffic example, real approaches and both deck heights after reload')
