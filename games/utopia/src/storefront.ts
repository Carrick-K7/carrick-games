import * as T from 'three'
import reduced from './shopBezelFar.json' with { type: 'json' }
import bezel from './shopBezel.json' with { type: 'json' }
import { type Kit, custom, cream, distantCanopies, forestGroups, labels, sign } from './kit.ts'
import { goods } from './goodsSurface.ts'
import { finish } from './finishes.ts'
import { shops } from './shops.ts'
import { pi } from './math.ts'

const brass = 0xcf9454, bronze = 0x71472f, fir = 0x154e49, linen = 0xffefd0
const frames = [fir, 0x864321, 0x784058, 0x25394c, 0x375937, 0x792c21, 0x174c40, 0x3b3253, 0x125366]

// Fold a narrow closed strip over a quarter-round frame, then drop the
// valance. All widths share the same profile and meet along straight seams.
function canvas(divisions: number) {
  // Height, projection from the shop wall, outward normal in the YZ plane.
  const ribs = [
    [2.125, 0.086, 1, 0], [2.119, 0.31, 0.99, 0.1], [2.087, 0.5, 0.97, 0.24],
    [2.028, 0.652, 0.88, 0.47], [1.947, 0.766, 0.62, 0.79],
    [1.856, 0.81, 0.23, 0.97], [1.79, 0.814, 0, 1], [1.75, 0.814, 0, 1],
  ]
  const g = new T.BoxGeometry(1, 1, 1, divisions, ribs.length - 1, 1)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), row = Math.round((0.5 - p.getY(i)) * (ribs.length - 1))
    const [y, z, ny, nz] = ribs[row]
    const arc = Math.sqrt(1 - 4 * x * x)
    const t = p.getZ(i) * 0.022 + (row && row < 6 ? arc * 0.012 : 0)
    p.setXYZ(i, x, 1.75 + (y - 1.75) * 0.71 + t * ny - (row === ribs.length - 1 ? arc * 0.09 : 0), z + t * nz)
  }
  g.computeVertexNormals()
  return custom(g)
}
export const awning = canvas(24)
forestGroups.add(awning)
distantCanopies.set(awning, canvas(6))

// The same drilled brass frame carries nine different enamel inserts.
// CAD is in tenths of a millimetre. The two holes face along the local X axis.
const brassFrame = (bezel: typeof reduced) => custom(new T.BufferGeometry()
  .setAttribute('position', new T.Float32BufferAttribute(bezel.position.map(x => x / 20000), 3))
  .setAttribute('normal', new T.Int16BufferAttribute(bezel.normal, 3, true))
  .setIndex(bezel.index))
export const medallion = brassFrame(bezel)
distantCanopies.set(medallion, brassFrame(reduced))

// Reliefs face both directions along the pavement. Use one local XY drawing
// plane so the handles, leaf and musical note read from either approach.
function emblem(k: Kit, style: number, field: number) {
  const dot = (x: number, y: number, w: number, h = w, angle = 0, color = cream) =>
    k.add('orb', x, y, 0, w, h, 0.03, color, 21, 0, 0, angle)
  const stroke = (x: number, y: number, u: number, v: number, width = 0.02, color = cream) =>
    k.rod(x, y, 0, u, v, 0, width, color, 21)
  const loop = (x: number, y: number, size: number) =>
    k.add('ring', x, y, 0, size, size, 0.85, cream, 21)
  switch (style) {
    case 0: // coffee
      loop(0.107, -0.013, 0.114)
      dot(-0.014, -0.018, 0.226, 0.18)
      k.box(-0.014, 0.03, 0, 0.226, 0.066, 0.023, cream, 21)
      stroke(-0.146, -0.125, 0.133, -0.125)
      for (const x of [-0.055, 0.019]) stroke(x, 0.105, x + 0.024, 0.169, 0.016)
      break
    case 1: // scored loaf
      dot(0, 0, 0.407, 0.18, 0.48)
      for (const i of [-1, 0, 1]) k.add('orb', i * 0.078, 0.021 + i * 0.041, 0.014, 0.027, 0.096, 0.012, field, 0, 0, 0, 0.16)
      break
    case 2:
      for (let j = 0; j < 3; j++) dot(0, 0, 0.13, 0.384, j * pi / 3)
      k.ball(0, 0, 0.015, 0.115, 0.115, 0.017, brass, 21)
      break
    case 3:
      for (const s of [-1, 1]) {
        k.add('b', s * 0.094, 0, 0, 0.14, 0.196, 0.019, cream, 21, 0, 0, 0.175 * s)
        stroke(0, -0.153, s * 0.18, -0.121, 0.017)
      }
      break
    case 4:
      for (const s of [-1, 1]) dot(s * 0.056, -0.035, 0.178, 0.23, -s * 0.28)
      dot(0.06, 0.127, 0.145, 0.078, 0.64)
      break
    case 5:
      dot(0, -0.055, 0.304, 0.153)
      stroke(-0.174, 0, 0.174, 0, 0.031)
      for (const x of [-0.079, -0.025]) stroke(x, 0, x + 0.137, 0.179, 0.015)
      stroke(-0.067, -0.135, 0.067, -0.135)
      break
    case 6:
      stroke(-0.07, -0.151, 0.075, 0.145)
      dot(-0.049, 0.003, 0.117, 0.201, 0.38)
      dot(0.064, 0.063, 0.122, 0.243, -0.86)
      break
    case 7:
      for (const s of [-1, 1]) {
        const x = s * 0.096
        dot(x - 0.028, x * 0.27 - 0.081, 0.119, 0.083, 0.46)
        stroke(x + 0.02, x * 0.27 - 0.069, x + 0.02, x * 0.27 + 0.149)
      }
      stroke(-0.085, 0.108, 0.126, 0.164, 0.055)
      break
    case 8:
      k.add('cone', 0, -0.084, 0, 0.161, 0.216, 0.03, cream, 21, 0, 0, pi)
      dot(0, 0.068, 0.194)
      stroke(-0.114, 0.011, 0.114, 0.011, 0.038)
      break
  }
}

