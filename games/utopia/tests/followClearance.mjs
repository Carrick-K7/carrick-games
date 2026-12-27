import assert from 'node:assert/strict'
import * as T from 'three'
import { building } from '../src/architecture.ts'
import { CameraRig } from '../src/camera.ts'
import { sample } from '../src/city.ts'
import { room } from '../src/interiors.ts'
import { Kit, shapes } from '../src/kit.ts'
import { household } from '../src/living.ts'
import { Simulation } from '../src/simulation.ts'
import { dwelling, unitCount } from '../src/units.ts'
import { Rooms } from '../src/venues.ts'

const city = new Simulation(sample(), 1100)
const ma = city.people.find(p => p.name === '马雨桐')
assert.equal(ma.home.id, 2057)
const material = new T.MeshBasicMaterial({ side: T.DoubleSide })
const ray = new T.Raycaster(), direction = new T.Vector3(), dt = 0.05
let checks = 0

// Use the actual divider, jambs, stairwell, counter equipment and shelves.
// Intersect triangles after the broad phase: rotated bounding boxes alone
// would fill in the doorway of the mirrored unit at 2057.
function obstacles(world, lot, index) {
  const kit = new Kit(null), parts = []
  if (dwelling(lot)) household(kit, world, lot, index)
  else building(kit, lot)
  for (const { kind, mat } of kit.buckets.values()) {
    const geometry = shapes[kind]
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    for (let i = 0; i < mat.length; i += 16) {
      const mesh = new T.Mesh(geometry, material)
      mesh.matrixWorld.fromArray(mat, i)
      parts.push({ mesh, bounds: geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld) })
    }
  }
  assert(parts.length)
  return parts
}

function visit(lot, employee = false) {
  const home = dwelling(lot), index = ma.id % unitCount(lot)
  const rooms = new Rooms()
  const people = [ma.age, 38, home ? 16 : 32, home ? 10 : 24].map((age, i) => ({
    ...ma, age, id: i ? 540 + i * 6 + index : ma.id,
    at: lot, home: home ? lot : ma.home, work: employee ? lot : null, visit: undefined, hidden: true,
  }))
  const world = Object.assign(Object.create(city), { rooms, people })
  const parts = obstacles(world, lot, index)
  const cameras = people.map(p => {
    const rig = new CameraRig(new T.PerspectiveCamera(39, 16 / 9, 0.16, 1000))
    rig.focus(p)
    return { rig }
  })
  const phases = new Set()
  function advance(minute, seconds) {
    for (let tick = 0; tick < seconds / dt; tick++) {
      for (const [i, p] of people.entries()) {
        if (!p.visit) continue
        rooms.advance(p, dt, minute)
        const state = cameras[i], { rig } = state
        if (!p.visit) continue
        rig.update(dt, world)
        if (rooms.watching !== p) {
          state.eye = undefined // intentional cut at the exterior threshold
          continue
        }
        const { position: eye, quaternion: angle } = rig.cam
        const v = p.visit, where = [lot.id, i, v.phase, minute, tick].join(' / ')
        phases.add(v.phase)
        if (state.eye) {
          assert(eye.distanceTo(state.eye) < 0.35, 'camera jumped ' + where)
          assert(angle.angleTo(state.angle) < Math.PI / 8, 'camera spun ' + where)
          if (eye.equals(state.eye) && angle.equals(state.angle) && state.target.equals(rig.now)) continue
        }
        state.eye = eye.clone()
        state.angle = angle.clone()
        state.target = new T.Vector3().copy(rig.now)
        const distance = eye.distanceTo(state.target)
        assert(distance > 0.95, 'camera too close ' + where)
        ray.set(eye, rig.cam.getWorldDirection(direction))
        ray.far = distance - 0.18 // allow contact with the seat or mattress
        for (const { mesh, bounds } of parts) {
          if (ray.ray.intersectsBox(bounds))
            assert(!ray.intersectObject(mesh, false).length, 'blocked sight line ' + where)
        }
        checks++
      }
    }
  }
  if (home) {
    for (const p of people.slice(0, 2)) rooms.enter(p, 1095)
    advance(1095, 37)
    for (const p of people.slice(2)) rooms.enter(p, 1365)
    advance(1365, 45)
    assert(people.every(p => p.visit.phase === '就寝休息' && p.visit.still))
    assert.equal(people[2].visit.floor, 1)
    rooms.leave(people[2])
    advance(395, 45)
    assert(!people[2].visit)
  } else {
    for (const p of people) rooms.enter(p, 700)
    advance(700, 42)
    for (const p of people) if (p.visit) rooms.leave(p)
    advance(701, 15)
    assert(phases.has(employee ? '打烊离店' : '准备出门'))
  }
}

visit(ma.home)
visit(city.lots.find(l => room(l) && l.kind === 'flats' && unitCount(l) === 3))
visit(city.lots.find(l => room(l) && l.kind === 'villa'))
for (const id of [19, 575, 582]) {
  const lot = city.lots.find(l => l.id === id)
  visit(lot)
  visit(lot, true)
}
console.log('PASS indoor follow, bedroom doorway, stairs, service counters and reading aisles', { checks })
