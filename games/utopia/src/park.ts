import * as T from 'three'
import { Kit, ink, cream, glass, iron, gold, paper, custom, labels, sign } from './kit.ts'
import { sin, cos, pi, TAU, rand } from './math.ts'
import { parkArt } from './parkArt.ts'
import { beachOutline } from './places.ts'
import { palm, grass, shrub } from './botany.ts'
import { arena, carousel, pony, Rides } from './rides.ts'
const red = 0xe45844,
  aqua = 0x209caa,
  brass = 0xe5a253,
  wood = 0xcd9059
const tent = custom(new T.CylinderGeometry(0.027, 0.5, 1, 5, 1, false, 0, pi / 8 + 0.003))
const star = custom(
  new T.ExtrudeGeometry(
    new T.Shape(
      Array.from({ length: 10 }, (_, i) => {
        const a = pi / 2 + i * pi * 0.2,
          r = i % 2 ? 0.47 : 1
        return new T.Vector2(r * cos(a), r * sin(a))
      }),
    ),
    { depth: 0.24, bevelSegments: 1, bevelSize: 0.052, bevelThickness: 0.052 },
  ).translate(0, 0, -0.12),
)
const strand = custom(
  new T.ExtrudeGeometry(new T.Shape(beachOutline.map(([x, z]) => new T.Vector2(x, -z))), {
    depth: 0.9,
    bevelThickness: 0.59,
    bevelSize: 2.26,
    bevelSegments: 6,
  }).rotateX(-pi / 2),
)
function canopy(k: Kit, x: number, y: number, z: number, w: number, h: number, paint: number) {
  for (let i = 0; i < 16; i++) k.add(tent, x, y, z, w, h, w, i % 2 ? cream : paint, 0, (i * pi) / 8)
}
function parasol(k: Kit, x: number, z: number, paint: number, dir: number) {
  k.at(x, 0.03, z, dir)
  k.cyl(0, 1, 0, 0.09, 2.06, wood)
  canopy(k, 0, 2.25, 0, 3.61, 0.94, paint)
  k.ball(0, 2.77, 0, 0.22, 0.23, 0.22, gold)
  for (const side of [-1, 1]) {
    k.add('round', side * 0.89, 0.19, 0.77, 0.84, 0.19, 2.25, cream)
    k.box(side * 0.89, 0.297, 0.96, 0.77, 0.035, 1.64, paint)
    k.add('b', side * 0.89, 0.54, -0.11, 0.83, 0.14, 0.98, cream, 0, 0.0, 0.69)
    for (const z of [0, 1.38]) k.box(side * 0.89, 0.09, z, 0.67, 0.18, 0.12, wood)
  }
}
function shop(k: Kit, x: number, z: number, paint: number, i: number) {
  k.at(x, 0.01, z)
  k.add('round', 0, 1.6, 0, 6.16, 3.17, 4.29, cream)
  k.box(0, 1.79, 2.14, 5.35, 1.77, 0.24, glass, [1, 5, 1, i])
  k.box(0, 1, 2.42, 5.71, 0.21, 0.82, wood)
  k.box(0, 3.11, 0, 6.5, 0.29, 4.5, paint)
  k.box(0, 3.58, 0, 6.6, 0.35, 4.6, paper)
  for (let j = -5; j <= 5; j++) {
    k.add('b', j * 0.56, 2.84, 2.74, 0.565, 0.17, 1.56, j % 2 ? cream : paint, 0, 0, 0.32)
    k.ball(j * 0.56, 2.55, 3.43, 0.556, 0.42, 0.25, j % 2 ? cream : paint)
  }
  k.box(0, 4.05, 1.67, 4.59, 1, 0.26, paint)
  sign(k, 0, 4.05, 1.835, 4.24, 0.88, paint, labels.indexOf(['冰果小屋', '浪花商店', '椰子汽水'][i]))
}
export function seaside(k: Kit) {
  const r = rand(956)
  southEnd(k)
  k.at().add(strand, 0, -1.47, 0, 1, 1, 1, 0xf3dbab, 19)
  for (let i = 0; i < 177; i++) {
    k.box(63 + i * 0.51, 0.052, 88, 0.48, 0.106, 3, i % 3 === 1 ? 0xd6a777 : 0xddb185)
    if (i < 58) k.box(94, 0.053, 88 + i * 0.48, 3, 0.115, 0.45, 0xd7ac7e)
  }
  for (let j = 0; j < 3; j++) shop(k, 72 + j * 8.2, 83.11, [red, aqua, brass][j], j)
  for (let i = 0; i < 13; i++) {
    const x = 65 + i * 6.7,
      z = 111.56 + 9.1 * sin((i / 13) * pi) + 1.23 * sin(i * 2)
    parasol(k, x, z, [red, 0xffae29, aqua, 0x3b78b4][i % 4], 0.5 * sin(i))
  }
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 4; i++)
      parasol(k, 139 + j * 8.3, 94 + i * 5.66, [aqua, red, brass][(j + i) % 3], 1.32 + sin(i) * 0.21)
  k.at()
  for (const [x, z] of [
    [60, 96],
    [62, 103],
    [67, 92],
    [96, 86],
    [109, 84],
    [124, 83],
    [135, 84],
    [141, 121],
    [133, 114],
    [98, 115],
  ]) {
    for (let j = 0; j < 3; j++) {
      const a = r() * TAU
      palm(k, x + cos(a) * 2, z + sin(a) * 2, 3.6 + r() * 3.55, r)
      for (let u = 0; u < 5; u++)
        grass(k, x + r() * 5 - 2.5, 0, z + r() * 3 - 1.5, 0.8 + r(), 0.34 + 0.31 * r(), r() * pi)
    }
  }
  k.at(94, 0.1, 89)
  for (const x of [-3.12, 3.12]) {
    k.cyl(x, 2.59, 0, 0.48, 5.2, aqua)
    k.cyl(x, 0.58, 0, 0.82, 1.18, paper)
    k.ball(x, 5.48, 0, 0.92, 0.94, 0.92, gold, 9)
  }
  k.add('round', 0, 4.68, 0, 7.16, 1.74, 0.52, 0x1e708b)
  for (const s of [-1, 1])
    sign(k, 0, 4.69, s * 0.28, 6.68, 1.48, 0x1e708b, labels.indexOf('南湾乐园'), s < 0 ? pi : 0)
  k.add(star, 0, 5.96, 0, 0.84, 0.84, 0.69, gold, 3)
  k.at(carousel.x, 0, carousel.z)
  k.add('disc', 0, 0.17, 0, 16.2, 0.31, 16.2, 0xb57445)
  k.add('disc', 0, 0.39, 0, 15.3, 0.21, 15.3, cream)
  k.cyl(0, 3.06, 0, 3.61, 5.2, red)
  for (let i = 0; i < 12; i++) {
    const a = (i * TAU) / 12
    k.box(sin(a) * 1.82, 3, cos(a) * 1.82, 0.78, 4, 0.13, glass, [1, 1, 2, i], a)
    k.rod(0, 5.69, 0, 7.62 * sin(a), 5.69, 7.62 * cos(a), 0.147, brass)
  }
  k.add('disc', 0, 5.95, 0, 15.89, 0.58, 15.89, 0x247684, 21)
  k.add('disc', 0, 6.21, 0, 16.13, 0.15, 16.13, brass)
  canopy(k, 0, 8, 0, 16.4, 3.62, red)
  k.cyl(0, 10.69, 0, 0.19, 2.19, brass)
  k.add(star, 0, 11.74, 0, 0.98, 0.98, 0.93, gold, 3)
  for (let j = 0; j < 56; j++) {
    const a = (j * TAU) / 56
    k.ball(7.94 * sin(a), 5.95, 7.94 * cos(a), 0.233, 0.23, 0.233, 0xffd383, 9)
    k.ball(7.66 * sin(a), 0.381, 7.66 * cos(a), 0.151, 0.138, 0.151, gold, 9)
  }
  k.at(arena.x, 0, arena.z)
  k.add('round', 0, 0.086, 0, 30.67, 0.179, 21.6, 0xc46b48)
  k.add('round', 0, 0.194, 0, 29.98, 0.094, 20.9, cream)
  k.add('round', 0, 0.251, 0, 28.23, 0.044, 19.23, 0x428e98, 21)
  for (let i = -3; i <= 3; i++)
    for (let j = -2; j <= 2; j++)
      if ((i + j) % 2 === 0) k.box(i * 4, 0.276, j * 3.8, 3.97, 0.009, 3.77, 0x509ea3, 21)
  for (const s of [-1, 1]) {
    for (let j = -7; j <= 7; j++) {
      k.add('round', j * 1.922, 0.63, 10 * s, 1.915, 0.75, 0.86, j % 2 ? (s === 1 ? red : 0xdf6c41) : cream)
      k.ball(j * 1.922, 1.03, 10 * s, 0.19, 0.16, 0.19, gold, 9)
    }
    for (let j = -5; j <= 5; j++)
      k.add('round', 14.45 * s, 0.63, j * 1.83, 0.83, 0.75, 1.81, j % 2 ? cream : red)
    for (const a of [-1, 1]) {
      k.cyl(14.45 * s, 2.54, 10 * a, 0.17, 5.12, iron)
      k.ball(14.45 * s, 5.26, 10 * a, 0.63, 0.63, 0.63, gold, 9)
    }
  }
  k.at()
}
export function amuse(k: Kit, rides: Rides, t: number) {
  for (let i = 0; i < 10; i++) {
    const p = pony(t, i),
      coat = [paper, 0xb6724d, cream, 0xf1af63, 0x77c6c6][i % 5]
    k.at(p.x, p.y, p.z, p.a)
    k.cyl(0, 3.01 - p.y, 0, 0.091, 5.37, brass)
    k.ball(0, 0, 0, 1.72, 0.78, 0.64, coat)
    k.add('round', 0, 0.321, 0, 0.8, 0.21, 0.73, i % 2 ? red : aqua)
    k.add('orb', 0.67, 0.49, 0, 0.47, 1.26, 0.47, coat, 0, 0, 0, -0.38)
    k.ball(0.99, 0.87, 0, 0.88, 0.49, 0.45, coat)
    k.ball(-0.91, -0.22, 0, 0.34, 0.91, 0.31, brass)
    k.ball(0.53, 0.66, 0, 0.36, 0.94, 0.46, brass)
    for (const a of [-1, 1]) {
      k.add('cone', 0.8, 1.14, 0.134 * a, 0.145, 0.37, 0.145, coat)
      k.ball(1, 0.91, 0.22 * a, 0.087, 0.09, 0.043, ink)
      for (const b of [-1, 1]) {
        k.rod(0.47 * a, -0.11, 0.18 * b, 0.81 * a, -0.56, 0.22 * b, 0.17, coat)
        k.ball(0.84 * a, -0.61, 0.22 * b, 0.29, 0.214, 0.211, ink)
      }
    }
  }
  for (const [i, c] of rides.cars.entries()) {
    k.at(c.x, 0.3, c.z, c.a)
    k.add('disc', 0, 0.29, 0, 2.44, 0.44, 2.12, ink)
    k.add('round', 0, 0.65, 0, 2.11, 0.55, 1.81, c.paint, 21)
    k.add('round', -0.149, 0.94, 0, 1.129, 0.21, 1.35, ink)
    k.add('round', -0.67, 1.17, 0, 0.31, 0.66, 1.26, 0x233f51)
    k.cyl(-0.95, 1.4, 0, 0.063, 2.04, iron)
    k.ball(-0.95, 2.46, 0, 0.242, 0.252, 0.252, c.paint, 9)
    for (const s of [-1, 1]) k.ball(1.026, 0.69, s * 0.564, 0.122, 0.23, 0.28, cream, 9)
    k.ball(-0.19, 1.32, 0, 0.56, 0.7, 0.6, cream)
    k.ball(-0.12, 1.79, 0, 0.62, 0.63, 0.61, 0xf4bf95)
    k.ball(-0.14, 1.96, 0, 0.655, 0.369, 0.64, c.paint)
    k.add('ring', 0.41, 1.17, 0, 0.58, 0.58, 1, ink, 0, pi / 2, 0.65)
    if (!i && rides.mode === 'bumper')
      k.add('cone', 0, 3 + sin(t * 4) * 0.17, 0, 0.83, 0.82, 0.83, 0xfffcdf, 3, 0, pi)
  }
  if (rides.mode === 'bumper' && rides.score < 8) {
    const s = rides.star
    k.at(s.x, 1.39 + 0.27 * sin(t * 3), s.z)
    k.add(star, 0, 0, 0, 1.19, 1.19, 1.25, 0xffbc28, 3, 0, -1.065, 0.24 * sin(t * 2))
    k.add('ring', 0, -0.96, 0, 2.34, 2.34, 1.3, 0xffdd65, 9, 0, pi / 2)
  }
  k.at()
}

