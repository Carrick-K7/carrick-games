import assert from 'node:assert/strict'
import * as T from 'three'
import { CameraRig } from '../src/camera.ts'
import { Coupe } from '../src/coupe.ts'
import { cockpitArt, coupeArt } from '../src/coupeArt.ts'
import { Kit, shapes } from '../src/kit.ts'
import { tyre } from '../src/runningGear.ts'
import { cabin } from '../src/street.ts'

const kit = new Kit(new T.MeshBasicMaterial())
const ray = new T.Raycaster()
const close = (a, b) => Math.abs(a - b) < 1e-6
function parts() {
  const list = []
  const inverse = kit.base.clone().invert()
  for (const { kind, mat, fx } of kit.buckets.values()) {
    for (let i = 0; i < mat.length; i += 16) {
      const part = new T.Mesh(shapes[kind], kit.material)
      part.matrixWorld.fromArray(mat, i)
      part.local = new T.Vector3().setFromMatrixPosition(part.matrixWorld).applyMatrix4(inverse)
      part.fx = fx[i / 4]
      assert(part.matrixWorld.determinant() > 0)
      list.push(part)
    }
  }
  return list
}

// Read the illuminated segments as seen from the actual driver's eye.
function display(cam, list, expected) {
  const digits = String(expected).split('')
  const masks = digits.map(() => 0)
  for (const part of list) {
    const { x, y, z } = part.local
    if (part.fx !== 11 || !close(x, .355)) continue
    const p = new T.Vector3().setFromMatrixPosition(part.matrixWorld).project(cam)
    assert(Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && Math.abs(p.z) < 1)
    ray.setFromCamera(p, cam)
    assert(ray.intersectObjects(list, false)[0]?.object === part, 'obstructed speed display')
    const column = z / .016 + (digits.length - 1) / 2
    const index = Math.round(column)
    const row = Math.round((y + .157) / .0065)
    const segment = row === 2 ? 0 : row === -2 ? 3 : row === 0 ? 6 :
      column > index ? (row > 0 ? 1 : 2) : (row > 0 ? 5 : 4)
    masks[index] |= 1 << segment
  }
  const codes = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111]
  assert.deepEqual(masks.map(m => codes.indexOf(m)).join(''), String(expected))
}

for (const kind of ['coupe', 1, 2]) {
  const cam = new T.PerspectiveCamera(39, kind === 2 ? .5 : 1.6, .16, 2000)
  const rig = new CameraRig(cam)
  const w = { coupe: new Coupe(), reserved: () => false, mount() {}, throttle: 1, rooms: {} }
  const v = rig.explore(w)
  const sport = kind === 'coupe'
  const car = sport ? w.coupe : { kind, limit: 12 }
  Object.assign(car, { x: 22, y: .107, z: 50, a: .41, slope: .12, speed: 10, color: 0x8fdabc })
  if (sport) {
    car.cockpit = true
    v.pilot()
  } else v.drive(car)
  function draw() {
    rig.update(0, w, true)
    kit.reset()
    if (sport) cockpitArt(kit, car)
    else cabin(kit, v)
    const list = parts()
    for (const y of [-.15, 0, .25]) for (const x of [-.45, 0, .45]) {
      ray.setFromCamera({ x, y }, cam)
      assert.equal(ray.intersectObjects(list, false).length, 0, 'blocked windscreen')
    }
    return list
  }
  const marker = list => list.find(p => p.geometry === shapes.pole && p.local.y > -.15).local.z
  const straight = draw()
  display(cam, straight, sport ? 36 : 72)
  assert(close(marker(straight), 0))
  car.x += .5
  car.a += .08
  if (sport) car.steer = .67
  const turn = draw()
  display(cam, turn, sport ? 36 : 72)
  const left = marker(turn)
  assert(left < 0)
  assert.equal(marker(draw()), left)
  car.x += .5
  car.a -= .08
  if (sport) car.steer = -.67
  const right = draw()
  display(cam, right, sport ? 36 : 72)
  assert(marker(right) > 0)

  car.a -= .03
  if (sport) Object.assign(car, { steer: 0, braking: true })
  else Object.assign(w, { throttle: -1 })
  car.speed = sport ? -2 : 15
  const braking = draw()
  display(cam, braking, sport ? 7 : 108)
  assert.equal(braking.filter(p => p.fx === 10).length, 1)
  car.speed = 0
  if (sport) Object.assign(car, { braking: false, assist: {} })
  else Object.assign(w, { throttle: 0, cruise: true })
  const stopped = draw()
  display(cam, stopped, 0)
  assert(stopped.some(p => p.fx === 10 && p.local.y > -.15))
  assert(!stopped.some(p => p.fx === 10 && p.local.y < -.15))
}

const car = new Coupe()
Object.assign(car, { x: 0, y: 0, z: 0, a: 0, slope: 0 })
function exterior(near) {
  const before = car.save()
  kit.reset()
  coupeArt(kit, car, near)
  assert.deepEqual(car.save(), before)
  return parts()
}
const parked = exterior(true)
const tyres = parked.filter(p => p.geometry === shapes[tyre])
assert.equal(tyres.length, 4)
for (const wheel of tyres) {
  const points = wheel.geometry.getAttribute('position')
  let min = Infinity
  for (let i = 0; i < points.count; i++) {
    const p = new T.Vector3().fromBufferAttribute(points, i).applyMatrix4(wheel.matrixWorld)
    min = Math.min(min, p.y)
  }
  assert(close(min, 0), 'wheel misses ground')
}
const shell = parked.filter(p => p.geometry.type === 'BufferGeometry')
assert.equal(shell.length, 2)
for (const { geometry } of shell) {
  const edges = new Map(), idx = geometry.index.array
  for (let i = 0; i < idx.length; i++) {
    const a = idx[i], b = idx[i % 3 === 2 ? i - 2 : i + 1]
    const edge = Math.min(a, b) + '/' + Math.max(a, b)
    edges.set(edge, (edges.get(edge) || 0) + (a < b ? 1 : -1))
  }
  assert([...edges.values()].every(n => n === 0), 'open seam in body or glazing')
}
assert(exterior(false).length < parked.length / 2)
const spoke = list => list.find(p => p.geometry === shapes.b && close(p.local.y, .169)).matrixWorld
car.speed = -1
car.distance += .075
const reverse = spoke(exterior(true))
assert(!reverse.equals(spoke(parked)))
car.speed = 0
assert(reverse.equals(spoke(exterior(true))))
console.log('Utopia cockpit visibility, gauges and coupe coachwork OK')
