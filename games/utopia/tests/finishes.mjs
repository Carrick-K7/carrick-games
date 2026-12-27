import assert from 'node:assert/strict'
import { Matrix4, ShaderMaterial, Vector3 } from 'three'
import { building } from '../src/architecture.ts'
import { makeLot, sample } from '../src/city.ts'
import { finish } from '../src/finishes.ts'
import { Kit } from '../src/kit.ts'
import { lamp, litterBin } from '../src/lamppost.ts'
import { officeFront } from '../src/office.ts'
import { blanket } from '../src/quilt.ts'
import { pedestrian } from '../src/residents.ts'
import { furnish } from '../src/sectionRooms.ts'
import { roomFrag, roomVert } from '../src/sectionShaders.ts'
import { frag, vert } from '../src/shaders.ts'
import { Simulation } from '../src/simulation.ts'
import { shopfront } from '../src/storefront.ts'
import { WindowLights } from '../src/windowLights.ts'

const material = new ShaderMaterial()
const kit = new Kit(material, false, true)
const world = new Simulation(sample(), 1230)

// Material codes use exact equality in both fragment shaders. Interpolation
// makes even a constant instance code vary across large cutaway triangles.
for (const [vertex, fragment, name] of [[vert, frag, 'V'], [roomVert, roomFrag, 'F']]) {
  const flat = new RegExp(`\\bflat\\s+varying\\s+vec4\\s+${name}\\s*;`)
  assert.match(vertex, flat)
  assert.match(fragment, flat)
  assert.match(vertex, new RegExp(`\\b${name}\\s*=\\s*fx\\s*;`))
}

// Inspect the GPU attributes after Kit has grouped and sorted each tile.
// The edge treatment requires a box with separate 0..1 UVs on each face.
function inspect(k, checkGrain = false) {
  const marks = []
  for (const { mesh, kind, near } of k.buckets.values()) {
    if (!mesh?.count) continue
    assert.equal(mesh.material, material)
    const { fx } = mesh.geometry.attributes
    for (let i = 0; i < mesh.count; i++) {
      const style = fx.getX(i), axis = fx.getY(i)
      if (style >= 63 && style <= 65) {
        const top = style === 63 && axis === 2
        assert.equal(kind, top ? 'round' : 'b')
        if (style === 63 && checkGrain) {
          const m = new Matrix4()
          mesh.getMatrixAt(i, m)
          const { x, y, z } = new Vector3().setFromMatrixScale(m)
          if (top) assert(y < x && y < z)
          else assert.equal(axis, y > x ? 1 : 0, 'grain runs along the board')
        }
      }
      marks.push({ style, axis, near })
    }
  }
  return (tag, close) => {
    const [s, a] = Array.isArray(tag) ? tag : [tag, tag === 63 ? 0 : undefined]
    return marks.filter(({ style, axis, near }) =>
      style === s && (a === undefined || a === axis) && (close === undefined || near === close)).length
  }
}

for (let style = 0; style < 9; style++) {
  kit.reset()
  kit.at(33, 0, 52, style * .419)
  shopfront(kit, style, 6.5, 2.18)
  kit.flush()
  const count = inspect(kit, true)
  assert(count(finish.rail, false) && count(finish.rail, true) && count(finish.stile, true))
  assert(count(finish.enamel) && count(5) && count(21))
  assert.equal(count(16), 2)
}
for (let design = 0; design < 6; design++) {
  kit.reset()
  officeFront(kit, { ...makeLot('tower', 0, 0, 99, 0, 32), design }, () => .5)
  kit.flush()
  const count = inspect(kit)
  assert(count(finish.plaster) && count(finish.enamel))
  assert(count(1) && count(5) && count(15) && count(16), 'glass, signs and lighting')
}
kit.reset()
lamp(kit, 1)
litterBin(kit, 1)
kit.flush()
const street = inspect(kit)
assert(street(finish.enamel, false) && street(finish.enamel, true))
assert.equal(street(9), 1)
assert.equal(street(3), 3)

const home = world.lots.find(l => l.id === 2057)
const cafe = world.lots.find(l => l.id === 19)
const tower = makeLot('tower', 0, 0, 99, 0, 32)
const lights = new WindowLights()
kit.reset()
lights.draw(kit, home, building)
building(kit, cafe)
kit.flush()
lights.bind(kit)
const before = inspect(kit)
assert(before(54) && before(55) && before(56))
assert.equal(before(53), 1)
lights.update(world)
world.rooms.switch(home, 1, world.minutes)
lights.update(world)
kit.detail(new Vector3(0, 900, 0), 80)
kit.detail(new Vector3(home.x, 1, home.z), 80)
const after = inspect(kit)
for (const tag of [finish.rail, finish.stile, finish.enamel, 53, 56]) {
  assert(before(tag))
  assert.equal(after(tag), before(tag), 'switching lights and LOD preserves finishes')
}

const room = new Kit(material)
for (const quarter of [0, 1, 2, 3]) {
  for (const lot of [home, cafe, tower]) {
    furnish(room, world, lot, lot === home ? 1 : 0, lot === tower ? 2 : 0, quarter, false)
    const count = inspect(room)
    assert.equal(count(finish.plaster), 2)
    assert(count(finish.rail) && count(50))
    if (lot === tower) assert(count(finish.top) && count(finish.enamel))
    else assert.equal(count(53), 1, 'retain the original counter')
  }
}
furnish(room, world, home, 1, 0, 0, true)
assert.equal(inspect(room)(finish.plaster), 0, 'no full-height faces in low-wall mode')

const actor = new Kit(material, true)
const person = world.people.find(p => p.id === 97)
pedestrian(actor, person, 4, false, 0)
blanket(actor, { ...person, visit: { l: home, unit: 1, a: 0 } }, 1, 0, 0)
actor.flush()
const clothes = inspect(actor)
assert.equal(clothes(57), 1)
for (const tag of Object.values(finish)) assert.equal(clothes(tag), 0)
console.log('PASS wood axes, enamel hardware, plaster walls, light circuits, counters and resident materials')
