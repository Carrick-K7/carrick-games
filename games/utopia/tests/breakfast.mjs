import assert from 'node:assert/strict'
import { Simulation } from '../src/simulation.ts'
import { sample } from '../src/city.ts'
import { parse, snapshot } from '../src/save.ts'
import { courier, cratePath } from '../src/courier.ts'
import { cafeHands, cafePose } from '../src/cafeArt.ts'
import { Kit } from '../src/kit.ts'
import { dist } from '../src/math.ts'
import { street } from '../src/interiors.ts'
import { ShaderMaterial } from 'three'

const w = new Simulation(sample(), 204, 0),
  b = w.breakfast
b.mode = 0
w.supply.setWeather(w, 0)
assert.match(b.order(w), /营业时间/)
w.step(2)
assert.equal(b.phase, 'crate')
const k = new Kit(new ShaderMaterial(), true)
function checkCarry() {
  k.reset()
  courier(k, b)
  assert(k.buckets.size > 0)
  for (const bucket of k.buckets.values()) assert(bucket.mat.every(Number.isFinite))
}
checkCarry()
function until(fn, seconds) {
  for (let i = 0; i < seconds * 4 && !fn(); i++) w.step(0.25)
  assert(
    fn(),
    JSON.stringify({
      phase: b.phase,
      minutes: w.minutes,
      cargo: b.cargo,
      street: [b.truck.from.id, b.truck.to.id],
      target: [b.goal, b.final],
    }),
  )
}
until(() => b.phase === 'unload', 690)
checkCarry()
assert.equal(b.cargo, 12)
const firstStop = { ...b.truck }
const site = w.lots.find((l) => l.id === 20)
const moved = { ...b.shop, x: site.x, z: site.z, turn: site.turn }
w.connect(w.lots.filter((l) => l !== site).map((l) => (l === b.shop ? moved : l)))
assert.equal(b.shop, moved)
assert.equal(b.phase, 'drive')
assert.equal(b.cold, 0)
assert.equal(dist(firstStop, b.truck), 0)
until(() => b.phase === 'unload', 520)
assert(dist(b.truck, moved) < 21)
assert(dist(b.truck, firstStop) > 50)
assert(dist(cratePath(b).line.at(-1), street(moved, 0, 2.36)) < 0.01)
checkCarry()
until(() => b.cold > 0 && b.stockTime === 0 && b.cook === 0, 20)
const cold = b.cold,
  count = w.rooms.pocket.purchases
assert.match(b.order(w), /鲜食批次 1/)
assert.equal(b.cold, cold - 1)
assert.match(b.order(w), /请稍候/)
w.speed = 0
w.step(12)
assert.equal(w.rooms.purchase.remain, 6)
const record = parse(JSON.stringify(snapshot(w, new Set(), 1, false)))
const u = new Simulation(record.buildings, record.time, record.weather, record.profiles)
Object.assign(u.rooms.pocket, record.pocket)
u.breakfast.restore(u, record.breakfast)
u.step(6.2)
assert.equal(u.rooms.pocket.last, '海风三明治')
assert.equal(u.rooms.pocket.purchases, count + 1)
assert.equal(u.breakfast.cold, cold - 1)
assert.match(u.rooms.message, /批次 #1/)
assert.equal(u.breakfast.receipt, 1)
w.speed = 1
until(() => b.phase === 'ready', 800)
for (const row of b.batch) assert.equal(row.total, row.served + row.loss + row.cold + row.truck)
const serve = {
  stage: 'serve',
  t: 0,
  u: 0.94,
  sandwich: true,
  customer: 269,
  worker: 3,
  stock: 1,
  wet: false,
  seats: [],
}
const pose = cafePose(serve)
const hands = cafeHands(serve, 269)
for (const h of hands) {
  assert(Math.abs(-0.26 - h.x - (-0.993 + 0.225 + 0.207)) < 0.002)
  assert(Math.abs(0.224 + h.y - 0.844) < 0.002)
}
for (const h of pose.hands) assert(Math.abs(pose.z + h.x - (-0.993 + 0.225 - 0.204)) < 0.003)
w.connect(w.lots.filter((l) => l !== moved))
assert.equal(b.cold, 0)
assert.equal(b.dispatch(w), false)
assert(b.batch.every((a) => a.loss + a.served === a.total))
console.log(
  'PASS cafe relocation while unloading, stock, crate path, handover at counter, paused and restored meal, shop closure',
)
