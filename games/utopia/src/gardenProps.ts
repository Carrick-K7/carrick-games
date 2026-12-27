import * as T from 'three'
import { type Kit, cream, custom, ink, iron } from './kit.ts'
import { pi } from './math.ts'

// The caller owns the unit transform and detail tier. All offsets start at
// the footprint centre, with the street on the positive Z side.
const timber = 0xb67144, honey = 0xde9d55, slate = 0x243d46, steel = 0xb1c7c2
const bud = custom(new T.IcosahedronGeometry(0.5))

export function planter(k: Kit, x: number, y: number, z: number, tone: number) {
  k.box(x, y + 0.076, z, 0.579, 0.122, 0.18, timber)
  k.box(x, y + 0.142, z, 0.612, 0.032, 0.207, honey)
  k.box(x, y + 0.158, z, 0.568, 0.014, 0.162, 0x624433)
  for (const s of [-1, 1]) k.box(x + s * 0.226, y + 0.011, z, 0.054, 0.022, 0.169, slate)

  for (const i of [-1, 0, 1]) {
    const u = x + i * 0.18, h = y + (i ? 0.317 + 0.019 * i : 0.384)
    k.box(u, (y + 0.159 + h) / 2, z, 0.012, h - y - 0.159, 0.012, 0x41835b)
    for (const s of [-1, 1]) {
      k.add(bud, u + s * 0.045, y + 0.21 + 0.014 * s, z, 0.167, 0.053, 0.115,
        s > 0 ? 0x48865b : 0x78a951, 0, 0, 0, 0.57 * s)
      const petal = i ? tone : cream
      k.add(bud, u + s * 0.038, h, z, 0.091, 0.071, 0.047, petal)
      k.add(bud, u, h + s * 0.034, z - s * 0.013, 0.07, 0.081, 0.055, petal)
    }
    k.add(bud, u, h, z + 0.022, 0.054, 0.055, 0.04, 0xffbe3c)
  }
}

// The clothes hang by their shoulders and waistband rather than a centre
// point. A simple solid silhouette keeps the shirt visible from the back.
const jersey = new T.Shape()
jersey.moveTo(-0.116, 0)
for (const [x, y] of [
  [-0.112, 0.221], [-0.166, 0.198], [-0.198, 0.281], [-0.111, 0.343],
  [-0.049, 0.343], [-0.026, 0.317], [0.025, 0.317], [0.05, 0.343],
  [0.109, 0.343], [0.198, 0.281], [0.165, 0.198], [0.111, 0.22], [0.122, 0.01], [0.031, 0.004],
]) jersey.lineTo(x, y)
const shirt = custom(new T.ExtrudeGeometry(jersey, { depth: 0.022, bevelEnabled: false }))

export function rack(k: Kit, x: number, y: number, z: number, tone: number) {
  for (const s of [-1, 1]) {
    const u = x + s * 0.41
    for (const a of [-1, 1])
      k.rod(u + a * 0.011, y + 0.01, z + a * 0.099, u + a * 0.011, y + 0.635, z, 0.022, steel, 0, 'b')
    k.box(u, y + 0.012, z, 0.063, 0.024, 0.236, slate)
    k.box(u, y + 0.62, z, 0.043, 0.043, 0.06, honey)
  }
  k.box(x, y + 0.624, z, 0.865, 0.021, 0.026, slate)
  k.box(x, y + 0.104, z - 0.083, 0.822, 0.017, 0.017, steel)
  k.add(shirt, x - 0.18, y + 0.279, z - 0.011, 1, 1, 1, tone)
  for (const h of [0.344, 0.381]) k.box(x - 0.179, y + h, z, 0.222, 0.017, 0.024, cream)
  const denim = tone === 0x456689 ? 0x9b5541 : 0x456689
  k.box(x + 0.205, y + 0.58, z, 0.249, 0.079, 0.029, denim)
  for (const s of [-1, 1]) {
    const u = x + 0.205 + s * 0.071
    k.add('b', u, y + 0.466, z, 0.114, 0.186, 0.027, denim, 0, 0, 0, 0.098 * s)
    k.box(u + s * 0.009, y + 0.38, z, 0.119, 0.021, 0.03, 0x88b8ca)
    for (const mid of [-0.18, 0.205])
      k.box(x + mid + s * 0.088, y + 0.626, z, 0.019, 0.058, 0.037, honey)
  }
}

const tyre = custom(new T.TorusGeometry(0.112, 0.016, 4, 16))

