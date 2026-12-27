import * as T from 'three'
import { type Kit, custom } from './kit.ts'
import { cos, pi, sin, TAU } from './math.ts'

// Sweep an oval section around the spindle bend, then taper the grip
// into a waist and a rounded palm end. The same casting fits both hands.
function casting() {
  const xyz: number[] = [], faces: number[] = []
  const ring = (x: number, z: number, angle: number, radius: number, height: number) => {
    const start = xyz.length / 3
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8, r = radius * cos(a)
      xyz.push(x + r * cos(angle), height * sin(a), z - r * sin(angle))
      const u = start + i, v = start + (i + 1) % 8
      if (start) faces.push(u - 8, v - 8, u, u, v - 8, v)
    }
  }
  ring(0, 0.01, 0, 0.021, 0.021)
  for (let j = 0; j <= 3; j++) {
    const a = j * pi / 6
    ring(0.024 * (1 - cos(a)), 0.029 + 0.024 * sin(a), a, 0.014, 0.016)
  }
  ring(0.072, 0.053, pi / 2, 0.01, 0.013)
  ring(0.113, 0.052, pi / 2, 0.014, 0.019)
  ring(0.127, 0.052, pi / 2, 0.013, 0.018)
  ring(0.134, 0.052, pi / 2, 0.008, 0.012)
  const end = xyz.length / 3
  xyz.push(0.137, 0, 0.052, 0, 0, 0.01)
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8
    faces.push(end - 8 + i, end - 8 + j, end, j, i, end + 1)
  }
  const g = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(xyz, 3)).setIndex(faces)
  g.computeVertexNormals()
  return custom(g)
}

const lever = casting()
const rim = custom(new T.LatheGeometry([
  new T.Vector2(0.5, 0), new T.Vector2(0.5, 0.62), new T.Vector2(0.4375, 1),
], 14).rotateX(pi / 2).rotateZ(pi / 2))
const face = custom(new T.CircleGeometry(0.5, 14))

// Local +Z points out of the door. The two roses share the turned rim.
export function doorLever(k: Kit, x: number, y: number, z: number, side: number) {
  const near = k.near
  k.near = true
  const lock = y - 0.113
  for (const [cy, d] of [[y, 0.086], [lock, 0.073]]) {
    k.add(rim, x, cy, z, d, d, 0.012, 0xffd488, 21)
    k.add(face, x, cy, z + 0.012, d * 0.875, d * 0.875, 1, 0xb7793b)
  }
  k.add(lever, x, y, z, 1, 1, 1, 0xeeb769, 21, 0, 0, side > 0 ? pi : 0)
  k.add(face, x, lock + 0.006, z + 0.013, 0.017, 0.017, 1, 0x3b261d)
  k.add('plane', x, lock - 0.007, z + 0.0135, 0.009, 0.018, 1, 0x3b261d)
  k.near = near
}
