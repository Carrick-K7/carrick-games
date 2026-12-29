import assert from 'node:assert/strict'
import { Group, Vector3 } from 'three'
import { Kit } from '../src/kit.ts'
import { atmosphere } from '../src/atmosphere.ts'
import { lamp } from '../src/lamppost.ts'
import { edges } from '../src/map.ts'
import { sampleAt } from '../src/curves.ts'
import { deckY, IX } from '../src/express.ts'
import { viaduct } from '../src/viaduct.ts'
import { parkingLots, garages } from '../src/parking.ts'
import { fleet } from '../src/fleet.ts'
import { car } from '../src/motion.ts'
import { emergencyVehicle } from '../src/emergencyArt.ts'
import { coupeArt } from '../src/coupeArt.ts'

const k = new Kit(null)
const close = (a, b, tol = .00001) => assert(Math.abs(a - b) < tol, [a, b])
const bridge = edges.find(e => e.bridge)
const p = sampleAt(bridge, bridge.span * .39)
k.at(p.x, p.y, p.z, p.a)
lamp(k, 1)
// An unrelated luminous panel has no lamp pool.
k.box(1, 3.5, 0, .57, .15, .32, 0, 9)
viaduct(k)
parkingLots(k)
const weather = new Group()
const update = atmosphere({ weather, u: {} }, k)
const [pools, halos, cars, contact, rain] = weather.children
assert.equal(weather.children.length, 5)
assert.equal(pools.geometry, halos.geometry)
assert(weather.children.every(obj => !obj.material.depthWrite && obj.material.depthTest))
const { surface, lamp: light, lane } = pools.geometry.attributes
assert.equal(light.count, 1 + 12 + garages.length * 2)
close(light.getY(0) - surface.getX(0), p.y + .12)
assert(Math.hypot(surface.getY(0), surface.getZ(0)) > .001)
// A tilted spill quad must fade out by the kerb, even if it rises through
// the pavement further down the hill. Test both sides of a curving road.
for (const offset of [0, -3.04, 3.04]) {
  const x = p.x + Math.sin(p.a) * offset, z = p.z + Math.cos(p.a) * offset
  const at = lane.getZ(0) + (x - light.getX(0)) * lane.getX(0) + (z - light.getZ(0)) * lane.getY(0)
  close(at, offset / 3.04, .004)
}
for (let i = 1; i <= 12; i++) {
  const x = light.getX(i) - IX
  close(light.getY(i) - surface.getX(i), (Math.abs(x) > 3 ? deckY(x) : 0) + .12)
  close(surface.getY(i), deckY(x + .5) - deckY(x - .5))
  close(surface.getZ(i), 0)
}
for (let i = 13; i < light.count; i++)
  close(light.getY(i) - surface.getX(i), .221)

// Match a tilted chassis against its actual paired light meshes. Both
// the front beam and the rear reflection must reach the same road plane.
const pose = { x: 9, y: 3.15, z: 25, a: .713, speed: .7, color: 0x555555 }
let pairs = 0
for (const slope of [-.23, 0, .314]) {
  const traffic = fleet.map((_, kind) => ({ ...pose, kind, slope }))
  traffic.push({ ...pose, kind: 3, slope, response: 'fire' })
  const coupe = { ...pose, slope, active: true, owned: true, cockpit: true, braking: false, steer: 0 }
  update({ cars: traffic, coupe, people: [], minutes: 1193, weather: 3 })
  assert.equal(cars.geometry.instanceCount, (traffic.length + 1) * 2)
  assert.equal(contact.geometry.instanceCount, traffic.length + 1)
  const { lamp: src, lens, surface } = cars.geometry.attributes
  assert(rain.material.uniforms.cabin.value > 1)
  for (const [i, c] of [...traffic, coupe].entries()) {
    const model = new Kit(null)
    if (c === coupe) coupeArt(model, c, true)
    else if (c.response) emergencyVehicle(model, c, c.response, 0, true, false)
    else car(model, c, true, false, false)
    const glow = []
    for (const { mat, fx } of model.buckets.values())
      for (let j = 0; j < mat.length; j += 16)
        if (fx[j/4] === 9) glow.push(new Vector3().fromArray(mat, j + 12))
    for (const j of [i * 2, i * 2 + 1]) {
      const point = new Vector3().fromBufferAttribute(src, j)
      const run = point.x - c.x, side = point.z - c.z
      // The independent expected road is .078 above the simulation
      // datum. The contact and lamp passes have a .013 depth bias.
      const ground = (c.y - .108 + .078) + .013 + run * surface.getY(j) + side * surface.getZ(j)
      close(point.y - surface.getX(j), ground)
      for (const s of [-1, 1]) {
        const gap = s * surface.getW(j)
        const bulb = point.clone().add(new Vector3(-gap * lens.getY(j), 0, gap * lens.getX(j)))
        assert(glow.some(p => bulb.distanceTo(p) < .00001))
      }
      pairs++
    }
    close(contact.geometry.attributes.lamp.getY(i), c.y-.108+.078+.013)
    close(contact.geometry.attributes.grade.getX(i), Math.tan(slope))
  }
}

const person = { ...pose, ox: .03, oz: -.01, y: .24, age: 17 }
for (const weather of [0, 1, 2, 3, 4, 0]) {
  const car = { ...pose, kind: 0, slope: 0 }
  update({ cars: [car, { ...car, parking: { phase: 'park' } }], driver: car, weather,
    people: [person, { ...person, hidden: true }, { ...person, route: [{ started: true, cross: 0 }] }],
    minutes: 1270 })
  assert.equal(contact.geometry.instanceCount, 4)
  close(contact.geometry.attributes.lamp.getY(2), .252)
  close(contact.geometry.attributes.lamp.getY(3), .129)
  assert.equal(cars.geometry.instanceCount, weather >= 2 ? 2 : 1)
  assert.equal(rain.visible, weather === 2 || weather === 3)
  assert(rain.material.uniforms.cabin.value > 1)
  if (rain.visible) assert.equal(rain.geometry.drawRange.count, weather === 2 ? 4800 : 16400)
}
const full = Array.from({ length: 506 }, () => ({ ...pose, kind: 0, slope: 0 }))
update({ cars: full, people: [], minutes: 1250, weather: 3 })
assert.equal(cars.geometry.instanceCount, 2 * full.length)
for (const attr of Object.values(cars.geometry.attributes))
  if (attr.isInstancedBufferAttribute) assert(attr.count >= 2 * full.length)
update({ cars: full, people: [], minutes: 720, weather: 0 })
assert(!pools.visible && !halos.visible && !cars.visible && !rain.visible)
assert.equal(rain.material.uniforms.cabin.value, 0)
console.log('PASS street light elevations, tilted lens pairs, contact, rain, cockpit and resize', { pairs })
