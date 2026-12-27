import assert from 'node:assert/strict'
import * as T from 'three'
import { Simulation } from '../src/simulation.ts'
import { sample } from '../src/city.ts'
import { landscape } from '../src/landscape.ts'
import { building } from '../src/architecture.ts'
import { Kit } from '../src/kit.ts'
import { BlockGrid } from '../src/street.ts'
import { bridges, deck, protectedRoad } from '../src/bridges.ts'
import { Footpaths } from '../src/footpaths.ts'
import { CameraRig } from '../src/camera.ts'
import { pedestrian } from '../src/residents.ts'
import { Rooms, approach } from '../src/venues.ts'
import { dwelling, unit, unitCount } from '../src/units.ts'
import { street, local, room, walkable } from '../src/interiors.ts'

const w = new Simulation(sample())
const ma = w.people.find((p) => p.name === '马雨桐')
assert.equal(ma.home.id, 2057)
assert.equal(unit(ma.home, ma.id).mirror, -1)
const kit = new Kit(new T.ShaderMaterial())
landscape(kit)
const streetGrid = new BlockGrid(kit)
kit.reset()
for (const lot of w.lots) if (!lot.growth) building(kit, lot)
const lots = new BlockGrid(kit)

// Test the actual fence, tree and hedge geometry. The route must first
// line up with each entrance from either direction along its own frontage.
let doors = 0
for (const l of w.lots) {
  if (!dwelling(l) || !room(l)) continue
  for (let j = 0; j < unitCount(l); j++) {
    const u = unit(l, j)
    for (const side of [-1, 1]) {
      const start = street(l, side * 5, 4.58)
      const path = [start, ...approach(l, j, start)]
      for (let i = 1; i < path.length; i++)
        assert(!lots.intersects(path[i - 1], path[i], 0.24, 0.07), 'blocked door ' + l.id + '/' + j)
      const end = local(l, path.at(-1))
      assert(Math.abs(end.x - u.entry) < 1e-7 && end.z > u.front + 0.4)
    }
    doors++
  }
}
assert(doors > 400)

// Probe a single narrow obstruction between two clear waypoints, and make
// sure rerouting never consumes the signal or changes the station landing.
kit.reset()
kit.at(0, 0, 0, 0.48)
kit.box(0, 1, 0, 0.08, 1.4, 0.08, 0)
const paths = new Footpaths([new BlockGrid(kit)])
const crossing = { x: 4, z: 0, cross: 0 },
  lift = { x: 5, z: 0, level: 0.24 }
const walker = { x: -1.6, z: 0, y: 0.24, route: [{ x: 0, z: 0 }, { x: 1.6, z: 0 }, crossing, lift] }
paths.prepare(walker)
assert.equal(walker.route.at(-2), crossing)
assert.equal(walker.route.at(-1), lift)
let last = walker
for (const step of walker.route.slice(0, -2)) {
  assert(paths.clear(last, step, walker.y))
  last = step
}
assert.equal(last.x, 1.6)

