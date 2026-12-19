import assert from 'node:assert/strict'
import * as T from 'three'
import { Kit } from '../src/kit.ts'
import { pedestrian } from '../src/residents.ts'
import { landscape, signals } from '../src/landscape.ts'
import { sample, available, check, capacity, population, built, makeLot } from '../src/city.ts'
import { BlockGrid, canWalk, Street } from '../src/street.ts'
import { depth, room, local, street, walkable } from '../src/interiors.ts'
import { Simulation, choices } from '../src/simulation.ts'
import { seats } from '../src/venues.ts'
import { isSlip, through, lead, rampLen, expressPoint, len } from '../src/express.ts'
import { nodes, edges, sample as point, highway } from '../src/map.ts'
import { toGrid, zoneYaw, moon, near, nearest } from '../src/curves.ts'
import { fleet } from '../src/fleet.ts'
import { dist } from '../src/math.ts'
import { zoneLot, potential } from '../src/growth.ts'
import { snapshot, parse, read, write, fresh, key } from '../src/save.ts'

const mem = new Map()
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) }
const old = { ...fresh(), format: 'TINY-01', buildings: sample().slice(0, 74), favorites: [7, 110] }
delete old.layout
delete old.growth
old.buildings.splice(37, 1)
old.buildings.push(makeLot('park', 54, 29, 575))
old.buildings[0].turn = 3
const raw = JSON.stringify(old)
localStorage.setItem(key + '.auto', raw)
const upgraded = read()
assert.equal(upgraded.buildings.length, sample().length)
assert.equal(upgraded.format, 'TINY-05')
assert.deepEqual(upgraded.buildings.slice(0, 74), old.buildings)
assert.deepEqual(upgraded.favorites, old.favorites)
assert.equal(parse(JSON.stringify({ ...old, buildings: [] })).buildings.length, 0)
assert.ok(write(upgraded))
assert.equal(localStorage.getItem(key + '.v01.auto'), raw)
assert.deepEqual(read(), upgraded)
const beforeRoads = fresh()
delete beforeRoads.layout
beforeRoads.buildings = beforeRoads.buildings.map((l) => ({ ...l, ...toGrid(l) }))
beforeRoads.favorites = [41, 17]
const legacySave = JSON.stringify(beforeRoads)
localStorage.setItem(key + '.manual', legacySave)
const moved = read('manual')
assert.equal(moved.layout, 2)
assert.equal(moved.buildings.length, sample().length)
assert.deepEqual(moved.favorites, beforeRoads.favorites)
for (const [i, l] of moved.buildings.entries()) {
  const ref = beforeRoads.buildings[i]
  assert.ok(dist(toGrid(l), ref) < 1e-6)
  if (l.z > -224 && zoneYaw(l)) assert.ok(dist(l, ref) > 5)
  assert.deepEqual({ ...l, x: ref.x, z: ref.z }, ref)
}
assert.ok(write(moved, 'manual'))
assert.equal(localStorage.getItem(key + '.v07.manual'), legacySave)
assert.deepEqual(read('manual'), moved)
assert.equal(edges.filter((e) => e.walkOnly).length, 7)
const moonBridge = edges.find((e) => moon(e.a, e.b))
assert.ok(moonBridge.bridge && moonBridge.span > 120)
for (const start of nodes) {
  assert.ok(start.drives.length >= 2)
  const reachable = new Set([start])
  for (const n of reachable) for (const id of n.drives) reachable.add(nodes[id])
  assert.equal(reachable.size, nodes.length)
}
for (const e of edges) {
  for (let d = 0; d < e.span; d += 0.51) {
    const a = point(e.a, e.b, d, 1.44),
      b = point(e.b, e.a, e.span - d, -1.44)
    assert.ok(dist(a, b) < 1e-6)
    if (e.bridge) {
      assert.ok(Math.abs(highway(a.x, a.z) - a.y) < 0.02)
      assert.ok(near(a, e, 2) && Math.abs(nearest(a, e).gap - 1.44) < 0.01)
    }
  }
}
console.log('PASS V0.7 road migration and idempotent reload, connected driving network and bend alignment')
const bad = fresh()
bad.buildings.find((l) => l.growth).growth.progress = -100
assert.throws(() => parse(JSON.stringify(bad)))
bad.buildings.find((l) => l.growth).growth.progress = 1
bad.buildings.find((l) => l.growth).growth.zone = ['office']
assert.throws(() => parse(JSON.stringify(bad)))
console.log('PASS V0.1 migration with edited lots, ID collision, empty slots, favorites and raw local backup')

