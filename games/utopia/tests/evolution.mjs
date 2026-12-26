import assert from 'node:assert/strict'
import { fresh, restoreCity, parse, snapshot, encode } from '../src/save.ts'
import { capacity } from '../src/city.ts'
import { populationLimit } from '../src/households.ts'
import { charters } from '../src/era.ts'
import { annex } from '../src/annex.ts'
import { EraPanel } from '../src/eraPanel.ts'
import { navigate } from '../src/navigation.ts'
import { LifePanel } from '../src/lifePanel.ts'
const state = () => snapshot(w, new Set([13]), 2, true)
let w = restoreCity(fresh())
const founder = w.life.featured(w)
w.life.meet(w, founder)
w.era.begin(w)
for (const [i, c] of charters.entries()) {
  const { roads, lots } = annex(w, i + 1)
  w.era.stage = i + 1
  assert(w.money.invest(c.cost))
  w = restoreCity(parse(encode({ ...state(), buildings: lots, roads })))
}
const seen = new Set()
for (let year = 1; year <= 90; year++) {
  w.life.advance(w, 4)
  const beds = new Map()
  for (const p of w.people) {
    assert(!w.life.exits.has(p.id))
    assert(p.home)
    beds.set(p.home, 1 + (beds.get(p.home) || 0))
    if (p.farm === undefined) assert(beds.get(p.home) <= capacity(p.home))
    else seen.add(p.id)
    assert(p.age <= 96)
  }
  assert.equal(w.people.filter((p) => p.farm !== undefined).length, 8)
  assert.equal(w.profiles.length - w.life.exits.size, w.people.length)
  assert(w.people.length <= populationLimit)
  const a = w.era.history.at(-1)
  assert.equal(a.people, w.people.length)
  assert.equal(a.quarter, year * 4)
  if (year % 5) continue
  w.step(0.25)
  const prior = w
  const json = encode(state())
  assert(json.length < 750000)
  w = restoreCity(parse(json))
  assert.deepEqual(w.era.snapshot(), prior.era.snapshot())
  assert.deepEqual(w.life.snapshot(), prior.life.snapshot())
  assert.deepEqual(
    w.profiles.map((p) => [p.name, p.age, p.farm]),
    prior.profiles.map((p) => [p.name, p.age, p.farm]),
  )
  assert.equal(w.people.length, prior.people.length)
  for (const p of w.profiles) {
    if (w.life.exits.has(p.id)) {
      assert(!p.home && !p.work && !p.cab)
      assert.equal(w.money.account(p.id).cash, 0)
    }
  }
}
assert(seen.size >= 16)
const inheritance = [...w.life.exits.values()].find((e) => e.heir >= 0 && e.estate > 0)
assert(inheritance)
assert(w.life.exits.has(founder))
const visits = []
navigate({ world: w, mode() {}, change() {} }, 'p' + founder, (key) => visits.push(key))
assert.deepEqual(visits, ['life-' + founder])
const portrait = new LifePanel()
portrait.show(w, founder)
assert(portrait.render(w, false).includes('lifeMemory'))
const generation = Math.max(...w.people.map((p) => w.life.get(p.id).generation))
assert(generation >= 4)
assert(w.life.arrived.size > 100)
for (const corrupt of [
  (s) => s.life.exits.push(s.life.exits[0]),
  (s) => (s.life.exits[0].at = s.life.quarter + 1),
  (s) => (s.life.exits[0].heir = s.life.exits[0].id),
  (s) => (s.life.arrived[0][1] = -4),
  (s) => (s.life.farmOwners[1] = s.life.farmOwners[0]),
  (s) => (s.era.history[0].people = Infinity),
  (s) => (s.era.history[1].quarter = s.era.history[0].quarter),
  (s) => s.era.history.splice(8, 1),
  (s) => (s.era.levels[0] = s.era.levels[0] === 90 ? 91 : 90),
  (s) => delete s.era,
]) {
  const s = state()
  corrupt(s)
  assert.throws(() => parse(JSON.stringify(s)))
}
console.log(
  'PASS 90 years of arrivals, homes, births, farm handovers, estates, archive validation and reload',
  { population: w.people.length, generation },
)

const ordinary = restoreCity({ ...fresh(), time: 1439.7 })
const stressed = restoreCity({ ...fresh(), time: 1439.7 })
const panel = new EraPanel()
let saves = 0
const save = () => ++saves < 2
panel.action(stressed, 'era-time-40', save)
assert.equal(saves, 0)
panel.action(stressed, 'era-open', save)
assert.equal(saves, 1)
ordinary.era.begin(ordinary)
stressed.money.set('services', 0)
stressed.money.set('income', 28)
stressed.money.set('housing', 0)
stressed.step(1)
assert.equal(stressed.life.quarter, 1)
assert.equal(stressed.era.history.length, 2)
panel.action(stressed, 'era-time-20', save)
assert.equal(saves, 2)
assert.match(panel.message, /未能保存/)
assert.equal(stressed.era.history.length, 22)
ordinary.step(1)
ordinary.life.advance(ordinary, 20)
const migration = (w) => w.era.history.reduce((a, b) => a + b.movedIn - b.movedOut, 0)
assert(migration(stressed) < migration(ordinary))
assert([...stressed.life.exits.values()].some((e) => e.away))
assert.equal(stressed.life.quarter, ordinary.life.quarter)
assert.equal(stressed.money.quarter, stressed.life.quarter)
console.log(
  'PASS midnight, manual turns, save failure warning and migration response',
  migration(stressed),
  migration(ordinary),
)
