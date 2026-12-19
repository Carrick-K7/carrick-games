import assert from 'node:assert/strict'
import { Simulation } from '../src/simulation.ts'
import { sample } from '../src/city.ts'
import { parse, snapshot } from '../src/save.ts'
import { Rooms, hours } from '../src/venues.ts'
import { unitCount, unit, entrance } from '../src/units.ts'
import { street, local } from '../src/interiors.ts'
import { design } from '../src/designs.ts'
const w = new Simulation(sample())
const cafe = w.lots.find((l) => l.id === 19)
const lib = w.lots.find((l) => l.kind === 'library')
const job = w.people.find((p) => p.work === cafe)
assert.ok(job && job.visit?.employee)
const s = w.rooms
const seen = new Set(),
  action = new Set()
const goods = w.lots.filter((l) => l.kind === 'shop')
const goodsTypes = new Set()
for (const l of goods) {
  if (goodsTypes.has(design(l))) continue
  goodsTypes.add(design(l))
  const [a, b] = hours(l)
  assert.match(s.order(l, b), /休息中/)
  assert.match(s.order(l, a + 2), /已受理/)
  assert.ok(s.purchase)
  s.shopTick(5)
}
assert.equal(goodsTypes.size, 9)
assert.equal(s.pocket.purchases, 9)
s.order(lib, 850)
s.shopTick(2)
assert.ok(s.pocket.loan)
assert.deepEqual(parse(JSON.stringify(snapshot(w, new Set(), 2, true))).pocket, s.pocket)
s.order(lib, 900)
s.shopTick(2)
assert.ok(!s.pocket.loan)
s.order(
  w.lots.find((l) => l.kind === 'clinic'),
  821,
)
s.shopTick(5)
assert.equal(s.message, '健康咨询完成')
const paused = job.visit.time
w.speed = 0
w.step(3)
assert.equal(job.visit.time, paused)
w.speed = 1
for (let n = 0; n < Math.ceil(1495 / 0.65 / 0.2); n++) {
  w.step(0.2)
  const seats = new Set()
  for (const p of s.visitors) {
    const v = p.visit
    assert.ok(p.at === v.l)
    if (v.seat >= 0) {
      const id = [v.l.id, v.unit, v.seat].join('-')
      assert.ok(!seats.has(id), 'duplicate seat ' + id)
      seats.add(id)
    }
    if (v.l === cafe && !v.employee) seen.add(v.phase)
    if (p === job) action.add(v.phase)
  }
}
console.log('Coffee service', [...seen], 'Staff and home', [...action])
for (const v of ['排队等候', '点单', '等待取餐', '坐下喝咖啡', '准备出门']) assert.ok(seen.has(v), v)
for (const v of ['制作咖啡', '打烊离店', '进门换鞋', '就寝休息', '开门亮灯']) assert.ok(action.has(v), v)
const homes = w.lots.filter((l) => l.kind === 'villa' || l.kind === 'flats')
let count = 0
for (const l of homes) {
  const keys = new Set()
  for (let i = 0; i < unitCount(l); i++) {
    const e = entrance(l, i),
      u = unit(l, i)
    for (const turn of [0, 1, 2, 3]) {
      const r = { ...l, turn, x: l.x + 37, z: l.z + 18 }
      const q = local(r, street(r, e.x, e.z))
      assert.ok(Math.hypot(q.x - e.x, q.z - e.z) < 1e-6)
    }
    assert.ok(Math.abs(e.x - u.x) < u.w / 2)
    keys.add(e.x)
    count++
  }
  assert.equal(keys.size, unitCount(l))
}
const h = homes.find((l) => l.kind === 'villa')
const resident = { ...job, at: h, home: h, visit: undefined }
const rooms = new Rooms()
rooms.enter(resident, 1120)
const stages = new Set()
for (let i = 0; i < 425; i++) {
  rooms.advance(resident, 0.1, 1120)
  stages.add(resident.visit.phase)
}
for (const v of ['打开门厅灯', '在家用餐']) assert.ok(stages.has(v))
assert.ok(rooms.light(h, 0, 1120))
rooms.switch(h, 0, 1120)
assert.ok(!rooms.light(h, 0, 1120))
const name = resident.visit.seat
rooms.player = { seat: rooms.free(h), l: h, unit: 0 }
assert.notEqual(rooms.player.seat, name)
assert.notEqual(rooms.free(h), rooms.player.seat)
const queue = new Rooms()
const guests = Array.from({ length: 4 }, (_, i) => ({
  ...job,
  id: 900 + i,
  work: h,
  at: cafe,
  visit: undefined,
}))
for (const p of guests) queue.enter(p, 751)
for (let f = 0; f < 520; f++) {
  for (const p of guests) queue.advance(p, 0.1, 751)
  queue.shopTick(0.1)
}
assert.equal(queue.free(cafe), -1)
assert.equal(guests.filter((p) => p.visit.seated).length, 2)
queue.drop(guests.find((p) => p.visit.seated))
assert.ok(queue.free(cafe) >= 0)
console.log(
  'PASS 9 goods, library checkout/return, clinic, all-day resident seating, light, dining, entrances',
  count,
)
