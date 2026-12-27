import assert from 'node:assert/strict'
import {
  gate,
  snapPoint,
  endPoint,
  layStreet,
  parseRoads,
  eraseStreet,
  sampleStreets,
  frontages,
  facesStreet,
  clearOfStreets,
  nearestRoad,
  inDistrict,
} from '../src/planning.ts'
import { blocksBridge, check, makeLot, available, district, size, residentsAt, sample } from '../src/city.ts'
import { potential, zoneLot } from '../src/growth.ts'
import { fresh, parse, restoreCity, snapshot } from '../src/save.ts'
import { inventory, miniMap } from '../src/catalog.ts'

const pt = (x, z = gate.z) => ({ x, z })
const line = (a, b) => ({ a, b })
const first = layStreet([], [], gate, pt(480))
assert(!first.reason)
assert.deepEqual(first.roads, [line(gate, pt(480))])
assert.deepEqual(snapPoint(pt(361, -481)), gate)
assert.deepEqual(endPoint(gate, pt(407, -463)), pt(410))
assert.deepEqual(endPoint(gate, pt(368, -431)), pt(360, -434))
for (const [a, b] of [
  [pt(510), gate],
  [gate, pt(370)],
  [gate, pt(380, -434)],
  [gate, pt(530)],
])
  assert(layStreet([], [], a, b).reason)
assert(layStreet(first.roads, [], gate, pt(480)).reason)
assert(layStreet(first.roads, [], pt(370), pt(370, -424)).reason)
const tee = layStreet(first.roads, [], pt(420), pt(420, -544))
assert.equal(tee.roads.length, 3)
const cross = layStreet(tee.roads, [], pt(420), pt(420, -444))
assert.deepEqual(cross.roads, sampleStreets())
assert.deepEqual(parseRoads(cross.roads.toReversed().map(({ a, b }) => ({ a: b, b: a }))), cross.roads)
assert.deepEqual(eraseStreet(cross.roads, [], nearestRoad(pt(420, -455), cross.roads)).roads, tee.roads)
assert.deepEqual(eraseStreet(tee.roads, [], nearestRoad(pt(420, -515), tee.roads)).roads, first.roads)
assert(eraseStreet(cross.roads, [], cross.roads[0]).reason)
const branch = layStreet(cross.roads, [], pt(480), pt(480, -544))
const loop = layStreet(branch.roads, [], pt(480, -544), pt(420, -544))
assert(!loop.reason)
assert(!eraseStreet(loop.roads, [], nearestRoad(pt(435), loop.roads)).reason)
assert.deepEqual(eraseStreet(first.roads, [], first.roads[0]).roads, [])
for (const raw of [
  2,
  null,
  {},
  [null],
  [line(gate, gate)],
  [line(gate, pt('420'))],
  [line(gate, pt(420, -504))],
  [line(gate, pt(395))],
  [line(gate, pt(100000000))],
  [line(pt(400), pt(480))],
  [line(gate, pt(500)), line(pt(420), pt(500))],
  Array.from({ length: 257 }, () => line(gate, pt(420))),
])
  assert.throws(() => parseRoads(raw))
console.log('PASS snapped streets, T and X junctions, reroute, merge, disconnected and malformed roads')

const roads = cross.roads
const availablePads = frontages(roads, [])
assert.equal(availablePads.length, 32)
const lots = []
for (const pad of availablePads) {
  const lot = makeLot('park', pad.x, pad.z, lots.length + 1, pad.turn)
  assert(inDistrict(lot))
  assert.equal(district(lot), '潮汐新城')
  assert(facesStreet(lot, roads) && clearOfStreets(lot, roads, size(lot) / 2))
  assert.equal(check(lot, lots, roads), '')
  lots.push(lot)
}
assert(!frontages(roads, lots).length)
assert.equal(available('villa', [], 0, roads).filter(inDistrict).length, availablePads.length)
assert.equal(available('garden', [], 0, roads).filter(inDistrict).length, 0)
assert(check({ ...lots[0], id: 110 }, lots, roads))
assert(check({ ...lots[0], axis: 0.32 }, [], roads))
assert(check({ ...lots[0], x: lots[0].x + 1 }, [], roads))
assert(eraseStreet(roads, lots, roads[1]).reason)
assert(layStreet(roads, lots, pt(390), pt(390, -424)).reason)
assert(!sample().some(blocksBridge))
assert(
  !frontages(parseRoads([line(pt(360, -524), pt(360, -444))]), []).some(
    (p) => p.x < 360 && Math.abs(p.z - gate.z) < 10,
  ),
)
console.log('PASS 32 legal corner and street lots, abutting street protection, bridge and building reserves')

const home = zoneLot('home', 385, -494.5, 1),
  shop = zoneLot('business', 385, -473.5, 2, 2)
const save = { ...fresh(), buildings: [home, shop], roads }
const state = parse(JSON.stringify(save))
assert.deepEqual(state.roads, roads)
assert.throws(() => parse(JSON.stringify({ ...save, roads: [] })))
assert.throws(() => parse(JSON.stringify({ ...save, roads: roads.slice(1) })))
assert.throws(() => parse(JSON.stringify({ ...save, buildings: [home, { ...home, id: 2 }] })))
const w = restoreCity(state)
assert(potential(home, w.lots, [], w.network.edges).road > 0.8)
assert.equal(potential(home, w.lots, []).road, 0)
const inv = inventory(w.lots)
assert(miniMap(inv, inv, w.roads).includes('M360 -484L420 -484'))
w.growth = false
w.grow(20)
assert.equal(w.lots[0].growth.age, 0)
w.growth = true
for (let i = 0; i < 210; ++i) w.grow(0.5)
assert(w.lots.every((l) => l.growth.fill > 0))
assert(w.people.some((p) => p.home?.id === 1) && residentsAt.get(w.lots[0]) > 0)
assert(w.people.some((p) => p.work?.id === 2))
const data = snapshot(w, new Set([0]), 2, true)
const restored = restoreCity(parse(JSON.stringify(data)))
assert.deepEqual(restored.roads, w.roads)
assert.deepEqual(restored.lots, w.lots)
assert.equal(restored.people.length, w.people.length)
assert(restored.people.some((p) => p.home?.id === 1))
assert.equal(restoreCity(parse(JSON.stringify(fresh()))).roads.length, 0)
console.log(
  'PASS empty land to inhabited shopping street, growth pause, road access, mini-map, save and legacy city',
)
