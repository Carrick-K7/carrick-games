import assert from 'node:assert/strict'
import { fresh, parse, restoreCity, snapshot } from '../src/save.ts'
import { expense, revenue } from '../src/finance.ts'
import { sector } from '../src/industries.ts'
import { wage } from '../src/wages.ts'

const save = (w) => snapshot(w, new Set(), 2, true)
const load = (data) => restoreCity(parse(JSON.stringify(data)))
const legacy = save(restoreCity(fresh()))
delete legacy.era
const w = load(legacy)
assert(!w.era.active)
w.era.begin(w)
const other = load(save(w))
w.era.industries.focus = 0
other.era.industries.focus = 2
const worker = w.people.find((p) => p.work && p.farm === undefined && sector(p.work) === 0 && wage(w, p))
const site = worker.work.id
for (const city of [w, other]) city.life.advance(city, 1)
const firm = (city) => city.money.firms.get(site)
assert(w.era.industries.levels[0] > other.era.industries.levels[0])
assert(w.era.industries.levels[2] < other.era.industries.levels[2])
assert(firm(w).sales > firm(other).sales)
assert(firm(w).payroll > firm(other).payroll)
assert(w.money.account(worker.id).gross > other.money.account(worker.id).gross)
assert(firm(w).profit > firm(other).profit)

w.era.industries.focus = 1
const opening = w.money.balance
assert(w.money.invest(180000))
assert.equal(w.money.balance, opening - 180000)
assert(!w.money.invest(opening))
assert(!w.money.invest(-1))
const data = save(w)
const city = load(data)
assert.deepEqual(city.era.snapshot(), w.era.snapshot())
assert.equal(city.money.committed, 180000)
const levels = []
for (let i = 0; i < 12; i++) {
  city.life.advance(city, 1)
  const b = city.money.last
  assert.equal(b.capital ?? 0, i ? 0 : 180000)
  if (!i) assert.equal(b.opening, opening)
  assert.equal(b.closing, b.opening + revenue(b) - expense(b))
  assert.equal(city.money.balance, b.closing)
  assert(city.era.industries.levels.every((n) => n >= 60 && n <= 140))
  levels.push(city.era.industries.levels[0])
}
assert(levels.some((n, i) => n > levels[i - 1]))
assert(levels.some((n, i) => n < levels[i - 1]))
for (const patch of [
  { focus: 3 },
  { levels: [59, 100, 100] },
  { levels: [100, 141, 100] },
  { levels: [100] },
]) {
  assert.throws(() => load({ ...data, era: { ...data.era, ...patch } }), /城市发展记录无效/)
}
