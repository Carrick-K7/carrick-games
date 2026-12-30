import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { Kit, shapes, mapCanopies, horizonCanopies } from '../src/kit.ts'
import { landscape } from '../src/landscape.ts'
import { harvest } from '../src/village.ts'

const triangles = g => (g.index?.count ?? g.attributes.position.count) / 3
const k = new Kit(null, false, true)
landscape(k, true)
k.flush()

// Count every edge of each actual island and the mountain. After pairing
// interior edges, only unit segments of the original perimeter may remain.
let original = 0, reduced = 0, grids = 0
let solid=0,simplified=0,mountains=0
for (const { kind } of k.buckets.values()) {
  const close = shapes[kind], far = shapes[mapCanopies.get(kind)]
  if (!far || close.type !== 'PlaneGeometry') continue
  const full=shapes[horizonCanopies.get(kind)]
  assert(full?.type==='PlaneGeometry' && triangles(close)>triangles(full))
  assert(mapCanopies.get(horizonCanopies.get(kind))===mapCanopies.get(kind))
  const w0=close.parameters.widthSegments, h0=close.parameters.heightSegments
  const sx=w0/full.parameters.widthSegments,sz=h0/full.parameters.heightSegments
  assert(Number.isInteger(sx)&&Number.isInteger(sz))
  for(const key of ['position','normal']){
    const fine=close.attributes[key],sampled=full.attributes[key]
    for(let i=0;i<sampled.count;i++){
      const cols=full.parameters.widthSegments+1
      const hi=(i%cols)*sx+Math.floor(i/cols)*sz*(w0+1)
      for(let axis=0;axis<3;axis++)assert.equal(fine.getComponent(hi,axis),sampled.getComponent(i,axis))
    }
  }
  solid+=triangles(close)
  simplified+=triangles(far)
  grids++
  if(w0===636&&h0===176){
    mountains++
    // Steep snow shelves retain more triangles than the low islands.
    assert(triangles(far)<=triangles(full))
  }else{
    original += triangles(full)
    reduced += triangles(far)
  }
  const { widthSegments: w, heightSegments: h } = full.parameters
  const p = full.attributes.position, index = far.index.array
  // Compare identities without printing several million floats on a failure.
  assert(far.attributes.position === p, 'map must share the middle position buffer')
  assert(far.attributes.normal === full.attributes.normal, 'map must share the middle normal buffer')
  const paired = new Set(), used = new Set(index)
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i], b = index[i+1], c = index[i+2]
    assert((p.getZ(b) - p.getZ(a)) * (p.getX(c) - p.getX(a)) >
      (p.getX(b) - p.getX(a)) * (p.getZ(c) - p.getZ(a)))
    for (const [x, y] of [[a, b], [b, c], [c, a]]) {
      assert(!paired.has(x * p.count + y))
      if (!paired.delete(y * p.count + x)) paired.add(x * p.count + y)
    }
  }
  assert.equal(paired.size, 2 * (w + h))
  for (let z = 0; z <= h; z++) for (let x = 0; x <= w; x++) {
    const i = z * (w + 1) + x
    if (used.has(i)) continue
    assert(x && z && x !== w && z !== h)
    const step = (z % 2) * (w + 1) - x % 2
    assert(step && used.has(i - step) && used.has(i + step))
    assert(Math.abs(p.getY(i) - .5 * (p.getY(i - step) + p.getY(i + step))) <= .18)
  }
}
assert.equal(grids-mountains,6)
assert.equal(mountains,2)
assert(reduced < original * .45)
assert(simplified<solid*.45)

// Round street furniture still has cut corners at neighbourhood scale.
// Complete a climb, mirror, descent and rebuild with the real renderer order.
const center = new Vector3(87, 1148, -82)
const view = () => k.root.children.filter(m => m.visible && m.count)
const cost = () => view().reduce((n, m) => n + triangles(m.geometry) * m.count, 0)
const piece = [...k.buckets.values()].find(b => b.kind === 'round' && !b.near && !b.levels)
const s = piece.mesh.boundingSphere
const place = d => s.center.clone().add(new Vector3(0, s.radius + d, 0))
k.detail(place(100), 150)
assert.equal(piece.mesh.geometry, piece.reduced)
assert(triangles(piece.full) > triangles(piece.reduced))
assert(triangles(piece.reduced) > triangles(piece.skyline))
k.detail(center, 150)
const tiles = view().length, expected = cost()
k.batchOverview()
const batches = view().length
assert(batches < tiles * .3)
for (const dist of [0, 43, 87, 150]) {
  k.detail(center, dist)
  k.batchOverview()
  assert.equal(cost(), expected)
  assert.equal(view().length, batches)
}
k.detail(place(2), 150)
assert(piece.mesh.visible && piece.mesh.geometry === piece.full)
k.detail(center, 87)
k.batchOverview()
k.reset()
k.box(0, 0, 0, 2, 2, 2, 0xffffff)
k.flush()
k.detail(center, 87)
k.batchOverview()
assert.equal(cost(), 12)

// Crop phases, colors, world transforms and wind flags must remain the same.
const moving = new Kit(null, true)
function fields(eye) {
  moving.reset(eye)
  harvest(moving, 3.31, center)
  moving.flush()
  const rows = []
  let tris = 0
  for (const { mat, fx, col, kind } of moving.buckets.values()) {
    tris += triangles(shapes[kind]) * mat.length / 16
    for (let i = 0; i < mat.length / 16; i++)
      rows.push([...mat.slice(i * 16, i * 16 + 16), ...fx.slice(i * 4, i * 4 + 4), ...col.slice(i * 3, i * 3 + 3)].join(','))
  }
  return { rows: rows.sort(), tris }
}
const full = fields(), map = fields(center)
assert.deepEqual(map.rows, full.rows)
assert(map.tris < full.tris * .2)
assert.equal(fields().tris, full.tris)
console.log('PASS unbroken terrain, map batches, descent, rebuild and wind', { original, reduced, grids, solid, simplified, tiles, batches, field: [full.tris, map.tris] })
