import assert from 'node:assert/strict'
import * as T from 'three'
import { CameraRig } from '../src/camera.ts'
import { upperFloor } from '../src/childhood.ts'
import { sample } from '../src/city.ts'
import { outsole, sock, upper } from '../src/footwear.ts'
import { changeSeconds } from '../src/homeMotion.ts'
import { room } from '../src/interiors.ts'
import { Kit, shapes } from '../src/kit.ts'
import { household } from '../src/living.ts'
import { pedestrian } from '../src/residents.ts'
import { Simulation } from '../src/simulation.ts'
import { homeSeat, unit, unitCount } from '../src/units.ts'
import { Rooms } from '../src/venues.ts'

const city = new Simulation(sample(), 1100)
const ma = city.people.find(p => p.name === '马雨桐')
assert.equal(ma.home.id, 2057)
assert.equal(unit(ma.home, ma.id).mirror, -1)
const dt = 0.05
const actor = new Kit(null)
const vertex = new T.Vector3()
const matrix = new T.Matrix4()

// Measure actual treads and floorboards in the same local axes as the visit.
function stairs(w, lot, j) {
  const house = new Kit(null)
  household(house, w, lot, j)
  const inverse = house.base.clone().invert()
  const steps = [], boards = []
  const { mat } = house.buckets.get('b')
  for (let i = 0; i < mat.length; i += 16) {
    matrix.fromArray(mat, i).premultiply(inverse)
    const size = new T.Vector3().setFromMatrixScale(matrix)
    const pos = new T.Vector3().setFromMatrixPosition(matrix)
    if (Math.abs(size.y - 0.123) < 1e-6 && Math.abs(size.x - 0.559) < 1e-6)
      steps.push(pos.setY(pos.y + size.y / 2))
    if (Math.abs(pos.y - 2.038) < 0.01 && size.y > 0.05)
      boards.push(new T.Box3().setFromCenterAndSize(pos, size))
  }
  assert.equal(steps.length, 11)
  assert(boards.length)
  steps.sort((a, b) => a.y - b.y)
  for (const step of steps) {
    if (step.y < 1) continue
    const headroom = new T.Vector3(step.x, 2.038, step.z)
    assert(!boards.some(b => b.containsPoint(headroom)), 'floorboard across the stairwell')
  }
  return steps
}

function render(p, t) {
  const v = p.visit
  actor.reset()
  pedestrian(actor, v ? { ...p, x: v.x, z: v.z, a: v.a } : p, 1, false, t)
  const count = kind => (actor.buckets.get(kind)?.mat.length ?? 0) / 16
  const shoes = count(outsole)
  assert.equal(count(upper), shoes, 'unpaired shoe upper')
  assert.equal(count(sock) + shoes, 2, 'missing or doubled foot')
  return shoes
}

