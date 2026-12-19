import { wood } from '../src/botany.ts'
import { margin, sampleAt } from '../src/curves.ts'
// Sweep the actual car lanes in three dimensions. Local coordinates avoid the
// false positives of world bounding boxes on curved and sloping sections.
import assert from 'node:assert/strict'
import * as T from 'three'
import { rail, stations, nodes, edges, segmentDist, sample as point, len } from '../src/map.ts'
import { through, expressPoint, isSlip } from '../src/express.ts'
import { landscape } from '../src/landscape.ts'
import { building } from '../src/architecture.ts'
import { Kit, shapes } from '../src/kit.ts'
import { sample } from '../src/city.ts'
const k = new Kit(new T.ShaderMaterial())
landscape(k)
for (const l of sample()) building(k, l)
for (const s of stations)
  for (const e of edges) assert.ok(segmentDist(rail(s.d), e.a, e.b) > (s.name === '湾区空港站' ? 10.8 : 13.2))
const grid = new Map()
const idx = (x, z) => Math.floor(x / 4) + 1000 * Math.floor(z / 4)
let probes = 0
for (const a of nodes)
  for (const id of a.drives) {
    const b = nodes[id],
      L = len(a, b)
    for (
      let t = a.rotary || a.fillet ? margin(a) - 2.9 : 0;
      t < L - (b.rotary || b.fillet ? margin(b) - 2.9 : 0);
      t += 0.36
    ) {
      const p = isSlip(a, b) || through(a, b) ? expressPoint(a, b, t) : point(a, b, t, 1.44)
      for (const o of [-0.65, 0, 0.65]) {
        const X = p.x + o * Math.sin(p.a),
          Z = p.z + o * Math.cos(p.a),
          key = idx(X, Z)
        if (!grid.has(key)) grid.set(key, [])
        grid.get(key).push([X, p.y, Z, a.id, id])
        probes++
      }
    }
  }
for (const n of nodes) {
  if (!n.fillet && !n.rotary) continue
  const steps = n.rotary ? 96 : 46
  for (let i = 0; i <= steps; i++) {
    const a = (i * 2 * Math.PI) / steps
    for (const side of [-0.65, 0, 0.65])
      for (const s of [-1, 1]) {
        const p = n.fillet
          ? sampleAt(n.fillet, (n.fillet.span * i) / steps, s * 1.44 + side)
          : { x: n.center.x + (4.62 + side) * Math.cos(a), z: n.center.z + (4.62 + side) * Math.sin(a) }
        const key = idx(p.x, p.z)
        if (!grid.has(key)) grid.set(key, [])
        grid.get(key).push([p.x, 0, p.z, n.id, n.id])
        probes++
      }
  }
}
const hits = [],
  m = new T.Matrix4(),
  inv = m.clone(),
  box = new T.Box3(),
  p = new T.Vector3()
let candidates = 0
for (const b of k.buckets.values()) {
  if (b.kind.startsWith('shape') && b.kind !== wood) continue
  const geo = shapes[b.kind]
  geo.computeBoundingBox()
  for (let i = 0; i < b.mat.length; i += 16) {
    m.fromArray(b.mat, i)
    box.copy(geo.boundingBox).applyMatrix4(m)
    const { min, max } = box
    if (max.y < 0.225 || min.y > 7.05) continue
    candidates++
    inv.copy(m).invert()
    outer: for (let x = Math.floor(min.x / 4); x <= Math.floor(max.x / 4); x++)
      for (let z = Math.floor(min.z / 4); z <= Math.floor(max.z / 4); z++)
        for (const [X, Y, Z, a, id] of grid.get(x + 1000 * z) || []) {
          if (X < min.x || X > max.x || Z < min.z || Z > max.z || Y + 0.225 > max.y || Y + 2.025 < min.y)
            continue
          for (let h = Math.max(Y + 0.225, min.y + 0.0001); h <= Math.min(Y + 2.025, max.y); h += 0.13) {
            p.set(X, h, Z).applyMatrix4(inv)
            // A bounding box includes the four empty corners outside a circular island.
            if (b.kind === 'disc' && p.x * p.x + p.z * p.z > 0.25) continue
            if (geo.boundingBox.containsPoint(p)) {
              hits.push([
                b.kind,
                ...m.elements.slice(12, 15).map((x) => x.toFixed(2)),
                a,
                id,
                [X, h, Z].map((x) => x.toFixed(1)),
              ])
              break outer
            }
          }
        }
  }
}
console.log(JSON.stringify({ probes, candidates, hits: hits.length, examples: hits.slice(0, 9) }))
assert.equal(hits.length, 0)
