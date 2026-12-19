import assert from 'node:assert/strict'
import * as T from 'three'
import { Simulation } from '../src/simulation.ts'
import { CameraRig } from '../src/camera.ts'
import { fresh, parse } from '../src/save.ts'
import { Rides, arena } from '../src/rides.ts'
import {
  farmOutline,
  trail,
  trailAt,
  trailLength,
  trailGround,
  cableLine,
  gondola,
  ridgeY,
  mountainFoot,
  beachOutline,
  airportShift,
  runways,
  ferry,
} from '../src/places.ts'
import { canWalk } from '../src/street.ts'
import { islandRoutine } from '../src/islanders.ts'
import { inside, east, west, hills, headland, airIsland, stations, rail } from '../src/map.ts'
import { flightAt } from '../src/flights.ts'
import { dist } from '../src/math.ts'
import { vessels } from '../src/water.ts'
import { citizens } from '../src/fleet.ts'
import { inventory } from '../src/catalog.ts'
const state = fresh()
for (const l of state.buildings) if (l.kind === 'bikes') l.kind = 'metro'
state.favorites = [0, 311, 312, 319, 320, 536]
const restore = parse(JSON.stringify(state))
assert.deepEqual(restore.favorites, [0, 311, 312, 319, 320])
assert.ok(
  !restore.buildings.some((b) => b.kind === 'metro') && restore.buildings.some((b) => b.kind === 'bikes'),
)
assert.ok(inventory(restore.buildings).every((b) => !b.title.includes('地铁')))
const sim = new Simulation(restore.buildings)
const locals = sim.people.filter((p) => p.farm !== undefined)
assert.equal(locals.length, 8)
for (const p of locals) {
  const actions = new Set(),
    id = p.farm
  let closest = 100,
    far = 0
  for (let s = 0; s < 1440; s += 0.5) {
    const old = { x: p.x, z: p.z }
    islandRoutine(p, s, s / 1.65, 0.5 / 1.65, 0)
    assert.ok(inside(p, farmOutline) && dist(p, old) < 0.3)
    actions.add(p.action)
    closest = Math.min(closest, Math.abs(p.z))
    far = Math.max(far, Math.abs(p.z))
  }
  assert.ok(actions.has('松土除草') && actions.has('在家休息') && actions.has('午间小憩'))
  assert.ok(closest < 13 && far > 31)
  assert.equal(p.farm, id)
}
console.log(
  'PASS eight islanders, full day, field work, farm footprint, favorites and station save migration',
)
const airport = rail(stations[2].d)
assert.ok(Math.abs(airport.x - 264) < 0.05 && Math.abs(airport.z + 16) < 0.05)
const strips = new Set()
for (const id of [0, 1]) {
  let off = false,
    arrived = false
  for (let i = 0; i < 4000; i++) {
    const f = flightAt(i * 0.05 - 59 - 100 * id, id)
    if (['起飞滑跑', '着陆减速'].includes(f.action)) {
      assert.equal(f.x, runways[f.runway] + airportShift)
      strips.add(f.runway)
    }
    if (f.z < -660 && !f.visible) off = true
    if (off && f.z > 660 && !f.visible) arrived = true
  }
  assert.ok(off && arrived)
}
assert.equal(strips.size, 4)
const outside = [0, 0, 0],
  localPorts = new Set()
for (let j = 0; j < 5600; j++) {
  const t = j * 0.1
  const near = ferry(t)
  if (near.u === 0 || near.u === 1) localPorts.add(near.u)
  vessels(t).forEach((v, i) => {
    const p = { x: v.x, z: v.y }
    if (i < 3 && (v.x < -700 || v.y > 501)) outside[i]++
    if (i === 3) assert.ok(dist(near, p) < 1e-6)
    assert.ok(
      ![east, west, farmOutline, airIsland, mountainFoot, beachOutline].some((poly) => inside(p, poly)),
    )
    assert.ok(!hills.some(([x, z, w, , d], i) => headland(i, (v.x - x) / w, (v.y - z) / d) > -0.87))
  })
}
assert.equal(localPorts.size, 2)
assert.ok(outside.every((n) => n > 0))
console.log(
  'PASS all 4 runway assignments, both planes exit, 3 open sea routes + island ferry both docks, 22400 marine samples',
)
let clearance = Infinity
for (let i = 0; i <= 760; i++) {
  const cab = gondola(i / 10, 0)
  assert.ok(Math.hypot(cab.x - gondola(i / 10 - 0.01, 0).x, cab.z - gondola(i / 10 - 0.01, 0).z) < 0.1)
  clearance = Math.min(clearance, cab.y - ridgeY(cab.x, cab.z))
}
assert.ok(clearance > 2.5)
for (let i = 1; i < 4; i++) {
  const tower = cableLine(i / 4, 0)
  assert.ok(trail.every((q) => dist(tower, q) > 2))
}
for (const p of trail) {
  assert.ok(Math.abs(trailGround(p) - p.y) < 0.04)
  assert.ok(canWalk(p, sim, { hit: () => false }))
  assert.ok(p.y >= ridgeY(p.x, p.z) + 0.32)
}
const r = new Rides()
r.enter('climb', 0)
for (let i = 0; i < 1200; i++) r.control(0.1, new Set(['KeyW']))
assert.equal(r.distance, trailLength)
assert.ok(dist(trailAt(1), r.hike) < 0.001)
r.control(0.4, new Set(['KeyS']))
assert.ok(r.distance < trailLength)
console.log(
  'PASS cable clearance, all support towers, uphill and downhill, trail length',
  trailLength,
  'min clearance',
  clearance,
)
r.enter('bumper', 0)
r.cars[0].x = arena.x - 1.2
r.cars[0].z = arena.z
r.cars[0].vx = 6
r.cars[1].x = arena.x + 1.2
r.cars[1].z = arena.z
r.cars[1].vx = -6
r.control(0.01, new Set(['KeyD']))
assert.ok(r.cars[0].vx < 0 && r.cars[1].vx > 0)
r.enter('bumper', 0)
for (let i = 0; i < 60 * 90 && r.score < 8; i++) {
  r.target = r.star
  r.control(1 / 60, new Set())
  assert.ok(
    r.cars.every(
      (c) => Math.abs(c.x - arena.x) < arena.halfX - 1.22 && Math.abs(c.z - arena.z) < arena.halfZ - 1.22,
    ),
  )
}
assert.equal(r.score, 8)
assert.ok(r.title(0).includes('收齐'))
r.enter('bumper', 42)
assert.equal(r.score, 0)
assert.equal(r.elapsed, 0)
console.log('PASS bumper car collision, wall containment, collect 8 stars, win and replay')
globalThis.innerWidth = 1920
globalThis.innerHeight = 1080
const rig = new CameraRig(new T.PerspectiveCamera(39, 16 / 9, 0.16, 2100))
for (let i = 0; i < 20; i++) {
  rig.zoom(245, 960, 540)
  rig.update(0.16, sim, true)
}
assert.ok(rig.now.d >= 793 && rig.cam.near > 8)
rig.explore(sim).walk({ x: -312, z: 0 })
rig.update(0.03, sim, true)
assert.equal(rig.cam.near, 0.16)
console.log('PASS long and street-level clip distances')
