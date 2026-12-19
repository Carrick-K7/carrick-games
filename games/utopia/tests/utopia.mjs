import assert from 'node:assert/strict'
import { Simulation } from '../src/simulation.ts'
import { localPoint, lotAngle } from '../src/curves.ts'
import { sample, district, size } from '../src/city.ts'
import { siteKeys, isSite } from '../src/quarters.ts'
import { lineX, northPoint, cycle, runNorth, railFleet } from '../src/northLine.ts'
import { clockRate } from '../src/math.ts'
import { parse, snapshot } from '../src/save.ts'
const w = new Simulation(sample(), 240)
assert.equal(w.trains.filter((t) => t.north).length, railFleet)
const downtown = w.people.filter((p) => district(p.work) === '晴屿中环').length
const riders = w.people.filter((p) => p.gate)
const staff = Object.fromEntries(siteKeys.map((k) => [k, w.people.filter((p) => p.work.kind === k).length]))
assert.ok(downtown >= 100 && riders.length >= 85)
assert.ok(Object.values(staff).every((n) => n > 0))
console.log({ lots: w.lots.length, residents: w.people.length, downtown, commuters: riders.length, staff })
// Verify the full width of the elevated pair in each rotated lot's own coordinates.
for (const l of w.lots) {
  const half = size(l) / 2
  for (let z = -526; z <= -4; z += 0.5) {
    const p = localPoint({ x: lineX(z), z }, l, lotAngle(l))
    assert.ok(Math.max(Math.abs(p.x), Math.abs(p.z)) - half >= 4, 'Viaduct encroaches on lot ' + l.id)
  }
}
const save = snapshot(w, new Set([8, 41]), 2, true)
const restored = parse(JSON.stringify(save))
assert.deepEqual(restored.profiles, save.profiles)
delete save.utopia
save.buildings = save.buildings.filter((l) => !isSite(l.kind))
const upgraded = parse(JSON.stringify(save))
assert.deepEqual(upgraded.favorites, [8, 41])
assert.equal(upgraded.buildings.length, restored.buildings.length)
assert.deepEqual(
  upgraded.profiles.map((p) => p.home),
  save.profiles.map((p) => p.home),
)
assert.ok(upgraded.profiles.every((p) => !p.job))
assert.equal(parse(JSON.stringify({ ...save, buildings: [] })).buildings.length, 0)
assert.deepEqual(parse(JSON.stringify(upgraded)).buildings, upgraded.buildings)
const trains = w.trains.filter((t) => t.north).map((t) => ({ ...t }))
let minimum = Infinity
for (let seconds = 0; seconds <= cycle; seconds += 0.05) {
  for (const t of trains) runNorth(t, seconds)
  for (const a of trains)
    for (const b of trains) {
      if (a.id >= b.id || Math.abs(a.z - b.z) > 23) continue
      for (let z = Math.max(a.z, b.z) - 11.5; z <= Math.min(a.z, b.z) + 11.5; z += 0.5)
        minimum = Math.min(minimum, Math.abs(northPoint(z, a.north).x - northPoint(z, b.north).x))
    }
}
assert.ok(minimum >= 2.1 && Number.isFinite(minimum))
const atWork = new Set(),
  boarded = new Set(),
  returning = new Set()
let arrivedBy10, homeBy22
for (let i = 0; i < Math.ceil(1440 / clockRate / 0.2); i++) {
  w.step(0.2)
  for (const p of riders) {
    if (p.at === p.work) atWork.add(p.id)
    if (p.ride?.phase === 'ride') {
      assert.equal(p.x, p.ride.train.x)
      if (p.ride.from.station === 4) returning.add(p.id)
      else boarded.add(p.id)
    }
  }
  if (w.minutes >= 600) arrivedBy10 ??= atWork.size
  if (w.minutes >= 1320) homeBy22 ??= riders.filter((p) => p.at === p.home).length
}
console.log({
  minimum,
  boarded: boarded.size,
  atWork: atWork.size,
  arrivedBy10,
  returning: returning.size,
  homeBy22,
  deliveries: w.deliveries,
})
for (const n of [atWork.size, boarded.size, returning.size, homeBy22]) assert.equal(n, riders.length)
assert.ok(arrivedBy10 > riders.length * 0.8 && w.deliveries > 0)
console.log('PASS city migration, work, light rail clearance, round-trips and deliveries')
