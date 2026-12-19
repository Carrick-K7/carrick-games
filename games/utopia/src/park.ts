import * as T from 'three'
import { Kit, ink, cream, glass, iron, gold, paper, custom, labels, sign } from './kit.ts'
import { sin, cos, pi, TAU, rand } from './math.ts'
import { beachOutline } from './places.ts'
import { palm, grass } from './botany.ts'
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
  k.at().add(strand, 0, -1.47, 0, 1, 1, 1, 0xf3dbab, 19)
  for (let i = 0; i < 177; i++) {
    k.box(63 + i * 0.51, 0.052, 88, 0.48, 0.106, 3, i % 3 === 1 ? 0xd6a777 : 0xddb185)
    if (i < 58) k.box(94, 0.053, 88 + i * 0.48, 3, 0.115, 0.45, 0xd7ac7e)
  }
  for (let j = 0; j < 3; j++) shop(k, 72 + j * 8.2, 83.11, [red, aqua, brass][j], j)
  for (let i = 0; i < 14; i++) {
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
    [154, 99],
    [159, 111],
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
