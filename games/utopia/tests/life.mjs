import assert from 'node:assert/strict'
import { Simulation } from '../src/simulation.ts'
import { sample } from '../src/city.ts'
import { snapshot, parse, restoreCity } from '../src/save.ts'
import { unit, unitCount } from '../src/units.ts'
import { walkable } from '../src/interiors.ts'
import { Kit } from '../src/kit.ts'
import { ShaderMaterial } from 'three'
import { socialPage } from '../src/social.ts'
import { petScene } from '../src/petView.ts'
import { throwPoint, ballRadius, bark } from '../src/companion.ts'
import { hobbyHands } from '../src/socialArt.ts'

const w = new Simulation(sample(), 500)
w.supply.setWeather(w, 0)
const restore = (world) => restoreCity(parse(JSON.stringify(snapshot(world, new Set(), 2, true))))
const s = w.social
assert.equal(w.schedule(w.breakfast.guest).place, w.breakfast.shop)
assert(s.events.length > 0)
for (const p of w.people) {
  const buddy = s.buddies.get(p.id)
  if (buddy === undefined) continue
  assert.equal(s.buddies.get(buddy), p.id)
  assert(!s.family.get(p.id).includes(buddy))
  if (p.gate || p === w.breakfast.worker) assert(!s.calendar.has(p.id))
}
assert.match(socialPage(w, 269), /生活手记/)
assert.match(socialPage(w, 269), /栗子/)
assert.match(socialPage(w, 269), /data-nav="dog269"/)
const earliest = s.events
  .filter((e) => !['shop', 'library'].includes(e.l.kind))
  .sort((a, b) => a.start - b.start)[0]
assert(earliest)
w.supply.setWeather(w, 3)
for (let i = earliest.start - 44; i < 1240; i += 15) s.seek(Object.assign(w, { minutes: i }))
const rerouted = s.events.filter((e) => e.wet && !e.deferred),
  delayed = s.events.filter((e) => e.deferred)
assert(rerouted.length > 0 && delayed.length > 0)
for (const e of rerouted) {
  assert(['shop', 'library'].includes(e.l.kind))
  assert(s.memories.get(e.a.id).some((a) => a[5] === 2))
}
for (const e of delayed) {
  assert(!e.met)
  assert(s.memories.get(e.a.id).some((a) => a[5] === 3))
}
const memory = s.snapshot()
const saved = restore(w)
assert.deepEqual(saved.social.snapshot(), memory)
assert.deepEqual(restore(saved).social.snapshot(), memory)
const damaged = structuredClone(memory)
damaged.events.push(...damaged.events.slice(0, 2), [999999, -1, 9, 0, 1, 0, 0, 0, 0, 0], null)
damaged.notes.push([4, [[7, 1800, 0, 4, 1, 3]]])
const invalid = new Simulation(sample(), 500, 2, [], damaged)
assert.deepEqual(invalid.social.snapshot().events, memory.events)
s.memories.get(rerouted[0].a.id)[0][0] = 123
assert.deepEqual(saved.social.snapshot(), memory, 'detached snapshot')
const kit = new Kit(new ShaderMaterial(), true)
for (const action of ['草坪吉他演奏', '街区摄影', '观鸟笔记', '公园速写', '围坐读书', '户外舒展']) {
  kit.reset()
  for (const side of [-1, 1])
    assert(hobbyHands(kit, { id: 8, action }, side, 0, 0.71, 0x224466, 0xeec9ac, true))
  assert([...kit.buckets.values()].every((v) => v.mat.every(Number.isFinite)))
}

const u = new Simulation(sample(), 720)
const pets = [...u.pets.dogs.values()]
assert(pets.length >= 15)
const mirrored = pets.find((p) => unit(p.owner.home, p.owner.id).mirror === -1)
assert(mirrored)
for (const p of pets) {
  const l = p.owner.home,
    j = p.owner.id % unitCount(l)
  assert.equal(u.pets.at(l, j), p)
  if (unitCount(l) > 1) assert.notEqual(u.pets.at(l, (j + 1) % unitCount(l)), p)
  kit.reset()
  petScene(kit, p)
  assert([...kit.buckets.values()].every((b) => b.mat.every(Number.isFinite)))
}
const visited = new Set()
for (const cmd of ['come', 'pat', 'ball', 'food']) {
  const food = u.supply.state.store[0]
  assert.equal(mirrored.start(u, cmd), '')
  assert.equal(u.supply.state.store[0], food - (cmd === 'food' ? 1 : 0))
  assert(mirrored.start(u, 'ball'))
  for (let n = 0; n < 250 && mirrored.busy; n++) {
    visited.add(mirrored.phase)
    u.step(0.04)
    const l = mirrored.owner.home,
      index = mirrored.owner.id
    const h = unit(l, index)
    assert(walkable(l, h.x + h.mirror * mirrored.x, h.front - mirrored.back, index))
    if (n === 11) {
      const state = mirrored.snapshot()
      u.speed = 0
      u.step(2)
      assert.deepEqual(mirrored.snapshot(), state)
      u.speed = 1
      const r = restore(u)
      const copy = r.pets.dogs.get(index)
      assert.deepEqual(copy.snapshot(), state)
      r.step(0.04)
      u.step(0.04)
      assert.deepEqual(mirrored.snapshot(), copy.snapshot())
    }
  }
  assert(!mirrored.busy)
}
assert.equal(mirrored.games, 1)
assert.equal(mirrored.meals, 1)
for (const key of ['bark', 'jump', 'pet', 'pickup', 'carry', 'eat']) assert(visited.has(key))
u.setTime(32)
assert.equal(mirrored.phase, 'sleep')
u.setTime(540)
assert.notEqual(mirrored.phase, 'sleep')
for (const t of [0, 0.58, 0.813, 0.924, 1]) {
  const p = throwPoint(0, 2, 0, -1, 0.24, t)
  if (t > 0) assert(Math.abs(p.y - 0.24 - ballRadius) < 1e-6)
  assert(p.z >= -1 && p.z <= 2)
}
const audio = {
  sampleRate: 44100,
  state: 'running',
  createBuffer(_, n) {
    const data = new Float32Array(n)
    return { getChannelData: () => data }
  },
  createBufferSource() {
    return {
      connect: (g) => g,
      start() {
        audio.data = this.buffer.getChannelData(0)
        audio.calls++
      },
    }
  },
  createGain() {
    return { gain: {}, connect() {} }
  },
  calls: 0,
}
bark(audio, {}, 0)
assert.equal(audio.calls, 0)
bark(audio, {}, 0.08)
assert.equal(audio.calls, 1)
assert(audio.data.every((n) => Number.isFinite(n) && Math.abs(n) <= 1))
assert(audio.data.some((n) => Math.abs(n) > 0.2))
assert(audio.data.slice(9400, 12000).every((n) => n === 0))
console.log(
  'PASS journal, friends, family, weather, pose and audio, pets in occupied units, saved games and food',
  { pets: pets.length, indoor: rerouted.length, delayed: delayed.length },
)
