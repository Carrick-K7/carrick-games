import assert from 'node:assert/strict'
import * as T from 'three'
import { Kit, shapes } from '../src/kit.ts'
import { drawFields } from '../src/fieldView.ts'
import { reflectCamera } from '../src/water.ts'
import { TreeShade, fieldVert } from '../src/treeShade.ts'
import { LocalShade } from '../src/localShade.ts'
import { rotateWheel } from '../src/observationWheel.ts'
import { cabinTrim } from '../src/cockpit.ts'
import { cushion, insert } from '../src/driverPadding.ts'
import { wheelViews } from './wheelViews.mjs'
import { wheelFollow } from './wheelFollow.mjs'

const kit = new Kit(null, true), scene = new T.Scene()
scene.add(kit.root)
const eye = new T.PerspectiveCamera(45, 16/9, .035, 1800)
const mirror = eye.clone(), light = new LocalShade()
const sun = new T.Vector3(.4, .76, -.23).normalize(), empty = new T.Vector4()
const pv = new T.Matrix4(), instance = new T.Matrix4(), mvp = new T.Matrix4()
const frustum = new T.Frustum()
const totals = { passes: 0, omitted: 0, vertices: 0, visible: 0, reflected: 0, shadows: 0 }
const parts = new Set()

// Independent of the runtime bounding volume. A single clip plane must
// exclude every actual vertex, hence every triangle, of the omitted part.
function outside(b, i) {
  instance.fromArray(b.mat, i * 16)
  for (let j = 0; j < 16; j++) instance.elements[j] = Math.fround(instance.elements[j])
  frustum.setFromProjectionMatrix(mvp.multiplyMatrices(pv, instance))
  const p = b.mesh.geometry.attributes.position
  for (const plane of frustum.planes) {
    const n = plane.normal
    let j = 0
    while (j < p.count && n.x*p.getX(j) + n.y*p.getY(j) + n.z*p.getZ(j) + plane.constant < 0) j++
    if (j === p.count) {
      totals.vertices += j
      return true
    }
  }
  return false
}

function check(b, index, source) {
  const m = b.mesh
  for (const [attribute, values, size] of [
    [m.instanceMatrix, b.mat, 16], [m.geometry.attributes.tint, b.col, 3], [m.geometry.attributes.fx, b.fx, 4],
  ]) {
    for (let j = 0; j < size; j++)
      assert.equal(attribute.array[index*size+j], Math.fround(values[source*size+j]))
  }
}
function restored() {
  for (const b of kit.viewBatches) {
    assert.equal(b.mesh.count, b.mat.length / 16)
    for (let i = 0; i < b.mesh.count; i++) check(b, i, i)
  }
}

const sortSpheres = new WeakMap()
function rememberDepthOrder() {
  for (const b of kit.viewBatches) {
    if (sortSpheres.has(b.mesh)) continue
    // Use the uncut buffer exactly as Three.js would on first submission.
    const full = new T.InstancedMesh(b.mesh.geometry, b.mesh.material, b.mesh.count)
    full.instanceMatrix.array.set(b.mesh.instanceMatrix.array.subarray(0, b.mesh.count*16))
    full.computeBoundingSphere()
    sortSpheres.set(b.mesh, full.boundingSphere.clone())
    full.dispose()
  }
}

// Match the ordered subsequence in the GPU buffers, not just its length.
// Identical matrices in separate buckets have different parts and tints.
function inspect(camera, interrupt = false) {
  rememberDepthOrder()
  const present = new Set()
  function render(s, c) {
    assert.equal(s, scene)
    assert.equal(c, camera)
    totals.passes++
    pv.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)
    for (const b of kit.viewBatches) {
      assert(b.part)
      const mesh = b.mesh, gpu = mesh.instanceMatrix.array
      assert(mesh.boundingSphere?.equals(sortSpheres.get(mesh)), 'stable sort center for ' + b.kind)
      let slot = 0
      parts.add(b.kind)
      for (let i = 0; i < b.mat.length/16; i++) {
        let match = slot < mesh.count
        for (let j = 0; match && j < 16; j++)
          match = gpu[slot*16+j] === Math.fround(b.mat[i*16+j])
        if (match) {
          check(b, slot++, i)
          present.add(b.kind + '/' + i)
          totals.visible++
        } else {
          assert(outside(b, i), [mesh.geometry.name, i, c.position.toArray()])
          totals.omitted++
        }
      }
      assert.equal(slot, mesh.count)
    }
    if (interrupt) throw Error('interrupted wheel pass')
  }
  const draw = () => drawFields({render}, scene, camera, [kit])
  if (interrupt) assert.throws(draw, /interrupted wheel pass/)
  else draw()
  restored()
  return present
}

