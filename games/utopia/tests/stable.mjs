import assert from 'node:assert/strict'
import { annex } from '../src/annex.ts'
import { retail } from '../src/economy.ts'
import { charters } from '../src/era.ts'
import { encode, fresh, parse, restoreCity, snapshot } from '../src/save.ts'

const save = (w) => snapshot(w, new Set(), 2, true)
const load = (state) => restoreCity(parse(encode(state)))
const midnight = (w) => {
  const day = w.social.day
  const deliveries = w.breakfast.day
  w.setTime(1439.9)
  w.step(1)
  assert(w.minutes > 0 && w.minutes < 1)
  assert.equal(w.social.day, day + 1)
  assert.equal(w.breakfast.day, deliveries + 1)
}
const residents = (w) => w.people.map((p) => [p.id, p.age, p.home.id, p.work?.id, p.job])

let w = restoreCity(fresh())
assert.equal(w.stable, false)
const legacy = save(w)
delete legacy.stable
w = load(legacy)
assert.equal(w.stable, false)

// A city with development paused and no yearbook keeps both choices after a round trip.
const paused = load({ ...legacy, growth: false, stable: true })
assert.equal(paused.stable, true)
paused.era.begin(paused)
midnight(paused)
assert(!paused.era.active)
assert.equal(paused.life.quarter, 0)
paused.stable = false
paused.grow(120)
assert.equal(paused.growth, false)
assert.deepEqual(paused.lots, legacy.buildings)

// Start with a real family, arrivals, reclaimed land and an outstanding capital expense.
const founder = w.life.featured(w)
w.life.meet(w, founder)
w.era.begin(w)
w.life.advance(w, 4)
assert(w.life.children(founder).length && w.life.arrived.size)
const { lots, roads } = annex(w, 1)
assert(w.money.invest(charters[0].cost))
w.era.stage = 1
w = load({ ...save(w), buildings: lots, roads })
w.stable = true
const park = w.lots.find((l) => l.kind === 'park')
w.connect(w.lots.filter((l) => l !== park))
assert(!w.lots.includes(park), 'an explicit building edit still applies')
assert(w.growth && w.lots.some((l) => l.growth && l.growth.progress < 1))
const before = structuredClone(save(w))
const roster = residents(w)
assert.equal(before.stable, true)

// The street clock and daily routines continue across multiple nights.
midnight(w)
w.setTime(450)
const walkers = w.people
  .filter((p) => p.goal === p.work && p.home !== p.work && !p.hidden && p.route.length)
  .map((p) => ({ p, x: p.x, z: p.z }))
w.step(1)
const moving = walkers.filter(({ p, x, z }) => p.x !== x || p.z !== z)
assert(moving.length, 'commuters walk to work')
w.setTime(645)
const workers = moving.filter(({ p }) => p.at === p.work)
assert(workers.length, 'commuters reach work')
midnight(w)
assert(workers.some(({ p }) => p.at === p.home), 'workers return home')
w.life.advance(w, 40)
w.grow(120)

// An ordinary purchase and an overdue real incident both change accounts outside stable mode.
const shop = w.jobs.find((l) => retail(l) && w.money.firms.get(l.id).stock > 0)
const buyer = w.people.find((p) => p.farm === undefined && p.age >= 18 && w.money.account(p.id).cash > 1000)
w.rooms.checkout(buyer, shop)
const call = w.services.open(w, 'police', false, buyer.home.id)
assert(!call.exercise && w.money.account(call.resident).cash >= 800)
w.services.tick(w, 421)
const report = w.services.state.history[0]
assert.equal(report.no, call.no)
assert(!report.ok && !report.exercise)
assert.equal(report.expense, 0)
assert.equal(w.services.state.costs, 0)

const checkStable = (city) => {
  assert.equal(city.stable, true)
  assert.equal(city.growth, true)
  assert.deepEqual(city.lots, before.buildings)
  assert.deepEqual(residents(city), roster)
  assert.deepEqual(city.life.snapshot(), before.life)
  assert.deepEqual(city.era.snapshot(), before.era)
  assert.deepEqual(city.money.snapshot(), before.ledger)
}
checkStable(w)
w = load(save(w))
midnight(w)
checkStable(w)

// Resume without retroactive settlement.
w.stable = false
w = load(save(w))
assert.equal(w.stable, false)
assert.equal(w.life.quarter, before.life.quarter)
assert(w.rooms.checkout(w.profiles[buyer.id], w.lots.find((l) => l.id === shop.id)) > 0)
midnight(w)
assert.equal(w.life.quarter, before.life.quarter + 1)
assert.equal(w.money.quarter, w.life.quarter)
assert.equal(w.money.last.capital, charters[0].cost)
assert.equal(w.era.history.length, before.era.history.length + 1)
assert.equal(w.era.history.at(-1).quarter, w.life.quarter)
assert(w.lots.some((l, i) => l.growth && l.growth.age > before.buildings[i].growth.age))
console.log('PASS stable daily life, construction, family, finances, saved expansion and one-season resume')