export function cycle(k: Kit, x: number, y: number, z: number, tone: number) {
  for (const s of [-1, 1]) {
    const u = x + s * 0.214
    k.add(tyre, u, y + 0.128, z, 1, 1, 1.25, 0x24303e)
    for (let i = 0; i < 3; i++)
      k.add('b', u, y + 0.128, z, 0.009, 0.212, 0.009, steel, 0, 0, 0, pi * i / 3)
    k.box(u, y + 0.128, z, 0.033, 0.032, 0.064, honey)
  }
  // Dropped top tube, saddle and fork, in front of the spokes.
  const tube = (a: number, b: number, c: number, d: number, color = tone) =>
    k.rod(x + a, y + b, z + 0.024, x + c, y + d, z + 0.024, 0.023, color, 0, 'b')
  tube(-0.214, 0.128, -0.028, 0.12)
  tube(-0.214, 0.128, -0.077, 0.278)
  tube(-0.028, 0.12, -0.089, 0.315)
  tube(-0.028, 0.12, 0.158, 0.31)
  tube(-0.063, 0.239, 0.111, 0.265)
  tube(0.214, 0.128, 0.148, 0.357)
  tube(0.148, 0.347, 0.175, 0.402, iron)
  k.add(bud, x - 0.079, y + 0.317, z, 0.153, 0.052, 0.13, slate)
  k.box(x + 0.175, y + 0.402, z, 0.017, 0.017, 0.257, steel)
  for (const s of [-1, 1]) k.box(x + 0.175, y + 0.402, z + s * 0.104, 0.029, 0.026, 0.064, slate)
  k.add('pole', x - 0.028, y + 0.12, z + 0.044, 0.085, 0.026, 0.085, honey, 0, 0, pi / 2)
  k.box(x - 0.028, y + 0.094, z + 0.059, 0.016, 0.065, 0.012, slate)
  k.box(x - 0.028, y + 0.063, z + 0.072, 0.045, 0.018, 0.05, slate)
  k.rod(x - 0.045, y + 0.173, z + 0.024, x - 0.074, y + 0.006, z - 0.091, 0.014, iron, 0, 'b')
}

export function patio(k: Kit, x: number, y: number, z: number, tone: number) {
  const u = x - 0.226, chair = x + 0.244
  k.cyl(u, y + 0.334, z, 0.454, 0.038, timber)
  k.add('pole', u, y + 0.169, z, 0.044, 0.31, 0.044, ink)
  k.add('pole', u, y + 0.012, z, 0.268, 0.024, 0.268, ink)
  k.add('pole', u + 0.085, y + 0.359, z, 0.132, 0.012, 0.132, cream)
  k.add('pole', u + 0.085, y + 0.401, z, 0.081, 0.074, 0.081, cream)
  k.add('pole', u + 0.085, y + 0.439, z, 0.067, 0.003, 0.067, 0x57312b)
  k.box(u + 0.133, y + 0.404, z, 0.033, 0.034, 0.021, cream)
  // A slatted bistro chair facing in towards the table.
  for (const s of [-1, 1]) {
    const v = z + s * 0.139
    k.rod(chair - 0.155, y + 0.0101, v, chair + 0.125, y + 0.227, v, 0.025, slate, 0, 'b')
    k.rod(chair + 0.165, y + 0.0101, v, chair - 0.125, y + 0.227, v, 0.025, slate, 0, 'b')
    k.rod(chair + 0.121, y + 0.221, v, chair + 0.182, y + 0.558, v, 0.029, timber, 0, 'b')
  }
  for (let i = -1; i <= 1; i++) {
    k.box(chair + i * 0.105, y + 0.236, z, 0.1, 0.029, 0.343, tone)
    k.add('b', chair + 0.161 + i * 0.012, y + 0.468 + i * 0.066, z, 0.032, 0.061, 0.346, tone, 0, 0, 0, -0.18)
  }
}

export function tools(k: Kit, x: number, y: number, z: number, tone: number) {
  const u = x - 0.029
  k.add('pole', u, y + 0.075, z, 0.185, 0.15, 0.179, tone)
  k.add('pole', u, y + 0.15, z, 0.198, 0.017, 0.194, honey)
  k.add('pole', u, y + 0.159, z, 0.161, 0.004, 0.157, slate)
  k.rod(u + 0.046, y + 0.043, z, x + 0.169, y + 0.204, z, 0.031, tone, 0, 'pole')
  k.add('pole', x + 0.168, y + 0.207, z, 0.082, 0.029, 0.082, honey, 0, 0, 0, -0.76)
  for (const s of [-1, 1])
    k.rod(u + s * 0.078, y + 0.151, z, u + s * 0.056, y + 0.244, z, 0.017, ink, 0, 'b')
  k.box(u, y + 0.242, z, 0.13, 0.021, 0.022, timber)
  // The short trowel leans against the can.
  k.add(bud, x - 0.158, y + 0.0615, z + 0.026, 0.082, 0.137, 0.032, steel, 0, 0, 0, -0.208)
  k.rod(x - 0.152, y + 0.07, z + 0.026, x - 0.123, y + 0.217, z + 0.026, 0.018, iron, 0, 'pole')
  k.add('pole', x - 0.113, y + 0.254, z + 0.026, 0.039, 0.098, 0.039, timber, 0, 0, 0, -0.208)
}
