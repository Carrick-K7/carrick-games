import assert from 'node:assert/strict'
import * as T from 'three'
import { sample } from '../src/city.ts'
import { models } from '../src/coachwork.ts'
import { fleet } from '../src/fleet.ts'
import { Kit, labels, shapes } from '../src/kit.ts'
import { car } from '../src/motion.ts'
import { steering, tyre } from '../src/runningGear.ts'
import { Simulation } from '../src/simulation.ts'

const w = new Simulation(sample()), k = new Kit(null, true)
const render = (c, close = true, far = false) => {
  k.reset()
  car(k, c, close, far)
  const local = k.base.clone().invert(), parts = []
  for (const { kind, mat, fx } of k.buckets.values())
    for (let j = 0; j < mat.length; j += 16) {
      const matrix = new T.Matrix4().fromArray(mat, j).premultiply(local)
      assert(matrix.elements.every(Number.isFinite))
      parts.push({ kind, matrix, effect: fx[j / 4], id: fx[j / 4 + 1] })
    }
  return parts
}

const up = new T.Vector3(0, 1, 0)
const v = new T.Vector3()
for (const [kind, [, l, w0]] of fleet.entries()) {
  const base = w.cars.find(c => c.kind === kind && !c.ev) ?? w.cars.find(c => c.kind === kind)
  const c = { ...base, speed: 3, a: .76, slope: -.09, parking: undefined, x: 17, y: 1, z: -47 }
  const near = render(c)
  const m = models[kind], tyres = near.filter(part => part.kind === tyre)
  assert.equal(tyres.length, 4)
  for (const { matrix } of tyres) {
    const p = shapes[tyre].attributes.position
    let ground = Infinity
    for (let i = 0; i < p.count; i++)
      ground = Math.min(ground, v.fromBufferAttribute(p, i).applyMatrix4(matrix).y)
    assert(Math.abs(ground) < 1e-6, 'contact patch leaves road on slope')
    assert(Math.abs(v.setFromMatrixPosition(matrix).z) < w0 / 2)
    assert(Math.abs(v.x) + v.y < l / 2)
  }
  if (m) {
    const body = shapes[m.body].attributes.position
    for (let i = 0; i < body.count; i++) {
      v.fromBufferAttribute(body, i)
      const dx = Math.abs(v.x) - l * (kind === 9 ? .344 : .317)
      assert(Math.hypot(dx, v.y - m.r) >= m.r + .016, 'tyre enters body')
      assert(Math.abs(v.z) <= w0 / 2 + 1e-6)
    }
    assert(near.some(p => p.kind === m.body))
  }
  assert(near.some(p => p.effect === 9))
  assert.deepEqual(render(c), near)
  c.speed = 0
  assert(render(c).some(p => p.effect === 10))
  c.parking = { phase: 'park' }
  const parked = render(c)
  if (!c.ev) assert(!parked.some(p => p.effect === 9 || p.effect === 10))
  const mid = render(c, false), distant = render(c, false, true)
  assert(near.length > mid.length && mid.length > distant.length)
  assert(!mid.some(p => p.kind === tyre || p.kind === m?.body))
  assert(!distant.some(p => p.effect === 9 || p.kind === m?.window))
}
const c = { ...w.cars[19], a: 0, slope: 0, x: 0, z: 0 }
const straight = render(c)
c.x = .086
const rolled = render(c)
assert.equal(rolled.filter((p, i) => Math.abs(p.matrix.elements[0] - straight[i].matrix.elements[0]) > .01).length, 4)
assert.deepEqual(rolled, render(c))
c.x = 0
assert.deepEqual(straight, render(c))
c.x = .152
c.a = .08
assert(steering(c) > .25)
const wheels = render(c).filter(p => p.kind === tyre)
for (const { matrix } of wheels) {
  const axis = up.clone().transformDirection(matrix)
  assert(Math.abs(axis.x - (matrix.elements[12] > 0 ? Math.sin(steering(c)) : 0)) < 1e-6)
}
c.x = 11
assert.equal(steering(c), 0)
const van = w.cars[16]
assert(van.delivery)
assert.equal(render(van).filter(p => p.effect === 5 && labels[p.id] === '鲜送 117').length, 3)
console.log('PASS fleet arches, tyres, slope, roll, steering, brake, parking, 117 and distance levels', fleet.length)
