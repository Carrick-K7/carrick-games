import assert from 'node:assert/strict'
import { fresh, parse, restoreCity, snapshot } from '../src/save.ts'
import { revenue, expense, parseLedger } from '../src/finance.ts'
import { wage } from '../src/wages.ts'
import { retail } from '../src/economy.ts'
const raw = (w) => snapshot(w, new Set(), 2, true)
const load = (o) => restoreCity(parse(JSON.stringify(o)))
const old = restoreCity(fresh())
old.life.advance(old, 4)
const legacy = raw(old)
delete legacy.ledger
const w = load(legacy),
  m = w.money
assert.equal(m.quarter, 4)
assert.equal(m.balance, 500000)
assert.equal(m.history.length, 0)
const p = w.people.find((p) => p.farm === undefined && wage(w, p) > 0)
const shop = w.jobs.find(retail),
  f = m.firms.get(shop.id),
  a = m.account(p.id)
const cash = a.cash,
  stock = f.stock,
  opening = f.cash
assert(m.manage(f.id, 0))
assert(!m.manage(-1, 1))
assert(!m.manage(f.id, 3))
assert(!m.set('income', 29))
assert(!m.set('housing', NaN))
assert(m.set('income', 18))
assert(m.set('sales', 10))
assert.equal(m.buy(p, shop, -1), 0)
assert.equal(m.buy(p, p.home), 0)
assert.equal(m.buy(p, shop, 2), 104)
assert.equal(a.cash, cash - 104)
assert.equal(f.stock, stock - 2)
assert.equal(f.cash, opening + 94)
assert.equal(m.snapshot().pending, 10)
const before = m.snapshot()
w.setTime(765)
w.setTime(1075)
assert.deepEqual(m.snapshot(), before, 'previewing another time must not charge for earlier visits')
const reloaded = load(raw(w))
assert.deepEqual(reloaded.money.snapshot(), before)
w.life.advance(w, 1)
const b = m.last
assert.equal(b.quarter, 5)
assert.equal(b.opening, 500000)
assert.equal(b.closing, b.opening + revenue(b) - expense(b))
assert.equal(m.balance, b.closing)
assert.equal(m.snapshot().pending, 0)
assert(a.spent >= 104 && a.gross && a.rent && a.aid)
assert.equal(a.tax, Math.floor((a.gross * 18) / 100))
assert.equal(a.cash, cash + a.gross - a.tax + a.aid - a.rent - a.spent)
assert.equal(f.cash, opening + f.profit)
assert.equal(f.profit, f.sales - f.cost - f.payroll - f.tax + f.grants)
assert(f.units >= 2)
const sum = (key) => w.people.reduce((s, p) => s + m.account(p.id)[key], 0)
assert.equal(sum('gross'), b.payroll)
assert.equal(sum('spent'), b.spending)
assert.equal(sum('tax'), b.income)
assert.equal(sum('rent'), b.rent)
assert.equal(
  [...m.firms.values()].reduce((s, f) => s + f.tax, 0),
  b.business,
)
assert(b.sales > 10 && b.spending > 0 && b.medianPrice > 0)
const settled = m.snapshot()
m.settle(w)
assert.deepEqual(m.snapshot(), settled)
assert.deepEqual(load(raw(w)).money.snapshot(), settled)
for (const mutate of [
  (o) => (o.policy.services = -1),
  (o) => o.firms.push(o.firms[0]),
  (o) => (o.firms[0].mode = 5),
  (o) => o.history[0].closing++,
  (o) => o.wallets.pop(),
  (o) => (o.wallets[0].cash = -1),
  (o) => o.balance++,
  (o) => o.quarter++,
  (o) => (o.pending = 1.5),
]) {
  const bad = structuredClone(settled)
  mutate(bad)
  assert.throws(() => parseLedger(bad, 5, w.profiles.length), /账本/)
}
const q = m.quote(w, p.home)
for (const key of ['sales', 'income', 'business']) m.set(key, 0)
m.set('housing', 150)
w.life.advance(w, 6)
assert.equal(m.funded('housing'), 0)
assert.equal(m.funded('transit'), 0)
assert(m.pace(p.home) < 1)
assert(m.quote(w, p.home).rent > q.rent)
assert(m.balance >= 0 && m.balance < 5)
assert.equal(revenue(m.last), 0)
w.life.advance(w, 20)
assert.equal(m.history.length, 20)
assert.equal(m.history[0].quarter, 12)
assert.deepEqual(load(raw(w)).money.snapshot(), m.snapshot())
console.log(
  'PASS quarterly pay, purchases, business accounts, tax, housing, constrained budgets, 2.4 migration and time changes',
)

// Only the actual midnight transition earns an additional quarterly pay cheque.
const night = restoreCity(fresh())
night.setTime(1439.97)
night.step(0.18)
assert.equal(night.money.quarter, 1)
assert.equal(night.money.history.length, 1)
const state = night.money.snapshot()
night.setTime(1000)
assert.deepEqual(night.money.snapshot(), state)
assert.deepEqual(load(raw(night)).money.snapshot(), state)