function blade(k: Kit, x: number, wall: number, style: number, field: number) {
  const y = 2.088, z = wall + 1.21
  k.box(x, 2.384, wall + 0.2, 0.181, 0.314, 0.152, bronze, finish.enamel)
  k.rod(x, 2.357, wall + 0.25, x, 2.496, wall + 0.863, 0.037, bronze)
  k.rod(x, 2.496, wall + 0.24, x, 2.496, z + 0.25, 0.056, bronze)
  k.ball(x, 2.496, z + 0.25, 0.091, 0.091, 0.091, brass)
  k.add(medallion, x, y, z, 1, 1, 1, brass)
  k.add('disc', x, y, z, 0.554, 0.057, 0.554, field, 21, 0, 0, pi / 2)
  const frame = k.base.clone()
  for (const s of [-1, 1]) {
    const t = z + s * 0.118
    k.rod(x, y + 0.316, t, x, 2.496, t, 0.032, bronze)
    k.rod(x - 0.034, y + 0.3155, t, x + 0.034, y + 0.3155, t, 0.02, brass)
    k.base.copy(frame).multiply(new T.Matrix4().makeRotationY(s * pi / 2).setPosition(x + s * 0.033, y, z))
    emblem(k, style, field)
    k.base.copy(frame)
  }
}

export function shopfront(k: Kit, style: number, w: number, d: number) {
  const color = shops[style].color, frame = frames[style]
  const edge = w / 2 - 0.05, panel = (edge - 0.91) / 5
  k.box(0, 2.333, d + 0.098, w, 0.465, 0.226, frame, finish.rail)
  k.box(0, 2.54, d + 0.212, w + 0.06, 0.062, 0.072, brass, finish.enamel)
  k.box(0, 2.304, d + 0.26, 2.884, 0.517, 0.135, bronze, finish.enamel)
  k.box(0, 2.304, d + 0.335, 2.826, 0.483, 0.036, brass, finish.enamel)
  sign(k, 0, 2.304, d + 0.356, 2.779, 0.444, frame, labels.indexOf(shops[style].name))
  for (const s of [-1, 1]) {
    k.box(s * (edge + 0.91) / 2, 2.045, d + 0.089, edge - 0.91, 0.102, 0.14, bronze, finish.enamel)
    for (let j = 0; j < 5; j++) {
      const tint = j % 2 === 0 ? color : linen
      k.add(awning, s * (0.91 + (j + 0.5) * panel), 0, d, panel, 1, 1, tint, style ? goods.canvas : 21)
    }
  }

  k.near = true
  for (const s of [-1, 1]) {
    // Wooden jambs, two recessed front panels and a light under each eave.
    const x = s * (edge + 0.89) / 2, span = edge - 0.89
    k.box(x, 0.341, d + 0.09, span, 0.264, 0.055, frame, finish.rail)
    k.box(x, 0.487, d + 0.09, span + 0.04, 0.048, 0.13, brass, finish.enamel)
    for (const j of [-1, 1]) {
      const u = x + j * span / 4
      k.box(u, 0.349, d + 0.128, span / 2 - 0.106, 0.159, 0.026, bronze, finish.enamel)
      k.box(u, 0.349, d + 0.145, span / 2 - 0.147, 0.118, 0.022, frame, finish.rail)
    }
    for (const u of [0.963, edge - 0.054]) {
      k.box(s * u, 1.235, d + 0.077, 0.176, 1.655, 0.126, frame, finish.stile)
      k.box(s * u, 1.251, d + 0.148, 0.103, 1.471, 0.025, bronze, finish.enamel)
      k.box(s * u, 1.251, d + 0.165, 0.069, 1.471, 0.017, brass, finish.enamel)
    }
    k.ball(s * 1.208, 2.304, d + 0.36, 0.054, 0.054, 0.032, brass, 3)
    const mount = s * 0.963
    k.box(mount, 1.58, d + 0.186, 0.132, 0.22, 0.042, bronze, finish.enamel)
    k.rod(mount, 1.651, d + 0.2, mount, 1.651, d + 0.356, 0.032, brass)
    k.cyl(mount, 1.551, d + 0.356, 0.134, 0.17, 0xffc473, 16)
    for (const y of [1.455, 1.651]) k.cyl(mount, y, d + 0.356, 0.16, 0.034, bronze)
    k.rod(s * 0.926, 1.809, d + 0.786, s * (edge - 0.02), 1.809, d + 0.786, 0.046, brass)
    for (const u of [0.985, edge - 0.073])
      k.rod(s * u, 1.744, d + 0.151, s * u, 1.809, d + 0.786, 0.036, bronze)
  }
  blade(k, edge - 0.1, d, style, frame)
  k.near = false
}
