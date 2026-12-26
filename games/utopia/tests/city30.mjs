// Run explicitly with npm run test:city --workspace games/utopia.
// Advance all residents, junctions, stops, workshops and inventories using
// Simulation.step. This is deliberately separate from the board projection.
import assert from 'node:assert/strict'
import { mock } from 'node:test'
import { Simulation } from '../src/simulation.ts'
import { sample } from '../src/city.ts'
import { clockRate, rand } from '../src/math.ts'
import { scenarios } from '../src/balance.ts'
import { commodities } from '../src/supply.ts'

const kind = Number(process.argv[2] ?? 0)
assert([0, 1, 2].includes(kind))
const w = new Simulation(sample(), 0)
const m = w.supply,
  s = m.state
assert(!s.support && w.roadFreight)
const seed = 8171
const forecast = mock.method(Math, 'random', rand(seed))
const start = structuredClone(s)
const series = []
const range = [Infinity, 0]
const initialPopulation = w.people.length
const seen = new Set(),
  served = new Set()
const zeros = () => [0, 0, 0, 0, 0]
const min = zeros().fill(Infinity)
const boardings = new WeakSet()
let busTrips = 0,
  meetings = 0,
  recoveryHours = null
let baseline
let peakAttendance = 0
let peakDebt = 0,
  peakCargo = 0,
  peakGuests = 0,
  lowestFlow = Infinity
const round = (n) => Math.round(n * 1e5) / 1e5
const dt = 1 / clockRate
for (let day = 1; day <= 30; day++) {
  const mean = zeros()
  const stress = day >= 8 && day <= 17
  const prior = { arrived: s.arrived, rides: s.rides, trips: w.drivers.trips, sold: w.breakfast.sold }
  m.guests = kind === 2 && stress ? Math.round(w.people.length * 0.65) : 0
  if (stress) peakAttendance = Math.max(peakAttendance, w.people.length)
  peakGuests = Math.max(peakGuests, m.guests)
  if (kind === 1) s.random = !stress
  for (let minute = 0; minute < 1440; minute++) {
    if (kind === 1 && stress && minute % 180 === 0) w.weather = Math.random() < 0.6 ? 2 : 3
    w.step(dt)
    if (kind === 1 && stress) assert([2, 3].includes(w.weather))
    if (day === 7 && minute === 1439) baseline = s.store.slice()
    if (day >= 18 && recoveryHours === null && s.store.every((v, i) => v >= baseline[i] * 0.99))
      recoveryHours = (day - 18) * 24 + (minute + 1) / 60
    if (minute === 1410) meetings += w.social.events.filter((e) => e.b && e.met).length
    for (const row of w.drivers.book)
      if (row.stops && row.order?.aboard && !boardings.has(row.order)) {
        boardings.add(row.order)
        busTrips++
      }
    assert(!s.support && s.inflow.every((n) => n === 0) && s.outsideEnergy === 0)
    // Every newcomer has an append-only ID and a recorded family. Natural
    // births add real demand without losing any of the original residents.
    if (minute === 0 || minute === 1439) {
      assert.equal(w.people.length, initialPopulation + w.life.events.filter((e) => e.kind === 'birth').length)
      assert.equal(new Set(w.people.map((p) => p.id)).size, w.people.length)
      for (const p of w.people.slice(initialPopulation)) {
        assert.equal(w.life.get(p.id).parents.length, 2)
        assert(w.life.get(p.id).parents.every((id) => w.profiles[id].home === p.home))
      }
    }
    assert.equal(w.people.length, w.profiles.length)
    seen.add(w.weather)
    range[0] = Math.min(range[0], w.people.length)
    range[1] = Math.max(range[1], w.people.length)
    for (let i = 0; i < 5; i++) {
      const v = i === 4 ? s.energy : s.store[i]
      assert(Number.isFinite(v) && v >= 0)
      min[i] = Math.min(min[i], v)
      mean[i] += v / 1440
    }
    const cargo = new Set()
    for (const a of s.cargo) {
      assert(a.car >= 0 && !cargo.has(a.car))
      const c = w.cars[a.car]
      assert(c && !c.delivery && (c.kind === 3 || c.kind === 10))
      cargo.add(c.id)
      served.add(a.site)
    }
    peakCargo = Math.max(peakCargo, cargo.size)
    peakDebt = Math.max(peakDebt, ...m.backlog)
    if (minute % 10 === 0) {
      const flow = w.cars.filter((c) => c.speed > 0.1).length
      lowestFlow = Math.min(flow, lowestFlow)
      for (const p of w.people) {
        if (p.cab) {
          assert(!p.visit && !p.at && !p.ride && p !== w.trip.owner)
          const order = p.cab.ev?.order ?? w.drivers.book[p.cab.id].order
          assert.equal(order?.p, p)
        }
      }
      for (const a of w.breakfast.batch) assert.equal(a.total, a.cold + a.served + a.truck + a.loss)
    }
  }
  series.push(mean)
  console.log(
    'day',
    day,
    JSON.stringify({
      store: mean.map(round),
      backlog: m.backlog.map(round),
      delivered: s.arrived - prior.arrived,
      rides: s.rides - prior.rides,
      trips: w.drivers.trips - prior.trips,
      cafe: w.breakfast.sold - prior.sold,
      cars: s.cargo.map((a) => [a.car, a.site, round(s.mileage - a.sent)]),
      secureHours: round(s.selfHours),
    }),
  )
}
forecast.mock.restore()
const average = (rows) => zeros().map((_, i) => rows.reduce((n, r) => n + r[i], 0) / rows.length)
const first = average(series.slice(0, 7)),
  last = average(series.slice(-7))