const lots = sample(),
  pads = available('flats', lots)
assert.ok(pads.length >= 3)
const newLots = ['home', 'business', 'office'].map((z, i) => zoneLot(z, pads[i].x, pads[i].z, 1001 + i))
for (const l of newLots) {
  assert.equal(check(l, lots), '')
  lots.push(l)
}
const w = new Simulation(lots)
const [home] = newLots
const start = population(lots)
w.growth = false
w.step(10)
assert.equal(home.growth.age, 0)
w.growth = true
w.speed = 0
w.step(10)
assert.equal(home.growth.age, 0)
w.speed = 1
w.step(10)
assert.ok(home.growth.progress > 0 && home.growth.progress < 1)
assert.ok(!built(home))
const snap = snapshot(w, new Set([1, 2]), 2, true)
assert.deepEqual(parse(JSON.stringify(snap)), snap)
const progress = home.growth.progress
w.growth = false
w.step(2)
w.growth = true
assert.equal(home.growth.progress, progress)
w.step(40)
assert.ok(newLots.every((l) => built(l) && l.growth.fill > 0))
assert.equal(population(w.lots), start)
assert.ok(population([home]) > 0)
const score = potential(home, w.lots, w.cars).score
assert.ok(score > potential(home, [home], w.cars).score)
w.step(350)
assert.ok(newLots.every((l) => l.growth.level > 1))
assert.ok(w.people.some((p) => p.home === home))
for (const l of newLots.slice(1)) assert.ok(w.people.some((p) => p.work === l))
assert.ok(w.lots.some((l) => l.growth?.level === 3))
assert.ok(w.lots.every((l) => l.growth === undefined || l.growth.fill === 1))
assert.deepEqual(
  w.lots.filter((l) => !l.growth),
  sample().filter((l) => !l.growth),
)
console.log(
  'PASS natural growth, score, pause, progress saved, population, upgrades',
  newLots.map((l) => [l.kind, l.h, l.growth.level]),
)
const road = new Simulation(sample())
// Keep the driving fixture independent of random weather and restaurant demand.
road.supply.setWeather(road, 0)
assert.equal(new Set(road.cars.map((c) => c.kind)).size, fleet.length)
assert.equal(fleet.length, 14)
let ramps = 0
for (const a of nodes)
  for (const id of a.drives) {
    const b = nodes[id]
    if (!isSlip(a, b)) continue
    ramps++
    const main = nodes.find((n) => through(a, n))
    const other = nodes.find((n) => through(n, b))
    for (let t = 0; t < lead; t += 0.8) {
      assert.ok(dist(expressPoint(a, b, t), expressPoint(a, main, t)) < 1e-6)
      assert.ok(dist(expressPoint(a, b, rampLen - t), expressPoint(other, b, 120 - t)) < 1e-6)
    }
  }
assert.equal(ramps, 4)
const lights = new Kit(new T.ShaderMaterial(), true)
const count = (k) => [...k.buckets.values()].reduce((s, b) => s + b.mat.length / 16, 0)
for (const t of [0, 7, 13.2, 16, 20]) {
  lights.reset()
  signals(lights, t)
  assert.equal(count(lights), 54)
}
const figure = new Kit(new T.ShaderMaterial(), true)
const parts = (p, d, rain, t) => {
  figure.reset()
  pedestrian(figure, p, d * d, rain, t)
  for (const b of figure.buckets.values()) assert.ok(b.mat.every(Number.isFinite))
  return count(figure)
}
for (const p of road.people) {
  const a = parts(p, 3, false, 1.4),
    b = parts(p, 25, false, 1.4),
    c = parts(p, 80, false, 1.4)
  assert.ok(a > b && b > c)
  assert.equal(c, 4)
  if (p.id % 5 !== 0) assert.ok(parts(p, 3, true, 1.4) > a)
}
console.log('PASS 54 lit signal heads, near/mid/far detail and umbrellas for all residents')
const k = new Kit(new T.ShaderMaterial())
landscape(k)
const blocks = new BlockGrid(k),
  st = new Street(road, blocks)