const lights = {morning:[572,0], rain:[1215,3]}
const cases = [...wheelViews('oceanEye', lights), ...wheelViews('capsule', lights), ...wheelFollow(lights)]
const town = wheelViews('baskets', lights)
assert.equal(cases.length+town.length, 118)
for (const bay of [true, false]) {
  const x = bay ? 98 : -75, z = bay ? 157 : 29
  const pivot = new T.Vector3(x, bay ? 9 : 10.18, z)
  for (const shot of bay ? cases : town) {
    eye.position.fromArray(shot.eye)
    eye.lookAt(...shot.aim)
    eye.updateMatrixWorld()
    kit.reset(eye.position)
    kit.at(x, 0, z)
    rotateWheel(kit, shot.elapsed, bay, eye.position.distanceTo(pivot), eye.position)
    kit.flush()
    assert.equal(kit.swaying.length, 0)
    assert(kit.viewBatches.length >= 6)
    for (const aspect of [16/9, 9/16]) {
      eye.aspect = aspect
      eye.fov = shot.fov
      eye.updateProjectionMatrix()
      const direct = inspect(eye)
      reflectCamera(eye, mirror)
      for (const id of inspect(mirror)) if (!direct.has(id)) totals.reflected++
      light.resize(shot.weather ? 1 : 2, 8192)
      if (light.aim(eye, sun, empty, empty, empty, shot.weather ? 0 : 1, true, false)) {
        for (const id of inspect(light.camera)) if (!direct.has(id)) totals.shadows++
      }
      if (shot.id === 'morning-arrival') inspect(eye, true)
    }
  }
}
assert(totals.visible > 0 && totals.omitted > 0 && totals.shadows > 0 && totals.reflected > 0)

// Reuse the buffers across detail boundaries. Also cover both variants
// of the upholstery shared by passenger cabins and the driver's seat.
const top = new T.OrthographicCamera(-2, 2, 2, -2, .05, 500)
for (const distance of [73.9, 74.1, 177.9, 178.1, 215, 20]) {
  top.position.set(98.5, 20.1, 157 + distance)
  top.updateMatrixWorld()
  kit.reset(top.position)
  kit.at(98, 0, 157)
  rotateWheel(kit, distance, true, distance, top.position)
  kit.flush()
  inspect(top)
}
assert.equal(parts.size, 3*3 + 3*2 + 2)
assert(parts.has(cushion) && parts.has(insert))
for (const yaw of [0, .61, -1.7]) {
  kit.reset()
  kit.at(520.5, 3, -168, yaw).grade(.083)
  cabinTrim(kit, 0xb78342, yaw > 0)
  kit.flush()
  assert.equal(kit.viewBatches.length, 2)
  top.position.set(522.5, 3, -165)
  top.updateMatrixWorld()
  inspect(top)
}

// Boundaries at a distant location. Include contact and roundoff on the
// right plane, omit only the third copy. Force a reallocation, an empty
// update, a hidden kit and an interrupted draw.
const edge = new T.OrthographicCamera(-1,1,1,-1,.1,8)
edge.position.set(768, 1, -327)
edge.updateMatrixWorld()
const contact = 769 - shapes[cushion].boundingBox.min.x
for (const count of [3, 0, 99, 3]) {
  kit.reset()
  for (let i = 0; i < count; i++)
    kit.add(cushion, contact + [0,.0019,.0022][i%3], 1, -330, 1, 1, 1, 0xffae00 + i, [50, 0, i, i+1])
  kit.flush()
  assert.equal(kit.viewBatches.length, count ? 1 : 0)
  if (count) {
    kit.root.visible = false
    drawFields({render: restored}, scene, edge, [kit])
    kit.root.visible = true
    inspect(edge, true)
  }
  assert.equal(inspect(edge).size, count*2/3)
}

// A moving kit may contain crops and seats together. Compact both for
// the sun, but only the crop is allowed to take the wind depth shader.
const paint = new T.ShaderMaterial(), growth = new TreeShade()
const mixed = new Kit(paint, true)
for (const x of [800, 768]) {
  mixed.add('leaf', x, 1, -330, 1, 1, 1, 0x283810, [4, 6, .1, .5])
  mixed.add(insert, x, 1, -330, .06, .28, .62, 0x6abaea, [50, 0, 3])
}
mixed.flush()
assert.equal(mixed.swaying.length, 1)
assert.equal(mixed.viewBatches.length, 2)
const plant = mixed.swaying[0], seat = mixed.viewBatches.find(b => b.kind === insert)
growth.castFields([mixed])
try {
  drawFields({render() {
    assert.equal(plant.mesh.material.vertexShader, fieldVert)
    assert.equal(seat.mesh.material, paint)
    for (const b of [seat, plant]) {
      assert.equal(b.mesh.count, 1)
      check(b, 0, 1)
    }
  }}, scene, edge, [mixed])
} finally {
  growth.restore()
}
for (const b of [seat, plant]) {
  assert.equal(b.mesh.material, paint)
  assert.equal(b.mesh.count, 2)
  check(b, 0, 0)
  check(b, 1, 1)
}
console.log('PASS wheel and cockpit geometry, per-camera clipping, instance data and restoration', totals)
