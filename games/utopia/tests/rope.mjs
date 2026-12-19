import * as T from 'three'
import { OBB } from 'three/addons/math/OBB.js'
import assert from 'node:assert/strict'
import { Kit, shapes } from '../src/kit.ts'
import { highlands } from '../src/heights.ts'
import { gondola, ridgeY } from '../src/places.ts'
const k = new Kit(new T.ShaderMaterial())
highlands(k)
const solids = []
for (const b of k.buckets.values()) {
  if (b.kind.startsWith('shape')) continue
  const geo = shapes[b.kind]
  geo.computeBoundingBox()
  for (let j = 0; j < b.mat.length; j += 16) {
    const m = new T.Matrix4().fromArray(b.mat, j)
    const size = new T.Vector3(),
      pos = new T.Vector3(),
      q = new T.Quaternion()
    m.decompose(pos, q, size)
    if (Math.abs(pos.z + 80 - ((pos.x + 147) * 34) / 49) > 10) continue
    const box = new OBB().fromBox3(geo.boundingBox)
    box.center.applyMatrix4(m)
    box.halfSize.multiply(size)
    box.rotation.setFromMatrix4(new T.Matrix4().makeRotationFromQuaternion(q))
    solids.push({
      box,
      kind: b.kind,
      x: pos.x,
      z: pos.z,
      y: pos.y,
      size: size.toArray().map((v) => +v.toFixed(2)),
    })
  }
}
const hits = new Set(),
  examples = []
let closest = Infinity,
  ground = Infinity
const body = new OBB(),
  rot = new T.Matrix4()
body.halfSize.set(1.155, 0.923, 0.875)
for (let i = 0; i <= 3800; i++) {
  const t = i * 0.02
  const p = gondola(t, 0)
  body.center.set(p.x, p.y - 0.02, p.z)
  body.rotation.setFromMatrix4(rot.makeRotationY(p.yaw))
  const a = gondola(t - 0.02, 0)
  assert.ok(Math.cos(a.yaw - p.yaw) > 0.999)
  for (let j = 1; j < 8; j++) {
    const b = gondola(t, j)
    closest = Math.min(closest, Math.hypot(p.x - b.x, p.y - b.y, p.z - b.z))
  }
  for (const u of [-1.15, 0, 1.15])
    for (const v of [-0.87, 0, 0.87])
      ground = Math.min(
        ground,
        p.y -
          0.94 -
          ridgeY(
            p.x + u * Math.cos(p.yaw) + v * Math.sin(p.yaw),
            p.z - u * Math.sin(p.yaw) + v * Math.cos(p.yaw),
          ),
      )
  for (const s of solids) {
    if (hits.has(s) || Math.abs(p.x - s.x) > 9 || Math.abs(p.z - s.z) > 9) continue
    if (body.intersectsOBB(s.box)) {
      hits.add(s)
      if (examples.length < 7)
        examples.push([+t.toFixed(2), s.kind, ...[s.x, s.y, s.z].map((x) => +x.toFixed(2)), s.size])
    }
  }
}
console.log({ samples: 3801, solids: solids.length, hits: hits.size, examples, closest, ground })
assert.ok(ground > 0.25 && closest > 3 && hits.size === 0)
