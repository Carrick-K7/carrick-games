import assert from 'node:assert/strict'
import { Box3, BoxGeometry, Frustum, Matrix4, PerspectiveCamera, ShaderMaterial, Vector3, Vector4 } from 'three'
import { bedGap, seaLevel } from '../src/bathymetry.ts'
import { Kit, custom, bedLayer, distantCanopies } from '../src/kit.ts'
import { landscape } from '../src/landscape.ts'
import { sample } from '../src/city.ts'
import { building } from '../src/architecture.ts'
import { bedView, bedCamera } from '../src/refraction.ts'

const material = new ShaderMaterial()
const level = seaLevel + bedGap
const camera = new PerspectiveCamera(55, 16 / 9, .035, 2100)
const bed = bedCamera(), field = new Vector4(), params = new Vector4()
const frustum = new Frustum(), projection = new Matrix4()
function project(x, y, z, angle, size) {
  camera.position.set(x, y, z)
  camera.lookAt(x + Math.sin(angle), -.7, z + Math.cos(angle))
  bedView(camera, bed, field, params, size)
  frustum.setFromProjectionMatrix(projection.multiplyMatrices(bed.projectionMatrix, bed.matrixWorldInverse))
}

// Identical tiles from a dry crown to a half-submerged reed, and back.
// An escalator or surf vertex in the same tile requires the old fallback.
const fixture = new Kit(material, false, true)
project(0, 1, 7, Math.PI, 2048)
for (const [y, other, wet] of [[2, 0, false], [level, 0, true], [2, 22, true], [2, 27, true], [2, 0, false]]) {
  fixture.reset()
  fixture.box(2, y, 2, 12, .5, 2, 0xffffff, [4, 2, 0, 1])
  fixture.box(4, 2, 3, 1, 1, 1, 0xffffff, other)
  fixture.flush()
  assert.equal(fixture.buckets.size, 1)
  const [b] = fixture.buckets.values()
  assert.equal(frustum.intersectsSphere(b.mesh.boundingSphere), true)
  assert.equal(fixture.bedBuckets.includes(b), wet)
  fixture.clip(bed, bedLayer)
  assert.equal(b.mesh.layers.isEnabled(bedLayer), wet)
  assert.equal(!!b.windBounds, other === 0)
}

// A distant variant contracts along local X. Rotation turns this into
// motion along world Y. Neither the nominal mesh nor the resting
// variant would reach the water. The endpoint of the sweep does.
const spray = new BoxGeometry()
for (let i = 0; i < spray.attributes.position.count; i++) {
  spray.attributes.uv.setX(i, spray.attributes.normal.getX(i) > .9 ? 2 : 0)
}
const full = custom(new BoxGeometry()), reduced = custom(spray)
distantCanopies.set(full, reduced)
fixture.reset()
fixture.add(full, 1, .1, 2, 1, 10, 1, 0xffffff, [4, 0, 0, 1], 0, 0, Math.PI / 2)
fixture.flush()
assert.equal(fixture.bedBuckets.length, 1)
assert(fixture.bedBuckets[0].windBounds.min.y < -1.39)
fixture.clip(bed, bedLayer)
assert(fixture.bedBuckets[0].mesh.layers.isEnabled(bedLayer))

// Independent vertex endpoints, transformed by the actual uploaded Float32
// matrices. Wind displacement after the instance transform is XZ-only.
// A linear sweep reaches minimum world Y at one of the two endpoints.
function assertDry(b) {
  const m = new Matrix4(), box = new Box3(), point = new Vector3(), normal = new Vector3()
  const retracts = b.fx.some((x, i) => i % 4 === 0 && x === 4 && b.fx[i+1] === 0 && b.fx[i+3] === 1)
  for (const g of [b.full, b.reduced, b.skyline, b.overview]) {
    if (!g) continue
    const { position, uv, normal: normals } = g.attributes
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i)
      box.expandByPoint(point)
      if (retracts && uv.getX(i) > 0)
        box.expandByPoint(point.addScaledVector(normal.fromBufferAttribute(normals, i), -uv.getX(i)))
    }
  }
  for (let j = 0; j < b.mat.length / 16; j++) {
    b.mesh.getMatrixAt(j, m)
    const floor = box.clone().applyMatrix4(m).min.y
    assert(floor > level + .001 && floor >= b.windBounds.min.y)
    assert(![22, 27].includes(b.fx[4*j]))
  }
}

const streets = new Kit(material, false, true), homes = new Kit(material, false, true)
landscape(streets, true)
for (const lot of sample()) building(homes, lot)
let excluded = 0, kept = 0, tiles = 0, triangles = 0, projections = 0
for (const k of [streets, homes]) {
  k.flush()
  const candidates = new Set(k.bedBuckets)
  const plants = []
  for (const b of k.buckets.values()) {
    if (!b.windBounds) continue
    const s = b.mesh.boundingSphere
    if (s.center.y - s.radius > level + .001) continue
    plants.push(b)
    if (candidates.has(b)) {
      assert(b.windBounds.min.y <= level + .001)
      kept++
    } else {
      assertDry(b)
      excluded++
    }
  }
  for (const [x, z] of [[-15, 55], [41, 33], [14, -32], [125, 225], [-105, 57], [157, -188]]) {
    for (let i = 0; i < 12; i++) {
      project(x, i % 3 === 1 ? 18 : .14, z, i * Math.PI / 6, i % 2 ? 2048 : 1024)
      k.detail(camera.position, i % 2 ? 150 : 87)
      k.clip(bed, bedLayer)
      projections++
      for (const b of plants) {
        const mesh = b.mesh
        const offered = frustum.intersectsSphere(mesh.boundingSphere)
        assert.equal(mesh.layers.isEnabled(bedLayer), candidates.has(b) && offered)
        if (!offered || candidates.has(b) || !mesh.visible) continue
        const g = mesh.geometry
        tiles++
        triangles += mesh.count * (g.index?.count ?? g.attributes.position.count) / 3
      }
    }
  }
}
assert(excluded > 100 && tiles > 100 && triangles > 1000000)
console.log('PASS dry foliage outside bed capture, mixed effects, tilted LOD and rebuilding',
  { excluded, kept, projections, tiles, triangles })
