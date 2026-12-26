import assert from 'node:assert/strict'
import { annex } from '../src/annex.ts'
import { sample, check } from '../src/city.ts'
import { quayInset } from '../src/districtArt.ts'
import { charters } from '../src/era.ts'
import { develop, potential } from '../src/growth.ts'
import { trafficSample, mobilityReason } from '../src/mobility.ts'
import { gate, layStreet, parseRoads, permitted, reclaimed, onGrid, roadGap } from '../src/planning.ts'
import { snapshot, restoreCity, parse } from '../src/save.ts'
import { Simulation } from '../src/simulation.ts'
import { BlockGrid, canWalk } from '../src/street.ts'
import { fixedLights } from '../src/trafficFlow.ts'

const blocks = new BlockGrid()
const blank = new Simulation([])
for (const [stage, x, z] of [
  [0, 540, -584],
  [1, 620, -584],
  [2, 620, -644],
]) {
  blank.era.stage = stage
  for (const [p, open] of [
    [gate, true],
    [{ x: 580, z: -484 }, stage >= 1],
    [{ x: 420, z: -604 }, stage === 2],
  ]) {
    assert(onGrid(p))
    assert.equal(permitted(p, stage), open)
    assert.equal(reclaimed(p, stage), open)
    assert.equal(canWalk(p, blank, blocks), open)
  }
  for (const p of [
    { x, z: -484 },
    { x: 420, z },
  ]) {
    assert.equal(quayInset(p, stage), 0)
    assert(!canWalk(p, blank, blocks))
    assert(!permitted(p, stage))
  }
  assert(canWalk({ x: x - 2, z: -484 }, blank, blocks))
  assert(canWalk({ x: 420, z: z + 2 }, blank, blocks))
}
assert(!onGrid({ x: 585, z: -484 }))
assert(!onGrid({ x: 610, z: -484 }))
assert(!onGrid({ x: 420, z: -634 }))

const save = (w) => snapshot(w, new Set(), 2, true)
const custom = layStreet([], [], gate, { x: 490, z: -484 })
assert.equal(custom.reason, '')
for (const { lots = [], roads, mobility } of [{}, { lots: sample() }, custom, trafficSample()]) {
  let w = new Simulation(lots, 980, 0, [], undefined, roads, mobility)
  const transport = structuredClone(w.mobility)
  for (const [i, project] of charters.entries()) {
    const stage = i + 1
    const plan = annex(w, stage)
    assert(plan.count > 0 && plan.count <= 18)
    assert.equal(plan.lots.length, w.lots.length + plan.count)
    assert.deepEqual(plan.lots.slice(0, w.lots.length), w.lots)
    assert.deepEqual(parseRoads(plan.roads), plan.roads)
    for (const { a, b } of plan.roads) assert(permitted(a, stage) && permitted(b, stage))
    for (const { a, b } of w.roads) {
      for (let x = a.x; x <= b.x; x += 5)
        for (let z = a.z; z <= b.z; z += 5) assert(plan.roads.some((e) => roadGap({ x, z }, e) === 0))
    }
    assert(!mobilityReason(plan.roads, transport, plan.lots, fixedLights))
    const added = plan.lots.slice(w.lots.length)
    const occupied = [...w.lots]
    for (const l of added) {
      assert(reclaimed(l, stage) && !reclaimed(l, i))
      assert.equal(check(l, occupied, plan.roads, false, transport.raised), '')
      occupied.push(l)
    }
    w.era.begin(w)
    assert(w.money.invest(project.cost))
    w.era.stage = stage
    w = restoreCity({ ...save(w), buildings: plan.lots, roads: plan.roads }, w)
    assert(!canWalk(added[0], w, blocks))
    const zone = added.find((l) => l.growth)
    assert(zone)
    const score = potential(zone, w.lots, w.cars, w.network.edges)
    assert(score.road > 0)
    for (let n = 0; n < 4; n++) develop(zone, 100, 1)
    assert.equal(zone.growth.level, 2)
    const state = save(w)
    assert.throws(() => parse(JSON.stringify({ ...state, era: { ...state.era, stage: i } })), /边界/)
    w = restoreCity(parse(JSON.stringify(state)))
    assert.equal(w.era.stage, stage)
    assert.equal(w.money.balance, stage === 1 ? 320000 : 0)
    assert.equal(w.money.committed, 500000 - w.money.balance)
    assert.deepEqual(w.mobility, transport)
    assert.deepEqual(w.roads, plan.roads)
    assert.deepEqual(w.lots.find((l) => l.id === zone.id).growth, zone.growth)
  }
  assert(!w.money.invest(1))
  assert.equal(annex(w, 3).count, 0)
}
console.log('PASS charter boundaries, quay access, connected annexes, mobility, growth and funded reloads')