const service = s.need.map((v, i) => s.timely[i] / v).concat(s.baseServed / s.baseNeed)
const errors = s.store.map((v, i) => start.store[i] + s.output[i] + s.inflow[i] - s.used[i] - v)
errors.push(start.energy + s.generation + s.outsideEnergy - s.spent - s.spill - s.chargingLoss - s.energy)
errors.push(start.raw + s.collected + s.recycled - s.output[2] * 0.66 - s.output[3] * 0.84 - s.raw)
errors.push(s.purified + s.marine - s.output[1])
const summary = {
  days: 30,
  scenario: scenarios[kind],
  seed,
  weather: [...seen],
  population: range,
  peakGuests,
  labels: [...commodities, '基础供电'],
  service,
  first,
  last,
  min,
  peakDebt,
  backlog: m.backlog,
  imports: s.inflow,
  externalPower: s.outsideEnergy,
  errors,
  arrived: s.arrived,
  delayed: s.late,
  peakCargo,
  lowestFlow,
  rides: s.rides,
  trips: w.drivers.trips,
  handovers: w.drivers.changes,
  batches: w.breakfast.serial,
  sold: w.breakfast.sold,
  robots: m.workerCount,
  serviceHours: s.selfHours,
  meetings,
  busTrips,
  recoveryHours,
}
console.log('CITY30', JSON.stringify(summary))
assert.equal(initialPopulation, 536)
assert.equal(seen.size, 5)
assert.equal(served.size, 4)
assert(busTrips > 0 && meetings > 0 && recoveryHours !== null)
assert(s.transitHours.every((history) => history.length === 7))
if (kind === 2) {
  assert(peakGuests >= 348)
  assert.equal(peakGuests, Math.round(peakAttendance * 0.65))
}
assert(
  service.every((v, i) => v >= [0.99, 1, 0.99, 0.99, 1][i] - 1e-9),
  'on-time service',
)
assert(
  first.every((v, i) => v <= last[i] + 1e-4),
  'last week below first week',
)
assert(
  m.backlog.every((v) => v < 1e-6),
  'unresolved backlog',
)
assert(
  errors.every((x) => Math.abs(x) < 0.0001),
  'material or energy imbalance',
)
assert(
  s.arrived > 0 &&
    s.rides > 0 &&
    w.drivers.trips > 0 &&
    w.breakfast.sold > 0 &&
    m.workerCount > 0 &&
    lowestFlow > 0,
)
console.log('PASS 30 full days with no external supplies')
