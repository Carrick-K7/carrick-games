import assert from 'node:assert/strict'
import { ShaderMaterial } from 'three'
import { Kit } from '../src/kit.ts'
import { landscape } from '../src/landscape.ts'
import { BlockGrid, Street, canWalk } from '../src/street.ts'
import { edges, green, signalized } from '../src/map.ts'
import { sampleAt, localPoint } from '../src/curves.ts'
import { bridges, crossOnFoot, bridgeRoute, deck, protectedRoad } from '../src/bridges.ts'
import { liftY, pavement, stationStep } from '../src/stationAccess.ts'
import { dist } from '../src/math.ts'
import { Simulation } from '../src/simulation.ts'
import { sample } from '../src/city.ts'

const kit = new Kit(new ShaderMaterial())
landscape(kit)
const obstacles = new BlockGrid(kit),
  w = new Simulation(sample())
const rapid = edges.filter((e) => e.rapid)
assert.deepEqual(rapid.map((e) => e.rapid).sort(), ['北桥快速路', '青岚南接线'].sort())
let samples = 0,
  crossings = 0,
  diagonals = 0
for (const e of rapid) {
  assert(!e.walkOnly && e.a.footbridge && e.b.footbridge)
  for (let d = 0; d < e.span; d += 0.25) {
    for (const side of [-2.72, -1.44, 0, 1.44, 2.72]) {
      const q = sampleAt(e, d, side)
      assert(protectedRoad(q))
      assert(!canWalk(q, w, obstacles))
      samples++
    }
    if (d > 5.75 && d < e.span - 5.75)
      for (const side of [-3.94, 3.94]) assert(!protectedRoad(sampleAt(e, d, side)))
  }
}
assert.equal(bridges.length, 5)
for (const b of bridges) {
  const { n, lifts } = b
  assert(signalized(n))
  let clearance = 0
  for (let i = 0; i < 260; i++) {
    const ew = green(n, i / 10, true),
      ns = green(n, i / 10, false)
    assert(!ew || !ns)
    if (!ew && !ns) clearance++
  }
  assert.equal(clearance, 20)
  for (const [i, shaft] of lifts.entries()) {
    assert(!canWalk(shaft, w, obstacles))
    for (const yaw of [0, Math.PI / 2]) {
      const { from, route } = crossOnFoot(b, shaft, yaw)
      assert(canWalk(from, w, obstacles), n.id + ' ' + i)
      const destination = route.at(-1)
      const street = new Street(w, obstacles)
      Object.assign(street, from, { yaw })
      street.scan()
      assert.equal(street.bridgeDoor, b)
      street.crossRoad(b)
      assert.equal(w.walker, null)
      const start = street.y
      street.step(0.1, new Set())
      assert.equal(street.y, start)
      let top = 0
      for (let tick = 0; tick < 500 && street.guide; tick++) {
        w.t += 0.04
        street.step(0.04, new Set())
        top = Math.max(top, street.y)
        if (protectedRoad(street)) assert(street.y > deck + 0.8)
      }
      assert(top > deck + 0.8 && !street.guide && w.walker === street)
      assert(dist(street, destination) < 0.01)
      assert.equal(street.bridgeDoor, b)
      crossings++

      // Turn on the landing instead of stepping through an unoccupied shaft.
      const end = crossOnFoot(b, destination, yaw === 0 ? Math.PI / 2 : 0).route.at(-1)
      bridgeRoute(b, destination, end, route)
      assert.equal(route.filter((p) => p.shaft).length, 2)
      const p = { ...from, y: pavement, walk: 0, a: 0, speed: 0, action: '' }
      for (let tick = 0; tick < 650 && route.length; tick++) {
        const step = route[0]
        w.t += 0.04
        if (stationStep(p, step, 0.04, w.t) === 1) route.shift()
        if (protectedRoad(p)) assert.equal(p.y, deck)
        const q = localPoint(p, n.center, n.yaw)
        if (p.y === deck && Math.abs(q.x) > 4.32 && Math.abs(q.z) > 4.32) {
          const support = lifts.find((l) => dist(l, p) < 0.98)
          assert(support && Math.abs(liftY(support, w.t) - deck) < 0.001)
        }
      }
      assert(!route.length && p.y === pavement && dist(p, end) < 0.01)
      diagonals++
    }
  }
}
console.log('PASS protected traffic lanes, pavement access, lift timing, all corners and diagonal trips', {
  samples,
  crossings,
  diagonals,
})
