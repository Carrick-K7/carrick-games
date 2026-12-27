import * as T from 'three'
import { terrain } from './terrainLOD.ts'
import { Kit, custom, cream, glass, ink, iron, gold, paper } from './kit.ts'
import {
  cableLine,
  cableYaw,
  gauge,
  returnRope,
  hanger,
  gondola,
  ridgeY,
  trail,
  trailGround,
} from './places.ts'
import { cos, sin, rand, smooth, pi } from './math.ts'
import { tree, grass } from './botany.ts'

function alpine(k: Kit) {
  // Two overlapping watersheds. Warped horizontal coordinates generate
  // continuous ridges across the faces of the peaks and low coastal valleys.
  const r = rand(742)
  for (let layer = 0; layer < 2; layer++) {
    const depth = layer ? 264 : 200,
      width = layer ? 982 : 860
    const geom = new T.PlaneGeometry(width, depth, 318, 88).rotateX(-pi / 2)
    const p = geom.getAttribute('position')
    const peaks = Array.from({ length: 19 }, (_, j) => ({
      x: ((j - 9) * width) / 20 + r() * 23,
      z: (r() - 0.5) * 46,
      h: (layer ? 36 : 19) + (0.5 * r() + 0.25 + 0.25 * cos(j * 1.81 + layer)) * (layer ? 105 : 64),
      lean: r() - 0.5,
    }))
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i)
      const X =
        x + 7 * sin(z * 0.08 + x * 0.032) + 4 * cos(z * 0.15 + x * 0.04) + 1.8 * sin(z * 0.19 - x * 0.18)
      const Z = z + 10 * sin(x * 0.059 + layer) + 4 * cos(x * 0.16) + 1.4 * sin(x * 0.41 - z * 0.23)
      let h = -1
      for (const q of peaks) {
        const u = X - q.x + (Z - q.z) * q.lean
        h = Math.max(h, q.h - Math.hypot(u * 0.98, (Z - q.z) * 1.25))
      }
      const a = Math.min((width / 2 - Math.abs(x)) / 78, (depth / 2 - Math.abs(z)) / 48)
      const shoulder = 16 + 7 * sin(X * 0.043) + 8 * cos(Z * 0.061 + X * 0.026)
      const rough = 5 * Math.abs(sin(X * 0.17 + Z * 0.09)) + 3 * sin(X * 0.32 - Z * 0.21) + r() * 4
      p.setY(i, (Math.max(shoulder, h) + rough) * smooth(a) - 6)
      p.setZ(i, z + 14 * sin(x * 0.028) + 9 * cos(x * 0.011 + layer))
      p.setX(i, x + 10 * sin(z * 0.043))
    }
    geom.computeVertexNormals()
    k.at().add(custom(geom), -61, 0, -724 - 137 * layer, 1, 1, 1, 0xebf4ff, 18)
  }
}
const timber = 0xa7734a,
  steel = 0x485864
