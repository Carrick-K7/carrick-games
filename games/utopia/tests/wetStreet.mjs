import { mirrorInterval } from '../src/water.ts'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector2, Vector3 } from 'three'
import { frag, postFrag, waterFrag } from '../src/shaders.ts'
import { wetProjection, wetStreetShader, wetPostShader } from '../src/wetStreet.ts'

// A straight facade is a constant-depth surface in a level camera, but
// pitching toward the pavement or rolling the view also changes its depth.
// Reflect the point in world space to find the wet pixel, then recover the
// original facade pixel from its depth using the post shader's two uniforms.
const cam = new PerspectiveCamera()
const up = new Vector3(), lens = new Vector2()
const pixel = p => new Vector2(p.x, p.y).multiplyScalar(.5).addScalar(.5)
let checks = 0
for (const [aspect, fov] of [[16 / 9, 39], [9 / 16, 56], [1.6, 67]])
  for (const [pitch, roll] of [[0, 0], [.097, 0], [.162, .136]])
    for (const yaw of [0, Math.PI / 2, -.45, 2.843]) {
      const forward = new Vector3(Math.sin(yaw), 0, Math.cos(yaw))
      const side = new Vector3(forward.z, 0, -forward.x)
      for (const ground of [.078, .225, 5.36]) {
        cam.position.set(-19, ground + 1.14, 82)
        cam.aspect = aspect
        cam.fov = fov
        cam.near = .052
        cam.far = 2100
        cam.lookAt(cam.position.clone().add(forward).add(new Vector3(0, -pitch, 0)))
        cam.rotateZ(roll)
        cam.updateProjectionMatrix()
        cam.updateMatrixWorld()
        wetProjection(cam, up, lens)
        assert(Math.abs(up.length() - 1) < 1e-12)
        for (const [x, height] of [[-.91, .62], [.44, 1.8], [1.08, 2.51]]) {
          const facade = cam.position.clone().addScaledVector(forward, 14).addScaledVector(side, x)
          facade.y = ground + height
          const virtual = facade.clone()
          virtual.y = ground - height
          const puddle = cam.position.clone().lerp(virtual, 1.14 / (1.14 + height))
          const uv = pixel(puddle.clone().project(cam))
          const expected = pixel(facade.clone().project(cam))
          for (const p of [uv, expected]) assert(p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1)
          const d = -puddle.applyMatrix4(cam.matrixWorldInverse).z
          const depth = -facade.applyMatrix4(cam.matrixWorldInverse).z
          const view = new Vector3((uv.x * 2 - 1) / lens.x, (uv.y * 2 - 1) / lens.y, -1)
          const ray = view.clone().reflect(up)
          assert(ray.z < -.22 && d > cam.near && depth > d)
          const span = new Vector2(ray.x + view.x * ray.z, ray.y + view.y * ray.z)
            .multiply(lens).multiplyScalar(.5 / -ray.z)
          assert(uv.addScaledVector(span, 1 - d / depth).distanceTo(expected) < 1e-10)
          checks++
        }
      }
    }

// A wet road must not sample its own target or the sea capture. Only the
// post pass can read the resolved street and depth. Weather 4 keeps the
// puddles while its atmospheric rain value (.18) no longer makes ripples.
assert(frag.includes(wetStreetShader) && postFrag.includes(wetPostShader))
assert(!waterFrag.includes(wetStreetShader))
assert.match(frag, /coverage=streetWater\(c,sty,n,eye\)/)
assert.match(postFrag, /level>\.5&&surface\.a<\.999.*streetMirror/)
assert.doesNotMatch(wetStreetShader, /sampler2D|texture2D\(/)
assert.doesNotMatch(wetPostShader, /reflection|mirrorPV/)
assert.match(wetStreetShader, /wet<=0\..*refl<\.5.*capture>\.5.*terrace>1\.5/)
assert.match(wetStreetShader, /rain>\.38.*rainCrown/)
assert.match(wetStreetShader, /sty!=7\..*sty!=58\..*sty!=59\./)
assert.match(wetPostShader, /texture2D\(src,hit\)/)
console.log('PASS wet street facade reprojection, camera resize, weather and reflection isolation', checks)

for (const height of [360, 583, 1166]) {
  for (const y of [1.25, 20, 106]) assert.equal(mirrorInterval(y, 2.25, height), .105)
  const high = mirrorInterval(1148, 2.25, height)
  assert(high > .105 && high <= .34)
  assert(high <= mirrorInterval(1148, 1.8, height))
  assert(high >= mirrorInterval(1148, 2.25, height * 2))
}