// The stool and round table in household() share a small gap. Test the
// moving knees, feet and hands against both sides of it, including on exit.
let inspected=0
function checkMeal(p, t, seat, side) {
  let bottom = Infinity
  for (const { mat, kind } of actor.buckets.values()) {
    const positions = shapes[kind].attributes.position
    for (let i = 0; i < mat.length; i += 16) {
      matrix.fromArray(mat, i)
      for (let k = 0; k < positions.count; k++) {
        vertex.fromBufferAttribute(positions, k).applyMatrix4(matrix)
        const x = vertex.x - seat.x, z = vertex.z - seat.z, y = vertex.y
        bottom = Math.min(bottom, y)
        if (y > 0.673 && y < 0.705) {
          for (let plate = 0; plate < 3; plate++) {
            const dx = x + 0.06 * side - 0.19 * Math.sin(plate * 2.2)
            const dz = z - 0.64 - 0.17 * Math.cos(plate * 2.2)
            if (dx * dx + dz * dz < 0.1095 ** 2) assert.fail(`plate intersection at ${p.id} / ${t}`)
          }
        }
        // Preserve the three original service areas above. Now also
        // sample the dish centre, chopsticks and handled cup actually on
        // the placemat. The setting faces the room on either side.
        const u=x+.06*side, back=z-.64
        if(y>.677 && y<.774){
          inspected++
          if((u+.056)**2+(back-.054)**2<.135**2 && y<.754)
            assert.fail('hand in supper at '+[p.id,t,kind])
          if((u-.19)**2+(back-.096)**2<.07**2)
            assert.fail('hand in tea at '+[p.id,t,kind])
          if(y<.695&&Math.abs(u-.102)<.0175&&back>-.052&&back<.177)
            assert.fail('hand in chopsticks at '+[p.id,t,kind])
        }
        if (y > 0.678) continue
        if (y < 0.478 && Math.abs(x) < 0.195 && Math.abs(z) < 0.1875)
          assert.fail(`stool intersection at ${p.id} / ${t} / ${kind}`)
        const r2 = (x + 0.06 * side) ** 2 + (z - 0.64) ** 2
        if(y<.318 && r2<.115**2)
          assert.fail('foot in table base at '+[p.id,t,kind])
        if (y < 0.6755 && (r2 < 0.039 ** 2 || (y > 0.5845 && r2 < 0.36 ** 2)))
          assert.fail(`table intersection at ${p.id} / ${t} / ${kind}`)
      }
    }
  }
  assert(bottom >= 0.231 && bottom < 0.27, `feet at ${bottom} for ${p.id} / ${t}`)
}

function checkStep(p, t, steps, contacts) {
  const support = steps[Math.round(p.visit.motion.tread) - 1]
  if (!support) return // landing
  const { mat } = actor.buckets.get(sock)
  const positions = shapes[sock].attributes.position
  const bounds = new T.Box3()
  for (let i = 0; i < mat.length; i += 16) {
    matrix.fromArray(mat, i)
    bounds.makeEmpty()
    for (let j = 0; j < positions.count; j++)
      bounds.expandByPoint(vertex.fromBufferAttribute(positions, j).applyMatrix4(matrix))
    const sole = bounds.getCenter(vertex).setY(bounds.min.y)
    if (Math.abs(sole.x - support.x) < 0.21 && Math.abs(sole.z - support.z) < 0.08 &&
        Math.abs(sole.y - support.y) < 0.001) {
      contacts.add(support)
      return
    }
  }
  assert.fail(`missing planted foot at ${p.id} / ${t} / ${p.visit.motion.tread}`)
}

function residents(lot, adult) {
  const j = adult.id % unitCount(lot)
  return [adult.age, 38, 16, 10].map((age, i) => ({
    ...adult, age, id: i ? 540 + 6 * i + j : adult.id, home: lot, at: lot, work: lot, hidden: true, visit: undefined,
  }))
}

