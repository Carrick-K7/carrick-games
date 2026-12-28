import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { built, makeLot, sample } from '../src/city.ts'
import { Kit } from '../src/kit.ts'
import { building } from '../src/architecture.ts'
import { household } from '../src/living.ts'
import { roomDaylight, roomUniforms, setRoomLights } from '../src/roomLight.ts'
import { Section } from '../src/sectionView.ts'
import { Simulation } from '../src/simulation.ts'
import { dwelling, unitCount } from '../src/units.ts'

const world = new Simulation(sample(), 1261)
const uniforms = roomUniforms()
const active = u => u.roomBulbs.value.filter(b => b.w !== 0)
const pos = ({ x, y, z }) => new Vector3(x, y, z)
function emitters(k, shop) {
  const out = []
  for (const { fx, mat } of k.buckets.values()) {
    for (let i = 0; i < fx.length; i += 4) {
      if (fx[i] !== 10 || (shop && fx[i+1] !== 1)) continue
      out.push(new Vector3().fromArray(mat, i * 4 + 12))
    }
  }
  return out
}
const kit = new Kit(null)
let checked = 0
for (const l of world.lots) {
  if (!built(l)) continue
  const home = dwelling(l)
  if (!home && l.kind !== 'shop' && l.kind !== 'library') continue
  for (let j = 0; j < unitCount(l); j++) {
    world.rooms.lamps.set(l.id + '-' + j, true)
    setRoomLights(uniforms, l, j)
    const { x: cx, y: cz, z: c, w: s } = uniforms.roomFrame.value
    const bulbs = active(uniforms)
    kit.reset()
    if (home) household(kit, world, l, j)
    else building(kit, l)
    const actual = emitters(kit, !home)
    assert.equal(bulbs.length, home ? 4 : l.kind === 'library' ? 6 : l.id === 19 ? 5 : 2)
    for (const b of bulbs) {
      // Reproject the local light into the same world coordinates as its mesh.
      const point = new Vector3(cx + c*b.x + s*b.z, b.y, cz - s*b.x + c*b.z)
      assert(actual.some(p => p.distanceTo(point) < 1e-5), 'lamp detached from fixture at ' + l.id)
      checked++
    }
    const section = roomUniforms()
    for (let f = 0; f <= Number(home); f++) {
      setRoomLights(section, l, j, f)
      assert.deepEqual(section.roomFrame.value.toArray(), [0, 0, 1, 0])
      const floor = bulbs.filter(b => !home || Number(b.y > 2.04) === f)
      assert.equal(active(section).length, floor.length)
      for (const b of active(section)) {
        const original = pos(b)
        original.y += f * 1.84
        assert(floor.some(lamp => lamp.w === b.w && pos(lamp).distanceTo(original) < 1e-6))
      }
    }
  }
}
for (const kind of ['clinic','school','hospital','fire','police']) {
  setRoomLights(uniforms, makeLot(kind, 50, -134, 19))
  assert.equal(active(uniforms).length, 3)
}
for (const l of [undefined, makeLot('tower', 0, 0, 11)]) {
  setRoomLights(uniforms, l)
  assert.equal(uniforms.roomExtent.value.x, 0)
  assert.equal(active(uniforms).length, 0)
}

// In the same mirrored unit, rotate around the bedside and change the lamp
// while paused. The projection must not follow the viewer or affect unit A.
const home = world.lots.find(l => l.id === 2057)
// Real and cutaway views must share a sun vector at every bearing and
// mirrored entry, including an off-grid lot with a curved street approach.
for (const turn of [0,1,2,3]) {
  const l = { ...home, axis: .493, turn }
  const section = roomUniforms()
  setRoomLights(section,l,1,0)
  setRoomLights(uniforms,l,1)
  const { z:c, w:s } = uniforms.roomFrame.value
  assert.equal(section.roomWindow.value.y,uniforms.roomWindow.value.y)
  for (const time of [370,572,750,1066,1215]) {
    roomDaylight(uniforms,time,0)
    roomDaylight(section,time,0)
    const local=uniforms.roomSun.value
    assert(section.roomSun.value.equals(local))
    const angle=(time/60-6)*Math.PI/12
    const expected=new Vector3(Math.cos(angle),Math.max(.18,1.4*Math.sin(angle)+.22),.55+.52*Math.sin(angle+.83)).normalize()
    const global=new Vector3(c*local.x+s*local.z,local.y,c*local.z-s*local.x)
    assert(global.distanceTo(expected)<1e-8)
    const clear=local.w
    if(time>1080)assert.equal(clear,0)
    else assert(clear>0)
    roomDaylight(uniforms,time,1)
    assert(Math.abs(local.w-.06*clear)<1e-9)
  }
}
setRoomLights(uniforms)
assert.deepEqual(uniforms.roomSun.value.toArray(),[0,0,0,0])
assert.deepEqual(uniforms.roomWindow.value.toArray(),[0,0,0,0])
const cut = new Section(home, 1)
const prepare = () => cut.prepare(world, 0, 1440, 900, true)
for (const floor of [0, 1]) {
  cut.level(floor)
  prepare()
  const points = active(cut.u).map(b => b.toArray())
  assert(points[1][0] < 0)
  for (let i = 0; i < 4; i++) {
    cut.roll(1)
    prepare()
    assert.deepEqual(active(cut.u).map(b => b.toArray()), points)
    assert(emitters(cut.model, false).some(p => p.distanceTo(pos(active(cut.u)[1])) < 1e-6))
  }
  for (const value of [0, 1]) {
    world.rooms.switch(home, 1, world.minutes)
    prepare()
    assert.equal(cut.u.lamps.value, value)
    assert.equal(emitters(cut.model, false).length > 0, Boolean(value))
    assert.equal(world.rooms.light(home, 0, world.minutes), true)
  }
}
world.weather=0
world.minutes=572
prepare()
const morning=cut.u.lightPV.value.clone()
for(let i=0;i<4;i++){
  cut.roll(1)
  prepare()
  assert(cut.u.lightPV.value.equals(morning))
}
world.minutes=750
prepare()
assert(!cut.u.lightPV.value.equals(morning))
cut.dispose()
assert(checked > 1600)
console.log('PASS fixture positions, room clipping bounds, mirrored floors, cutaway and lamp switch', checked)
