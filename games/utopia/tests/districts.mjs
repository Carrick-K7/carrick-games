import assert from 'node:assert/strict'
import * as T from 'three'
import { sample, makeLot, size, built, plans, check } from '../src/city.ts'
import { design, designCount, titleOf } from '../src/designs.ts'
import { inventory, Query } from '../src/catalog.ts'
import { cells } from '../src/thumbs.ts'
import { isSite } from '../src/quarters.ts'
import { CameraRig } from '../src/camera.ts'
import { fresh, parse } from '../src/save.ts'
import { Kit, shapes } from '../src/kit.ts'
import { coastTexture, sea, waterGrid, vessels, reflectCamera } from '../src/water.ts'
import { building } from '../src/architecture.ts'
const lots = sample(),
  items = inventory(lots)
assert.equal(items.length, lots.length + 43)
assert.equal(new Set(items.map((i) => i.key)).size, items.length)
assert.ok(items.every((i) => cells.includes(i.image)))
assert.equal(new Set(cells).size, 66)
const q = new Query()
q.text = '中环 写字楼'
assert.ok(q.apply(items).length > 4)
assert.ok(q.apply(items).every((i) => i.area === '晴屿中环' && i.lot.kind === 'tower'))
q.area = '晴屿中环'
q.text = ''
assert.deepEqual(q.apply(items.slice().reverse()), q.apply(items))
assert.ok(q.apply(items).length > 0 && q.apply(items).every((i) => i.area === q.area))
q.area = ''
q.text = '#013'
assert.equal(q.apply(items)[0].title, '棱光大厦')
q.text = '轻轨'
assert.equal(q.apply(items).length, 8)
q.text = ''
q.stage = 2
assert.equal(q.apply(items).length, 2)
q.stage = 3
assert.equal(q.apply(items).length, 43)
q.text = '农舍'
assert.equal(q.apply(items).length, 8)
q.text = '缆车'
assert.equal(q.apply(items).length, 2)
q.text = '地铁'
assert.equal(q.apply(items).length, 0)
q.text = ''
q.stage = 0
q.order = 2
assert.equal(q.apply(items)[0].count, Math.max(...items.map((i) => i.count)))
q.group = 2
assert.equal(q.apply(items).length, lots.filter((i) => i.kind === 'tower' || i.kind === 'lab').length)
q.group = 0
q.order = 0
assert.equal(q.apply(items)[0].title, '云帆中心')
assert.equal(q.apply([]).length, 0)
console.log(
  'PASS catalog IDs, atlas lookup, district + category, stage, name, height, occupancy, fixed landmarks',
)
const kit = new Kit(new T.ShaderMaterial())
const box = new T.Box3()
let checked = 0
const styles = new Set()
for (const kind of ['tower', 'flats', 'hotel']) {
  const existing = lots.filter((l) => l.kind === kind && built(l))
  assert.equal(new Set(existing.map(design)).size, designCount(kind))
  for (const [l, idx] of existing.map((l) => [l, design(l)]))
    assert.equal(design({ ...l, x: 44, z: 17, turn: 2 }), idx)
  for (const h of [...new Set([...existing.map((i) => i.h), plans[kind][2], kind === 'tower' ? 14 : 10])])
    for (let d = 0; d < designCount(kind); d++)
      for (const turn of [0, 1, 2, 3]) {
        const l = { ...makeLot(kind, 0, 0, 49, turn, h), design: d }
        styles.add(titleOf(l))
        kit.reset()
        building(kit, l)
        box.makeEmpty()
        for (const b of kit.buckets.values()) {
          const geo = shapes[b.kind]
          if (!geo.boundingBox) geo.computeBoundingBox()
          for (let j = 0; j < b.mat.length; j += 16) {
            const m = new T.Matrix4().fromArray(b.mat, j)
            assert.ok(m.elements.every(Number.isFinite))
            const pos = geo.getAttribute('position')
            const v = new T.Vector3()
            for (let k = 0; k < pos.count; k++)
              box.expandByPoint(v.fromBufferAttribute(pos, k).applyMatrix4(m))
          }
        }
        const horizontal = Math.max(box.max.x, box.max.z, -box.min.x, -box.min.z)
        assert.ok(horizontal < size(l) * 0.5 + 0.04, JSON.stringify({ l, horizontal }))
        assert.ok(box.max.y >= l.h - 0.12)
        assert.ok(box.min.y > -0.13)
        checked++
      }
}
assert.equal(styles.size, 13)
const save = fresh()
for (const l of save.buildings) if (designCount(l.kind) > 1) l.design = (design(l) + 1) % designCount(l.kind)
assert.deepEqual(parse(JSON.stringify(save)).buildings, save.buildings)
save.buildings[7].design = 6
assert.throws(() => parse(JSON.stringify(save)))
assert.ok(lots.every((l) => !check(l, lots)))
console.log(
  'PASS',
  styles.size,
  'designs in',
  checked,
  'height and orientation cases, footprint, roofline and save validation',
)
const cam = new T.PerspectiveCamera(39, 16 / 9, 0.16, 1000),
  rig = new CameraRig(cam)
for (const l of lots) {
  rig.focus(l)
  rig.frameLot(l, lots)
  rig.update(0, { lots }, true)
  const v = new T.Vector3(l.x, l.h * (isSite(l.kind) ? 0.3 : 0.43), l.z).project(cam)
  assert.ok(Math.hypot(v.x, v.y) < 1e-5 && Math.abs(v.z) < 1)
}
const t0 = performance.now()
const tex = coastTexture(),
  ms = performance.now() - t0
const sampleAt = (x, z) =>
  tex.image.data[4*(Math.floor((z+677)*tex.image.height/1120)*tex.image.width+
    Math.floor((x+490)*tex.image.width/1120))] / 10
assert.ok(sampleAt(33, -17) > sampleAt(15, -17) + 10)
assert.ok(sampleAt(80, 219) < sampleAt(80, 249))
assert.ok(waterGrid().getAttribute('position').count > 20000)
const mirror = cam.clone()
for (let i = 0; i < 120; i++) {
  cam.position.set(Math.sin(i) * 180, 0.86 + i * 1.8, Math.cos(i) * 140)
  cam.up.set(0, 1, 0)
  cam.lookAt(-11, sea, -5)
  cam.updateMatrixWorld()
  const pv = reflectCamera(cam, mirror)
  const p = new T.Vector3(-6, sea, 2)
  const reflected = p.clone().applyMatrix4(pv)
  const real = p.project(cam)
  assert.ok(Math.abs(real.x + reflected.x) < 1e-5 && Math.abs(real.y - reflected.y) < 1e-5)
  const boats = vessels(i),
    ahead = vessels(i + 0.001)
  for (const [idx, v] of boats.entries()) {
    const b = ahead[idx]
    assert.ok(Math.hypot(v.z - 1000 * (b.x - v.x), v.w - 1000 * (b.y - v.y)) < 0.001)
  }
}
console.log(
  'PASS all lot focus points, shoreline distance, 120 mirror reprojections + wake velocities, coast texture',
  ms.toFixed(1),
  'ms',
)