function visit(lot, adult) {
  const j = adult.id % unitCount(lot)
  const u = unit(lot, j), seat = homeSeat(lot, j)
  const rooms = new Rooms(), family = residents(lot, adult)
  const world = Object.assign(Object.create(city), { rooms, people: family })
  const steps = stairs(world, lot, j)
  const follow = family.map(p => {
    const rig = new CameraRig(new T.PerspectiveCamera(39, 16 / 9, 0.16, 1000))
    rig.focus(p)
    return { rig, up: new Set(), down: new Set() }
  })
  let time = 0, sitting = 0, rising = 0
  function advance(minute, seconds) {
    for (let tick = 0; tick < seconds / dt; tick++) {
      time += dt
      for (const [i, p] of family.entries()) {
        if (!p.visit) continue
        rooms.advance(p, dt, minute)
        const v = p.visit
        const state = follow[i], rig = state.rig
        if (!v) {
          assert.equal(state.last.shoes, 2, 'left home without putting shoes on')
          assert.equal(render(p, time), 2, 'missing outdoor shoes')
          continue
        }
        if (v.waiting) continue
        rig.update(dt, world)
        assert.equal(rooms.watching, p)
        const eye = rig.cam.position, angle = rig.cam.quaternion
        const position = new T.Vector3(p.x, p.y, p.z)
        const context = `${lot.id} / ${p.id} / ${v.phase} / ${time.toFixed(2)}`
        // At the entrance a resident can change one foot at a time. A
        // departure request alone must not put shoes on in bed or on stairs.
        const shoes = render(p, time)
        const change = shoes - (state.last?.shoes ?? 2)
        if (v.phase === '进门换鞋') {
          if (!v.still) assert.equal(shoes, 2, context)
          assert(change === 0 || change === -1, context)
        } else if (v.phase === '准备出门' && !v.floor && !v.motion?.stair && v.path.length <= 2) {
          if (shoes) assert(v.z > u.front - 1.1, 'shoes before reaching the entrance')
          assert(change === 0 || change === 1, context)
        } else assert.equal(shoes, 0, context)
        if (change) {
          const feet = actor.buckets.get(change > 0 ? outsole : sock).mat
          const offset = change > 0 ? feet.length - 16 : 0
          const ankle = vertex.setFromMatrixPosition(matrix.fromArray(feet, offset)).applyMatrix4(actor.base.clone().invert())
          assert(ankle.y > 0.12, 'changed footwear with foot planted ' + context)
        }
        if (state.last) {
          const prev = state.last
          const turn = p.a - prev.heading
          assert(Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) < Math.PI / 8, 'resident spun ' + context)
          assert(position.distanceTo(prev.position) < 0.09, 'resident jumped ' + context)
          assert(eye.distanceTo(prev.eye) < 0.45, 'camera jumped ' + context)
          assert(angle.angleTo(prev.angle) < Math.PI / 8, 'camera spun ' + context)
        }
        state.last = { position, heading: p.a, eye: eye.clone(), angle: angle.clone(), shoes }
        if (v.motion?.stair) {
          assert(Math.abs(v.x - steps[0].x) < 0.19, 'left the treads ' + context)
          checkStep(p, time, steps, v.motion.stair > 0 ? state.up : state.down)
        } else assert.equal(p.y, 0.235 + (v.floor ? upperFloor : 0), context)
        if (minute === 1095 && i === 0 && v.seat === 0 && v.still) {
          if (v.motion?.bend > 0 && v.motion.bend < 1) {
            if (v.rise !== undefined) rising++
            else sitting++
          }
          if (v.motion || tick % 10 === 0) checkMeal(p, time, seat, u.mirror)
        }
      }
    }
  }

  // Keep a sofa place free for the diner. Then fill both loft beds.
  for (const p of family.slice(0, 2)) rooms.enter(p, 1095)
  advance(1095, 37)
  assert(sitting > 10 && rising > 10, 'missing sit or stand motion')
  assert(family[0].visit.seated && family[0].visit.seat > 0)
  for (const p of family.slice(2)) rooms.enter(p, 1365)
  advance(1365, 45)
  for (const [i, p] of family.entries()) {
    assert.equal(p.visit.phase, '就寝休息')
    assert.equal(p.visit.floor, i >= 2 ? 1 : 0)
    assert(p.visit.still)
  }
  // One sleeper leaves directly, the other returns to the sofa after waking.
  rooms.leave(family[2])
  advance(395, 45)
  assert(!family[2].visit && !family[2].hidden)
  assert(family[3].visit.seated && !family[3].visit.floor)
  for (const { up, down } of follow.slice(2)) {
    assert.equal(up.size, 11, 'missed an ascending tread')
    assert.equal(down.size, 11, 'missed a descending tread')
  }
}

visit(ma.home, ma)
// Tall and short adult fixtures in a compact row house and a detached home.
visit(city.lots.find(l => room(l) && l.kind === 'flats' && unitCount(l) === 3), city.people.find(p => p.id === 300))
visit(city.lots.find(l => room(l) && l.kind === 'villa'), city.people.find(p => p.id === 267))

