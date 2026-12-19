import { stationModels } from './stationModels.ts'
import { widthAt } from './stationAccess.ts'
import { Kit, labels, sign, iron, ink, glass, paper, cream, gold } from './kit.ts'
import { stops, railY, northPoint, lineX } from './northLine.ts'
import { edges, segmentDist } from './map.ts'
import { pi } from './math.ts'
const jade = 0x187769,
  chalk = 0xe8e5d8,
  H = railY
export function riverRail(k: Kit) {
  // A twin box girder narrows to one bidirectional track at each terminal.
  for (let i = 0; i < 523; i++) {
    const z = -526 + i,
      center = lineX(z)
    const e = northPoint(z),
      d = e.x - center
    const a = Math.atan2(-2, lineX(z + 1) - lineX(z - 1))
    k.at(center, H, z, a)
    k.box(0, -0.45, 0, 1.15, 0.72, 2 * d + 2.95, chalk)
    for (const side of [-1, 1]) {
      k.box(0, -0.48, side * (d + 1.48), 1.15, 0.26, 0.12, jade)
      if (!stops.some((s) => Math.abs(s.z - z) < 12)) {
        k.box(0, -0.03, side * (d + 1.41), 1.15, 0.25, 0.11, iron)
        if (i % 7 === 0) k.box(0, 0.12, side * (d + 1.42), 0.48, 0.14, 0.145, gold, 9)
      }
    }
    for (const dir of d < 0.032 ? [1] : [-1, 1]) {
      const p = northPoint(z, dir)
      k.at(p.x, H, z, p.a)
      for (const s of [-1, 1]) k.box(0, -0.021, s * 0.67, 1.15, 0.132, 0.136, ink)
      k.near = true
      k.box(0, -0.069, 0, 0.24, 0.057, 2.17, 0x747a72)
      k.near = false
    }
    if (i % 14 !== 0 || stops.some((s) => Math.abs(s.z - z) < 12) || Math.abs(z + 87) < 6) continue
    if (edges.some((e) => segmentDist({ x: center, z }, e.a, e.b) < 6.1)) continue
    k.at(center, H, z, a)
    k.box(0, -1, 0, 1.9, 0.42, 2 * d + 2.83, iron)
    k.add('round', 0, -6.55, 0, 1.63, 11.21, 1.92, 0xbac4be)
    k.add('round', 0, -11.4, 0, 2.5, 1.39, 3.1, iron)
    for (const s of [-1, 1]) k.rod(0, -3.1, 0, 0, -1, s * (d + 0.76), 0.56, chalk, 0, 'b')
  }
  for (const s of stops) {
    const term = s.index === 4 || s.index === 0
    const w = widthAt(s.index)
    k.at(s.x, H, s.z)
    k.add('round', 0, -0.54, 0, 2 * w + 2.7, 0.92, 24.7, chalk)
    for (const side of [-1, 1]) {
      const x = w * side
      k.box(x, 0.14, 0, 2.63, 0.46, 24, 0xe2ddd1)
      k.box(x - 1.085 * side, 0.388, 0, 0.15, 0.036, 24, gold, 3)
      // Two real portals break the old continuous screen along each platform.
      for (const [a, b] of [
        [-11.9, -10.47],
        [-8.63, 0.52],
        [2.066, 11.9],
      ]) {
        k.box(x + side, 1.052, (a + b) * 0.5, 0.091, 1.397, b - a, glass, [
          1,
          Math.round((b - a) * 0.6),
          1,
          4,
        ])
        k.box(x + side, 1.767, (a + b) * 0.5, 0.095, 0.053, b - a, cream)
      }
      for (let z = -11; z <= 11; z += 2) {
        if (z !== -9 && z !== 1) k.box(x + 0.92 * side, 1.94, z, 0.126, 3.2, 0.14, paper)
        k.box(x, 3.52, z, 2.61, 0.13, 0.18, cream)
      }
      k.box(x, 3.4, 0, 2.76, 0.22, 24.94, 0x84c9c7)
      k.box(x + side * 1.26, 3.37, 0, 0.22, 0.53, 25.13, jade)
      k.box(x - side * 1.21, 3.23, 0, 0.13, 0.11, 24.65, cream, 9)
      for (const signZ of [-4.42, 6.39]) {
        k.box(x + side, 2.25, signZ, 0.23, 1.23, 6.65, jade)
        sign(k, x + side * 1.13, 2.25, signZ, 6.44, 1.1, jade, labels.indexOf(s.name), (side * pi) / 2)
      }
      if (term || s.index < 3) {
        const z = side * 10.7
        if (!edges.some((e) => segmentDist({ x: s.x, z: s.z + z }, e.a, e.b) < 5.4)) {
          k.add('round', side * 1.38, -6.27, z, 1.27, 10.9, 1.96, 0xb8c1be)
          k.box(side * 1.38, -11.2, z, 2.02, 0.91, 2.3, iron)
        }
      }
    }
    for (const i of [-1, 1]) {
      k.box(0, 3.56, i * 10.9, 2 * w + 2.24, 0.31, 0.39, paper)
      k.box(0, -0.49, i * 12.2, 2 * w + 2.6, 0.24, 0.32, jade)
    }
  }
  stationModels(k)
  k.at()
}
