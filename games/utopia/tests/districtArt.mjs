import assert from 'node:assert/strict'
import * as T from 'three'
import { Kit, labels, shapes } from '../src/kit.ts'
import { landscape } from '../src/landscape.ts'
import { districtStreets } from '../src/districtArt.ts'
import { BlockGrid, Street, canWalk } from '../src/street.ts'
import { Footpaths } from '../src/footpaths.ts'
import { Simulation } from '../src/simulation.ts'
import { makeLot, sample, blocksBridge } from '../src/city.ts'
import { createRoadNetwork, tideBridge } from '../src/map.ts'
import { sampleAt } from '../src/curves.ts'
import { gate, parseRoads } from '../src/planning.ts'

const material = new T.ShaderMaterial()
const land = new Kit(material, false, true)
landscape(land)
const blocks = new BlockGrid(land)
const streets = new Kit(material, false, true)
function redraw(w) {
  streets.reset()
  districtStreets(streets, w, !w.lots.some(blocksBridge))
  blocks.overlay = new BlockGrid(streets)
  streets.flush()
}
const blank = new Simulation([])
redraw(blank)
assert(!sample().some(blocksBridge))
assert(labels.includes('潮汐新城') && labels.includes('白石溪'))
const shapeCount = Object.keys(shapes).length
const span = tideBridge.span
const crest = sampleAt(tideBridge, span / 2, 3.93)
const player = new Street(blank, blocks)
player.walk(crest)
assert(Math.abs(player.x - crest.x) < 1e-6)
assert(Math.abs(player.y - crest.y - 0.232 - 0.891) < 1e-6)
assert(crest.y > 2)
const forward = new Set(['KeyW'])
player.walk(sampleAt(tideBridge, 6, 3.93))
for (let d = 6.2; d <= span - 6; d += 0.2) {
  const target = sampleAt(tideBridge, d, 3.93)
  const dx = target.x - player.x,
    dz = target.z - player.z
  player.yaw = Math.atan2(-dx, -dz)
  player.step(Math.hypot(dx, dz) / 1.84, forward)
  assert(Math.hypot(target.x - player.x, target.z - player.z) < 1e-5, 'first-person bridge step at ' + d)
  assert(Math.abs(player.y - target.y - 1.122) < 0.04, 'first-person bridge height at ' + d)
}
player.walk({ x: 340, z: -584 })
assert(canWalk(player, blank, blocks))
assert(Math.hypot(player.x - 340, player.z + 584) < 5, 'empty quay must not teleport to the old city')
player.close()
assert(canWalk(gate, blank, blocks))
assert(canWalk({ x: 440, z: -490 }, blank, blocks))
for (const side of [-1, 1]) {
  for (let d = 6; d < span - 6; d += 0.38) {
    assert(canWalk(sampleAt(tideBridge, d, side * 3.93), blank, blocks), 'closed bridge pavement at ' + d)
    assert(!canWalk(sampleAt(tideBridge, d, side * 4.51), blank, blocks), 'walked through rail at ' + d)
  }
}
for (const p of [
  { x: 340.1, z: -525 },
  { x: 538, z: -583 },
  { x: 467, z: -403 },
])
  assert(!canWalk(p, blank, blocks))
for (const p of [
  { x: 341.6, z: -527 },
  { x: 538.4, z: -507 },
  { x: 478, z: -582.4 },
  { x: 511, z: -405.6 },
])
  assert(canWalk(p, blank, blocks))

// The first northern planter blocks its entire face, including the shrubs.
const planter = { x: 345 + 95 / 21 + 1.53, z: -580.02 }
assert(!canWalk(planter, blank, blocks))
player.walk(planter)
assert(canWalk(player, blank, blocks))
assert(Math.hypot(player.x - planter.x, player.z - planter.z) < 2)
player.close()

// Loading a pre-editor city with a house in the approach must hide both
// the bridge and its walkable surface. Reopening the city restores both.
const old = { ...blank, lots: [makeLot('villa', 286, -460, 9001)] }
assert(blocksBridge(old.lots[0]))
redraw(old)
assert(!canWalk(crest, old, blocks))
assert([...streets.buckets.values()].every((bucket) => !bucket.mat.length))
redraw(blank)
assert(canWalk(crest, blank, blocks))

const cross = { x: 400, z: -484 }
const roads = parseRoads([
  { a: gate, b: { x: 460, z: -484 } },
  { a: { x: 400, z: -524 }, b: { x: 400, z: -444 } },
  { a: { x: 430, z: -484 }, b: { x: 430, z: -464 } },
])
const town = { lots: [], cars: [], roads, network: createRoadNetwork(roads) }
redraw(town)
assert.equal(Object.keys(shapes).length, shapeCount, 'new geometry retained after editing')
const paths = new Footpaths([blocks])
const custom = town.network.edges.filter((e) => e.custom)
assert.equal(custom.length, roads.length + 1)
for (const e of custom) {
  // Probe both pavement centre lines and both traffic lanes against the
  // actual meshes, including the curved approaches on the existing island.
  for (const side of [-3.93, -1.44, 1.44, 3.93]) {
    let last = sampleAt(e, 3.89, side)
    for (let d = 3.89; d <= e.span - 3.89; d += 0.2) {
      const p = sampleAt(e, d, side)
      const y = p.y + (Math.abs(side) > 3 ? 0.24 : 0.102)
      assert(canWalk(p, town, blocks), 'obstruction on ' + e.a.id + ' at ' + d)
      assert(paths.clear(last, p, y), 'pedestrian clearance on ' + e.a.id + ' at ' + d)
      last = p
    }
  }
}
assert(canWalk(cross, town, blocks))
let lamp
for (const { kind, mat } of streets.buckets.values()) {
  if (kind !== 'b') continue
  for (let i = 0; i < mat.length; i += 16)
    if (mat[i + 5] === 3.1 && mat[i + 12] > 366) lamp = { x: mat[i + 12], z: mat[i + 14] }
}
assert(lamp)
assert(!canWalk(lamp, town, blocks), 'new street lamp missing from collision map')
redraw(blank)
assert(canWalk(lamp, blank, blocks), 'removed lamp left a collision behind')
assert.equal(Object.keys(shapes).length, shapeCount)
console.log(
  'PASS Tidal district sea walls, bridge, first-person height, sidewalks, old homes and editable street solids',
)
