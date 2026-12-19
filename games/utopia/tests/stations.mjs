import * as T from 'three'
import assert from 'node:assert/strict'
import { Kit } from '../src/kit.ts'
import { riverRail } from '../src/riverRail.ts'
import { landscape } from '../src/landscape.ts'
import { sample } from '../src/city.ts'
import { Simulation } from '../src/simulation.ts'
import { BlockGrid, canWalk } from '../src/street.ts'
import { edges, segmentDist } from '../src/map.ts'
import {
  skyway,
  links,
  shafts,
  liftY,
  gates,
  gateLayout,
  stationStep,
  pavement,
  platform,
  concourse,
} from '../src/stationAccess.ts'

const k = new Kit(new T.ShaderMaterial())
riverRail(k)
const clear = new Map()
const key = (x, z) => Math.floor(x / 4) + Math.floor(z / 4) * 500
// Probe the solid superstructure in each passenger's local coordinates.
for (const b of k.buckets.values()) {
  if (!['b', 'round', 'c'].includes(b.kind)) continue
  for (let i = 0; i < b.mat.length; i += 16) {
    const m = new T.Matrix4().fromArray(b.mat, i)
    const box = new T.Box3(new T.Vector3(-0.5, -0.5, -0.5), new T.Vector3(0.5, 0.5, 0.5)).applyMatrix4(m)
    const { min, max } = box
    const o = { inv: m.clone().invert(), xyz: m.elements.slice(12, 15).map((e) => +e.toFixed(3)), max, min }
    for (let x = Math.floor(min.x / 4); x <= Math.floor(max.x / 4); x++)
      for (let z = Math.floor(min.z / 4); z <= Math.floor(max.z / 4); z++) {
        const h = x + z * 500
        if (!clear.has(h)) clear.set(h, [])
        clear.get(h).push(o)
      }
  }
}
const world = new Simulation(sample(), 450)
const env = new Kit(new T.ShaderMaterial())
landscape(env)
const blocks = new BlockGrid(env)
let n = 0,
  wait = 0,
  escalators = 0,
  lifts = 0,
  checks = 0
const hits = new Map(),
  pt = new T.Vector3()
for (const gate of gates) {
  const { p, lift } = gateLayout(gate)
  const d = Math.min(...edges.map((e) => segmentDist(lift, e.a, e.b)))
  assert.ok(d > 4.35, [gate.id, d])
  assert.ok(canWalk(p, world, blocks), 'inaccessible pavement ' + gate.id)
  for (const side of [-1, 1])
    for (const accessible of [true, false])
      for (const out of [true, false]) {
        const q = skyway(gate, side, n + 6, out, accessible)
        const start = q.shift()
        const actor = { x: start.x, y: start.level, z: start.z, speed: 0, a: 0, action: '', walk: 0 }
        assert.equal(actor.y, out ? platform : pavement)
        assert.ok(q.some((t) => t.level === concourse))
        let seconds = 0
        while (q.length && seconds < 115) {
          const dt = 1 / 30
          seconds += dt
          const b = q[0]
          const before = { ...actor }
          const fin = stationStep(actor, b, dt, seconds + n * 0.57)
          const moved = Math.hypot(actor.x - before.x, actor.z - before.z, actor.y - before.y)
          assert.ok(moved < 0.17, `jump ${moved}`)
          if (b.shaft && actor.action === '等候直梯') wait++
          if (b.shaft && actor.action.includes('乘直梯'))
            assert.ok(Math.abs(actor.y - liftY(b.shaft, seconds + n * 0.57)) < 1e-3)
          if (fin === 1) {
            q.shift()
            if (b.shaft) lifts++
            if (b.belt) escalators++
          }
          if (moved === 0) continue
          const { x, y, z } = actor
          for (const o of clear.get(key(x, z)) ?? []) {
            if (
              x < o.min.x ||
              x > o.max.x ||
              z < o.min.z ||
              z > o.max.z ||
              y + 0.96 < o.min.y ||
              y + 0.22 > o.max.y
            )
              continue
            for (let dy = 0.22; dy < 0.98; dy += 0.115) {
              pt.set(x, y + dy, z).applyMatrix4(o.inv)
              checks++
              if (Math.max(Math.abs(pt.x), Math.abs(pt.y), Math.abs(pt.z)) < 0.496) {
                const tag = o.xyz.join('/')
                hits.set(tag, [gate.id, tag, [x, y, z].map((n) => +n.toFixed(2)), actor.action])
              }
            }
          }
        }
        assert.ok(!q.length, 'station time exceeded')
        assert.equal(actor.y, out ? pavement : platform)
        n++
      }
}
console.log({
  n,
  shafts: shafts.length,
  belts: links.length * 2,
  wait,
  lifts,
  escalators,
  checks,
  hits: hits.size,
})
if (hits.size) console.log([...hits.values()].slice(0, 20))
assert.ok(lifts > 0 && escalators > 0 && wait > 0)
assert.equal(hits.size, 0)
console.log('PASS all station gates and both platforms, street to train and train to street')
