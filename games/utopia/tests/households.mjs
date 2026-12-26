import assert from 'node:assert/strict'
import { fresh, parse, restoreCity, snapshot } from '../src/save.ts'
import { foundingPopulation, parseLife } from '../src/households.ts'
import { capacity, residentsAt } from '../src/city.ts'
import { unitCount } from '../src/units.ts'
import { trafficSample } from '../src/mobility.ts'

const raw = (w, stars = []) => snapshot(w, new Set(stars), 2, true)
const load = (o) => restoreCity(parse(JSON.stringify(o)))
const homeIds = (w) => w.profiles.map((p) => p.home?.id)
const before = restoreCity({ ...fresh(), ...trafficSample() })
const archive = raw(before, [13])
delete archive.life
const w = load(archive)
assert.equal(w.life.quarter, 0)
assert.equal(w.people.length, foundingPopulation)
assert.deepEqual(homeIds(w), homeIds(before))
const a = w.profiles[w.life.featured(w)]
const b = w.life.suitor(w, a.id)
assert(a.age >= 18 && b.age >= 18 && a.home !== b.home)
const food = structuredClone(w.supply.state.store)
const clock = w.minutes
const day = w.social.day
const stock = w.breakfast.cold
assert.match(w.life.meet(w, a.id), /交往/)
assert.equal(w.life.get(b.id).partner, a.id)
assert(!w.life.get(a.id).married)
assert.equal(w.life.suitor(w, b.id), undefined)
assert.match(w.life.meet(w, b.id), /单身/)
const rank = w.life.get(a.id).rank
w.life.train(w, a.id)
const earned = w.life.get(a.id).xp
assert.match(w.life.train(w, a.id), /本季已/)
assert.equal(w.life.get(a.id).xp, earned)
w.life.advance(w, 1)
assert(!w.life.get(b.id).married)
w.life.train(w, a.id)
w.life.advance(w, 1)
assert(w.life.get(b.id).married)
assert.deepEqual(a.home, b.home)
assert.equal(a.id % unitCount(a.home), b.id % unitCount(b.home))
assert.equal(w.life.get(a.id).since, 2)
assert(w.life.kin(a.id).includes(b.id))
w.life.train(w, a.id)
assert(w.life.get(a.id).rank > rank)
assert(!w.life.children(b.id).length)
const prior = raw(w)
w.life.advance(w, 2)
assert.equal(w.life.children(a.id).length, 1)
assert.equal(prior.life.rows.length, foundingPopulation)
assert.equal(prior.life.quarter, 2)
const child = w.profiles[w.life.children(a.id)[0]]
assert.equal(child.id, foundingPopulation)
assert.equal(child.age, 0)
assert(child.home === a.home && child.home === b.home)
assert.equal(w.life.get(child.id).generation, 2)
assert.deepEqual(new Set(w.life.kin(child.id)), new Set([a.id, b.id]))
assert.deepEqual(new Set(w.life.household(w, child.id)), new Set([a.id, b.id, child.id]))
assert(w.social.family.get(child.id).includes(a.id))
assert.equal(w.minutes, clock)
assert.equal(w.social.day, day)
assert.equal(w.breakfast.cold, stock)
assert.deepEqual(w.supply.state.store, food)
assert.equal(w.life.suitor(w, child.id), undefined)
assert.match(w.life.train(w, child.id), /正式上岗/)
assert.match(w.life.meet(w, child.id), /成年人/)
const old = child.home
const blocked = w.life.move(w, a.id, old.id)
assert.match(blocked, /空房/)
const newHome = w.life.homes(w, a.id)[0]
assert(newHome)
assert.match(w.life.move(w, a.id, newHome.id), /搬到/)
assert([a, b, child].every((p) => p.home === newHome))
assert((residentsAt.get(newHome) ?? 0) <= capacity(newHome))
assert(w.life.events.some((e) => e.kind === 'move' && e.ids.includes(child.id)))
const saved = raw(w, [a.id, b.id, child.id])
const migrated = parse(JSON.stringify(saved))
assert.deepEqual(migrated.favorites, [a.id, b.id, child.id])
const v = restoreCity(migrated)
assert.deepEqual(v.life.snapshot(), w.life.snapshot())
assert.deepEqual(homeIds(v), homeIds(w))
assert.deepEqual(v.mobility, w.mobility)
assert.equal(v.profiles[child.id].name, child.name)
v.connect(v.lots.filter((l) => l.id !== newHome.id))
const relocated = v.profiles[child.id].home
assert(relocated && relocated.id !== newHome.id)
assert(v.profiles[a.id].home === relocated && v.profiles[b.id].home === relocated)
assert.deepEqual(homeIds(load(raw(v))), homeIds(v))
console.log(
  'PASS legacy register, courtship, marriage, birth, promotion, household move, rehousing, favorites and road persistence',
)

