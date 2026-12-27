import { bridgesFor, corner, deck, width, pad, roadArm } from './bridges.ts'
import { type Kit, cream, gold, ink, sign, labels } from './kit.ts'
import { liftY } from './stationAccess.ts'
import { pi, type Point } from './math.ts'
import { edges, type RoadNetwork } from './map.ts'
import { sampleAt } from './curves.ts'
const steel = 0x25666b,
  pavement = 0xf4dbb7,
  trim = 0xf0b048,
  rail = 0x558d92

// Independent of the rail stations: open-sided cabins face the diagonal
// pavement approach and both directions of the elevated pedestrian ring.
export function overpasses(k: Kit, network?: RoadNetwork) {
  const span = 2 * corner - width,
    inner = span / 2 - pad
  // Mark each approach on the existing elevated beam, facing incoming cars.
  for (const e of network?.edges ?? edges)
    if (e.rapid && !!e.custom === !!network && !e.raised) {
      for (const reverse of [false, true]) {
        const p = sampleAt(e, corner, 0, reverse)
        k.at(p.x, 0, p.z, p.a)
        k.box(-0.78, deck - 0.5, 1.41, 0.07, 0.56, 2.67, steel)
        sign(k, -0.82, deck - 0.5, 1.41, 2.43, 0.43, steel, labels.indexOf(e.rapid), -pi / 2)
      }
    }
  for (const { n, lifts, name } of bridgesFor(network)) {
    if (!!n.custom !== !!network) continue
    for (let i = 0; i < 4; i++) {
      k.at(n.center.x, 0, n.center.z, n.yaw + (i * pi) / 2)
      k.box(0, deck - 0.134, corner, span + 0.06, 0.253, width, steel)
      k.box(0, deck - 0.022, corner, span + 0.06, 0.044, width, pavement)
      const bend = inner + pad / 2
      k.box(bend, deck - 0.131, bend, pad + 0.01, 0.252, pad + 0.01, steel)
      k.box(bend, deck - 0.022, bend, pad, 0.044, pad, pavement)
      for (const height of [0.35, 0.62]) {
        k.box(bend, deck + height, inner, pad + 0.08, 0.062, 0.065, steel)
        k.box(inner, deck + height, bend, 0.065, 0.062, pad + 0.08, steel)
      }
      k.box(inner, deck + 0.31, inner, 0.071, 0.62, 0.071, steel)
      for (const s of [-1, 1]) {
        const z = corner + s * (width / 2 - 0.037)
        const length = s > 0 ? span : inner * 2
        k.box(0, deck - 0.22, z, span, 0.065, 0.1, cream, 3)
        k.box(0, deck + 0.35, z, length, 0.046, 0.05, rail)
        k.box(0, deck + 0.62, z, length, 0.065, 0.076, steel)
        k.box(0, deck + 0.655, z, length, 0.023, 0.071, trim)
        const posts = Math.ceil(length / 1.15)
        for (let j = 0; j <= posts; j++)
          k.box((j / posts - 0.5) * length, deck + 0.306, z, 0.047, 0.62, 0.043, steel)
      }
      // A direction board hangs outside the railing, clear of vehicle roofs.
      const z = corner + width / 2 + 0.01
      const plate = n.custom ? 4.39 : 3.42
      k.add('round', 0, deck + 0.17, z, plate, 0.72, 0.086, steel)
      if (n.custom) {
        sign(k, -0.53, deck + 0.17, z + 0.047, 2.8, 0.596, steel, labels.indexOf('潮汐天桥'))
        numberPlate(k, name, z + 0.053)
      } else sign(k, 0, deck + 0.17, z + 0.047, 2.96, 0.596, steel, labels.indexOf(name))
      for (const dx of [-1, 1]) {
        k.box(dx * (plate / 2 - 0.12), deck + 0.17, z + 0.05, 0.055, 0.49, 0.02, trim)
        k.box(dx * 3.02, deck - 0.27, corner, 0.71, 0.04, 0.23, cream, 9)
      }
      // Kerb barriers close the former street crossing; the regular signals
      // still stop vehicles before the intersection.
      if (!roadArm(n, Math.sin((i * pi) / 2), Math.cos((i * pi) / 2), network)) {
        k.box(0, 0.74, 3.07, 6.14, 0.07, 0.056, steel)
        k.box(0, 0.45, 3.07, 6.14, 0.044, 0.05, rail)
        for (let j = -2; j <= 2; j++) k.cyl(j * 1.51, 0.465, 3.07, 0.08, 0.57, steel)
        continue
      }
      for (const s of [-1, 1]) {
        k.box(s * 3.07, 0.74, 4.2, 0.056, 0.07, 2.25, steel)
        k.box(s * 3.07, 0.45, 4.2, 0.05, 0.044, 2.25, rail)
        for (const j of [3.13, 4.2, 5.27]) k.cyl(s * 3.07, 0.465, j, 0.08, 0.57, steel)
      }
    }
    for (const l of lifts) {
      k.at(l.x, 0, l.z, n.yaw)
      const h = deck + 1.91
      k.box(0, 0.133, 0, 1.51, 0.212, 1.51, steel)
      // Keep the inside corner open all the way to the kerb.
      const sx = Math.sign(l.x - n.center.x),
        sz = Math.sign(l.z - n.center.z)
      for (const a of [-1, 1])
        for (const b of [-1, 1]) {
          if (a === -sx && b === -sz) continue
          k.box(a * 0.67, h * 0.5, b * 0.67, 0.104, h, 0.104, steel)
          k.box(a * 0.71, h * 0.5, b * 0.707, 0.055, h, 0.055, cream)
        }
      k.add('round', 0, h, 0, 1.85, 0.19, 1.85, steel)
      k.box(0, h - 0.118, 0, 1.66, 0.062, 1.66, cream, 9)
      k.box(0, h + 0.113, 0, 1.5, 0.062, 1.5, 0x568d8a)
      if (n.custom) {
        // Ground-level spandrels keep the rear of each lift solid next
        // to homes. The open inner corner meets the diagonal approach.
        k.box(0, 0.58, sz * 0.72, 1.31, 0.7, 0.062, rail)
        k.box(sx * 0.72, 0.58, 0, 0.062, 0.7, 1.31, rail)
      }
      k.box(0, 1.83, sz * 0.72, 1.39, 0.389, 0.06, steel)
      sign(k, 0, 1.83, sz * 0.757, 1.27, 0.32, steel, labels.indexOf('直梯 ↑'), sz > 0 ? 0 : pi)
      k.box(sx * 0.72, 1.83, 0, 0.06, 0.389, 1.39, steel)
      sign(k, sx * 0.757, 1.83, 0, 1.27, 0.32, steel, labels.indexOf('直梯 ↑'), (sx * pi) / 2)
    }
  }
  k.at()
}