// Interrupt each frame at the door. The original ankle transforms, including
// the pitch of the lifted foot, must replay backwards without a snap.
for (let frame = 1; frame < changeSeconds / dt; frame++) {
  const rooms = new Rooms(), [p] = residents(ma.home, ma)
  rooms.enter(p, 1095)
  for (let i = 0; i < 4 / dt && !p.visit.still; i++) rooms.advance(p, dt, 1095)
  assert(p.visit.still)
  const feet = () => {
    render(p, p.visit.time)
    return [outsole, sock].map(kind => actor.buckets.get(kind)?.mat.slice() ?? [])
  }
  const history = [feet()]
  while (history.length < frame) {
    rooms.advance(p, dt, 1095)
    history.push(feet())
  }
  assert.equal(p.visit.phase, '进门换鞋')
  rooms.leave(p)
  for (const previous of history.reverse()) {
    const current = feet()
    for (const [i, mat] of previous.entries()) {
      assert.equal(current[i].length, mat.length, 'shoe changed on interruption')
      assert(mat.every((x, j) => Math.abs(x - current[i][j]) < 1e-6), 'ankle jumped on interruption')
    }
    rooms.advance(p, dt, 1095)
  }
  for (let t = 0; t < 8 && p.visit; t += dt) {
    assert.equal(render(p, t), 2, 'walked away from the entrance in socks')
    rooms.advance(p, dt, 1095)
  }
  assert(!p.visit && !p.hidden)
  assert.equal(render(p, 8), 2)
}

// With all three sofa places reserved, the diner can change activities on
// the stool. Even the next full cycle must not send them back to the aisle.
{
  const rooms = new Rooms(), family = residents(ma.home, ma)
  for (const p of family) rooms.enter(p, 1095)
  const diner = family[0].visit
  let seated
  for (let tick = 0; tick < 60 / dt; tick++) {
    for (const p of family) rooms.advance(p, dt, 1095)
    if (tick < 15 / dt) continue
    assert(diner.seated && diner.seat === 0 && !diner.motion)
    seated ??= [diner.x, diner.z]
    assert.deepEqual([diner.x, diner.z], seated)
  }
  assert.notEqual(diner.phase, '在家用餐')
}

// An early departure reverses only the part already travelled.
for (const flight of [false, true]) {
  const rooms = new Rooms(), family = residents(ma.home, ma)
  const minute = flight ? 1365 : 1095
  for (const p of family) rooms.enter(p, minute)
  const p = family[flight ? 2 : 0]
  let interrupted = false, descending = false
  for (let tick = 0; tick < 30 / dt && p.visit; tick++) {
    const v = p.visit, before = new T.Vector3(p.x, p.y, p.z)
    if (!interrupted && (flight ? v.motion?.tread >= 5 : v.motion?.bend > 0.4)) {
      rooms.leave(p)
      interrupted = true
    }
    for (const person of family) if (person.visit) rooms.advance(person, dt, minute)
    if (!interrupted || !p.visit) continue // crossing the closed front door
    assert(before.distanceTo(p) < 0.09 && !v.floor)
    if (v.motion?.stair === -1) descending = true
  }
  assert(interrupted && !p.visit && !p.hidden)
  assert.equal(descending, flight)
}
// A single change of timetable can wake all four residents at once. The
// sleepers must not bunch together at the bedside, on the stairs or at the door.
{
  const rooms = new Rooms(), family = residents(ma.home, ma)
  for (const p of family) rooms.enter(p, 1365)
  for (let i = 0; i < 45 / dt; i++)
    for (const p of family) rooms.advance(p, dt, 1365)
  assert(family.every(p => p.visit.still && p.visit.phase === '就寝休息'))
  for (const p of family) rooms.leave(p)
  for (let i = 0; i < 35 / dt; i++) {
    for (const p of family) if (p.visit) rooms.advance(p, dt, 395)
    for (const [index, a] of family.entries()) for (const b of family.slice(index + 1)) {
      if (a.visit && b.visit)
        assert(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) > 0.38, 'overlap during shared departure')
    }
  }
  assert(family.every(p => !p.visit && !p.hidden))
}
console.log('PASS dinner, sofa, household rest, loft exit, stair contact and follow camera')

assert(inspected>0)
console.log('PASS occupied setting and tapered pedestal', inspected)
