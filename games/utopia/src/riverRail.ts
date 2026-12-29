import { coping, riverside, shelterSigns } from './platformEdge.ts'
import { rails, bearer } from './permanentWay.ts'
import { stationModels } from './stationModels.ts'
import { widthAt } from './stationAccess.ts'
import { Kit, labels, sign, iron, glass, paper, cream, gold } from './kit.ts'
import { stops, railY, northPoint, lineX } from './northLine.ts'
import { edges, segmentDist } from './map.ts'
import { pi } from './math.ts'
const jade = 0x187769,
  chalk = 0xe8e5d8,
  H = railY
export function riverRail(k: Kit) {
  rails(k,false)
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
      bearer(k,.045,.67)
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
    const [tint,roof,accent]=riverside[s.index]
    const term = s.index === 4 || s.index === 0
    const w = widthAt(s.index)
    k.at(s.x, H, s.z)
    k.add('round', 0, -0.54, 0, 2 * w + 2.7, 0.92, 24.7, chalk)
    for (const side of [-1, 1]) {
      const x = w * side
      coping(k,false,x,side)
      k.box(x, 0.14, 0, 2.63, 0.46, 24, 0xe2ddd1, [46,2.63,24])
      k.box(x - 1.085 * side, 0.388, 0, 0.15, 0.036, 24, gold, [46,.15,24,1])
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
      k.box(x, 3.4, 0, 2.76, 0.22, 24.94, roof,48)
      k.box(x + side * 1.26, 3.37, 0, 0.22, 0.53, 25.13, tint,48)
      k.box(x - side * 1.21, 3.23, 0, 0.13, 0.11, 24.65, cream, 9)
      for (const signZ of [-4.42, 6.39]) {
        k.box(x + side, 2.25, signZ, 0.23, 1.23, 6.65, tint,48)
        sign(k, x + side * 1.13, 2.25, signZ, 6.44, 1.1, tint, labels.indexOf(s.name), (side * pi) / 2)
        sign(k, x + side * .855, 2.25, signZ, 6.44, 1.1, tint, labels.indexOf(s.name), -side*pi/2)
        shelterSigns(k,x,side,signZ,accent)
      }
      const oldNear = k.near
      k.near = true
      for (const dir of [-1, 1]) {
        // The gutter and the glazed ceiling follow the original column
        // line, leaving both exit portals and all transfer openings clear.
        k.box(x + .755 * side * dir, 3.28, 0, .064, .069, 24.78, cream, 49)
        k.box(x + 1.261 * side, 3.369 + .175 * dir, 0, .237, .022, 25.08, 0xbcd4cc, 49)
        k.box(x, 3.29, dir * 12.375, 2.73, .156, .121, tint, 48)
      }
      k.box(x + side * 1.166, 3.6, 0, .154, .086, 24.996, iron, 49)
      for (let z = -11; z <= 11; z += 2) {
        k.box(x, 3.29, z, 2.526, .123, .095, 0xbacec0, 49)
        k.box(x, 3.223, z, 1.084, .019, .072, 0xffebb7, 9)
        if (z === -9 || z === 1) continue
        const u = x + side * .92
        k.box(u, .54, z, .221, .34, .226, tint, 48)
        k.box(u, .711, z, .237, .039, .242, 0xc3c8bd, 49)
        k.rod(u, 2.928, z, u - .694 * side, 3.264, z, .082, 0xb3c7c3, 49, 'b')
        k.box(u, 2.929, z, .139, .09, .152, accent, 48)
        k.box(u,.813,z,.139,.057,.154,accent,48)
        k.box(u,3.528,z,.159,.058,1.961,tint,48)
      }
      k.near = oldNear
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
