import { Simulation } from '../src/simulation.ts'
import { sample } from '../src/city.ts'
import { clock, dist } from '../src/math.ts'
import { dispatchTimes } from '../src/breakfast.ts'
import { parse, snapshot, restoreCity } from '../src/save.ts'
import assert from 'node:assert/strict'
const mode = Number(process.argv[2] ?? 1)
const w = new Simulation(sample(), Math.min(250, dispatchTimes[mode] - 8), 0),
  c = w.cars[16],
  b = w.breakfast,
  p = b.guest
b.mode = mode
w.supply.setWeather(w, Number(process.argv[3] ?? 0))
let last = '',
  min = 999,
  hit,
  travel = 0,
  link = false
let breakfastSale,
  laterSale,
  sales = 0
const checked = new Set()
function checkSave(label) {
  if (checked.has(label)) return
  const s = parse(JSON.stringify(snapshot(w, new Set(), 1, false)))
  const restored = restoreCity(s)
  const customer = restored.breakfast.guest
  if (label === 'meal' || label === 'counter') {
    assert.equal(customer.id, p.id)
    assert(restored.breakfast.eaters.has(customer.id))
    assert.equal(customer.visit.seat, p.visit.seat)
    assert.equal(customer.visit.phase, p.visit.phase)
    assert.equal(customer.visit.seated, p.visit.seated)
    assert.equal(customer.visit.time, p.visit.time)
    assert.deepEqual(customer.visit.path, p.visit.path)
    const before = restored.breakfast.sold
    restored.step(0.3)
    assert.equal(restored.breakfast.sold, before)
  }
  if (label === 'reservation') assert.equal(restored.occupied.get(89), 16)
  const saved = new Simulation(s.buildings, s.time, s.weather, s.profiles)
  saved.supply.state = s.supply
  for (let load = 0; load < 2; load++) {
    saved.breakfast.restore(saved, s.breakfast)
    assert.equal(saved.breakfast.phase, b.phase, label)
    assert.deepEqual(saved.breakfast.batch, b.batch, label)
    assert.equal(saved.breakfast.guestPaid, b.guestPaid, label)
    assert.equal(saved.breakfast.cargo, b.cargo, label)
    assert.equal(saved.breakfast.truck.x, c.x, label)
    assert.equal(saved.breakfast.truck.z, c.z, label)
  }
  saved.step(0.075)
  assert.equal(saved.breakfast.serial, b.serial, label)
  assert(saved.breakfast.batch.every((a) => a.total === a.loss + a.served + a.truck + a.cold))
  checked.add(label)
}
// The late truck departs at 07:32. Allow it to reach the depot before the afternoon run.
for (let i = 0; i < 18500; i++) {
  const x = c.x,
    z = c.z
  w.step(0.075)
  if (w.occupied.get(89) === c.id)
    assert(!w.crossing.has(89), 'the delivery truck must yield on both bridge approaches')
  if (b.sold > sales) {
    sales = b.sold
    if (b.lastPaid === p.id) {
      if (b.lastSale >= b.morningAt && b.lastSale < 578) breakfastSale = b.lastSale
      else laterSale = b.lastSale
    }
  }
  assert.equal(b.guestPaid, breakfastSale !== undefined)
  const speed = dist({ x, z }, c)
  if (speed > 0.85) console.log('jump', speed, x, z, c.x, c.z)
  travel += speed
  const key = [b.phase, b.cold, c.to.id, p.action].join(' ')
  if (last !== key)
    console.log(clock(w.minutes), key, c.next.id, Math.round(c.x), Math.round(c.z), p.at?.id, p.goal?.id)
  last = key
  if (c.x > 296 && c.x < 328) link = true
  if (mode === 0) {
    if (b.phase === 'link' && c.x > 296 && c.x < 328) checkSave('bridge')
    if (b.phase === 'link' && w.occupied.get(89) === c.id) checkSave('reservation')
    if (b.phase === 'drive' && c.turn >= 0) checkSave('corner')
    if (b.phase === 'unload' && b.cargo) checkSave('unload')
    if (b.guestPaid && p.visit?.phase === '等待取餐') checkSave('counter')
    if (b.guestPaid && p.visit?.seated && b.eaters.has(p.id)) checkSave('meal')
    if (b.phase === 'dock') checkSave('return')
  }
  for (const o of w.cars) {
    if (o === c) continue
    const d = Math.hypot(c.y - o.y, c.x - o.x, c.z - o.z)
    if (d < min) {
      min = d
      hit = [i, c.x, c.z, c.a, o.id, o.x, o.z, o.a]
    }
  }
  if (w.minutes > 590 && b.phase === 'ready') break
}
console.log({
  min,
  hit,
  link,
  travel,
  guest: p.name,
  sold: b.sold,
  guestPaid: b.guestPaid,
  short: b.shortage,
  ride: b.pickup,
  batches: b.batch,
})
assert(link && travel > 1000 && b.phase === 'ready' && b.cargo === 0 && b.batch.length >= 1)
assert(b.batch.every((a) => a.total === a.loss + a.served + a.truck + a.cold))
assert(min > 1.55)
if (b.mode === 0 || b.mode === 1) assert(b.sold >= 1)
if (!w.weather && mode === 0) {
  assert.equal(b.guestPaid, true)
  assert.deepEqual([...checked], ['bridge', 'reservation', 'corner', 'unload', 'counter', 'meal', 'return'])
}
if (!w.weather && mode === 2) {
  assert(!b.guestPaid && b.shortage > 0)
  assert(b.batch[0].arrive >= 578)
  if (laterSale !== undefined) assert(laterSale >= b.batch[0].arrive && b.batch[0].served > 0)
}
console.log('Regular customer', { breakfastSale, laterSale })
