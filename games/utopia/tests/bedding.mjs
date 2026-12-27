import assert from 'node:assert/strict'
import * as T from 'three'
import { sample } from '../src/city.ts'
import { upperFloor } from '../src/childhood.ts'
import { homePose, lieDown, sleepDuration } from '../src/homeMotion.ts'
import { Kit, shapes } from '../src/kit.ts'
import { quilt } from '../src/quilt.ts'
import { pedestrian } from '../src/residents.ts'
import { Section } from '../src/sectionView.ts'
import { Simulation } from '../src/simulation.ts'
import { Rooms } from '../src/venues.ts'

// Exercise the actual slots, orientations, stair landings and model heights.
const city = new Simulation(sample())
const home = city.lots.find(l => l.id === 2057)
const k = new Kit(null)
const cloth = new T.Mesh(shapes[quilt])
cloth.matrixAutoUpdate = false
const ray = new T.Raycaster()
const rows = () => k.buckets.get(quilt)?.mat ?? []
const poses = [lieDown, (lieDown + sleepDuration) / 2, sleepDuration]
let checks = 0
for (const unit of [0, 1]) {
  const rooms = new Rooms()
  const family = [36, 63, 1, 10].map((age, i) => ({
    ...city.people[i], id: 540 + i * 2 + unit, age, hidden: true,
    at: home, home, visit: undefined, ox: 0, oz: 0,
  }))
  const w = Object.assign(Object.create(city), { people: family, rooms })
  for (const p of family) rooms.enter(p, 1365)
  for (let n = 0; n < 750; n++)
    for (const p of family) rooms.advance(p, .05, 1365)

  const spans = new Map()
  for (const p of family) {
    const v = p.visit
    assert.equal(v.phase, '就寝休息')
    assert(v.still && !v.motion)
    const y = p.y + .4325
    assert(Math.abs(p.y - .235 - v.floor * upperFloor) < 1e-6)
    function draw(t, rising) {
      const pose = structuredClone(v)
      if (p.age >= 2) homePose(pose, t, rising, .01)
      k.reset()
      pedestrian(k, { ...p, x: pose.x, z: pose.z, a: pose.a, visit: pose }, 1, false, 2.41)
      return rows().slice()
    }
    if (p.age >= 2) {
      const samples = poses.map(t => draw(t, false))
      assert.equal(samples[0].length, 0)
      assert.equal(samples[1].length, 16)
      assert(samples[1][14] > samples[2][14], 'binding travels toward the chest')
      assert.deepEqual(draw(poses[1], true), samples[1])
      assert.equal(draw(poses[0], true).length, 0)
    }
    const mat = draw(sleepDuration, false)
    assert.equal(mat.length, 16)
    cloth.matrix.fromArray(mat)
    const box = new T.Box3().setFromObject(cloth)
    assert(Math.abs(box.min.y - y) < .003)
    assert(box.max.z < v.z + .678)
    assert(box.min.z > new T.Vector3(0, .84, 0).applyMatrix4(k.base).z, 'covered face')
    assert(!spans.get(v.floor)?.intersectsBox(box), 'shared the other pillow')
    spans.set(v.floor, box)
    // The actual triangles must clear the chest, knees and both feet.
    for (const [x, h, z] of [[.109, .49, 0], [.06, .22, .078], [.11, .036, -.078]]) {
      const point = new T.Vector3(x, h, z).applyMatrix4(k.base)
      ray.set(new T.Vector3(point.x, y + 1, point.z), new T.Vector3(0, -1, 0))
      const hit = ray.intersectObject(cloth)[0]
      assert(hit && hit.point.y > point.y, 'body through quilt')
      checks++
    }
  }
  for (const floor of [0, 1]) {
    const scene = new Section(home, unit, floor)
    scene.prepare(w, 0, 1280, 800, true)
    assert.equal(scene.peopleKit.buckets.get(quilt).mat.length, 32)
    assert.equal(scene.people.length, 2)
    scene.dispose()
  }
  // The inner sleeper has to move over the foot of the bed without
  // disturbing the adjacent cover. Do not let either side give up its slot.
  const first = family.find(p => p.visit.slot === 0)
  rooms.leave(first)
  let supported = false
  for (let i = 0; i < 44; i++) {
    rooms.advance(first, .05, 415)
    supported ||= first.visit.motion?.brace > .1
  }
  assert(supported)
  assert.equal(family.find(p => p.visit.slot === 1).visit.phase, '就寝休息')
  for (const p of family) if (!p.visit.leaving) rooms.leave(p)
  for (let i = 0; i < 500; i++) for (const p of family) if (p.visit) rooms.advance(p, .05, 415)
  assert(family.every(p => !p.visit))
}
console.log('PASS individual blankets, mirrored beds, uncovering, loft and cutaways', checks)