// Exercise the named resident and both mirrored layouts, including the
// first standing frame after sleep. A bed must turn with the building.
const rig = new CameraRig(new T.PerspectiveCamera(39, 16 / 9, 0.16, 1000))
function checkHome(l, id) {
  const u = unit(l, id),
    rooms = new Rooms()
  const p = { ...ma, id, home: l, at: l, visit: undefined, hidden: true }
  const world = Object.assign(Object.create(w), { rooms })
  rig.focus(p)
  rooms.enter(p, 1120)
  function advance(minute, until) {
    for (let i = 0; i < 1200; i++) {
      rooms.advance(p, 0.05, minute)
      rig.update(0.05, world)
      const v = p.visit
      if (!v) return assert.equal(until, 'outside')
      if (!v.still) assert(walkable(l, v.x, v.z, v.unit), 'walking through furniture ' + v.phase)
      assert(rig.cam.position.distanceTo(new T.Vector3(p.x, p.y + 0.88, p.z)) > 0.86)
      if (v.still && !v.motion && v.phase === until) return
    }
    assert.fail('missed ' + until)
  }
  advance(1120, '在家用餐')
  assert(p.visit.seated)
  advance(1120, '沙发小憩')
  assert(p.visit.seated)
  assert((p.visit.x - u.x) * u.mirror < u.w / 2 - 0.55)
  advance(1350, '就寝休息')
  kit.reset()
  pedestrian(kit, p, 1, false, 0)
  const feet = local(l, new T.Vector3().setFromMatrixPosition(kit.base))
  const head = local(l, new T.Vector3(0, 0.84, 0).applyMatrix4(kit.base))
  assert(Math.abs(feet.x - p.visit.x) < 1e-6 && Math.abs(head.x - p.visit.x) < 1e-6)
  assert(feet.z > p.visit.z + 0.4 && head.z < p.visit.z - 0.25)
  const heel = new T.Vector3(-0.061, 0.016, 0).applyMatrix4(kit.base)
  const back = new T.Vector3(-0.119, 0.39, 0).applyMatrix4(kit.base)
  assert(Math.abs(heel.y - 0.6675) < 0.01 && Math.abs(back.y - 0.6675) < 0.025)
  advance(370, '在家用餐')
  rooms.leave(p)
  advance(480, 'outside')
  assert(!p.hidden)
  assert(local(l, p).z > u.front + 0.4)
  if (l === ma.home) assert(Math.abs(local(l, rig.cam.position).x) < Math.abs(u.entry))
  // Cancellation during the exit leaves p.at unchanged, but the resident
  // has reached the outside. Planning for home must send them back inside.
  world.plan(p, false, l)
  assert(p.hidden && p.visit?.l === l)
  assert.equal(p.visit.phase, '进门换鞋')
}
checkHome(ma.home, ma.id)
for (const l of [
  w.lots.find((a) => a.kind === 'flats' && unitCount(a) === 3 && room(a)),
  w.lots.find((a) => a.kind === 'villa' && unit(a).pool && room(a)),
  w.lots.find((a) => a.kind === 'villa' && !unit(a).pool && room(a)),
])
  for (const axis of [0, 1.2, -2.1, Math.PI]) checkHome({ ...l, axis }, ma.id)

// Repeat a working day with the same geometry refreshes as the live game.
// Sample actual rendered centres including crowd displacement.
w.setTime(300)
w.supply.setWeather(w, 0)
const bridgeTrips = new Set()
let revision = -1,
  checks = 0,
  tracked = 0,
  growth
for (let i = 0; i < 12000; i++) {
  if (revision !== w.revision) {
    revision = w.revision
    kit.reset()
    for (const l of w.lots) if (l.growth) building(kit, l)
    growth = new BlockGrid(kit)
    w.footpaths = new Footpaths([streetGrid, lots, growth])
  }
  w.step(0.15)
  for (const id of w.crossing)
    assert(!bridges.some((b) => b.n.id === id), 'zebra crossing on a protected road')
  for (const p of w.people) {
    const step = p.route[0]
    if (step?.bridge && p.y === deck && p.action === '步行过天桥') bridgeTrips.add(step.bridge)
    if (p.hidden || p.visit || p.farm !== undefined || p.cab || p.ride || p.y > 1 || !p.speed) continue
    const q = { x: p.x + p.ox, z: p.z + p.oz }
    assert(!protectedRoad(q), p.name + ' in a protected lane')
    if (streetGrid.hit(q, p.y, 0.07) || lots.hit(q, p.y, 0.07) || growth.hit(q, p.y, 0.07))
      assert.fail([p.name, w.minutes, p.action, q.x, q.z].join(' '))
    checks++
    if (p === ma) tracked++
  }
}
assert.equal(bridgeTrips.size, bridges.length)
assert(tracked > 500 && checks > 500000)
assert.equal(ma.at, ma.home)
console.log('PASS door clearance, sleep, seating, camera and outdoor routes', { doors, checks, tracked })
