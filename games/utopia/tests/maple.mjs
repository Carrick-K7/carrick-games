import assert from 'node:assert/strict'
import * as T from 'three'
import { makeLot } from '../src/city.ts'
import { roomFront } from '../src/interiors.ts'
import { Kit } from '../src/kit.ts'
import { mapleTexture } from '../src/maple.ts'

const texture = mapleTexture()
assert.equal(texture.format, T.RedFormat)
assert.equal(texture.type, T.UnsignedByteType)
assert.equal(texture.image.width, 128)
assert.equal(texture.image.height, 128)
assert.equal(texture.image.data.byteLength, 128 * 128)
assert(new Set(texture.image.data).size > 1)
assert.equal(texture.wrapS, T.RepeatWrapping)
assert.equal(texture.wrapT, T.RepeatWrapping)
assert.equal(texture.minFilter, T.LinearMipmapLinearFilter)
assert(texture.generateMipmaps)
texture.dispose()

const counter = new T.Vector3(-0.916, 0.794, -0.88)
const trim = new T.Vector3(-0.916, 0.743, -0.88)
const size = new T.Vector3(3.943, 0.052, 0.637)
const tint = new T.Vector3(1, 224 / 255, 180 / 255)
for (const section of [undefined, { rear: true, left: true, right: false }]) {
  for (const id of [19, 20]) {
    const kit = new Kit(new T.ShaderMaterial(), false, !section)
    const shop = { ...makeLot('shop', 0, 0, id), design: 0 }
    roomFront(kit, shop, 6.4, 2.59, 0xac5341, section)
    kit.flush()
    let topMesh, trimMesh, styled = 0
    for (const { mesh, kind, near } of kit.buckets.values()) {
      const attributes = mesh.geometry.attributes
      const matrix = new T.Matrix4()
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix)
        const position = new T.Vector3().setFromMatrixPosition(matrix)
        if (attributes.fx.getX(i) === 53) styled++
        if (position.distanceTo(trim) < 1e-6) trimMesh = mesh
        if (position.distanceTo(counter) > 1e-6) continue
        assert(!topMesh, 'Duplicate countertop')
        topMesh = mesh
        assert(near)
        assert.equal(kind, 'round')
        assert(new T.Vector3().setFromMatrixScale(matrix).distanceTo(size) < 1e-6)
        assert(new T.Vector3().fromBufferAttribute(attributes.tint, i).distanceTo(tint) < 1e-6)
        assert.equal(attributes.fx.getX(i), id === 19 ? 53 : 0)
        assert.equal(attributes.fx.getY(i), id === 19 ? Math.fround(0.42) : 0)
      }
    }
    assert(topMesh && topMesh === trimMesh, 'The countertop and trim must share one draw')
    assert.equal(styled, id === 19 ? 1 : 0)
  }
}

// The polished lobe follows a relocated shop. A bare table with the same
// wood code carries a zero basis and must not pick up the reflection.
for (const angle of [0, Math.PI / 2, Math.PI, 3 * Math.PI / 2, -.45]) {
  const k = new Kit(null).at(40, 0, -99, angle)
  const lot = { ...makeLot('shop', 40, -99, 19), design: 0 }
  roomFront(k, lot, 6.4, 2.59, 0xac5341)
  let count = 0
  for (const b of k.buckets.values()) for (let i = 0; i < b.fx.length; i += 4) {
    if (b.fx[i] !== 53) continue
    const dx = b.fx[i + 2], dz = b.fx[i + 3]
    assert(Math.abs(dx - Math.cos(angle)) < 1e-6 && Math.abs(dz + Math.sin(angle)) < 1e-6)
    assert(Math.abs(b.mat[i * 4] / size.x - dx) < 1e-6 && Math.abs(b.mat[i * 4 + 2] / size.x - dz) < 1e-6)
    count++
  }
  assert.equal(count, 1)
}
console.log('PASS maple texture, countertop dimensions, shared draw, shop scope and five light orientations')
