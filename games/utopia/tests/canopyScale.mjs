import assert from 'node:assert/strict'
import * as T from 'three'
import { palm, tree, wood } from '../src/botany.ts'
import { Kit, shapes, mapCanopies, horizonCanopies } from '../src/kit.ts'

const sun = new T.Vector3(.3, .8, .2).normalize()
// At map scale the most visible differences are a jump in apparent area,
// sideways movement or a sudden change of light across the entire crown.
function project(g, view) {
  const { position, normal } = g.attributes, index = g.index.array
  const face = new T.Triangle(), centre = new T.Vector3(), v = new T.Vector3()
  const n = new T.Vector3(), f = new T.Vector3()
  let area = 0, light = 0
  for (let i = 0; i < index.length; i += 3) {
    face.setFromAttributeAndIndices(position, index[i], index[i + 1], index[i + 2])
    face.getMidpoint(v)
    face.getNormal(f)
    assert(f.dot(v) > 0, 'flipped face')
    const weight = Math.max(0, f.dot(view)) * face.getArea()
    centre.addScaledVector(v, weight)
    area += weight
    n.set(0, 0, 0)
    for (let j = 0; j < 3; j++) n.add(v.fromBufferAttribute(normal, index[i + j]).normalize())
    light += weight * Math.max(0, n.normalize().dot(sun))
  }
  return { area, centre: centre.divideScalar(area).projectOnPlane(view), light: light / area }
}

const directions = [new T.Vector3(0, 1, 0)]
for (let i = 0; i < 8; i++) for (const y of [0, .5, 1, 3]) {
  const a = i * Math.PI / 4
  directions.push(new T.Vector3(Math.sin(a), y, Math.cos(a)).normalize())
}

const kit = new Kit(null, false, true)
for (const [kind, seed] of [['cloud', .25], ['column', .1], ['cherry', .5], ['maple', .5]]) {
  tree(kit, 6, 5, 3, () => seed, 0, kind === 'cherry', kind === 'maple' ? 0xd57056 : undefined)
}
palm(kit, 5, 6, 3, () => .2)
kit.flush()
const all = [...kit.buckets.values()]
const crowns = all.filter(b => horizonCanopies.has(b.kind) && b.fx[0]===4 && b.fx[3]===1)
assert.equal(crowns.length, 4)
for (const b of crowns) {
  const skyline = shapes[horizonCanopies.get(b.kind)], overview = shapes[mapCanopies.get(b.kind)]
  for (const [g, vertices] of [[skyline, 57], [overview, 20]]) {
    assert.equal(g.attributes.position.count, vertices)
    assert.equal(new Set(g.index.array).size, vertices, 'duplicated seam or pole')
    assert.equal(g.index.count / 3, 2 * vertices - 4)
    const edges = new Set()
    for (let i = 0; i < g.index.count; i++) {
      const a = g.index.getX(i), c = g.index.getX(i % 3 === 2 ? i - 2 : i + 1)
      assert(!edges.has(a * vertices + c))
      if (!edges.delete(c * vertices + a)) edges.add(a * vertices + c)
    }
    assert.equal(edges.size, 0, 'open crown seam')
  }
  for (const view of directions) {
    const a = project(skyline, view), b = project(overview, view)
    assert(Math.abs(b.area / a.area - 1) < (view.y === 1 ? .04 : .15))
    assert(a.centre.distanceTo(b.centre) < .055)
    assert(Math.abs(b.light - a.light) < .065)
  }
}
assert(all.some(b => b.kind === wood && b.overview.index.count === 30))
assert(all.some(b => b.mesh.count === 9 && b.overview.index.count === 72))
// Boundaries are measured from the tile sphere, not the origin. Traverse
// the boundary in both directions and include the mirrored camera pass.
for (const b of all.filter(b => b.overview)) {
  const { center, radius } = b.mesh.boundingSphere
  for (const [d, quality] of [[479, 150], [481, 150], [1148, 0], [1148, 150], [479, 87], [0, 150]]) {
    kit.detail(center.clone().addScaledVector(directions[0], d + radius), quality)
    const g = b.mesh.geometry
    assert(g === (d > 480 ? b.overview : d ? b.skyline ?? b.reduced : b.full))
    assert(g.attributes.fx === b.full.attributes.fx && g.attributes.tint === b.full.attributes.tint)
    assert(b.mesh.visible && b.mesh.count === b.mat.length / 16)
  }
}
console.log('PASS sealed skyline and overview crowns, projected area, centre, diffuse light and shared wind', directions.length)
