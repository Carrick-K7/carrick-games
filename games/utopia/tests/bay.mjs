import assert from 'node:assert/strict'
import { sample, built } from '../src/city.ts'
import { design, titleOf, isCoffee } from '../src/designs.ts'
import { Query, inventory } from '../src/catalog.ts'
import { flightAt, watch, cycle, gates, scheduled } from '../src/flights.ts'
import { edges, highway, airIsland, inside } from '../src/map.ts'
import { Kit } from '../src/kit.ts'
import { landscape } from '../src/landscape.ts'
import { canWalk, BlockGrid } from '../src/street.ts'
import * as T from 'three'
const lots = sample()
const open = lots.filter((l) => l.kind === 'shop' && built(l))
assert.equal(open.length, 57)
assert.equal(new Set(open.map(titleOf)).size, 9)
assert.deepEqual(
  open.filter(isCoffee).map((l) => l.id),
  [19],
)
for (const l of open) assert.equal(design(l), design({ ...l, x: -16, z: 0, turn: 3 }))
const q = new Query()
q.text = '咖啡'
assert.equal(q.apply(inventory(lots)).length, 1)
q.text = '跑道'
assert.equal(q.apply(inventory(lots))[0].title, '湾区空港')
const map = new Kit(new T.ShaderMaterial(), false, true)
landscape(map)
const obstacles = new BlockGrid(map)
const bridges = edges.filter((e) => e.bridge && e.a.x === 129)
assert.equal(bridges.length, 2)
for (const { a, b } of bridges) {
  for (let x = a.x; x <= b.center.x; x += 0.35) {
    assert.ok(Number.isFinite(highway(x, a.z)))
    const left = canWalk({ x, z: a.z - 3.93 }, { lots, cars: [] }, obstacles),
      right = canWalk({ x, z: a.z + 3.93 }, { lots, cars: [] }, obstacles)
    assert.ok(left || right, 'both airport sidewalks blocked at ' + [x, a.z])
  }
}
console.log('PASS 57 active shops, 9 interiors, one cafe, catalog, two road crossings and foot access')
const actions = new Set()
const parked = gates.filter((_, i) => !scheduled.includes(i))
assert.equal(parked.length, 4)
let nearest = Infinity,
  closestGate = Infinity
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
for (let j = 1; j <= cycle * 100; j++) {
  const t = j / 100
  const a = flightAt(t, 0),
    b = flightAt(t, 1)
  for (const f of [a, b]) {
    const last = flightAt(t - 0.01, f.id)
    actions.add(f.action)
    if (f.visible || last.visible) assert.ok(distance(f, last) < 0.26)
    else assert.ok(Math.abs(f.z) > 660 && Math.abs(last.z) > 660)
    if (f.visible || last.visible) assert.ok(Math.cos(last.yaw - f.yaw) > 0.999)
    assert.ok(f.y - 1.24 * Math.sin(f.pitch) >= 0.12599)
    assert.ok(f.gear >= 0 && f.gear <= 1)
    if (f.y < 1) assert.ok(inside(f, airIsland))
    for (const z of parked) closestGate = Math.min(closestGate, Math.hypot(f.x - 315, f.z - z))
  }
  nearest = Math.min(nearest, distance(a, b))
  assert.ok(distance(watch(t), watch(t - 0.01)) < 1.6)
}
assert.ok(nearest > 25 && closestGate > 21)
for (const action of [
  '廊桥停靠',
  '推出机位',
  '滑向跑道',
  '起飞滑跑',
  '抬轮离地',
  '爬升',
  '飞往外埠',
  '外埠来航',
  '进近',
  '拉平接地',
  '着陆减速',
  '脱离跑道',
  '滑向机坪',
  '靠近廊桥',
])
  assert.ok(actions.has(action))
console.log(
  'PASS 20,000 flight samples, external routes, gear, ground clearance and camera. Min. aircraft centre separations',
  nearest,
  closestGate,
)
