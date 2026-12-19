import { Kit, sign, labels, paper, cream, glass, ink, iron, gold } from './kit.ts'
import { tree, shrub, palm } from './botany.ts'
import { sin, cos, pi } from './math.ts'
import { sites, siteSize, type Site } from './quarters.ts'
const jade = 0x237f78,
  wood = 0xad6944,
  brick = 0xb86245,
  path = 0xefe0c1,
  roof = 0x4b5e64
type R = () => number
function plaque(k: Kit, text: string, x: number, y: number, z: number, w: number, c = jade) {
  k.box(x, y, z, w, 0.98, 0.15, c)
  sign(k, x, y, z + 0.086, w - 0.13, 0.83, c, labels.indexOf(text))
}
function lamp(k: Kit, x: number, z: number) {
  k.cyl(x, 1.48, z, 0.11, 2.8, ink)
  k.cyl(x, 2.89, z, 0.52, 0.56, cream, 9)
  k.cyl(x, 3.2, z, 0.66, 0.12, ink)
}
function academy(k: Kit, r: R) {
  // Georgian brick wings and covered colonnade shelter the quadrangle.
  for (const side of [-1, 1]) {
    const x = side * 8.4
    k.box(x, 3.8, -10, 12.7, 7.27, 7.5, brick, [2, 7, 4, 9 + side])
    k.box(x, 7.49, -10, 13.4, 0.27, 8.1, cream)
    k.add('wedge', x, 8.54, -10, 13.73, 1.96, 8.4, roof)
    k.box(x, 3.16, -5.21, 13.59, 0.37, 2.55, cream)
    k.box(x, 0.29, -5.21, 13.65, 0.3, 2.6, path)
    for (let i = -3; i <= 3; i++) {
      k.cyl(x + i * 2.07, 1.79, -4.32, 0.33, 2.87, paper)
      k.box(x + i * 2.07, 2.96, -4.32, 0.56, 0.24, 0.54, cream)
      k.box(x + i * 2.07, 5.17, -6.17, 0.14, 3.84, 0.15, 0xf4ce9a)
    }
    for (let j = 0; j < 7; j++) tree(k, side * 15, -13 + j * 4.32, 4.21 + r() * 2, r, 0.13, j === 4)
    for (let j = 0; j < 3; j++) {
      lamp(k, side * 12.6, -1 + j * 6.71)
      shrub(k, side * 13.26, 1 + j * 6.35, 1.96, r)
    }
  }
  k.box(0, 5.68, -8.2, 5.64, 11.1, 8.15, brick, [2, 3, 5, 5])
  for (let j = 0; j < 4; j++) k.box(0, [3.42, 7.3, 8.21, 11.2][j], -8.2, 6.26, 0.28, 8.61, cream)
  k.add('wedge', 0, 12.4, -8.2, 6.34, 2.21, 8.87, jade)
  k.cyl(0, 14.1, -8.2, 0.12, 2.2, gold)
  k.ball(0, 15.25, -8.2, 0.4, 0.4, 0.4, gold, 9)
  k.add('disc', 0, 9.72, -4.07, 2.31, 0.19, 2.31, cream, 3, 0, pi / 2)
  for (let i = 0; i < 12; i++)
    k.box(0.95 * cos((i * pi) / 6), 9.72 + 0.95 * sin((i * pi) / 6), -3.96, 0.105, 0.112, 0.08, ink)
  k.rod(0, 9.72, -3.93, -0.54, 10.15, -3.93, 0.09, ink)
  k.rod(0, 9.72, -3.93, 0.71, 10.08, -3.93, 0.08, ink)
  k.box(0, 1.4, -4, 2.55, 2.45, 0.31, wood)
  plaque(k, '杉谷大学', 0, 3.13, -3.83, 4.7, ink)
  k.box(0, 0.17, 5, 3, 0.05, 23, path)
  // Oval running track with an infield, markings and goal posts.
  for (let i = 0; i < 7; i++) {
    k.add(
      'disc',
      0,
      0.205 + i * 0.013,
      5.66,
      22 - i * 0.59,
      0.03,
      12.8 - i * 0.59,
      i === 6 ? 0x7abd65 : i % 2 ? 0xf5d7ab : 0xcb623e,
    )
  }
  k.box(0, 0.298, 5.66, 0.075, 0.04, 8.9, paper)
  k.add('ring', 0, 0.314, 5.66, 3, 3, 3, paper, 0, 0, pi / 2)
  for (const a of [-1, 1]) {
    for (const b of [-1, 1]) k.box(7.35 * a, 0.96, 5.66 + b * 1.43, 0.094, 1.31, 0.09, cream)
    k.box(7.35 * a, 1.6, 5.66, 0.12, 0.11, 2.93, cream)
    k.box(a * 6.6, 0.44, 13.92, 6.68, 0.48, 0.97, wood)
  }
}
function oldTown(k: Kit, r: R) {
  k.box(0, 0.143, 0, 25.8, 0.08, 25.8, 0xdbc8a8)
  for (let j = -12; j <= 12; j++) k.box(0, 0.186, j, 9, 0.01, 0.026, 0xc3a988)
  for (const s of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      const x = s * 7.65,
        z = -9 + j * 5.54,
        h = j % 2 === 0 ? 5.23 : 4.52
      k.box(x, h / 2 + 0.14, z, 7.27, h, 5.23, [0xf2d8b2, 0xb86945, 0xffe8c1, 0xeaa368][j], [2, 3, 2, 72 + j])
      // Continuous tiled ridges, with closed gables below both planes.
      for (const g of [-1, 1]) {
        k.add('b', x, h + 0.823, z + g * 1.4, 8.23, 0.212, 3.26, roof, 0, 0, g * 0.5)
        for (let b = -5; b <= 5; b++)
          k.add('b', x + b * 0.736, h + 0.949, z + g * 1.4, 0.069, 0.087, 3.28, ink, 0, 0, g * 0.5)
      }
      for (let b = 0; b < 8; b++) k.box(x, h + 0.17 + b * 0.177, z, 7.37, 0.2, 5.16 - b * 0.624, wood)
      k.box(x, h + 0.04, z, 8.16, 0.24, 5.63, ink)
      k.box(x, h + 1.67, z, 8.36, 0.23, 0.34, ink)
      for (const a of [-1, 1]) {
        k.box(x + a * 2.15, 3.31, z + 2.65, 1.47, 1.6, 0.186, glass, [1, 2, 1, j])
        k.box(x + a * 2.15, 2.46, z + 2.69, 1.68, 0.12, 0.26, wood)
      }
      k.box(x, 1.43, z + 2.622, 3.56, 2.6, 0.2, wood)
      k.box(4 * s, 1.33, z, 0.21, 2.2, 4.08, 0x365659, [1, 4, 1, 12])
      k.box(3.22 * s, 2.72, z, 2.47, 0.17, 5.48, 0x8b4c34)
      for (const d of [-1, 1]) {
        k.box(2.38 * s, 1.46, z + 2.46 * d, 0.19, 2.7, 0.19, wood)
        k.ball(2.31 * s, 2.16, z + d * 1.37, 0.59, 0.79, 0.59, 0xd84b28, 3)
        k.cyl(2.31 * s, 1.66, z + d * 1.37, 0.065, 0.43, gold, 9)
      }
      const c = j % 2 ? jade : 0xb6472a
      k.box(3.94 * s, 3.17, z, 0.18, 0.93, 4.21, c)
      sign(
        k,
        3.84 * s,
        3.17,
        z,
        4.07,
        0.8,
        c,
        labels.indexOf(['春和茶楼', '山谷陶坊', '枫糖饼铺', '杉谷山货'][j]),
        (-s * pi) / 2,
      )
      k.box(3.03 * s, 0.61, z, 1.15, 0.8, 3.58, wood)
      for (let a = 0; a < 16; a++)
        k.ball(
          (2.78 + r() * 0.61) * s,
          1.1 + r() * 0.15,
          z - 1.33 + r() * 2.61,
          0.28,
          0.29,
          0.3,
          [0xf9bd38, 0x91ac43, 0xf76b32][a % 3],
        )
    }
    k.cyl(2.86 * s, 2.52, 11.36, 0.31, 4.8, brick)
    tree(k, 10.4 * s, 10.04, 4.19, r, 0.22, true)
  }
  k.box(0, 4.42, 11.37, 7.45, 0.31, 0.72, wood)
  k.add('wedge', 0, 5.09, 11.37, 8.13, 1.21, 1.96, ink)
  plaque(k, '枫桥老街', 0, 3.91, 11.74, 4.52, 0x883722)
}
function innovation(k: Kit, r: R) {
  k.box(0, 0.163, 0, 25, 0.066, 27, path)
  for (const s of [-1, 1]) {
    const x = s * 7.61,
      h = s < 0 ? 14 : 10
    k.add('round', x, h * 0.5, -3, 8.96, h, 16.48, glass, [1, 7, h / 2, 21])
    for (let i = 2; i <= h; i += 2) {
      k.add('round', x, i, -3, 9.66, 0.36, 17.23, cream)
      k.add('round', x, i - 0.26, -3, 9.31, 0.19, 16.94, jade)
      if (i % 4 === 2) for (let b = 0; b < 3; b++) shrub(k, x - 2.7 + b * 2.15, 5.31, 0.97, r, i + 0.11)
    }
    for (const d of [-1, 1]) k.box(x + 3.27 * d, h / 2, 5.28, 0.25, h, 0.38, wood)
    k.add('round', x, h + 0.29, -3, 8.89, 0.14, 16.3, 0x90b569)
    for (let i = -2; i <= 2; i++)
      k.add('b', x, h + 0.61, -4.2 + i * 2.4, 6.73, 0.11, 1.91, 0x314c68, 0, 0, 0.18)
    for (let i = -2; i <= 2; i++) tree(k, 13.24 * s, i * 5.49, 3.91 + r() * 2, r, 0.18)
    k.add('round', x, 0.37, 9.13, 7.63, 0.39, 2.24, cream)
    for (let j = -2; j <= 2; j++) shrub(k, x + j * 1.32, 9.13, 1.26, r, 0.57)
    lamp(k, s * 3.2, 11.67)
  }
  k.box(0, 7.31, 0.62, 7.6, 2.34, 3.45, glass, [1, 6, 1, 33])
  for (const s of [-1, 1]) k.box(0, 7.31 + s * 1.15, 0.62, 7.75, 0.26, 3.85, cream)
  plaque(k, '晴川科技园', 0, 7.31, 2.46, 6.06)
  k.cyl(0, 0.31, 5.52, 4.84, 0.35, cream)
  for (let i = 0; i < 3; i++)
    k.add('ring', 0, 2.44, 5.52, 3.97, 4.39, 4.11, [jade, iron, gold][i], 3, i * 1.04, 0.53)
}
function lakeside(k: Kit, r: R) {
  k.add('disc', 0, 0.16, -0.92, 32.6, 0.08, 23.6, path)
  k.add('disc', 0, 0.22, -0.92, 29.6, 0.08, 20.8, 0x65afad, 14)
  k.add('disc', -0.11, 0.27, -1.27, 27.62, 0.04, 18.56, 0x479b9e, 14)
  for (let i = -2; i <= 2; i++) {
    const x = i * 6.76
    k.box(x, 1.87, -14.93, 5.66, 3.42, 4.68, [0xfff0d2, 0xe6cead, 0xffefdf, 0xe6e2d9, 0xf6e5cd][i + 2], [
      2,
      3,
      2,
      82 + i,
    ])
    k.add('wedge', x, 4.21, -14.93, 6.26, 1.41, 5.4, 0x546e77)
    k.box(x, 2.29, -12.43, 4.35, 0.12, 0.92, cream)
    k.box(x, 1.34, -12.54, 2.06, 2.21, 0.14, wood)
    k.box(x, 0.27, -11.76, 3.27, 0.15, 1.73, path)
    for (const side of [-1, 1]) {
      k.box(x + side * 1.97, 2.7, -12.5, 0.27, 3.2, 0.13, wood)
      shrub(k, x + side * 2.31, -11.42, 1.63, r)
    }
    tree(k, x + 2.88, -12.18, 3.41 + r() * 1.56, r, 0.2, i % 2 === 0)
  }
  for (let j = 0; j < 21; j++) {
    const a = pi * (0.042 + (0.92 * j) / 20)
    const x = 17.38 * cos(a),
      z = 13.35 * sin(a)
    if (Math.abs(x) > 3.5) tree(k, x, z, 3.22 + r() * 3.21, r, 0.13, j % 5 === 1)
    if (j % 3 === 0) lamp(k, x * 0.9, z * 0.91)
  }
  for (let j = 0; j < 28; j++) {
    const x = (r() - 0.5) * 21,
      z = (r() - 0.5) * 10
    k.box(x, 0.3, z, r() * 1.45 + 0.29, 0.015, 0.062, 0x94d5cf, 0, 0.25)
  }
  k.box(0, 0.177, 16.86, 2.64, 0.074, 4.91, path)
  k.box(0, 0.34, 9.76, 2.6, 0.25, 9.8, wood)
  k.box(0, 0.36, 4.85, 8.72, 0.27, 2.12, wood)
  for (const s of [-1, 1]) {
    k.cyl(s * 4, 0.54, 4.84, 0.32, 1.21, ink)
    k.cyl(s * 4, 1.21, 4.84, 0.32, 0.13, gold, 9)
    k.box(s * 6, 0.62, 14.57, 4.2, 0.61, 0.64, wood)
  }
  plaque(k, '白石湖', 6, 1.21, 14.58, 3.82)
  for (let i = 0; i < 3; i++) {
    const x = -6.9 + i * 1.23
    k.ball(x, 0.46, 1 - i * 0.57, 0.78, 0.4, 0.52, paper)
    k.ball(x + 0.24, 0.73, 1 - i * 0.57, 0.32, 0.38, 0.32, cream)
  }
}
function marina(k: Kit, r: R) {
  k.box(0, -0.57, 11.37, 30.6, 1.44, 9.13, 0xd7c6af)
  for (let j = -1; j <= 1; j += 2) {
    k.add('round', j * 8.25, 1.9, 11.45, 8.9, 3.56, 5.22, paper, [2, 5, 2, 12])
    k.add('round', j * 8.25, 3.86, 11.45, 9.29, 0.35, 5.8, jade)
    k.box(j * 8.25, 1.51, 14.11, 6.6, 2.54, 0.11, glass, [1, 6, 1, 7])
    k.box(j * 8.25, 2.89, 14.77, 8.82, 0.15, 1.71, cream)
    palm(k, j * 3.21, 10.8, 4.57, r)
    palm(k, j * 13.52, 8.93, 3.62, r)
    plaque(k, j > 0 ? '风铃帆船会' : 'UTOPIA', j * 8.25, 3.52, 14.16, 6.92)
  }
  k.box(0, -0.23, -3.5, 2.08, 0.75, 22.64, wood)
  for (let j = 0; j < 4; j++) {
    const z = 4 - j * 5.89
    k.box(0, -0.13, z, 27.21, 0.46, 1.04, wood)
    for (let s of [-1, 1]) {
      k.cyl(s * 13.22, -0.29, z, 0.31, 1.95, iron)
      k.cyl(s * 13.22, 0.69, z, 0.29, 0.24, gold, 9)
      if (j === 3) continue
      const x = 6.7 * s
      k.add('round', x, -0.57, z - 3.02, 8.68, 1.25, 2.61, paper)
      k.add('round', x, 0.06, z - 3.02, 8.42, 0.21, 2.52, 0xb6784c)
      k.add('round', x + 0.73, 0.47, z - 3.02, 4.33, 0.73, 2.03, cream)
      k.add('round', x + 0.86, 1.04, z - 3.02, 3.42, 0.53, 1.79, glass, [1, 4, 1, 1])
      k.add('round', x + 0.93, 1.39, z - 3.02, 3.71, 0.17, 2, cream)
      if ((j + s + 2) % 3 !== 2) {
        k.cyl(x - 1.14, 5.16, z - 3.02, 0.112, 10.32, iron)
        k.rod(x - 4.1, 0.22, z - 3.02, x - 1.14, 10.28, z - 3.02, 0.045, ink)
        k.rod(x + 4.11, 0.22, z - 3.02, x - 1.14, 10.28, z - 3.02, 0.046, cream)
        for (let a = 0; a < 22; a++)
          k.box(
            x - 1 + 1.89 * (1 - a / 22),
            2 + a * 0.348,
            z - 3.02,
            3.64 * (1 - a / 22),
            0.37,
            0.062,
            a < 2 ? jade : paper,
          )
      }
    }
  }
}
function logistics(k: Kit) {
  k.box(0, -0.55, 0, 24, 1.41, 24, 0x989e9b)
  k.box(11.91, -0.61, 3.82, 6.66, 1.48, 15.97, 0x989e9b)
  k.box(0, -0.53, 14.83, 7.98, 1.36, 6.18, 0x989e9b)
  for (const s of [-1, 1]) k.box(s * 3.92, 0.179, 14.76, 0.103, 0.042, 6.04, gold)
  k.box(0, 3.07, -5.45, 22.84, 5.81, 11.97, 0xe7e1cf)
  for (let i = -2; i <= 2; i++) {
    const x = i * 4.33
    k.box(x, 2.01, 0.59, 3.53, 3.48, 0.21, iron)
    k.box(x, 3.88, 0.68, 3.56, 0.23, 0.3, gold, 9)
    for (const s of [-1, 1])
      k.add('b', x + s * 1.08, 6.44, -5.45, 2.29, 0.24, 12.57, 0x486571, 0, 0, 0, -s * 0.33)
    for (let j = 0; j < 6; j++) k.box(x, 0.68 + j * 0.55, 0.74, 3.49, 0.058, 0.13, ink)
    if (i % 2 === 0) continue
    k.box(x, 1.64, 4.22, 2.9, 2.65, 6.76, i === 1 ? 0x2c8987 : brick)
    k.add('round', x, 1.48, 8.89, 2.83, 2.19, 2.16, cream)
    k.box(x, 1.87, 10.01, 2.7, 1.05, 0.15, glass)
    for (const s of [-1, 1])
      for (const z of [2.2, 6.34, 8.89]) k.add('c', x + s * 1.38, 0.64, z, 1, 0.36, 1, ink, 0, 0, 0, pi / 2)
  }
  plaque(k, '西港物流', 0, 5.09, 0.66, 6.64)
  for (let j = 0; j < 3; j++)
    for (const s of [-1, 1]) {
      const x = s * 9.58
      k.box(x, 1.16 + j * 1.81, 5.3, 2.4, 1.79, 6.59, [0xd99b40, 0xcc5937, 0x549393][j])
      for (let t = -3; t <= 3; t++) k.box(x + s * 1.19, 1.16 + j * 1.81, 5.3 + t * 0.85, 0.1, 1.75, 0.09, ink)
    }
}
export function districtModel(k: Kit, kind: Site, r: R) {
  const w = siteSize[kind]
  if (kind !== 'depot' && kind !== 'marina') {
    k.add('round', 0, 0.067, 0, w, 0.14, w, 0xa2c681, 8)
    k.box(0, 0.158, w / 2, 3.27, 0.074, Math.max(4, 2 * (sites[kind].gap - 4.35)), path)
  }
  if (kind === 'campus') academy(k, r)
  if (kind === 'lab') innovation(k, r)
  if (kind === 'market') oldTown(k, r)
  if (kind === 'lake') lakeside(k, r)
  if (kind === 'marina') marina(k, r)
  if (kind === 'depot') logistics(k)
}
