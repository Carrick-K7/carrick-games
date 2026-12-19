import assert from 'node:assert/strict'
import { mock } from 'node:test'
import { nodes, edges, west, east, signalized, hub } from '../src/map.ts'
import { dist, rand } from '../src/math.ts'
import { banks } from '../src/valley.ts'
import { garages, slotCount } from '../src/parking.ts'
import { sample, capacity, population } from '../src/city.ts'
import { Simulation } from '../src/simulation.ts'
import { fresh, parse, snapshot } from '../src/save.ts'

function area(poly) {
  return (
    Math.abs(
      poly.reduce((total, [x, z], i) => {
        const [a, b] = poly[(i + 1) % poly.length]
        return total + x * b - z * a
      }, 0),
    ) / 2
  )
}
const core = area(west) + area(east)
const land = core + banks.map(area).reduce((a, b) => a + b)
assert.ok(Math.abs(land / core - 4) < 0.0001)
assert.equal(nodes.filter(signalized).length, 14)
assert.equal(nodes.filter((n) => n.rotary).length, 6)
const town = sample()
const valley = town.slice(124, 426)
assert.equal(valley.length, 302)
assert.equal(valley.filter((l) => l.kind === 'villa').length, 145)
assert.equal(valley.filter((l) => l.kind === 'flats').length, 75)
assert.equal(slotCount, 50)
const old = {
  ...fresh(),
  north: undefined,
  buildings: town.slice(0, 124).map((l) => (l.kind === 'flats' ? { ...l, h: l.growth ? 10 : 18 } : l)),
}
const migrated = parse(JSON.stringify(old))
assert.equal(migrated.buildings.length, town.length)
assert.ok(migrated.buildings.filter((l) => capacity(l)).every((l) => l.h <= 6.3))
const blank = parse(JSON.stringify({ ...old, buildings: [] }))
assert.equal(blank.buildings.length, 0)
assert.equal(new Simulation(blank.buildings).people.length, 8)
console.log('PASS north land and save migration', {
  core,
  land,
  nodes: nodes.length,
  links: edges.length,
  vehicle: edges.filter((e) => !e.walkOnly).length,
})

const w = new Simulation(town, 235)
const people = w.people.filter((p) => p.farm === undefined)
assert.equal(w.people.length, 536)
assert.ok(w.people.every((p) => p.home && p.work && p.log.length))
assert.equal(population(w.lots), people.length)
assert.ok(w.people.every((p) => p.hidden))

// The old grid address of junction 127 is 40 m from its actual pavement.
// A passenger standing at the destination cannot hail a ride back to it.
const resident = people.find((p) => p.id === 199)
const junction = hub(resident.work)
assert.ok(dist(junction, junction.center) > 30)
const waiting = {
  ...resident,
  ...junction.center,
  y: 0.24,
  hidden: false,
  at: undefined,
  visit: undefined,
  goal: resident.work,
  route: Array(12).fill(junction.center),
}
assert.equal(w.fleet.eligible(w, waiting), undefined)
assert.equal(w.fleet.eligible(w, { ...waiting, goal: resident.home }).pickup, junction)

// At the seaside park, approaching from the wrong side forces the car away
// from the shop and into the expressway queue. The opposite approach works.
const park = nodes[45]
const shop = nodes[11]
assert.equal(w.hasDirectCabRoute({ from: nodes[4], to: park }, park, shop), false)
assert.equal(w.hasDirectCabRoute({ from: nodes[50], to: park }, park, shop), true)

// Reproduce the changing forecast that used to strand one person overnight.
const forecast = mock.method(Math, 'random', rand(10))
const skies = new Set()
const parks = new Set(),
  entered = new Set(),
  left = new Set(),
  walked = new Set(),
  phases = new Map()
let peak = 0,
  parkedPeak = 0,
  worst = Infinity
for (let i = 0; i < Math.ceil(1440 / 0.65 / 0.2); i++) {
  w.step(0.2)
  skies.add(w.weather)
  const reserved = new Set()
  let moving = 0,
    count = 0,
    visible = 0
  for (const p of w.people) {
    if (!p.hidden) visible++
    if (p.speed > 0.01) walked.add(p.id)
  }
  peak = Math.max(peak, visible)
  for (const c of w.cars) {
    if (c.speed > 0.1) moving++
    const m = c.parking
    const last = phases.get(c.id)
    if (m) {
      assert.ok(!reserved.has(m.space))
      reserved.add(m.space)
      if (m.phase === 'park') {
        count++
        if (last === 'enter') {
          entered.add(c.id)
          parks.add(m.space.garage)
        }
      }
    } else if (last === 'exit') left.add(c.id)
    phases.set(c.id, m?.phase)
  }
  parkedPeak = Math.max(parkedPeak, count)
  if (i > 60) worst = Math.min(worst, moving)
}
forecast.mock.restore()
assert.equal(skies.size, 5)
assert.ok(w.supply.state.rides > 0)
const returned = people.filter((p) => p.at === p.home && p.hidden).length
console.log('DAY cycle', {
  peak,
  returned,
  travellers: walked.size,
  parkedPeak,
  arrivals: entered.size,
  departures: left.size,
  garagesUsed: parks.size,
  minFlow: worst,
})
assert.equal(garages.length, parks.size)
assert.ok(entered.size > 15 && left.size > 15 && worst > 20)
const outside = people.filter((p) => p.at !== p.home || !p.hidden)
assert.equal(returned, people.length, 'Still out: ' + outside.map((p) => p.id + ' ' + p.action).join(', '))
assert.ok(w.homes.every((l) => population([l]) <= capacity(l)))
const state = parse(JSON.stringify(snapshot(w, new Set([34, 313, 410]), 2, true)))
assert.deepEqual(state.favorites, [34, 313, 410])
const resumed = new Simulation(state.buildings, state.time, state.weather, state.profiles)
assert.deepEqual(
  resumed.people.map((p) => [p.id, p.home.id, p.work.id]),
  w.people.map((p) => [p.id, p.home.id, p.work.id]),
)
const removed = resumed.profiles[34].home
resumed.connect(resumed.lots.filter((l) => l !== removed))
assert.ok(resumed.people.every((p) => p.home && p.home !== removed))
assert.equal(resumed.people.length, w.people.length)
console.log('PASS routines, parking, stable households, favorites and rehousing')
