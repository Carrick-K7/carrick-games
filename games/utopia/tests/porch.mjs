import assert from 'node:assert/strict'
import * as T from 'three'
import { Kit, labels, shapes } from '../src/kit.ts'
import { sample } from '../src/city.ts'
import { unit, unitCount } from '../src/units.ts'
import { rowFront } from '../src/houseFront.ts'
import { doorLever } from '../src/doorLever.ts'
import { room } from '../src/interiors.ts'
import { design } from '../src/designs.ts'

function* parts(k) {
  for (const b of k.buckets.values()) {
    const g = shapes[b.kind]
    if (!g.boundingBox) g.computeBoundingBox()
    for (let i = 0; i < b.mat.length; i += 16) {
      const transform = new T.Matrix4().fromArray(b.mat, i)
      const box = g.boundingBox.clone().applyMatrix4(transform)
      const pos = new T.Vector3().setFromMatrixPosition(transform)
      yield { box, pos, b, fx: b.fx.slice(i / 4, i / 4 + 4) }
    }
  }
}

// Both handednesses share one casting. The handle points in towards
// the middle of the leaf, with room for a hand between it and the wood.
const levers = new Set()
for (const s of [-1, 1]) {
  const k = new Kit(null)
  doorLever(k, 0, 0, 0, s)
  assert(!k.near)
  const hardware = new T.Box3()
  for (const { box, b } of parts(k)) {
    assert(b.near)
    hardware.union(box)
    if (box.max.z > 0.04) levers.add(b.kind)
    assert(box.min.z >= -1e-6)
  }
  assert(hardware.max.z > 0.056 && hardware.max.z < 0.07)
  assert(hardware.min.y < -0.12 && hardware.max.y < 0.05)
  assert((s > 0 ? -hardware.min.x : hardware.max.x) > 0.13)
}
assert.equal(levers.size, 1)

const material = new T.ShaderMaterial()
let count = 0
const forms = new Set()
for (const l of sample().filter(l => l.kind === 'flats' && room(l))) {
  const form = design(l)
  const floors = l.h > 5.6 ? 3 : 2
  const h = l.h - (form % 2 ? 0.34 : 1.12)
  for (let j = 0; j < unitCount(l); j++) {
    const u = unit(l, j)
    const k = new Kit(material, false, true)
    rowFront(k, l, j, u.x, u.w, u.front, h, floors, 0x316774, 0x565e71)
    assert(!k.near)
    const a = [...parts(k)]
    const door = a.find(p => p.fx[0] === 56 && !p.b.near)
    const plate = a.find(p => p.fx[0] === 5)
    const window = a.find(p => p.fx[0] === 55)
    assert(door && plate && window)
    assert.equal(labels[plate.fx[1]], String.fromCharCode(65 + j))
    assert.equal(plate.pos.x, u.entry)
    assert.equal(door.pos.x, u.entry)
    assert(plate.pos.z > door.box.max.z && plate.box.max.y < door.box.max.y)
    assert(window.box.min.z < u.front + 0.01 && window.box.max.z > u.front)
    assert((window.pos.x - door.pos.x) * u.mirror > 0)
    assert(!door.box.intersectsBox(window.box))
    const inset = window.box.clone().expandByScalar(0.055)
    // Only the window's own trim may occupy its reveal, never a projecting
    // light fixture, mailbox, door handle or hinge.
    for (const part of a) {
      if (part.box.max.z <= u.front + 0.12 || part.box.max.y < window.box.min.y ||
        part.box.min.y > window.box.max.y) continue
      assert(!inset.intersectsBox(part.box), 'fixture overlaps window at ' + l.id + '/' + j)
    }
    forms.add(form)
    count++
    if (l.id !== 2057) continue
    k.flush()
    const eye = new T.Vector3(u.entry, 1.24, u.front + 2)
    const layer = visible => {
      for (const b of k.buckets.values()) assert.equal(b.mesh.visible, visible || !b.near)
    }
    k.detail(eye, 43)
    layer(true)
    k.detail(eye, 0)
    layer(false)
    k.detail(eye, 150)
    layer(true)
    k.detail(new T.Vector3(0, 180, 0), 150)
    layer(false)
  }
}
assert.equal(forms.size, 4)
assert(count > 200)
console.log('PASS mirrored door hardware, window clearance, plaques and distance tiers', count)
