import assert from 'node:assert/strict'
import { fresh, restoreCity, parse, snapshot } from '../src/save.ts'
import { civic, civicKinds, check } from '../src/city.ts'
import { planServices, civicPanel } from '../src/civicPanel.ts'
import { rescueKinds, services, serviceCoverage } from '../src/civic.ts'
const raw = (w) => snapshot(w, new Set(), 2, true)
const load = (o) => restoreCity(parse(JSON.stringify(o)))
const old = raw(restoreCity(fresh()))
delete old.civic
let w = load(old)
const access = () => services.map((k) => serviceCoverage(w, k).covered)
const start = access()
assert.equal(w.services.state.next, 1)
assert.equal(w.cars.filter((c) => c.response).length, 0)
assert(!civicPanel(w, true, '').includes('sos-build'))
const lots = planServices(w)
const added = lots.slice(w.lots.length)
assert.deepEqual(
  added.map((l) => l.kind),
  civicKinds,
)
for (const l of added)
  assert(
    !check(
      l,
      lots.filter((other) => l !== other),
      w.roads,
      false,
      w.mobility.raised,
    ),
  )
w.connect(lots)
assert(access().every((n, i) => n > start[i]))
assert.deepEqual(planServices(w), w.lots)
const roles = () => w.jobs.filter((l) => civic(l.kind)).map((l) => w.people.find((p) => p.work === l)?.job)
assert.deepEqual(roles(), ['急诊医生', '消防员', '社区民警', '教师'])
const initialJobs = roles()
w = load(raw(w))
assert.deepEqual(roles(), initialJobs)
assert.equal(w.cars.filter((c) => c.response).length, 9)
w.services.state.automatic = false
for (const kind of rescueKinds) {
  const call = w.services.open(w, kind)
  assert.equal(call.stage, 1)
  assert.equal(w.cars[call.car].response, kind)
  assert.equal(w.services.current(w.cars[call.car]), call)
}
const busy = raw(w)
busy.civic.calls[1].car = busy.civic.calls[0].car
assert.throws(() => load(busy), /公共服务/)
const phases = Object.fromEntries(rescueKinds.map((k) => [k, new Set()]))
for (let i = 0; i < 421 && w.services.state.calls.length; i++) {
  for (const c of w.services.state.calls) phases[c.kind].add(c.stage)
  w.step(1)
  if (i === 4 || i === 19) {
    const state = w.services.snapshot()
    w = load(raw(w))
    assert.deepEqual(w.services.snapshot(), state)
  }
}
for (const kind of rescueKinds) assert.deepEqual([...phases[kind]], [1, 2, 3])
assert.equal(w.services.state.history.length, 3)
assert(w.services.state.history.every((c) => c.ok && c.exercise && !c.expense))
assert.equal(w.services.state.total, 0)
console.log(
  'Service drills, interrupted twice',
  w.services.state.history.map((c) => [c.kind, c.elapsed]),
)

const schoolCity = load(old)
schoolCity.connect(planServices(schoolCity))
schoolCity.services.state.automatic = false
schoolCity.life.advance(schoolCity, 32)
const pupil = schoolCity.people.find((p) => p.school?.kind === 'school')
assert(pupil && pupil.age >= 6 && pupil.age < 18)
schoolCity.setTime(640)
schoolCity.step(1)
assert.equal(pupil.at, pupil.school)
assert.match(pupil.action, /上课/)
schoolCity.setTime(1140)
schoolCity.step(1)
assert.equal(pupil.at, pupil.home)

const emergency = load(old)
emergency.connect(planServices(emergency))
const svc = emergency.services
svc.state.timer = 0.1
emergency.step(0.2)
assert.equal(svc.state.calls.length, 1)
assert(!svc.state.calls[0].exercise)
const fire = svc.open(emergency, 'fire', false)
assert.equal(fire.stage, 1)
assert(emergency.reserved(emergency.cars[fire.car]))
const station = emergency.lots.find((l) => l.id === fire.station)
const oldCar = emergency.cars[fire.car]
emergency.connect(emergency.lots.filter((l) => l !== station))
assert.equal(fire.stage, 0)
assert.equal(fire.car, -1)
assert(!svc.current(oldCar))
assert(!oldCar.response)
emergency.connect([...emergency.lots, station])
emergency.step(0.2)
assert.equal(fire.stage, 1)
const next = svc.open(emergency, 'fire')
assert.equal(next.stage, 0, 'station already in use')
const closed = load(old)
const real = closed.services
const home = closed.people.find((p) => p.home && closed.money.account(p.id).cash > 5000).home
const danger = real.open(closed, 'police', false, home.id)
assert.equal(danger.stage, 0)
const account = closed.money.account(danger.resident)
const cash = account.cash
assert(cash >= 800)
real.tick(closed, 421)
assert.equal(account.cash, cash - 800)
assert.equal(real.state.costs, 800)
assert.equal(real.state.lost, 1)
assert(!real.state.history[0].ok)
assert.deepEqual(load(raw(closed)).services.snapshot(), real.snapshot())
const town = load(old)
town.connect(planServices(town))
const covered = () => serviceCoverage(town, 'fire').ratio
const normal = covered()
town.money.set('services', 0)
assert.equal(covered(), normal)
town.life.advance(town, 1)
assert(covered() < normal)
town.money.set('services', 150)
town.life.advance(town, 1)
assert(covered() > normal)
console.log('Schools, budget, station edits, automatic alerts and losses passed')

// A crowded lunch used to put two waiting guests at exactly the same coordinate.
const lunch = load(old)
lunch.life.advance(lunch, 8)
let visits = 0
for (const t of [752, 816, 822, 877, 974]) {
  lunch.setTime(t)
  lunch.step(8)
  for (const patrons of lunch.rooms.blocks.values()) {
    const guests = [...patrons].map((p) => p.visit).filter((v) => v && !v.waiting && !v.leaving && v.still)
    for (const [i, a] of guests.entries()) {
      visits++
      assert(Number.isFinite(a.x + a.z))
      for (const b of guests.slice(i + 1))
        if (a.unit === b.unit && a.floor === b.floor)
          assert(Math.hypot(a.x - b.x, a.z - b.z) > 0.31, 'two guests share the same space')
    }
  }
}
assert(visits > 300)
console.log('Indoor spacing checked', visits)