const malformed = [
  (data) => (data.rows[a.id][1] = -1),
  (data) => data.rows[b.id][2]++,
  (data) => (data.rows[child.id][8] = child.id),
  (data) => (data.rows[child.id][9] = data.rows[child.id][8]),
  (data) => (data.rows[child.id][8] = 367),
  (data) => (data.rows[child.id][0] = -5),
  (data) => (data.rows[a.id][0] = 0),
  (data) => (data.rows[a.id][4] = 7),
  (data) => (data.rows[a.id][5] = 100),
  (data) => data.events[0].ids.push(9001),
  (data) => (data.events[0].text = '<img src=x>'),
  (data) => (data.events[0].quarter = Infinity),
  (data) => data.rows.splice(0, 12),
  (data) => (data.quarter = -1),
]
for (const damage of malformed) {
  const data = structuredClone(saved.life)
  damage(data)
  assert.throws(() => parseLife(data), /家庭/, String(damage))
}
assert.throws(() => parse(JSON.stringify({ ...saved, profiles: saved.profiles.slice(0, -1) })), /名册/)
console.log('PASS invalid reciprocal links, ancestry, forged dates and history rejected atomically')

const young = load(prior)
young.life.advance(young, 2)
const kid = young.profiles[child.id]
const traits = [kid.name, kid.hobby, kid.pace, kid.clothes]
young.life.advance(young, 24)
assert.equal(kid.age, 6)
assert.equal(kid.job, '小学生')
assert(kid.school && kid.school !== kid.home)
assert.equal(young.drivers.owners.has(kid.id), false)
young.life.advance(young, 24)
assert.equal(kid.age, 12)
assert.equal(kid.job, '中学生')
assert.equal(young.drivers.owners.has(kid.id), false)
young.life.advance(young, 24)
assert.equal(kid.age, 18)
assert(!kid.school && kid.work && kid.work !== kid.home)
assert(!young.life.household(young, a.id).includes(kid.id))
assert(young.life.kin(kid.id).includes(a.id))
assert(young.life.events.some((e) => e.kind === 'birth' && e.ids.includes(kid.id)))
assert(young.life.events.some((e) => e.kind === 'adult' && e.ids.includes(kid.id)))
const adult = load(raw(young))
const again = adult.profiles[kid.id]
assert.deepEqual([again.name, again.hobby, again.pace, again.clothes], traits)
assert.deepEqual(adult.life.snapshot(), young.life.snapshot())
assert.equal(again.job, kid.job)
assert.equal(new Set(young.profiles.map((p) => p.name)).size, young.profiles.length)
assert(young.profiles.every((p, i) => p.id === i))
assert(young.homes.every((l) => residentsAt.get(l) <= Math.floor(capacity(l) * (l.growth?.fill ?? 1))))
assert(JSON.stringify(raw(young)).length < 750000)
console.log('PASS birth to school, graduation, real job, stable traits and family history after 19 years')

const calendar = restoreCity(fresh())
calendar.setTime(1439.8)
calendar.locked = true
calendar.step(2)
assert.equal(calendar.life.quarter, 0)
calendar.locked = false
calendar.step(1)
assert.equal(calendar.life.quarter, 1)
calendar.setTime(10)
calendar.step(1)
assert.equal(calendar.life.quarter, 1)
assert.equal(load(raw(calendar)).life.quarter, 1)
console.log('PASS exactly one season at midnight, no duplicate progression on clock seek or reload')
