import { isCoffee } from '../src/designs.ts'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { Kit } from '../src/kit.ts'
import { building } from '../src/architecture.ts'
import { Simulation } from '../src/simulation.ts'
import { built, civicKinds, makeLot, sample } from '../src/city.ts'
import { local } from '../src/interiors.ts'
import { dwelling, unit, unitCount } from '../src/units.ts'
import { WindowLights } from '../src/windowLights.ts'

const world = new Simulation(sample(), 1232), k = new Kit(null, false, true)
const { rooms } = world
function rebuild(lots) {
  k.reset()
  const lights = new WindowLights()
  for (const l of lots) lights.draw(k, l, building)
  k.flush()
  lights.bind(k)
  lights.update(world)
  assert(!k.control)
  return lights
}
const powered = c => {
  const on = rooms.light(c.lot, c.unit, world.minutes)
  for (const { target, index, style } of c.panes)
    assert.equal(target.getX(index), style + (on ? 100 : 200))
  return on
}
const lots = world.lots.filter(l => dwelling(l) || ['shop', 'library'].includes(l.kind))
const buildings = civicKinds.map((kind, i) => makeLot(kind, 20 + 12 * i, -38, 70311 + i))
const lights = rebuild([...lots, ...buildings])
const homes = lights.circuits.filter(c => dwelling(c.lot))
assert.equal(homes.length, lots.filter(l => built(l) && dwelling(l)).reduce((s, l) => s + unitCount(l), 0))
const units = new Set()
for (const c of lights.circuits) {
  powered(c)
  const { lot: l, unit: j, panes } = c
  if (buildings.includes(l)) {
    assert.equal(panes.length, 10)
    for (const {target, index, style} of panes) {
      assert.equal(style, 31)
      const b = [...k.buckets.values()].find(b => b.full?.getAttribute('fx') === target)
      assert(Math.abs(b.mat[16 * index + 13] - 1.35) < .0001, l.kind + ' upper window on lobby switch')
    }
    continue
  }
  if (!dwelling(l)) {
    if (isCoffee(l)) {
      const count = id => panes.filter(p => p.style === id).length
      assert.equal(count(10), 6) // Five pendants and the interior cooler strip
      assert.equal(count(70), 1)
      assert.equal(count(5), 1)
      assert.equal(count(9), 11)
      assert.equal(panes.length, 19)
      for (const p of panes) if (p.style === 5) assert.equal(p.target.getW(p.index), -1)
    } else assert(panes.length >= 2 && panes.every(p => p.style === 10))
    continue
  }
  const u = unit(l, j)
  assert.equal(panes.length, u.row ? 2 : u.pool ? 6 : 3)
  const key = l.id + '-' + j
  assert(!units.has(key))
  units.add(key)
  for (const { target, index, style } of panes) {
    const b = [...k.buckets.values()].find(b => b.full?.getAttribute('fx') === target)
    const center = local(l, new Vector3().fromArray(b.mat, 16*index + 12))
    assert(Math.abs(center.x - u.x) < u.w / 2, key + ' light on wrong side of party wall')
    assert.equal(b.fx[4 * index], style)
    assert.equal(target.getW(index), b.fx[4 * index + 3])
  }
}
const civic = lights.circuits.filter(c => buildings.includes(c.lot))
assert.equal(civic.length, buildings.length)
for (const c of civic) {
  const lit = civic.map(powered)
  for (let i = 0; i < 2; i++) {
    rooms.switch(c.lot, 0, world.minutes)
    lights.update(world)
    assert.deepEqual(civic.map(powered), lit.map((on, j) => i === 0 && c === civic[j] ? !on : on))
  }
}
const versions = [...k.buckets.values()].map(b => b.full?.getAttribute('fx').version)
lights.update(world)
assert.deepEqual(versions, [...k.buckets.values()].map(b => b.full?.getAttribute('fx').version))

// Change one switch under a locked clock, with a different unit on either side.
const before = lights.circuits.map(powered), selected = homes.find(c => c.lot.id === 2057 && c.unit === 1)
const model = k.root.children.slice()
rooms.switch(selected.lot, selected.unit, world.minutes)
lights.update(world)
assert.deepEqual(lights.circuits.map(powered), before.map((on, i) => lights.circuits[i] === selected ? !on : on))
k.detail(new Vector3(0, 900, 0), 150)
k.detail(new Vector3(selected.lot.x, 1, selected.lot.z), 150)
lights.circuits.forEach(powered)
assert(k.root.children.every((obj, i) => obj === model[i]))
const person = world.people.find(p => p.name === '马雨桐')
assert.equal(person.home.id, selected.lot.id)
rooms.drop(person)

// New lot objects and a curved approach must replace all references to the old tile.
const home = { ...selected.lot, id: 70201, x: 107, z: -342, axis: -.45 }
const next = rebuild([home])
assert.equal(next.circuits.length, unitCount(home))
for (const c of next.circuits) assert(c.lot === home && c.panes.length === 2 && !powered(c))
person.at = home
rooms.enter(person, world.minutes)
const chosen = next.circuits[person.visit.unit]
for (let i = 0; i < 300 && !person.visit.lamp; i++) rooms.advance(person, .05, world.minutes)
next.update(world)
assert(powered(chosen))
rooms.drop(person)
next.update(world)
assert(!powered(chosen))
console.log('PASS per-unit lighting, facade LOD, automatic routines, switches, rebuilt lots', units.size)
