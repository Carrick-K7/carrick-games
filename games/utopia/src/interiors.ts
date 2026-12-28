import { cafeDesk, cafeWindows } from './cafeSeating.ts'
import { cafeFinish } from './cafeSurface.ts'
import { finish } from './finishes.ts'
import { shopfront } from './storefront.ts'
import { cafeArt } from './cafeArt.ts'
import { clinic } from './living.ts'
import { dwelling, unit } from './units.ts'
import { lotAngle } from './curves.ts'
// Walkable interiors are part of the street mesh. The doors and windows look out
// on the same simulation as the rest of the city, including rain and traffic.
import { design } from './designs.ts'
import { shops } from './shops.ts'
import { labels, Kit, cream, ink, iron, paper, glass, gold, sign } from './kit.ts'
import { pi, cos, sin, rand, type Point } from './math.ts'
import { built, civic, type Lot } from './city.ts'
const walnut = 0x965738,
  maple = 0xdcaa6d,
  pine = 0x276460,
  jade = 0x43867d,
  brick = 0xb75843
export const room = (l: Lot) =>
  built(l) && (civic(l.kind) || l.kind === 'shop' || l.kind === 'library' || l.kind === 'clinic' || dwelling(l))
export const depth = (l: Lot) => (l.kind === 'library' ? 5.8 : dwelling(l) ? unit(l).front : 2.18)
export function local(l: Lot, p: Point) {
  const a = lotAngle(l),
    x = p.x - l.x,
    z = p.z - l.z
  return { x: x * cos(a) - z * sin(a), z: x * sin(a) + z * cos(a) }
}
export function street(l: Lot, x: number, z: number) {
  const a = lotAngle(l)
  return { x: l.x + x * cos(a) + z * sin(a), z: l.z - x * sin(a) + z * cos(a) }
}
export const tables = (library: boolean) => (library ? [-4.41, -2.16, 2.16, 4.41] : [-1.77, 1.77])
export function walkable(l: Lot, x: number, z: number, index?: number, upstairs = false) {
  if (dwelling(l)) {
    const u = unit(l, index ?? (l.kind === 'flats' ? Math.max(0, Math.floor((x + 3.83) / unit(l).w)) : 0))
    const dx = (x - u.x) * u.mirror,
      back = u.front - z,
      R = u.w / 2
    if (Math.abs(dx) > R - 0.19 || back < 0.17 || back > u.depth - 0.19) return false
    if (upstairs)
      return !(
        (dx < -R + 0.89 && back > 1.08 && back < 3.31) ||
        (dx > R - 1.323 && back > 1.37 && back < 3.57) ||
        (Math.abs(dx) < 0.61 && back > 3.93) ||
        (dx < -R + 0.55 && back > 3.74)
      )
    return !(
      (!u.row && dx > 0.68 && dx < 2.23 && back < 0.7) ||
      (dx > R - 0.87 && back < 3.11) ||
      (dx < -R + 0.57 && back > 1.25 && back < 3.41) ||
      (Math.abs(back - 3.49) < 0.13 && Math.abs(dx) > 0.4) ||
      (dx > R - 1.03 && back > 3.82)
    )
  }
  const lib = l.kind === 'library',
    d = depth(l)
  if (Math.abs(x) > (lib ? 6.41 : 2.86) || z < -d + 0.32 || z > d - 0.19) return false
  if (lib) {
    if (Math.abs(x) < 1.42 && Math.abs(z + 1.76) < 0.82) return false
    if (z < -4.76 || (Math.abs(x) > 5.82 && z < 3.25)) return false
    if (z < 1.61 && Math.abs(Math.abs(x) - 2.87) < 0.65) return false
  } else if ((z < -0.42 && x < 1.06) || z < -1.31) return false
  if (l.kind === 'hospital' && x>2.32 && z<.22) return false
  if (l.kind === 'fire' && x>1.83 && z< -1.2) return false
  const tz = d - 0.83
  for (const t of tables(lib)) if (Math.abs(t - x) < 0.675 && z > tz - 1.02) return false
  return true
}
function plant(k: Kit, x: number, z: number, y = 0.203) {
  k.cyl(x, y + 0.19, z, 0.39, 0.38, brick)
  k.cyl(x, y + 0.38, z, 0.445, 0.08, cream)
  for (let j = 0; j < 7; j++) {
    const a = j * 2.4
    k.add(
      'orb',
      x + 0.134 * cos(a),
      y + 0.54 + j * 0.027,
      z - 0.134 * sin(a),
      0.16,
      0.55,
      0.144,
      j % 2 ? 0x5c914d : 0x4e9a71,
      4,
      a,
      0,
      -0.77,
    )
  }
}
function lamp(k: Kit, x: number, z: number, h: number) {
  k.cyl(x, h - 0.24, z, 0.021, 0.5, ink)
  k.add('cone', x, h - 0.578, z, 0.431, 0.221, 0.431, pine)
  k.cyl(x, h - 0.71, z, 0.352, 0.06, 0xffd180, [10, 1])
}
function desk(k: Kit, x: number, z: number, lib: boolean, style: number) {
  if (!lib && style === 0) return cafeDesk(k, x, z)
  k.box(x, 0.635, z, 1.21, 0.081, 0.622, maple)
  k.box(x, 0.562, z, 1.087, 0.079, 0.541, walnut)
  k.box(x, 0.422, z - 0.627, 0.49, 0.06, 0.465, jade)
  k.box(x, 0.631, z - 0.83, 0.49, 0.481, 0.081, pine)
  for (const j of [-1, 1]) {
    k.box(x + j * 0.46, 0.376, z, 0.061, 0.381, 0.48, ink)
    k.box(x + j * 0.19, 0.3, z - 0.627, 0.043, 0.224, 0.41, walnut)
  }
  if (style && style !== 3) display(k, x, 0.68, z, style)
  else if (lib || style === 3) {
    for (const side of [-1, 1]) {
      k.add('b', x + side * 0.145, 0.702, z, 0.284, 0.053, 0.353, brick, 0, 0, 0, side * 0.12)
      k.add('b', x + side * 0.14, 0.723, z, 0.277, 0.036, 0.34, paper, 0, 0, 0, side * 0.12)
      for (let j = -2; j <= 2; j++)
        k.add('b', x + side * 0.14, 0.744, z + 0.05 * j, 0.196, 0.003, 0.007, iron, 0, 0, 0, side * 0.12)
    }
  } else {
    k.cyl(x - 0.18, 0.695, z, 0.34, 0.031, paper)
    k.cyl(x - 0.18, 0.788, z, 0.196, 0.162, cream)
    k.cyl(x - 0.18, 0.872, z, 0.162, 0.011, 0x5f301a)
    k.add('ring', x - 0.278, 0.793, z, 0.124, 0.135, 0.72, cream)
    k.ball(x - 0.179, 0.88, z, 0.082, 0.006, 0.041, cream)
    k.cyl(x + 0.218, 0.695, z, 0.359, 0.025, cream)
    for (let j = -2; j <= 2; j++)
      k.ball(x + 0.218 + j * 0.043, 0.739, z + 0.016 * j * j, 0.089, 0.088, 0.172, j % 2 ? 0xd6893b : maple)
  }
}
function books(k: Kit, x: number, z: number, w: number, h: number, seed: number) {
  const r = rand(seed)
  k.box(x, h === 1 ? 0.418 : 1.03, z, w, h === 1 ? 0.408 : 1.68, 0.261, walnut)
  const colors = [brick, cream, pine, maple, 0x5989ac, 0xf4ab66, 0x8b9c69]
  for (let n = 0; n < h; n++) {
    k.box(x, 0.229 + n * 0.361, z, w + 0.06, 0.05, 0.442, maple)
    for (let j = 0.13; j < w - 0.086; j += 0.135) {
      const d = 0.18 + r() * 0.13
      if (r() > 0.12)
        k.box(x - w / 2 + j, 0.247 + n * 0.361 + d / 2, z, 0.114, d, 0.39, colors[Math.floor(r() * 7)])
    }
  }
}
function display(k: Kit, x: number, y: number, z: number, i: number, trayDepth = 0.415) {
  if (i === 3) {
    for (let j = 0; j < 4; j++)
      k.box(x, y + 0.042 + j * 0.078, z, 0.5, 0.072, 0.33, [pine, brick, maple, cream][j])
    return
  }
  k.box(x, y + 0.023, z, 0.81, 0.042, trayDepth, i === 7 ? ink : maple)
  if (i === 2) {
    k.cyl(x, y + 0.139, z, 0.235, 0.245, cream)
    for (let j = 0; j < 7; j++) {
      const X = x + 0.145 * cos(j * 2.4),
        Z = z + 0.12 * sin(j * 2.4),
        Y = y + 0.38 + j * 0.028
      k.rod(x, y + 0.18, z, X, Y, Z, 0.018, 0x538342)
      k.ball(X, Y, Z, 0.125, 0.14, 0.149, [0xf37f64, 0xffd171, 0xf9c4c5][j % 3])
    }
  } else if (i === 7) {
    k.add('disc', x, y + 0.066, z, 0.39, 0.042, 0.39, 0x1d2634)
    k.cyl(x, y + 0.094, z, 0.13, 0.024, 0xe39e61)
    k.box(x + 0.3, y + 0.1, z, 0.026, 0.04, 0.3, iron)
  } else if (i === 5 || i === 6) {
    for (const s of [-1, 1]) {
      k.cyl(x + s * 0.186, y + 0.143, z, i === 5 ? 0.332 : 0.186, 0.18, i === 5 ? cream : jade)
      k.cyl(x + s * 0.186, y + 0.24, z, i === 5 ? 0.31 : 0.153, 0.01, i === 5 ? 0xe1af5b : 0x92a45e)
    }
    if (i === 5)
      for (const j of [-1, 1])
        k.rod(x - 0.16 + j * 0.032, y + 0.2, z, x - 0.3 + j * 0.04, y + 0.55, z, 0.016, walnut)
    else k.ball(x, y + 0.2, z, 0.262, 0.3, 0.266, pine)
  } else {
    for (let a = -1; a <= 1; a++)
      for (const s of [-1, 1])
        k.ball(
          x + a * 0.241,
          y + 0.119,
          z + s * 0.094,
          0.214,
          i === 1 ? 0.13 : 0.19,
          0.166,
          i === 1
            ? a
              ? 0xebaa54
              : 0xb86938
            : i === 4
              ? [0xa8b441, 0xf79a25, 0xe95031][a + 1]
              : [0xa1d1b1, 0xf9cfbf, cream][a + 1],
        )
  }
}
function counter(k: Kit, i: number, short = false) {
  // Preserve the public edge. Leave room for a full stride and arm swing
  // between the staff side and the shelves, including the turn at the till.
  k.box(-0.916, 0.525, -0.79, 3.78, 0.682, 0.342, i ? shops[i].color : pine)
  k.box(-0.916, 0.892, -0.79, 3.91, 0.09, 0.443, maple)
  if (short) {
    k.box(0, 0.39, -1.981, 5.73, 0.45, 0.341, walnut)
    for (const s of [-1, 1]) {
      for (let j = -2; j <= 2; j++) {
        k.cyl(s * 1.85 + 0.202 * j, 0.696, -1.97, 0.153, 0.154, j % 2 ? cream : maple)
        k.cyl(s * 1.85 + 0.202 * j, 0.786, -1.97, 0.162, 0.035, pine)
      }
    }
    k.box(0.52, 1.081, -0.81, 0.418, 0.278, 0.095, ink)
    k.box(0.52, 1.081, -0.869, 0.361, 0.222, 0.036, 0xa4cfca)
    return
  }
  k.box(0, 1.45, -2.04, 5.86, 1.69, 0.079, walnut)
  if (i) {
    sign(k, 0, 1.81, -1.951, 1.88, 0.49, shops[i].color, labels.indexOf(shops[i].name))
    for (const s of [-1, 1])
      for (const h of [1.02, 1.68]) {
        k.box(1.956 * s, h, -1.825, 1.781, 0.06, 0.406, maple)
        if (i === 7) {
          for (const j of [-1, 0, 1]) {
            k.box(1.956 * s + j * 0.543, h + 0.31, -1.83, 0.51, 0.51, 0.08, [brick, pine, maple][j + 1])
            k.add('disc', 1.956 * s + j * 0.543, h + 0.31, -1.775, 0.399, 0.03, 0.399, 0x202030, 0, 0, pi / 2)
            k.add('c', 1.956 * s + j * 0.543, h + 0.31, -1.75, 0.122, 0.02, 0.122, cream, 0, 0, pi / 2)
          }
        } else if (i === 3) {
          for (let j = -7; j <= 7; j++) {
            const a = 0.34 + 0.092 * sin(j * 31)
            k.box(
              1.956 * s + 0.109 * j,
              h + 0.03 + a * 0.5,
              -1.825,
              0.098,
              a,
              0.269,
              [jade, brick, maple, cream][(j + 8) % 4],
            )
          }
        } else display(k, 1.956 * s, h + 0.03, -1.812, i, 0.372)
      }
    for (const u of [-2.212, 0.365]) display(k, u, 0.94, -0.79, i)
    return
  }
  sign(k, 0, 1.77, -1.957, 1.84, 0.46, pine, 23)
  for (const j of [-1, 1]) {
    k.box(1.967 * j, 1.382, -1.856, 1.53, 0.064, 0.29, maple)
    k.box(1.967 * j, 1.836, -1.856, 1.53, 0.064, 0.29, maple)
    for (let n = 0; n < 6; n++) {
      k.cyl(1.967 * j - 0.59 + 0.234 * n, 1.52, -1.83, 0.162, 0.179, n % 2 ? cream : gold)
      k.cyl(1.967 * j - 0.59 + 0.234 * n, 1.956, -1.83, 0.166, 0.18, n % 3 ? brick : cream)
    }
  }
  k.add('round', -1.84, 1.116, -0.91, 0.872, 0.363, 0.405, iron)
  k.box(-1.84, 1.226, -0.704, 0.788, 0.083, 0.064, ink)
  k.box(-1.84, 1.08, -0.696, 0.772, 0.177, 0.046, 0x435765)
  k.box(-1.84, 0.974, -0.633, 0.789, 0.042, 0.166, ink)
  for (const i of [-1, 1]) {
    const x = -1.84 + 0.176 * i
    k.cyl(x, 1.157, -0.631, 0.105, 0.065, iron)
    k.rod(x, 1.144, -0.61, x + 0.063, 1.144, -0.51, 0.031, ink)
    k.cyl(x, 1.041, -0.623, 0.097, 0.083, cream)
    k.ball(x, 1.227, -0.666, 0.034, 0.032, 0.02, i > 0 ? 0x68c0b1 : gold, 9)
  }
  k.box(0.731, 1.013, -0.911, 0.14, 0.17, 0.095, ink)
  k.add('b', 0.731, 1.154, -0.931, 0.344, 0.21, 0.033, pine, 0, 0, -0.21)
  for (const x of [0.638, 0.719, 0.8]) k.box(x, 1.145, -0.902, 0.044, 0.056, 0.012, cream)
  for (let i = 0; i < 9; i++) k.box(-2.713 + i * 0.126, 0.527, -0.609, 0.057, 0.563, 0.025, jade)
  for (let i = 0; i < 3; i++) k.cyl(-2.04 + 0.2 * i, 1.362, -0.91, 0.13, 0.132, cream)
  for (let i = 0; i < 4; i++) {
    k.box(-0.39 + i * 0.14, 0.529, -0.603, 0.065, 0.563, 0.045, 0x487f75)
    k.cyl(-0.374 + i * 0.24, 0.964, -0.815, 0.209, 0.049, cream)
    k.ball(-0.374 + i * 0.24, 1.03, -0.815, 0.18, 0.139, 0.179, i % 2 ? 0xfdb15d : brick)
  }
  plant(k, 2.44, -1.65)
}
export function roomFront(
  k: Kit,
  l: Lot,
  w: number,
  h: number,
  col: number,
  section?: { rear: boolean; right: boolean; left: boolean },
) {
  const lib = l.kind === 'library',
    d = depth(l),
    X = w / 2,
    cafe = l.kind === 'shop' && !design(l)
  if (!section) {
    k.box(0, 0.195, 0, w, 0.047, d * 2, maple, cafe ? [cafeFinish.floor, 0, w, d * 2] : 0)
    k.box(0, h, 0, w, 0.165, 2 * d, cream, cafe ? finish.plaster : 0)
    k.box(0, h / 2, -d, w, h, 0.145, lib ? cream : pine)
    // A visitor carries an open umbrella to the right until crossing the
    // threshold. Clear the canopy as well as the narrower walking route.
    const jamb = l.kind === 'shop' ? 0.89 : 0.66
    for (const s of [-1, 1]) {
      const center = s * (X + jamb) * 0.5
      k.box(s * (X - 0.068), h / 2, 0, 0.136, h, d * 2, cream, cafe ? finish.plaster : 0)
      k.box(center, 0.304, d, X - jamb, 0.26, 0.154, walnut)
      k.box(center, h - 0.27, d, X - jamb, 0.56, 0.13, col)
      for (const p of [jamb + 0.02, X * 0.615, X - 0.09]) k.box(s * p, h / 2, d, 0.089, h, 0.113, pine)
      k.box(center, h - 0.661, d, X - jamb, 0.069, 0.1, pine)
      k.box(s * (jamb - 0.01), 1.044, d, 0.062, 1.681, 0.083, maple)
    }
    if (l.kind === 'shop') shopfront(k, design(l), w, d)
    else {
      k.box(0, h - 0.164, d + 0.105, w + 0.1, 0.51, 0.305, col)
      const signW = lib ? 5.4 : 3.09
      k.box(0, h - 0.244, d + 0.303, signW, 0.674, 0.111, pine)
      sign(k, 0, h - 0.244, d + 0.374, signW - 0.056, 0.61, lib || !design(l) ? pine : col, lib ? 20 : 21)
    }
  }
  k.near = true
  if (cafe && !section) cafeWindows(k, X, d, h)
  if (!section && !cafe) for (let t = -d + 0.34; t < d; t += 0.314) k.box(0, 0.219, t, w - 0.14, 0.004, 0.011, walnut)
  if (l.kind === 'clinic') {
    clinic(k, !!section && !section.rear)
    k.near = false
    return
  }
  for (const x of tables(lib)) {
    desk(k, x, d - 0.83, lib, lib ? 0 : design(l))
    if (!section) lamp(k, x, d - 1.031, h)
  }
  if (lib) {
    k.add('disc', 0, 0.233, -1.76, 4.32, 0.023, 3.55, jade)
    k.add('disc', 0, 0.247, -1.76, 4.11, 0.012, 3.35, pine)
    k.add('round', 0, 0.427, -1.76, 2.25, 0.348, 1.025, walnut)
    k.add('round', 0, 0.634, -1.76, 2.4, 0.08, 1.135, maple)
    for (const side of [-1, 1]) {
      for (let j = 0; j < 4; j++)
        k.box(
          side * 0.789,
          0.708 + j * 0.066,
          -1.76,
          0.383,
          0.063,
          0.529,
          [brick, cream, jade, ink][j],
          0,
          (j - 2) * 0.133,
        )
    }
    plant(k, 0, -1.76, 0.667)
    for (const s of [-1, 1]) {
      books(k, s * 3.07, -5.52, 5.29, section && !section.rear ? 1 : 4, l.seed + s)
      const base = k.base.clone()
      for (const x of [s * 2.87, s * 6.33]) {
        k.base.copy(base)
        const pos = street(l, x, -1.31)
        if (section) k.at(x, 0, -1.31, pi / 2)
        else k.at(pos.x, 0, pos.z, lotAngle(l) + pi / 2)
        books(k, 0, 0, 5.24, section && !(s < 0 ? section.left : section.right) ? 1 : 4, l.seed + 11)
      }
      k.base.copy(base)
      if (!section) lamp(k, s * 1.27, -1.18, h)
      plant(k, s * 5.89, 4.54)
    }
    if (!section || section.rear) sign(k, 0, 2.27, -5.62, 4.41, 0.629, pine, 20)
  } else {
    if (l.kind === 'shop' && !design(l)) {
      cafeArt(k, !section || section.rear, !!section, l.id)
      k.near = false
      return
    }
    k.base.elements[13] -= 0.107
    counter(k, design(l), !!section && !section.rear)
    k.base.elements[13] += 0.107
  }
  k.near = false
}
export function library(k: Kit, l: Lot) {
  k.add('round', 0, 0.095, 0, 15, 0.19, 15, 0xe2d3bb)
  for (let i = 0; i < 4; i++) k.box(0, 0.104, 7.793 + i * 0.57, 1.823, 0.186, 0.55, 0xe2d3bb)
  roomFront(k, l, 13.5, 3.12, 0xd69a63)
  for (let j = 0; j < 3; j++) {
    const w = 13.51 - j * 1.37,
      z = -j * 0.637,
      d = 11.85 - j * 1.321,
      y = 4.151 + j * 2.19
    k.add('round', 0, y, z, w, 2.16, d, 0x42808a, [1, 12 - j, 1, l.seed + j])
    k.add('round', 0, y + 1.057, z, w + 0.61, 0.34, d + 0.64, paper)
    k.box(0, y + 0.812, z + d / 2, w - 0.82, 0.07, 0.128, gold, 9)
    for (let i = -5; i <= 5; i++)
      k.box((i * (w - 0.84)) / 11, y, z + d / 2 + 0.047, 0.142, 1.97, 0.254, maple)
  }
  for (let j = -2; j <= 2; j++) k.add('b', j * 1.762, 9.906, -1.34, 1.62, 0.325, 6.97, glass, 0, 0, 0, 0.19)
  for (let s of [-1, 1]) plant(k, s * 5.79, 6.68)
}
export function site(k: Kit, l: Lot) {
  const g = l.growth!,
    h = (Math.floor(g.progress * 6) * l.h) / 6
  const accent = g.zone === 'home' ? 0x439d78 : g.zone === 'office' ? 0x507dba : 0xe89437
  k.add('round', 0, 0.134, 0, 8.48, 0.27, 8.48, 0xdbbf97)
  for (const j of [-1, 1]) {
    k.box(0, 0.454, j * 4.09, 8.28, 0.51, 0.106, accent)
    k.box(j * 4.09, 0.454, 0, 0.108, 0.51, 8.18, accent)
    for (let u = -4; u < 5; u++) k.box(u, 0.467, j * 4.14, 0.082, 0.644, 0.062, paper)
  }
  if (g.progress === 0) {
    for (const j of [-1, 1]) k.box(0, 0.297, 0, 4, 0.042, 0.32, cream, 0, (pi * j) / 2)
    return
  }
  for (let i = 0; i <= h; i += 1.5) {
    k.box(0, i + 0.32, 0, 5.64, 0.19, 5.84, 0xdce2dd)
    for (const x of [-2.59, 0, 2.59])
      for (const z of [-2.66, 2.66]) k.box(x, i + 0.99, z, 0.189, 1.5, 0.19, iron)
  }
  if (h > 1.55) k.box(0, h * 0.5, 0, 5.121, h, 5.337, 0x51968e, [1, 5, Math.ceil(h / 1.5), l.id])
  const y = h + 4.133
  for (let x of [3.15, 3.69]) for (let z of [-3.1, -2.55]) k.box(x, y * 0.5, z, 0.095, y, 0.095, 0xee9231)
  for (let i = 0; i < y - 0.43; i += 0.626) {
    k.rod(3.15, i, -2.54, 3.69, i + 0.626, -2.54, 0.061, 0xee9231, 0, 'b')
    k.rod(3.15, i + 0.626, -2.54, 3.69, i, -2.54, 0.061, gold, 0, 'b')
  }
  k.box(0.51, y, -2.81, 7.11, 0.349, 0.32, 0xf7ab29)
  k.box(3.08, y + 0.462, -2.8, 1.14, 0.712, 0.816, cream)
  k.box(2.84, y + 0.529, -2.8, 0.69, 0.412, 0.834, ink)
  k.rod(3.36, y + 1.172, -2.81, -2.49, y + 0.11, -2.81, 0.056, iron)
  k.box(-2.67, y - 1.044, -2.81, 0.046, 2.14, 0.053, ink)
  k.box(-2.67, y - 2.172, -2.81, 0.284, 0.278, 0.209, gold)
}
