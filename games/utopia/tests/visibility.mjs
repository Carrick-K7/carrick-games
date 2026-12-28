// Renderers share these instanced meshes across shadow, reflection and city passes.
// Check cached visibility against the same Three.js frustum used by WebGLRenderer.
import { referenceBounds } from './boundsReference.mjs'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Kit } from '../src/kit.ts'

const material = new T.ShaderMaterial()
const set = new Kit(material, false, true)
function build(shift) {
  set.reset()
  for (let z = -7; z <= 7; z++) {
    for (let x = -7; x <= 7; x++) {
      set.at(shift + x * 53, 0, z * 66, x * 0.13).grade(z * 0.03)
      const sx = (x + 8) / 4,
        sy = z + 8
      set.box(1.2, 3.4, -5.6, sx, sy, 1.4, 0x7352e8)
      // The common unrotated local part must include the actor's full incline.
      const expected = set.base
        .clone()
        .multiply(new T.Matrix4().makeScale(sx, sy, 1.4).setPosition(1.2, 3.4, -5.6))
      const b = set.buckets.get(
        'b:' + Math.floor(expected.elements[12] / 96) + ',' + Math.floor(expected.elements[14] / 96),
      )
      const actual = b.mat.slice(-16)
      actual.forEach((v, i) => assert(Math.abs(v - expected.elements[i]) < 1e-9))
      set.cyl(0.1, 0, 0.1, 1, 8, 0xffffff)
    }
  }
  set.flush()
  set.root.updateMatrixWorld(true)
}

const city = new T.PerspectiveCamera(39, 16 / 9, 0.16, 2100)
const mirror = city.clone()
const sun = new T.OrthographicCamera(-180, 180, 200, -200, 1, 1540)
const cameras = [city, mirror, sun]
function position(camera, x, y, z) {
  camera.position.set(x, y, z)
  camera.lookAt(0, 0, -34)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld(true)
}
position(city, 0, 14, 104)
position(mirror, 10, -30, 200)
position(sun, -526, 228, 96)
function compare() {
  cameras.forEach((camera, i) => {
    camera.layers.enable(i + 1)
    set.clip(camera, i + 1)
  })
  cameras.forEach((camera, i) => {
    const pv = new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    const frustum = new T.Frustum().setFromProjectionMatrix(pv)
    let shown = 0,
      hidden = 0
    for (const part of set.buckets.values()) {
      const {mesh, mat} = part
      if (!mat.length) {
        assert(!mesh.visible)
        continue
      }
      assert.equal(mesh.frustumCulled, false)
      assert(!mesh.layers.isEnabled(0))
      const visible = frustum.intersectsObject(mesh) && frustum.intersectsBox(referenceBounds(part))
      assert.equal(camera.layers.test(mesh.layers), visible, 'visibility for layer ' + (i + 1))
      if (visible) shown++
      else hidden++
    }
    assert(shown > 0 && hidden > 0)
  })
}
build(0)
compare()
compare()
position(city, 173, 82, -57)
compare()
city.aspect = 9 / 16
city.updateProjectionMatrix()
compare()
position(mirror, -85, -6, 20)
position(sun, 44, 427, 72)
compare()
build(109)
compare()
build(0)
compare()
const live = new Kit(material, true)
live.box(0, 0, 10, 1, 1, 1, 0)
live.flush()
live.clip(city, 1)
assert.equal(live.root.children[0].layers.mask, 1)
console.log('PASS actor transforms and camera-specific visibility after moves, resize and rebuilding')
