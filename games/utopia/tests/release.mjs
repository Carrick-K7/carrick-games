import assert from 'node:assert/strict'
import { Simulation } from '../src/simulation.ts'
import { sample } from '../src/city.ts'
import { snapshot, parse } from '../src/save.ts'
import { operator } from '../src/distribution.ts'
import { duty } from '../src/supply.ts'
import { machine } from '../src/works.ts'
import { beachOutline } from '../src/places.ts'
import { Breakers, hit, spots } from '../src/leisure.ts'
import { parkSeat } from '../src/parkArt.ts'
import { inside } from '../src/map.ts'
import { parseHTML } from 'linkedom'
import { welcome } from '../src/start.ts'
const { window, document } = parseHTML('<html><body></body></html>')
window.setInterval = () => 0
window.clearInterval = () => {}
const mem = new Map()
Object.assign(globalThis, {
  window,
  document,
  requestAnimationFrame: (fn) => fn(),
  localStorage: { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) },
})
const startClick = (k) => document.querySelector('[data-start="' + k + '"]').click()
let boot
welcome((s) => {
  boot = s
})
startClick('new')
startClick('cancel')
startClick('board')
document.querySelector('[data-nav="preview"]').click()
assert.equal(document.querySelector('[data-nav="preview"]').textContent, '暂停模拟')
document.querySelector('[data-nav="close"]').click()
startClick('resume')
assert.equal(boot.buildings.length, 432)
welcome((s) => {
  boot = s
})
startClick('new')
startClick('empty')
assert.equal(boot.buildings.length, 0)
assert.equal(JSON.parse(mem.get('carrick.tiny.01.backup')).buildings.length, 432)
console.log('PASS start, cancel, default city, create and backup')
const area = Math.abs(
  beachOutline.reduce((a, [x, z], i) => {
    const [X, Z] = beachOutline[(i + 1) % beachOutline.length]
    return a + (x * Z - X * z) * 0.5
  }, 0),
)
const scale = area / 5363.59556322
assert.ok(scale >= 5 && scale <= 6)
for (const [k, [_, x, z]] of Object.entries(spots)) {
  assert.equal(hit(x, z), k)
  assert(inside({ x, z }, beachOutline), k)
}
console.log('PASS coast', area, scale, 'x')
for (const k of ['dive', 'ski', 'surf']) {
  const b = new Breakers()
  b.reset(k, 0)
  for (let i = 0; i < 3600; i++) {
    b.control(k, 1 / 60, new Set(), i / 60)
    assert(!inside(b, beachOutline))
  }
  console.log(k, b.score, b.best)
  assert(k === 'surf' ? b.score > 50 : b.score === (k === 'ski' ? 8 : 5))
  b.reset(k, 0)
  b.control(k, 0.15, new Set(['KeyW', 'KeyD']), 0)
  assert(!b.guided && (k === 'surf' ? b.tilt > 0 : b.tilt < 0))
}
for (const k of ['coaster', 'ship', 'swing', 'wheel']) {
  for (let i = 0; i <= 90 * 24; i++) {
    const p = parkSeat(k, i / 24)
    assert(Number.isFinite(p.x + p.z + p.y + p.a) && p.y > 0)
  }
}
console.log('PASS 4 rides + 3 watersports, manual and guided')
const roster = new Set()
for (let t = 0; t < 720; t += 0.25) {
  const chairs = new Set()
  for (let i = 0; i < 24; i++) {
    const { pose, x, y, z, battery } = machine(i, t),
      prev = machine(i, t - 0.25)
    assert(Math.hypot(x - prev.x, y - prev.y, z - prev.z) < 1.3)
    assert(battery > 20 && battery <= 100)
    if (pose === 'rest') {
      assert(!chairs.has(i % 8))
      chairs.add(i % 8)
      roster.add(i)
    }
    assert.equal(pose, duty(i, t).pose)
  }
}
assert.equal(roster.size, 24)
console.log('PASS robot shifts, all 24 paths continuous with 8 unique spa seats')
const w = new Simulation(sample(), 952)
const supply = w.supply,
  s = supply.state
s.timer = 0.01
w.step(0.2)
assert.notEqual(w.weather, 0)
supply.setWeather(w, 3)
w.step(1)
assert.equal(w.weather, 3)
const names = w.cars.filter((c) => !c.ev).map((c) => operator(w, c))
assert(names.every((n) => n.length >= 2))
assert.equal(new Set(names).size, names.length)
assert.equal(w.cars.length - names.length, 12)
assert(w.fleet.cabs.some((c) => c.ev.soc > s.cells[0] || c.ev.order))
const start = s.energy
s.sun = s.wind = false
supply.step(w, 10)
assert(s.energy < start)
s.energy = 0
supply.step(w, 1)
assert.equal(supply.service, 0)
assert.equal(supply.rate, 0)
const halted = s.productionTime
s.sun = s.wind = true
supply.step(w, 10)
assert(s.productionTime > halted && supply.service === 1)
s.capacity = 0
supply.step(w, 0.1)
assert(supply.make.every((v) => v === 0))
s.capacity = 1
s.energy = 15000
let low = 1
supply.setWeather(w, -1)
for (let i = 0; i < 22154; i++) {
  w.minutes = (952 + i * 0.65) % 1440
  w.t++
  supply.step(w, 1)
  low = Math.min(low, supply.service)
  assert(s.store.every((q) => q > 0))
}
assert.equal(low, 1)
assert(supply.secure)
console.log(
  'PASS power loss, recovery, production gate and 10-day hourly consumption model',
  s.energy,
  s.store,
)
const w1 = new Simulation(sample(), 951)
w1.supply.setWeather(w1, 1)
const cab = w1.fleet.cabs.find((c) => !c.parking)
cab.ev.soc = 29
let plugged = false,
  pickup = false,
  travel = 0,
  board = false,
  delivered = 0
for (let i = 0; i < 480; i++) {
  w1.step(1)
  assert.equal(w1.weather, 1)
  if (cab.parking?.phase === 'park' && cab.ev.soc > 29) plugged = true
  for (const c of w1.fleet.cabs) {
    const o = c.ev.order
    if (o) {
      pickup = true
      assert.equal(o.p.cab, c)
      if (o.aboard) {
        board = true
        assert(o.p.hidden)
        assert(Math.hypot(c.x - o.p.x, c.z - o.p.z) < 1)
        travel += c.speed
      }
    }
  }
  delivered = w1.supply.state.rides
  if (plugged && delivered >= 6 && i > 105) break
}
console.log('EV service', { plugged, pickup, board, travel, delivered, park: cab.action, soc: cab.ev.soc })
assert(plugged && pickup && board && travel > 10 && delivered > 0)
const save = snapshot(w1, new Set([4]), 2, true)
const parsed = parse(JSON.stringify(save))
assert.deepEqual(parsed.supply, save.supply)
delete save.supply
assert(parse(JSON.stringify(save)).supply.random)
w1.speed = 0
const now = w1.t
w1.step(4)
assert.equal(now, w1.t)
console.log('PASS city save migration, drivers, hail, passengers, charging, manual weather and pause')
