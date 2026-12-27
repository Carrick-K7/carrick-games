import assert from 'node:assert/strict'
import * as T from 'three'
import { Simulation } from '../src/simulation.ts'
import { sample } from '../src/city.ts'
import { outsole, sock, upper } from '../src/footwear.ts'
import { Kit, shapes } from '../src/kit.ts'
import { Rooms } from '../src/venues.ts'
import { room, walkable, local } from '../src/interiors.ts'
import { unit, unitCount } from '../src/units.ts'
import { CameraRig } from '../src/camera.ts'
import { Section } from '../src/sectionView.ts'
import { pedestrian } from '../src/residents.ts'
import { cushionTop, upperFloor } from '../src/childhood.ts'
import { stair, stairBack } from '../src/homeMotion.ts'
import { atmosphere } from '../src/atmosphere.ts'
import { fleetCount } from '../src/fleet.ts'

// At the toe the silhouette should narrow in plan and drop below the
// instep in profile. Check the geometry shared by children and adults.
for (const kind of [outsole, upper, sock]) {
  const mesh = shapes[kind], pos = mesh.attributes.position
  mesh.computeBoundingBox()
  const { min, max } = mesh.boundingBox
  let tip = 0, crown = -Infinity, heel = -Infinity
  for (let i = 0; i < pos.count; i++) {
    if (pos.getX(i) > max.x - 0.009) tip = Math.max(tip, Math.abs(pos.getZ(i)))
    if (pos.getX(i) < 0) heel = Math.max(heel, pos.getY(i))
    if (pos.getX(i) > 0.09) crown = Math.max(crown, pos.getY(i))
  }
  assert(tip > 0 && tip < max.z * 0.65, 'blunt toe')
  if (kind === outsole) assert(heel - min.y < 0.022 && crown > heel, 'thick sole or missing toe lift')
  else assert(crown > min.y && crown < max.y - 0.025, 'flat instep')
}

const city = new Simulation(sample(), 1100)
const ma = city.people.find((p) => p.name === '马雨桐')
assert.equal(unit(ma.home, ma.id).mirror, -1)
const child = city.newResident('程雨禾', 0, ma.home)
assert(child.id >= 536)
const material = new T.ShaderMaterial()
const k = new Kit(material)
const rig = new CameraRig(new T.PerspectiveCamera(39, 16 / 9, 0.16, 1000))
const point = (x, y, z) => new T.Vector3(x, y, z).applyMatrix4(k.base)
function figure(p, distance = 3, rain = false) {
  k.reset()
  pedestrian(k, p, distance ** 2, rain, 2.4)
  for (const b of k.buckets.values()) assert(b.mat.every(Number.isFinite))
  return new T.Vector3().setFromMatrixScale(k.base).y
}
function checkPair(kind) {
  const count = key => (k.buckets.get(key)?.mat.length ?? 0) / 16
  assert.equal(count(outsole), kind === outsole ? 2 : 0)
  assert.equal(count(upper), count(outsole))
  assert.equal(count(sock), kind === sock ? 2 : 0)
}
function footHeights(kind) {
  const { mat } = k.buckets.get(kind)
  const positions = shapes[kind].attributes.position
  const matrix = new T.Matrix4(), vertex = new T.Vector3()
  return [0, 16].map(offset => {
    matrix.fromArray(mat, offset)
    let bottom = Infinity
    for (let i = 0; i < positions.count; i++)
      bottom = Math.min(bottom, vertex.fromBufferAttribute(positions, i).applyMatrix4(matrix).y)
    return bottom
  })
}
const color = (n) => [...k.buckets.values()].some((b) =>
  b.col.some((r, i, colors) => i % 3 === 0 &&
    (Math.round(255 * r) << 16 | Math.round(255 * colors[i + 1]) << 8 | Math.round(255 * colors[i + 2])) === n))
