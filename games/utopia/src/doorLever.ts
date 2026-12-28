import * as T from 'three'
import keyPlate from './keyPlate.json' with { type: 'json' }
import reduced from './keyPlateFar.json' with { type: 'json' }
import { brassPlate } from './porchSurface.ts'
import { type Kit, closeCastings, custom, distantCanopies } from './kit.ts'
import { cos, pi, sin, TAU } from './math.ts'

// Sweep an oval section around the spindle bend, then taper the grip
// into a waist and a rounded palm end. The same casting fits both hands.
function casting() {
  const xyz: number[] = [], faces: number[] = []
  const steps = 24
  const ring = (x: number, z: number, angle: number, radius: number, height: number) => {
    const start = xyz.length / 3
    for (let i = 0; i < steps; i++) {
      const a = i * TAU / steps, r = radius * cos(a)
      xyz.push(x + r * cos(angle), height * sin(a), z - r * sin(angle))
      const u = start + i, v = start + (i + 1) % steps
      if (start) faces.push(u - steps, v - steps, u, u, v - steps, v)
    }
  }
  ring(0, 0.01, 0, 0.021, 0.021)
  for (let j = 0; j <= 10; j++) {
    const a = j * pi / 20
    ring(0.024 * (1 - cos(a)), 0.029 + 0.024 * sin(a), a, 0.014, 0.016)
  }
  ring(.042, .053, pi / 2, .011, .014)
  ring(0.072, 0.053, pi / 2, 0.01, 0.013)
  ring(.096, .052, pi / 2, .012, .015)
  ring(0.113, 0.052, pi / 2, 0.014, 0.019)
  ring(0.127, 0.052, pi / 2, 0.013, 0.018)
  ring(.131, .052, pi / 2, .011, .016)
  ring(0.134, 0.052, pi / 2, 0.008, 0.012)
  const end = xyz.length / 3
  xyz.push(0.137, 0, 0.052, 0, 0, 0.01)
  for (let i = 0; i < steps; i++) {
    const j = (i + 1) % steps
    faces.push(end - steps + i, end - steps + j, end, j, i, end + 1)
  }
  const g = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(xyz, 3)).setIndex(faces)
  g.computeVertexNormals()
  return custom(g)
}

const lever = casting()
// Both versions keep the CAD origin against the timber. Use the inverse
// of the nonuniform instance scale when decoding the normals.
function plate(source: typeof keyPlate) {
  return custom(new T.BufferGeometry()
    .setAttribute('position', new T.Float32BufferAttribute(source.position, 3))
    .setAttribute('normal', new T.Int16BufferAttribute(source.normal, 3, true))
    .setIndex(source.index))
}
export const escutcheon = plate(keyPlate)
distantCanopies.set(escutcheon, plate(reduced))
closeCastings.add(escutcheon)

const collar = custom(new T.LatheGeometry([
  [.041, 0], [.043, .002], [.043, .006], [.042, .009], [.04, .011],
  [.038, .012], [.035, .012], [.034, .011], [.033, .009], [.028, .009],
  [.026, .011], [.025, .015], [.023, .016], [.021, .016], [.019, .014], [.019, 0], [.041, 0],
].map(([r,h]) => new T.Vector2(r,h)), 44).rotateX(pi / 2))
const backing = custom(new T.CircleGeometry(.5, 44))
const brass = 0xeeb769

// Local +Z points out of the door. Only the lever turns with handedness.
// A dark pin chamber sits behind the actual opening in the escutcheon.
export function doorLever(k: Kit, x: number, y: number, z: number, side: number, lightX = 0, lightY = 0) {
  const near = k.near
  k.near = true
  const lock = y - .113, material = [brassPlate, 0, lightX, lightY]
  k.add(collar, x, y, z, 1, 1, 1, 0xffd488, material)
  k.add(backing, x, y, z + .002, .043, .043, 1, 0x5c3622)
  k.add(lever, x, y, z, 1, 1, 1, brass, material, 0, 0, side > 0 ? pi : 0)
  k.add(escutcheon, x, lock, z, .073, .073, .012, brass, material)
  k.add(backing, x, lock, z + .0008, .064, .064, 1, 0x3b261d)
  for (const s of [-1, 1]) {
    const px = x + s * .0215
    k.add(backing, px, lock, z + .003, .008, .008, 1, 0x63381d)
    k.add('orb', px, lock, z + .0085, .0071, .0071, .0027, 0xb7793b, material)
    k.add('plane', px, lock, z + .00986, .0056, .00092, 1, 0x6d432c, 0, 0, 0, s * .38)
  }
  k.near = near
}
