import assert from 'node:assert/strict'
import * as T from 'three'
import { tree } from '../src/botany.ts'
import { Kit, shapes, fineFoliage, distantCanopies } from '../src/kit.ts'

// A whole spray is one shared geometry. Trace the faces back to the real
// canopy so a detached flower or a one-sided blade fails even from beneath.
function connected(mesh, crown, flowering) {
  const { position, normal, uv } = mesh.attributes, index = mesh.index.array
  const points = Array.from({ length: position.count }, (_, i) => {
    const p = new T.Vector3().fromBufferAttribute(position, i)
    const n = new T.Vector3().fromBufferAttribute(normal, i)
    assert(p.length() < .75 && Math.abs(n.length() - 1) < 1e-5)
    assert(uv.getX(i) >= 0 && uv.getX(i) <= 1 && uv.getY(i) >= 0 && uv.getY(i) <= 1)
    return p
  })
  const neighbors = points.map(() => new Set())
  const face = new T.Triangle()
  for (let i = 0; i < index.length; i += 6) {
    const a = index[i], b = index[i + 1], c = index[i + 2]
    assert(index[i + 3] === a && index[i + 4] === c && index[i + 5] === b, 'missing reverse face')
    assert(face.set(points[a], points[b], points[c]).getArea() > 1e-9, 'collapsed face')
    neighbors[a].add(b).add(c)
    neighbors[b].add(a).add(c)
    neighbors[c].add(a).add(b)
  }
  let flowers = 0
  for (let i = 0; i < points.length; i++) if (uv.getY(i) === 1) {
    const lobes = [...neighbors[i]].filter(j => uv.getX(j) > .98)
    assert.equal(lobes.length, 10, 'five notched petals around the same centre')
    flowers++
  }
  assert(flowering ? flowers > 200 : flowers === 0)

  const width = shapes.soft.attributes.position.count
  const seen = new Set(), v = new T.Vector3()
  for (let i = 0; i < crown.count; i += width) {
    const center = new T.Vector3()
    for (let j = 0; j < width; j++) center.add(v.fromBufferAttribute(crown, i + j))
    center.divideScalar(width)
    const root = points.findIndex(p => p.distanceToSquared(center) < 1e-10)
    assert(root >= 0 && !seen.has(root), 'missing or crossed branch')
    const pending = [root]
    while (pending.length) {
      const j = pending.pop()
      if (seen.has(j)) continue
      seen.add(j)
      assert(points[j].distanceTo(center) < .35, 'oversized shoot')
      for (const next of neighbors[j]) pending.push(next)
    }
  }
  assert.equal(seen.size, points.length, 'detached blade or blossom')
}

// Keep the block view inside the original triangle and vertex budgets. A distant
// tree must still use the same crown shell without rendering individual leaves.
const counts = {}
for (const [name, seed, triangles, vertices] of [
  ['leaves', .25, 2576, 1610],
  ['needles', .1, 3072, 1920],
  ['petals', .5, 55680, 36192],
  ['maple', .5, 20680, 12408],
]) {
  const k = new Kit(new T.ShaderMaterial(), false, true)
  const plant = x => tree(k, x, 3, 3, () => seed, 0, name === 'petals', name === 'maple' ? 0xd57056 : undefined)
  plant(6)
  plant(3)
  k.flush()
  const leaves = [...k.buckets.values()].filter(b => b.fx[0] === 4 && b.fx[1] === 2)
  const crown = [...k.buckets.values()].find(b => b.fx[0] === 4 && b.fx[1] === 0 && b.fx[3] === 1)
  assert.equal(leaves.length, 1)
  const spray = leaves[0]
  assert(spray.near && fineFoliage.has(spray.kind) && spray.mat.length === 32)
  assert.deepEqual(spray.mat, crown.mat)
  const mesh = shapes[spray.kind]
  const simpler = shapes[distantCanopies.get(spray.kind)]
  counts[name] = [mesh, simpler].map(g => g.index.count/3)
  assert(counts[name][1] <= triangles && simpler.attributes.position.count <= vertices)
  assert(counts[name][0] > counts[name][1] && counts[name][0] <= 3.2*triangles)
  connected(simpler, shapes[crown.kind].attributes.position, name === 'petals')
  connected(mesh, shapes[crown.kind].attributes.position, name === 'petals')
  k.detail(new T.Vector3(0, 1, 3), 80)
  assert(spray.mesh.visible && crown.mesh.geometry === crown.full)
  assert.equal(spray.mesh.geometry, spray.full)
  k.detail(new T.Vector3(0, 1, 29), 80)
  assert(spray.mesh.visible && spray.mesh.geometry === spray.reduced)
  k.detail(new T.Vector3(0, 1, 235), 80)
  assert(!spray.mesh.visible && crown.mesh.geometry === crown.skyline)
}
console.log('PASS attached two-sided sprays, paired petal lobes, instancing, skyline and triangle budgets', counts)