let last = 0
for (let age = 0; age <= 18; age++) {
  // Use a single person object and id through school and graduation. A
  // look cached at birth must never pin that person's body to its old size.
  child.age = age
  const height = figure(child)
  assert(height > last && height <= 1.04)
  assert(Math.abs(point(0, 0, 0).y - child.y) < 1e-8)
  if (age >= 2) {
    checkPair(outsole)
    for (const sole of footHeights(outsole)) assert(Math.abs(sole - child.y) < 1e-5)
  }
  if (age < 6) assert(color(0x448a96))
  if (age >= 6 && age < 12) assert(color(0xffcd4d) && color(0x367196))
  else assert(!color(0xffcd4d))
  if (age >= 12 && age < 18) assert(color(0x394664))
  assert.equal(figure(child, 23, true), height)
  if (age >= 2) checkPair(outsole)
  assert.equal(figure(child, 85, true), height)
  last = height
}
assert.equal(figure({ ...child, age: 49 }), last)
child.age = 6
child.hidden = false
rig.portrait(child, 0)
rig.update(0, city, true)
assert(rig.now.y > child.y && rig.now.y < child.y + 0.48 && rig.goal.d < 2.36)

let poses = 0, views = 0
function familyAt(l, j) {
  const u = unit(l, j), count = unitCount(l)
  const rooms = new Rooms()
  const family = [36, 38, 1, 10].map((age, i) => ({
    ...child, age, id: (540 + 6 * i) + j, name: '家庭成员' + i, home: l, work: l, at: l,
    hidden: true, visit: undefined,
  }))
  for (const p of family) {
    assert.equal(p.id % count, j)
    rooms.enter(p, 1095)
  }
  const w = Object.assign(Object.create(city), { rooms, people: family })
  const live = new Section(l)
  live.select(j)
  function tick(m, seconds) {
    for (let i = 0; i < seconds * 20; i++) {
      const places = new Set()
      for (const p of family) {
        rooms.advance(p, 0.05, m)
        const v = p.visit
        if (v.waiting) continue
        assert.equal(v.unit, j)
        if (p.age < 2) {
          figure(p)
          checkPair(sock)
        }
        if (!v.still) {
          const onFlight = Math.abs(v.x - u.x + u.mirror * (u.w / 2 - stair.x)) < 1e-5
          if (v.motion?.stair) {
            assert(onFlight, 'missed the staircase')
            assert(p.y >= 0.235 && p.y <= 0.235 + upperFloor, 'left the stairwell')
          } else {
            // The player cannot walk off the landing. A resident using the
            // stairs crosses that buffer along the centreline of the flight.
            const back = u.front - v.z
            const landing = v.floor && onFlight && back >= stairBack(stair.end) - 1e-5 && back <= stair.landing
            assert(landing || walkable(l, v.x, v.z, j, !!v.floor), 'passed through a divider or bed')
            assert.equal(p.y, 0.235 + (v.floor ? upperFloor : 0))
          }
          assert(p.age >= 2, 'infant walked across the room')
        }
        if (v.seat >= 0) {
          assert(!places.has(v.seat), 'seat double-booked')
          places.add(v.seat)
        }
      }
    }
  }
  function inspect(sleep) {
    const positions = new Set()
    for (const p of family) {
      const v = p.visit
      assert(v.still && !v.waiting)
      assert.equal(v.phase === '就寝休息', sleep)
      const key = [v.x, v.z, v.floor].join('/')
      assert(!positions.has(key), 'overlapping family members')
      positions.add(key)
      const h = figure(p)
      checkPair(sock)
      if (sleep) {
        const pillow = local(l, point(0, 0.84, 0))
        assert(Math.abs(pillow.x - v.x) < 1e-5 && pillow.z < v.z - 0.18)
        const duvet = 0.6675 + v.floor * upperFloor
        assert(Math.abs(point(-0.061, 0.016, 0).y - duvet) < 0.01)
        assert(Math.abs(point(-0.119, 0.39, 0).y - duvet) < 0.025)
      } else {
        assert(v.seated)
        assert(Math.abs(point(0, 0.333, 0).y - cushionTop(v)) < 1e-5)
        for (const sole of footHeights(sock)) {
          assert(sole >= p.y - 1e-5)
          if (p.age < 2) assert(sole > p.y + 0.05)
          if (p.age >= 18) assert(Math.abs(sole - p.y) < 1e-5)
        }
      }
      const head = point(0, 0.84, 0)
      assert.equal(figure(p, 23), h)
      checkPair(sock)
      assert.equal(figure(p, 85), h)
      assert(point(0, 0.84, 0).distanceTo(head) < 1e-6)
      assert.equal([...k.buckets.values()].reduce((n, b) => n + b.mat.length / 16, 0), 4)
      rig.focus(p)
      rig.update(0.05, w, true)
      assert.equal(w.rooms.watching, p)
      assert.equal(rig.cam.position.y > 2, !!v.floor)
      assert(rig.cam.matrixWorld.elements.every(Number.isFinite))
      poses++
    }
    for (const f of [0, 1]) {
      live.level(f)
      live.prepare(w, 0, 1280, 800, true)
      assert.equal(live.people.length, sleep ? 2 : f ? 0 : 4)
      for (const person of live.people) {
        assert.equal(person.p.visit.floor, f)
        assert.equal(live.pick((1 + person.head.x) * 640, (1 - person.head.y) * 400, 1280, 800), person.p)
      }
      views++
    }
  }
  tick(1095, 32)
  assert.equal(family[2].visit.phase, '听家人讲故事')
  assert.equal(family[3].visit.phase, '写作业')
  inspect(false)
  tick(1365, 45)
  inspect(true)
  tick(395, 45)
  inspect(false)
  const extra = { ...family[1], id: 588 + j, visit: undefined }
  rooms.enter(extra, 395)
  assert(extra.visit.waiting)
  rooms.drop(family[1])
  for (let i = 0; i < 400; i++) rooms.advance(extra, 0.05, 395)
  assert(!extra.visit.waiting && extra.visit.seated)
  live.dispose()
}
const villa = city.lots.find((l) => room(l) && l.kind === 'villa')
const row = city.lots.find((l) => room(l) && l.kind === 'flats' && unitCount(l) === 3)
for (const l of [ma.home, row, villa])
  for (let j = 0; j < unitCount(l); j++) familyAt({ ...l, axis: 1.14 }, j)

