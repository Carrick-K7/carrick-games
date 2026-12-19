import assert from 'node:assert/strict'
import { audit, balanceAction, balance } from '../src/balance.ts'
import { Simulation } from '../src/simulation.ts'
import { sample } from '../src/city.ts'
import { cycleArea, cycleWalk, cycleMotion, cycleOutline } from '../src/cycleArt.ts'
import { canWalk, BlockGrid } from '../src/street.ts'
import { landscape } from '../src/landscape.ts'
import { Kit } from '../src/kit.ts'
import { vessels } from '../src/water.ts'
import { flightAt } from '../src/flights.ts'
import { worksOutline } from '../src/places.ts'
import { inside, airIsland } from '../src/map.ts'
import { ShaderMaterial } from 'three'
import { snapshot, parse, restoreCity } from '../src/save.ts'
const w = new Simulation(sample(), 0)
const state = structuredClone(w.supply.state)
for (let k = 0; k < 3; k++) {
  const a = audit(w, k)
  assert.deepEqual(w.supply.state, state, 'forecast mutated city')
  assert(a.passed, JSON.stringify(a.checks))
  assert.equal(a.daily.length, 30)
  assert.equal(a.importedEnergy, 0)
  assert(a.imports.every((v) => v === 0))
  assert(a.arrived > 0 && a.errors.every((v) => Math.abs(v) < 1e-4))
  if (k === 2) assert(a.disrupted && a.recovered > 0 && a.peakVisitors === 348)
  console.log(
    'Projection',
    k,
    a.service,
    a.arrived,
    'shipments, peak debt',
    a.peakDebt,
    'restored in hours',
    a.recovered,
  )
}
assert(balanceAction(w, 'grid-plan3'))
assert.equal(w.supply.state.priority, 3)
assert(balanceAction(w, 'grid-run0'))
assert.match(balance(w), /末周均量/)
assert(balanceAction(w, 'grid-support'))
assert(w.supply.state.support)
balanceAction(w, 'grid-support')
const k = new Kit(new ShaderMaterial(), false, true)
landscape(k)
const blocks = new BlockGrid(k)
for (let z = -263; z <= -231; z += 0.1) {
  const p = { x: 396, z }
  assert(canWalk(p, w, blocks), 'blocked bridge ' + z)
}
assert(!cycleWalk({ x: 358.8, z: -202.7 }))
assert(!cycleWalk({ x: 411, z: -201 }))
assert(!cycleWalk({ x: 440, z: -211 }))
assert(cycleArea({ x: 396, z: -250 }))
assert(!cycleArea({ x: 380, z: -245 }))
for (let j = 0; j < 8000; j++) {
  const v = vessels(j * 0.075)
  assert.equal(v.length, 5)
  for (const a of v) {
    const p = { x: a.x, z: a.y }
    assert(!inside(p, cycleOutline) && !inside(p, worksOutline) && !inside(p, airIsland))
  }
  for (const id of [0, 1]) {
    const f = flightAt(j * 0.075, id)
    if (cycleArea(f)) assert(f.y > 15, 'approach clearance')
  }
}
for (const x of [367, 405, 436]) {
  k.reset()
  cycleMotion(k, w.supply, { x, y: 7, z: -210 })
  assert([...k.buckets.values()].some((b) => b.mat.length))
  assert([...k.buckets.values()].every((b) => b.mat.every(Number.isFinite)))
}
assert(w.roadFreight)
for (let j = 0; j < 900 && !w.supply.state.cargo.length; j++) w.step(1)
assert(w.supply.state.cargo.length > 0)
const u = restoreCity(parse(JSON.stringify(snapshot(w, new Set(), 2, true))))
const load = u.supply.state.cargo[0]
assert(load && load.car !== 16 && load.car >= 0)
assert.deepEqual(u.supply.state.cargo, w.supply.state.cargo)
const completed = u.supply.state.arrived
u.supply.step(u, 900, true)
assert.equal(u.supply.state.arrived, completed, 'elapsed time alone must not complete a physical shipment')
for (let j = 0; j < 1200 && u.supply.state.cargo.includes(load); j++) u.step(1)
assert(!u.supply.state.cargo.includes(load))
assert(u.supply.state.arrived > completed)
console.log('PASS bridge, working machines, air and boat routes, physical delivery and restored stock')