const driver = road.cars[0]
st.drive(driver)
const press = (s, seconds) => {
  const keys = new Set([s])
  st.before(keys)
  road.step(seconds)
  st.step(seconds, keys)
}
press('KeyS', 1)
assert.equal(driver.speed, 0)
press('KeyW', 0.9)
assert.ok(driver.speed > 1)
let swaps = 0,
  turns = 0
for (let i = 0; i < 1800; i++) {
  if (
    driver.turn < 0 &&
    driver.run < lead - 1 &&
    (through(driver.from, driver.to) || isSlip(driver.from, driver.to))
  ) {
    assert.ok(road.steer('straight'))
    assert.ok(through(driver.from, driver.to))
    assert.ok(road.steer('right'))
    assert.ok(isSlip(driver.from, driver.to))
    swaps++
  } else if (driver.turn < 0 && !road.steering) {
    const next = choices(driver)
    const dir = next.ramp ? 'ramp' : next.right ? 'right' : next.straight ? 'straight' : 'left'
    assert.ok(road.steer(dir))
    assert.equal(driver.next, next[dir])
    turns++
  }
  press('KeyW', 0.1)
  assert.ok(Number.isFinite(st.x + st.y + st.z + st.pitch + st.yaw))
  for (const b of road.cars)
    if (b !== driver)
      assert.ok(
        Math.hypot(driver.x - b.x, driver.y - b.y, driver.z - b.z) > 1.55,
        'close pass ' + i + ' / ' + b.id,
      )
}
assert.ok(turns >= 4 && swaps > 0)
st.walk({ ...st })
assert.equal(road.driver, null)
assert.equal(road.walker, st)
assert.ok(canWalk(st, road, blocks))
assert.ok(!canWalk({ x: -15, z: -1 }, road, blocks))
const entry = road.lots.filter(room)
for (const l of entry) {
  st.arrive(l)
  assert.equal(st.mode, 'inside')
  const p = { x: st.x, z: st.z }
  st.step(0.53, new Set(['KeyW']))
  assert.ok(dist(st, p) > 0.4)
  let q = local(l, st)
  assert.ok(walkable(l, q.x, q.z))
  st.step(14, new Set(['KeyW']))
  q = local(l, st)
  assert.ok(walkable(l, q.x, q.z))
  // A busy restaurant may be full after the drive. Exercise both states in every room.
  const prior = road.rooms.blocks.get(l.id)
  const occupied = Array.from({ length: seats(l) }, (_, seat) => ({ visit: { seat, unit: st.unit } }))
  const diners = new Set(occupied)
  road.rooms.blocks.set(l.id, diners)
  st.sit()
  assert.equal(st.sitting, false)
  assert.equal(road.rooms.player.seat, -1)
  assert.equal(road.rooms.message, '暂时满座，请稍候')
  diners.delete(occupied[0])
  st.sit()
  assert.ok(st.sitting)
  assert.equal(road.rooms.player.seat, 0)
  st.sit()
  assert.ok(!st.sitting)
  if (prior) road.rooms.blocks.set(l.id, prior)
  else road.rooms.blocks.delete(l.id)
  st.leave()
  assert.equal(st.mode, 'walk')
  assert.ok(canWalk(st, road, blocks))
  assert.ok(st.nearby?.id === l.id, 'exit #' + l.id)
}
st.close()
assert.equal(road.walker, null)
console.log(
  'PASS fleet, 4 tangent ramps, braking, turns, alley and indoor collision, all entrances and seats',
  { turns, swaps, rooms: entry.length },
)