// An old counter snapshot cannot turn a school visitor into a member of staff.
const cafe = city.lots.find((l) => l.id === 19)
const counter = new Rooms()
Object.assign(child, { age: 11, at: cafe, work: cafe })
counter.enter(child, 800)
assert(!child.visit.employee)
figure(child)
checkPair(outsole)
child.work = child.home
counter.restoreCounter(city, cafe, [{
  id: child.id, seat: 1, slot: 0, time: 1, phase: '坐下喝咖啡', duration: 15,
  x: 1, z: 1, a: 0, path: [], seated: true, still: true,
}])
assert.notEqual(child.visit.seat, 1)

// Verify geometry capacity and the final instance, not just the count sent
// to the GPU. Exercise expansion, shrink and reuse on a single weather rig.
const weather = new T.Group()
const update = atmosphere({ u: {}, weather }, k)
const blobs = weather.children.find((obj) => obj.geometry.getAttribute('scaleYaw'))
for (const n of [536, 720, 896, 536]) {
  const people = Array.from({ length: n }, (_, id) => ({
    x: id, y: 0.24, z: 0, ox: 0, oz: 0, age: id % 50,
  }))
  update({ people, cars: city.cars, minutes: 1320, weather: 0 })
  const total = n + fleetCount
  assert.equal(blobs.geometry.instanceCount, total)
  for (const key of ['lamp', 'scaleYaw']) assert(blobs.geometry.getAttribute(key).count >= total)
  assert.equal(blobs.geometry.getAttribute('lamp').getX(total - 1), n - 1)
}
console.log('PASS growth, home activities, family beds, cutaway selection and expanding shadow buffers', { poses, views })