// The display number follows the UI name. Seven-segment numerals reuse
// the instanced box geometry instead of growing the texture atlas per edit.
function numberPlate(k: Kit, name: string, z: number) {
  const digits = name.match(/\d+/)?.[0] ?? ''
  k.near = true
  for (let i = 0; i < digits.length; i++) {
    const x = 1.46 + (i - (digits.length - 1) / 2) * 0.29
    const bits = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f][Number(digits[i])]
    for (const [bit, dx, dy] of [[1, 0, 2], [2, 1, 1], [4, 1, -1], [8, 0, -2], [16, -1, -1], [32, -1, 1], [64, 0, 0]])
      if (bits & bit)
        k.box(x + dx * 0.095, deck + 0.17 + dy * 0.105, z, dx ? 0.038 : 0.18, dx ? 0.184 : 0.04, 0.018, gold, 3)
  }
  k.near = false
}

export function bridgeCars(k: Kit, t: number, eye: Point, network?: RoadNetwork) {
  for (const { n, lifts } of bridgesFor(network)) {
    if ((n.center.x - eye.x) ** 2 + (n.center.z - eye.z) ** 2 > 150 ** 2) continue
    for (const l of lifts) {
      const sx = Math.sign(l.x - n.center.x),
        sz = Math.sign(l.z - n.center.z)
      k.at(l.x, liftY(l, t), l.z, n.yaw)
      k.box(0, -0.056, 0, 1.36, 0.112, 1.36, ink)
      k.box(0, 1.52, 0, 1.32, 0.068, 1.32, cream)
      for (const y of [0.15, 0.62]) {
        k.box(sx * 0.6, y, 0, 0.033, 0.056, 1.22, gold)
        k.box(0, y, sz * 0.6, 1.22, 0.056, 0.033, gold)
      }
      k.box(sx * 0.6, 0.75, sz * 0.6, 0.088, 1.49, 0.088, trim)
    }
  }
  k.at()
}