function platform(k: Kit, u: number) {
  const base = cableLine(u, 0),
    floor = base.y - 4.27
  k.at(base.x, floor, base.z, cableYaw + u * pi)
  k.box(0.74, 0, 0, 8.9, 0.4, 9.66, 0xb59878)
  // An open viewing gallery keeps the turning cabin visible from the outside.
  for (let j = -4; j <= 4; j++) k.cyl(5, 0.61, j, 0.084, 0.85, steel)
  k.box(5, 1.04, 0, 0.115, 0.087, 8.55, steel)
  k.box(5, 0.66, 0, 0.064, 0.058, 8.55, cream)
  k.add('round', 2.61, 5.22, 0, 5.78, 0.48, 9.91, cream)
  k.add('round', 2.61, 4.96, 0, 5.81, 0.18, 9.94, 0xc24125)
  k.cyl(0, 4.49, 0, 2.08, 0.23, steel)
  for (let j = 0; j < 24; j++) {
    const a = (pi * j) / 12,
      b = a + pi / 12,
      r = gauge - 0.095
    k.rod(r * cos(a), 4.46, r * sin(a), r * cos(b), 4.46, r * sin(b), 0.16, steel)
    if (j % 3 === 0) k.rod(0, 4.48, 0, r * cos(a), 4.48, r * sin(a), 0.17, steel)
  }
  k.cyl(0, 4.68, 0, 0.67, 0.58, ink)
  k.cyl(0, 2.25, 0, 0.47, 4.4, steel)
  for (const z of [-4.36, 4.36]) {
    k.box(0.78, 0.21, z * 0.77, 8.56, 0.025, 0.105, 0xffcf64)
    k.box(2.6, 4.82, z * 0.88, 4.92, 0.08, 0.085, gold, 3)
    for (const x of [-3.26, 0.28, 4.72]) {
      const a = cableYaw + u * pi
      const len =
        floor -
        Math.max(-2, ridgeY(base.x + x * cos(a) + z * sin(a), base.z + z * cos(a) - x * sin(a))) +
        1.21
      if (x > 0) k.cyl(x, 2.5, z, 0.2, 5, steel)
      k.cyl(x, -len / 2, z, 0.5, len, iron)
    }
  }
}
function tramway(k: Kit) {
  k.at()
  for (let i = 0; i <= 4; i++) {
    const p = cableLine(i / 4, 0),
      y = ridgeY(p.x, p.z)
    if (i > 0 && i < 4) {
      k.at(p.x, p.y, p.z, cableYaw)
      const h = p.y - y
      k.cyl(0, -h * 0.5, 0, 0.58, h + 1.12, steel)
      k.cyl(0, -h, 0, 1.75, 1.82, iron)
      k.box(0, 0.57, 0, 0.38, 0.27, 5.42, steel)
      for (const s of [-1, 1]) {
        k.rod(0, -2, 0, 0, 0.51, s * 1.07, 0.22, steel)
        k.box(0, 0.32, s * gauge, 0.18, 0.21, 0.28, ink)
        k.box(0, 0.77, s * 2.51, 0.28, 0.18, 0.32, gold, 9)
      }
    } else platform(k, i / 4)
  }
  k.at()
  for (const s of [-1, 1]) {
    for (let i = 0; i < 80; i++) {
      const a = cableLine(i / 80, s),
        b = cableLine((i + 1) / 80, s)
      k.rod(a.x, a.y, a.z, b.x, b.y, b.z, 0.061, ink)
    }
  }
  for (const u of [0, 1])
    for (let i = 0; i < 32; i++) {
      const a = returnRope(u, (pi * i) / 32),
        b = returnRope(u, (pi * (i + 1)) / 32)
      k.rod(a.x, a.y, a.z, b.x, b.y, b.z, 0.061, ink)
    }
  // Quayside walkway and switchback steps to the lower station.
  k.box(-142, -0.64, -84, 13, 1.41, 16, 0xc6bca5)
  for (let i = 0; i < 20; i++) k.box(-136 - i * 0.39, 0.1 + i * 0.1, -80, 0.415, 0.2 + i * 0.2, 3.4, timber)
  k.rod(-136, 1, -78.42, -143.5, 4.92, -78.42, 0.109, cream)
  // A raised viewing deck links the last trail bend to the uphill cabin.
  k.box(-189.64, 44.855, -119.04, 7.42, 0.32, 4.83, timber)
  k.box(-192.74, 44.82, -115.97, 2.67, 0.36, 3.24, timber)
  for (const x of [-193.14, -189.5, -186.24]) {
    for (const z of [-121.28, -116.79]) {
      const h = 45.1 - ridgeY(x, z)
      k.cyl(x, 44.52 - h * 0.5, z, 0.28, h + 0.65, steel)
      k.cyl(x, 45.34, z, 0.085, 0.71, cream)
    }
  }
  k.box(-189.43, 45.71, -121.28, 6.98, 0.087, 0.087, cream)
  k.box(-188.92, 45.71, -116.79, 5.41, 0.087, 0.087, cream)
  k.box(-193.14, 45.71, -119, 0.086, 0.087, 4.52, cream)
  for (const p of trail)
    if (
      p.y - ridgeY(p.x, p.z) > 1.1 &&
      p.x > -189 &&
      p.x < -180 &&
      p.d > 200 &&
      Math.floor(p.d * 2) % 4 === 0
    ) {
      const h = p.y - ridgeY(p.x, p.z)
      k.cyl(p.x, p.y - 0.43 - h / 2, p.z, 0.29, h + 0.46, steel)
    }
}
export function highlands(k: Kit) {
  alpine(k)
  const r = rand(421)
  const geo = new T.PlaneGeometry(168, 156, 213, 197).rotateX(-pi / 2)
  const p = geo.getAttribute('position')
  for (let i = 0; i < p.count; i++) p.setY(i, ridgeY(p.getX(i) - 192, p.getZ(i) - 118))
  geo.computeVertexNormals()
  k.at().add(terrain(geo), -192, 0, -118, 1, 1, 1, 0x8ca458, 17)
  for (let i = 0; i < 1690; i++) {
    const x = -275 + r() * 164,
      z = -193 + r() * 150,
      y = ridgeY(x, z)
    if (
      y < 0 ||
      y > 38 ||
      trailGround({ x, z }) > 0 ||
      (Math.abs(z + 80 - ((x + 147) * 34) / 49) < 8.2 && x >= -204)
    )
      continue
    const m = sin(x * 0.37) + cos(z * 0.43) + sin(x * 0.18 + z * 0.11)
    if (m > -0.65 && r() < 0.65 && y < 34) tree(k, x, z, 2.66 + r() * 4.32, r, y - 0.49)
    else if (m < -0.65)
      k.add('boulder', x, y - 0.31, z, 1.9 + r(), 1 + r() * 1.5, 1.5 + r() * 2, 0x9c9786, 60, r() * pi, 0.2, 0.26)
    else grass(k, x, y - 0.21, z, 1.74, 0.87, pi * r())
  }
  let last: { x: number; y: number; z: number } | undefined
  for (let i = 1; i < trail.length; i++) {
    const a = trail[i - 1],
      b = trail[i],
      angle = Math.atan2(a.z - b.z, b.x - a.x)
    k.at((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, angle)
    k.box(0, -0.2, 0, Math.hypot(b.z - a.z, b.x - a.x) + 0.133, 0.42, 2.14, i % 4 ? 0xbd9366 : 0xb28457)
    if (i % 4 === 1 && (b.x > -186 || b.d < 197)) {
      const pos = { x: a.x + sin(angle) * 0.97, z: a.z + cos(angle) * 0.97, y: a.y + 0.72 }
      k.at()
      k.cyl(pos.x, pos.y - 0.47, pos.z, 0.093, 1.02, steel)
      if (i % 16 === 1) k.ball(pos.x, pos.y + 0.08, pos.z, 0.2, 0.19, 0.2, gold, 9)
      if (last) k.rod(last.x, last.y, last.z, pos.x, pos.y, pos.z, 0.08, timber)
      last = pos
    }
  }
  tramway(k)
}
export function cabins(k: Kit, t: number) {
  for (let i = 0; i < 8; i++) {
    const p = gondola(t, i),
      paint = i % 2 ? 0xebac3c : 0xd94a35
    k.at(p.x, p.y, p.z, p.yaw)
    k.cyl(0, (hanger + 0.84) / 2, 0, 0.094, hanger - 0.82, ink)
    k.box(0, hanger, 0, 0.26, 0.16, 0.14, steel)
    k.add('round', 0, -0.59, 0, 2.23, 0.68, 1.61, paint)
    k.add('round', 0, 0.19, 0, 2.12, 1.02, 1.54, glass, [1, 3, 1, 1])
    k.add('round', 0, 0.79, 0, 2.29, 0.2, 1.73, paper)
    for (const s of [-1, 1]) {
      k.box(0, -0.29, 0.805 * s, 2.1, 0.078, 0.05, cream, 3)
      for (let j = -1; j <= 1; j++) k.box(0.9 * j, 0.2, 0.769 * s, 0.064, 1, 0.06, steel)
    }
  }
}
