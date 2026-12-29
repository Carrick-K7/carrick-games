import assert from 'node:assert/strict'
import { Matrix4, Raycaster, ShaderMaterial, Vector3 } from 'three'
import { makeLot, size } from '../src/city.ts'
import { titleOf } from '../src/designs.ts'
import { Kit, groundCover, woodyDetail, labels, shapes } from '../src/kit.ts'
import { officeFront } from '../src/office.ts'
import { furnish } from '../src/sectionRooms.ts'

const material = new ShaderMaterial()
const m = new Matrix4(), v = new Vector3()
function checkKit(k, inverse, check) {
  let triangles = 0
  const names = []
  for (const b of k.buckets.values()) {
    const g = shapes[b.kind], p = g.attributes.position
    triangles += (g.index?.count ?? p.count) * b.mesh.count / 3
    for (let i = 0; i < b.mat.length; i += 16) {
      if (b.fx[i / 4] === 5) names.push(labels[b.fx[i / 4 + 1]])
      m.fromArray(b.mat, i).premultiply(inverse)
      for (let j = 0; j < p.count; j++) check(v.fromBufferAttribute(p, j).applyMatrix4(m))
    }
  }
  return { names, triangles }
}
assert.equal(labels[0], '晴屿百货')
assert.equal(labels[105], '港湾观光线')
const fronts = new Set()
for (let design = 0; design < 6; design++) {
  const l = { ...makeLot('tower', 0, 0, 99, 0, 32), design }
  fronts.add(titleOf(l))
  for (const angle of [0, -.45, Math.PI, Math.PI / 2, -Math.PI / 2]) {
    const k = new Kit(material, false, true).at(31, 0, -128, angle), base = k.base.clone()
    let draws = 0
    officeFront(k, l, () => (++draws % 2 ? .13 : .77))
    assert.equal(draws, 4)
    assert(k.base.equals(base) && !k.near)
    k.flush()
    const { names, triangles } = checkKit(k, base.clone().invert(), ({ x, y, z }) => {
      assert(Math.max(Math.abs(x), Math.abs(z)) <= size(l)/2)
      assert(y >= .18 && y <= 2.66)
      if (Math.abs(x) < .92 && y > .21 && y < 1.82) assert(z < 2.68, 'clear threshold')
    })
    assert.deepEqual(names, [titleOf(l)])
    // The pot has one closed wildflower rosette within walking distance.
    // Check its budget separately, then keep the original street budget
    // with the same plant, canopy and facade still visible across the road.
    const planting = [...k.buckets.values()].filter(b => groundCover.has(b.kind))
    assert.equal(planting.length, 1)
    const [patch] = planting
    const boughs = [...k.buckets.values()].filter(b => woodyDetail.has(b.kind))
    assert.equal(boughs.length, 2)
    const woody = boughs.reduce((sum, b) => sum + b.full.index.count / 3 * b.mesh.count, 0)
    assert(woody <= 10218 && triangles - woody < 4200 && triangles < 14400)
    for (const z of [6.2, 24]) {
      k.detail(new Vector3(0, 1.26, z).applyMatrix4(base), 80)
      assert(patch.mesh.visible)
      assert.equal(patch.mesh.geometry, z === 6.2 ? patch.full : patch.reduced)
      let drawn = 0
      for (const { mesh } of k.buckets.values()) {
        if (!mesh.visible) continue
        const g = mesh.geometry
        drawn += (g.index?.count ?? g.attributes.position.count) * mesh.count / 3
      }
      if (z === 6.2) assert.equal(drawn, triangles)
      else assert(drawn < 5000)
    }
    for (const z of [6.2, 121]) {
      const eye = new Vector3(0, 1.26, z).applyMatrix4(base)
      k.detail(eye, 80)
      const aim = new Vector3(0, 2.27, 4.128).applyMatrix4(base)
      const ray = new Raycaster(eye, aim.sub(eye).normalize())
      const front = ray.intersectObjects(k.root.children.filter(o => o.visible), false)[0]
      assert(front && [...k.buckets.values()].some(b => b.kind === 'plane' && b.mesh === front.object))
    }
  }
  for (const lot of [l, makeLot('mall', 0, 0, 7, 0, 9)]) {
    const office = lot === l
    for (let floor = 0; floor < (office ? 3 : 1); floor++) {
      for (const quarter of [0, 1, 2, 3]) {
        const k = new Kit(material)
        const { width, depth, height } = furnish(k, null, lot, 0, floor, quarter, false)
        const { names, triangles } = checkKit(k, new Matrix4(), ({ x, y, z }) => {
          assert(Math.abs(x) <= width/2 + .21 && Math.abs(z) <= depth/2 + .21)
          assert(y <= height + .28 && y >= -.3)
        })
        assert(triangles < 90000)
        assert.deepEqual(names, office && floor === 0 && (quarter === 0 || quarter === 3) ? [titleOf(l)] : [])
      }
    }
  }
}
assert.equal(fronts.size, 6)
console.log('PASS six named offices, 30 street approaches, meeting rooms, desks and department store cutaways')