function southEnd(k: Kit) {
  const r = rand(721)
  parkArt(k)
  // Raised timber promenades, with intermittent clusters of shade at the junctions.
  function walk(x: number, z: number, X: number, Z: number, w = 3.4) {
    const len = Math.hypot(X - x, Z - z),
      a = Math.atan2(z - Z, X - x)
    k.at(x, 0, z, a)
    k.box(len * 0.5, 0.051, 0, len, 0.077, w + 0.16, 0xb6926c)
    for (let i = 0; i < len; i += 0.62) k.box(i, 0.083, 0, 0.59, 0.051, w, r() > 0.51 ? 0xf0c492 : 0xeab988)
    for (const s of [-1, 1]) {
      k.box(len * 0.5, 0.127, s * w * 0.5, len, 0.06, 0.11, cream)
      for (let j = 5; j < len - 3; j += 9) {
        k.cyl(j, 0.68, s * (w * 0.5 + 0.25), 0.147, 1.33, ink)
        k.cyl(j, 1.4, s * (w * 0.5 + 0.25), 0.242, 0.38, cream, 9)
        k.cyl(j, 1.62, s * (w * 0.5 + 0.25), 0.28, 0.072, ink)
      }
    }
  }
  walk(94, 115, 95, 130)
  walk(95, 130, 67, 156)
  walk(67, 156, 85, 182)
  walk(95, 130, 143, 134)
  walk(143, 134, 124, 170)
  walk(124, 170, 85, 182)
  walk(143, 134, 149, 152)
  walk(149, 152, 185, 148)
  walk(185, 148, 185, 142)
  walk(176, 149, 176, 190)
  walk(124, 170, 122, 189)
  walk(85, 182, 122, 189)
  walk(122, 189, 176, 190)
  walk(176, 190, 230, 188)
  walk(152, 190, 151, 179)
  walk(197, 190, 197, 185)
  walk(99, 178, 98, 168)
  // Scalloped festoon lights strung between the promenade posts.
  for (let b = 0; b < 11; b++) {
    const x = 84 + b * 12
    k.at()
    k.cyl(x, 1.94, 192.7, 0.106, 3.76, ink)
    k.cyl(x, 3.865, 192.7, 0.211, 0.17, brass)
    if (b === 10) continue
    let last = 3.79
    for (let j = 1; j <= 10; j++) {
      const y = 3.79 - 0.99 * sin((pi * j) / 10)
      k.rod(x + (j - 1) * 1.2, last, 192.7, x + j * 1.2, y, 192.7, 0.025, ink)
      k.ball(x + j * 1.2, y - 0.122, 192.7, 0.175, 0.231, 0.175, j % 3 === 0 ? 0x84e4db : 0xffcf89, 9)
      last = y
    }
  }
  for (const [x, z] of [
    [65, 131],
    [57, 155],
    [63, 172],
    [71, 185],
    [86, 143],
    [114, 150],
    [133, 128],
    [141, 145],
    [125, 182],
    [165, 182],
    [222, 180],
    [234, 146],
    [239, 131],
    [242, 110],
    [221, 88],
    [197, 85],
    [177, 87],
    [226, 161],
    [171, 160],
    [106, 139],
    [131, 157],
    [132, 182],
    [209, 153],
    [82, 132],
    [61, 192],
    [198, 193],
    [213, 197],
  ]) {
    k.at()
    k.add('disc', x, 0.065, z, 7.45, 0.115, 5.84, 0xb3c870, 8)
    for (let j = 0; j < 3; j++) {
      const a = j * 2.1 + r()
      palm(k, x + 2 * cos(a), z + sin(a) * 1.65, 4.75 + r() * 3.31, r)
      shrub(k, x + cos(a), z + sin(a), 1.3 + r() * 1.7, r)
    }
  }
  for (let j = 0; j < 3; j++) {
    const x = [89, 149, 220][j],
      z = [204, 204, 201][j]
    walk(x, j === 0 ? 183 : 189, x, z)
    shop(k, x - 5.6, z - 4.2, [aqua, red, brass][j], j)
    k.at(x - 5.6, 0, z - 4.2)
    sign(k, 0, 3.28, 1.96, 5.24, 1.01, ink, labels.indexOf(['珊瑚礁浮潜', '白浪冲浪社', '摩托艇码头'][j]))
    for (let i = -4; i < 5; i++)
      if (i !== 0 && !(j === 2 && i > 1)) {
        parasol(
          k,
          x + i * 5.7 + r(),
          z + 3.93 + Math.sin(i * 0.6) * 2.68,
          [aqua, red, brass, 0x4784b7][(i + 4) % 4],
          0.48 * sin(i),
        )
      }
  }
  for (let i = 0; i < 12; i++) parasol(k, 61 + r() * 5, 112 + 7.1 * i, [red, aqua, brass][i % 3], 1.4)
  for (let i = 0; i < 9; i++) parasol(k, 237 + r() * 3, 124 + 6.6 * i, [brass, aqua, red][i % 3], -1.2)
  for (let j = 0; j < 3; j++) shop(k, 151 + j * 8, 156, [aqua, red, brass][j], j)
  for (const [X, Z] of [
    [58, 172],
    [73, 140],
    [82, 126],
    [116, 144],
    [126, 127],
    [138, 178],
    [177, 199],
    [214, 159],
    [228, 168],
    [116, 200],
    [81, 193],
    [186, 88],
    [213, 90],
    [145, 86],
    [237, 101],
    [138, 163],
    [235, 184],
    [190, 155],
  ]) {
    k.at(X, 0.042, Z, r() * pi)
    k.add('disc', 0, 0.052, 0, 8.6, 0.106, 5.06, cream)
    k.add('disc', 0, 0.13, 0, 8.22, 0.134, 4.76, 0x9fc574, 8)
    for (let j = 0; j < 18; j++) {
      const a = r() * TAU
      grass(k, cos(a) * 3.55, 0.19, sin(a) * 1.89, 1.4, 0.51 + r() * 0.5, r() * pi)
    }
    k.at()
    for (let i = -1; i <= 1; i++) shrub(k, X + 1.49 * i, Z + sin(i), 1.95 + r(), r, 0.15)
    palm(k, X, Z, 3.49 + r() * 2.76, r)
  }
  k.at()
}
