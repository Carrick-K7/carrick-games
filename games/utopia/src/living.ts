// Local coordinates use metres / 2. A single set of full-detail, furnished
// rooms is needed at the camera. Tenancy and reservations live in the simulation.
import { type Kit, cream, iron, ink, paper, gold, sign } from './kit.ts'
import { unit, unitCount, homeSeat } from './units.ts'
import { stair, stairBack, stairY } from './homeMotion.ts'
import { rand } from './math.ts'
import type { Lot } from './city.ts'
import type { Simulation } from './simulation.ts'
import { lotAngle } from './curves.ts'

const oak = 0xc28656,
  teak = 0x865235,
  teal = 0x397168,
  milk = 0xfff1da,
  blue = 0x35638a
function cactus(k: Kit, x: number, y: number, z: number) {
  k.cyl(x, y + 0.106, z, 0.244, 0.212, 0xce7951)
  k.cyl(x, y + 0.209, z, 0.261, 0.04, cream)
  for (let j = 0; j < 5; j++)
    k.add(
      'orb',
      x + 0.095 * Math.sin(j * 3),
      y + 0.351,
      z + 0.078 * Math.cos(j * 3),
      0.114,
      0.36,
      0.128,
      j % 2 ? 0x82a04f : 0x426440,
      4,
      j * 2,
      0,
      0.47,
    )
}
function bed(k: Kit, x: number, y: number, z: number, w: number, c: number) {
  k.add('round', x, y + 0.119, z, w, 0.229, 1.334, teak)
  k.add('round', x, y + 0.28, z, w, 0.161, 1.31, paper)
  k.box(x, y + 0.373, z - 0.666, w + 0.04, 0.644, 0.069, oak)
  k.add('round', x, y + 0.37, z + 0.188, w + 0.02, 0.133, 0.969, c)
  k.box(x, y + 0.441, z - 0.175, w, 0.026, 0.186, milk)
  for (const a of [-1, 1]) k.ball(x + w * 0.214 * a, y + 0.401, z - 0.439, w * 0.404, 0.168, 0.278, paper)
}
function bookcase(k: Kit, x: number, y: number, z: number, seed: number, span = 1) {
  const r = rand(seed)
  k.box(x, y + 0.606, z, 0.263, 1.212, 1.06 * span, teak)
  for (let j = 0; j < 4; j++) {
    k.box(x, y + 0.027 + 0.301 * j, z, 0.317, 0.05, 1.073 * span, oak)
    for (let i = 0; i < 10; i++) {
      const h = 0.107 + 0.142 * r()
      k.box(
        x + 0.046,
        y + 0.057 + j * 0.301 + h / 2,
        z + (i * 0.1 - 0.461) * span,
        0.268,
        h,
        0.083 * span,
        [cream, teal, 0xe7994d, blue, 0xa45043][Math.floor(r() * 5)],
      )
    }
  }
}
export function household(
  k: Kit,
  w: Simulation,
  l: Lot,
  index: number,
  section?: { floor: number; right: boolean; rear: boolean },
) {
  const u = unit(l, index),
    s = u.mirror,
    R = u.w / 2,
    f = u.front,
    mid = f - u.depth / 2,
    family = w.people.filter((p) => p.home === l && p.id % unitCount(l) === u.j),
    kids = family.some((p) => p.age < 18),
    fav = family[0]?.hobby || '',
    music = /音乐|唱|琴/.test(fav) || l.seed % 3 === 1
  const c = [0x568785, 0xcb755a, 0x537799, 0x80a56e][(l.seed + index) % 4]
  const lit = w.rooms.light(l, u.j, w.minutes),
    lamp = lit ? 10 : 0
  if (section) k.at(-u.x, -1.84 * section.floor, -mid)
  else k.at(l.x, 0, l.z, lotAngle(l))
  const X = (a: number) => u.x + s * a
  // Paired front windows and a framed view across the actual garden.
  if (!section)
    for (const y of [0, 1.84]) {
      const width = u.w - 0.051, depth = u.depth - 0.043
      const start = stair.start, end = stairBack(11) + 0.09
      // Keep the landing intact, but leave headroom through the slab and trim.
      const cut = 0.74
      if (!y) k.box(u.x, 0.198, mid, width, 0.067, depth, 0xe2b480)
      else {
        k.box(X(cut / 2), 0.198 + y, mid, width - cut, 0.067, depth, 0xe2b480)
        const x = X((cut - width) / 2)
        for (const [a, b] of [[0.0215, start], [end, u.depth - 0.0215]]) {
          k.box(x, 0.198 + y, f - (a + b) / 2, cut, 0.067, b - a, 0xe2b480)
        }
        const rail = X(-R + 0.737)
        for (let i = 0; i <= 4; i++) k.cyl(rail, 2.327, f - start - i * 0.47, 0.035, 0.517, ink)
        k.box(rail, 2.586, f - start - 0.94, 0.063, 0.063, 1.94, teak)
      }
      for (let i = 1; i < 18; i++) {
        const back = i * 0.296, trim = y && back > start && back < end ? cut : 0
        k.box(X(trim / 2), 0.233 + y, f - back, u.w - 0.1 - trim, 0.004, 0.012, 0xb68465)
      }
      for (const side of [-1, 1]) {
        k.box(X((R - 0.058) * side), y + 1.12, mid, 0.086, 1.87, u.depth - 0.04, side > 0 ? 0xedd4af : milk)
        k.box(X((R - 0.108) * side), y + 0.294, mid, 0.045, 0.125, u.depth - 0.044, oak)
        k.box(X((R - 0.137) * side), y + 1.12, f - 0.146, 0.255, 1.785, 0.186, c)
      }
      k.box(u.x, y + 1.127, f - u.depth + 0.059, u.w - 0.051, 1.84, 0.098, milk)
      k.box(u.x, y + 0.392, f - 0.056, u.w - 0.05, 0.326, 0.089, oak)
      k.box(u.x, y + 1.82, f - 0.073, u.w - 0.05, 0.336, 0.126, milk)
      for (const side of [-1, 1]) k.box(X(0.268 * u.w * side), y + 1.11, f - 0.038, 0.057, 1.28, 0.086, teak)
      k.cyl(u.x, y + 1.821, f - 1.75, 0.024, 0.48, ink)
      k.add('cone', u.x, y + 1.547, f - 1.75, 0.419, 0.23, 0.419, c)
      k.cyl(u.x, y + 1.433, f - 1.75, 0.333, 0.023, lit ? 0xffdc92 : 0xd1be9d, lamp)
    }
  if (!section) k.box(u.x, 3.847, mid, u.w - 0.048, 0.08, u.depth - 0.059, cream)
  if (!section?.floor) {
    if (!section) {
      k.box(u.entry, 1.024, f - 0.097, 0.713, 1.557, 0.076, teak)
      k.box(u.entry, 1.258, f - 0.156, 0.442, 0.452, 0.046, 0xe8c89f)
      k.ball(u.entry + 0.25, 0.917, f - 0.181, 0.069, 0.069, 0.069, gold)
    }
    // Entry rug, sofa, throw cushions and family photographs.
    k.box(u.entry, 0.243, f - 0.501, 0.738, 0.019, 0.472, teal)
    k.add('round', u.x, 0.244, f - 2.565, Math.min(1.6, u.w * 0.53), 0.018, 1.44, c)
    k.add('round', u.x, 0.254, f - 2.565, Math.min(1.48, u.w * 0.5), 0.012, 1.32, 0xefdbb7)
    const x = X(R - 0.408)
    k.add('round', x, 0.361, f - 2.487, 0.588, 0.251, 1.438, c)
    k.add('round', X(R - 0.191), 0.571, f - 2.487, 0.18, 0.67, 1.503, c)
    for (let j = -1; j < 2; j++) {
      k.add('round', x, 0.503, f - 2.48 + j * 0.416, 0.486, 0.104, 0.404, 0xe6c398)
      k.add(
        'round',
        X(R - 0.291),
        0.675,
        f - 2.48 + j * 0.413,
        0.128,
        0.283,
        0.331,
        j ? c : milk,
        0,
        0,
        0,
        -s * 0.11,
      )
      if (section && !section.right) continue
      k.box(X(R - 0.131), 1.316, f - 2.51 + j * 0.41, 0.055, 0.416, 0.316, teak)
      k.box(X(R - 0.168), 1.316, f - 2.51 + j * 0.41, 0.02, 0.361, 0.274, j === 0 ? c : cream)
      k.ball(X(R - 0.185), 1.364, f - 2.48 + j * 0.41, 0.013, 0.124, 0.12, j === 0 ? gold : c)
    }
    const h = homeSeat(l, index),
      tx = X(R - 0.54)
    k.cyl(tx, 0.435, f - 0.5, 0.077, 0.412, ink)
    k.cyl(tx, 0.63, f - 0.5, 0.724, 0.095, oak)
    for (let j = 0; j < Math.min(3, Math.max(1, family.length)); j++) {
      k.cyl(tx + 0.19 * Math.sin(j * 2.2), 0.689, f - 0.5 + 0.17 * Math.cos(j * 2.2), 0.223, 0.036, milk)
      k.ball(
        tx + 0.19 * Math.sin(j * 2.2),
        0.732,
        f - 0.5 + 0.17 * Math.cos(j * 2.2),
        0.135,
        0.082,
        0.122,
        j % 2 ? gold : 0xcc7044,
      )
    }
    k.add('round', h.x, 0.354, h.z, 0.394, 0.252, 0.379, c)
    // Bedroom with a sliding divider, staircase and a small loft studio.
    for (const side of [-1, 1]) {
      const a = X(side * (0.405 + (R - 0.405) / 2))
      if (section) {
        k.box(a, 0.429, f - 3.506, R - 0.405, 0.41, 0.084, milk)
        k.box(a, 0.656, f - 3.506, R - 0.405, 0.056, 0.094, teak)
        continue
      }
      k.box(a, 1.13, f - 3.506, R - 0.405, 1.799, 0.074, milk)
      k.box(X(side * 0.426), 1.13, f - 3.496, 0.063, 1.786, 0.119, teak)
    }
    bed(k, X(R - 0.618), 0.231, f - 4.47, 0.934, c)
    k.box(X(-R + 0.293), 0.87, f - 4.51, 0.354, 1.26, 1.26, oak)
    for (const a of [-0.29, 0.29]) k.box(X(-R + 0.48), 0.87, f - 4.51 + a, 0.042, 1.19, 0.555, 0xe7c092)
    if (kids) {
      // A wooden train and painted blocks stay on top of the wardrobe,
      // clear of the narrow aisle in both mirrored terrace layouts.
      const x = X(-R + 0.293)
      k.add('round', x, 1.582, f - 4.33, 0.183, 0.103, 0.363, teal)
      k.box(x, 1.684, f - 4.429, 0.155, 0.143, 0.123, 0xd96e4c)
      k.cyl(x, 1.676, f - 4.239, 0.058, 0.115, gold)
      for (const side of [-1, 1])
        for (const i of [-1, 1])
          k.ball(X(-R + 0.293 + side * 0.093), 1.549, f - 4.33 + 0.115 * i, 0.043, 0.096, 0.096, ink)
      for (let i = 0; i < 3; i++)
        k.box(x, 1.564 + 0.124 * i, f - 4.783, 0.136, 0.124, 0.137, [blue, gold, 0xd96e4c][i], 0, i * 0.25)
    }
    for (let i = 1; i < stair.end; i++) {
      const y = stairY(i) - 0.0615
      k.box(X(-R + stair.x), y, f - stairBack(i), 0.559, 0.123, 0.18, oak)
      if (i % 2 === 1) k.cyl(X(-R + 0.673), y + 0.213, f - stairBack(i), 0.03, 0.421, ink)
    }
    k.rod(X(-R + 0.673), 0.679, f - 1.37, X(-R + 0.673), 2.26, f - 3.05, 0.055, teak)
    if (!u.row) {
      k.add('round', u.entry, 0.246, f - 0.481, 0.95, 0.018, 0.554, 0xae653b)
      for (let j = -2; j <= 2; j++)
        k.box(u.entry + j * 0.167, 0.257, f - 0.481, 0.034, 0.012, 0.435, 0xf4d299)
      k.box(X(1.455), 0.52, f - 0.325, 1.247, 0.561, 0.366, teak)
      for (const j of [-1, 1]) {
        k.box(X(1.455 + j * 0.309), 0.52, f - 0.513, 0.577, 0.491, 0.045, oak)
        k.ball(X(1.455 + j * 0.067), 0.571, f - 0.547, 0.048, 0.048, 0.061, gold)
      }
      k.box(X(1.455), 0.801, f - 0.327, 1.298, 0.059, 0.439, oak)
      cactus(k, X(1.927), 0.83, f - 0.33)
      k.box(X(1.209), 0.876, f - 0.33, 0.555, 0.093, 0.346, ink)
      k.cyl(X(1.14), 0.931, f - 0.33, 0.311, 0.021, 0x212229)
      k.cyl(X(1.14), 0.948, f - 0.33, 0.091, 0.015, 0xf7b157)
      k.rod(X(1.43), 0.96, f - 0.22, X(1.265), 0.971, f - 0.39, 0.026, cream)
      bookcase(k, X(-R + 0.301), 0.235, f - 0.55, l.id, 0.63)
      cactus(k, X(-R + 0.31), 1.448, f - 0.618)
      k.box(X(-0.923), 0.425, f - 2.47, 0.528, 0.39, 0.94, oak)
      k.box(X(-0.923), 0.637, f - 2.47, 0.538, 0.061, 0.969, milk)
      cactus(k, X(-0.923), 0.67, f - 2.62)
    }
  }
  if (section && !section.floor) return
  bed(k, X(R - 0.677), 2.067, f - 2.74, 1.086, c)
  bookcase(k, X(-R + 0.249), 2.07, f - 4.38, l.seed)
  k.box(u.x, 2.495, f - 4.86, 1.136, 0.062, 0.48, oak)
  for (const j of [-1, 1]) k.box(X(j * 0.475), 2.281, f - 4.86, 0.078, 0.426, 0.38, teak)
  if (music) {
    k.box(u.x, 2.591, f - 4.876, 1.041, 0.131, 0.346, ink)
    for (let j = -10; j <= 10; j++)
      k.box(X(j * 0.047), 2.668, f - 4.835, 0.043, 0.026, 0.211, j % 3 ? milk : ink)
  } else {
    k.box(u.x, 2.773, f - 5.031, 0.66, 0.443, 0.073, ink)
    k.box(u.x, 2.78, f - 4.988, 0.591, 0.349, 0.03, c, 3)
    k.box(u.x, 2.543, f - 4.746, 0.509, 0.035, 0.164, paper)
  }
  cactus(k, X(0.413), 2.536, f - 4.792)
  // Soft wool rug, a chair, a framed horizon and a bedside reading light.
  const rug = Math.min(2.06, u.w * 0.47, u.w - 1.6)
  k.add('round', u.x, 2.086, f - 2.78, rug, 0.019, 1.554, teal)
  k.add('round', u.x, 2.099, f - 2.78, rug - 0.108, 0.014, 1.46, milk)
  for (const side of [-1, 1])
    for (let i = 0; i < 3; i++)
      k.box(u.x, 2.108, f - 2.78 + side * (0.427 + i * 0.087), rug - 0.18, 0.007, 0.04, i === 1 ? gold : c)
  k.add('round', u.x, 2.325, f - 4.24, 0.481, 0.074, 0.37, c)
  k.add('round', u.x, 2.513, f - 4.073, 0.479, 0.386, 0.075, c)
  for (const side of [-1, 1])
    for (const r of [-1, 1]) k.cyl(X(side * 0.184), 2.183, f - 4.24 + r * 0.122, 0.036, 0.229, teak)
  if (!section || section.rear) {
    const rear = f - u.depth + 0.145
    k.box(u.x, 3.38, rear, 1.187, 0.58, 0.06, teak)
    k.box(u.x, 3.38, rear + 0.04, 1.113, 0.509, 0.03, 0xf1d2a9)
    k.ball(X(0.282), 3.453, rear + 0.071, 0.199, 0.199, 0.016, 0xe78b51)
    for (let i = 0; i < 4; i++)
      k.box(
        u.x,
        3.156 + i * 0.05,
        rear + 0.074,
        1.11,
        0.054,
        0.026,
        [0x22526b, 0x37888b, 0x67aaa8, 0xa9cfc1][i],
      )
  }
  const lx = X(R - 0.45)
  k.box(lx, 2.264, f - 1.716, 0.521, 0.37, 0.48, oak)
  k.cyl(lx, 2.464, f - 1.716, 0.217, 0.039, teak)
  k.cyl(lx, 2.624, f - 1.716, 0.045, 0.314, gold)
  k.add('cone', lx, 2.793, f - 1.716, 0.412, 0.299, 0.412, 0xffce8a, lamp)
  if (!u.row) {
    k.add('round', X(0.95), 2.091, f - 2.49, 2.275, 0.025, 1.618, 0xc16b56)
    k.add('round', X(0.95), 2.106, f - 2.49, 2.128, 0.012, 1.492, 0xffdbad)
    for (let j = -4; j <= 4; j++)
      k.box(X(0.95 + j * 0.219), 2.116, f - 2.49, 0.084, 0.009, 1.387, j % 2 ? 0xe2986d : 0xf2c991)
    cactus(k, X(1.25), 2.093, f - 4.86)
    k.box(X(-1.132), 2.261, f - 4.814, 0.617, 0.39, 0.54, teak)
    for (let i = 0; i < 2; i++) {
      k.box(X(-1.132), 2.177 + i * 0.176, f - 4.545, 0.551, 0.149, 0.02, oak)
      k.ball(X(-1.132), 2.177 + i * 0.176, f - 4.515, 0.064, 0.054, 0.056, gold)
      k.box(X(-1.123), 2.484 + i * 0.07, f - 4.824, 0.423, 0.059, 0.251, i ? cream : c, 0, 0.13 * i)
    }
  }
}
export function clinic(k: Kit, short = false) {
  k.box(0, 0.523, -0.89, 3.42, 0.57, 0.515, cream)
  k.box(0, 0.811, -0.89, 3.5, 0.095, 0.575, teal)
  k.box(0, 0.54, -0.63, 3.44, 0.461, 0.054, teal)
  for (const j of [-1, 1]) {
    k.box(j * 1.89, short ? 0.536 : 1.24, -1.928, 1.52, short ? 0.461 : 1.822, 0.258, cream)
    for (let r = 0; r < (short ? 1 : 5); r++) {
      k.box(j * 1.89, 0.452 + r * 0.341, -1.737, 1.49, 0.034, 0.322, iron)
      for (let q = 0; q < 8; q++) {
        const x = j * 1.89 - 0.616 + q * 0.173
        k.box(x, 0.571 + r * 0.34, -1.692, 0.143, 0.218, 0.148, paper)
        k.box(x, 0.601 + r * 0.34, -1.609, 0.141, 0.042, 0.023, [0x4b9a8f, 0x4e83b6, 0xde7766][(r + q) % 3])
      }
    }
    for (let a = -1; a <= 1; a++) {
      const x = j * 1.87 + a * 0.51
      k.add('round', x, 0.442, 0.86, 0.489, 0.076, 0.498, teal)
      k.add('round', x, 0.636, 1.09, 0.478, 0.446, 0.062, teal)
      k.cyl(x, 0.332, 0.859, 0.073, 0.224, iron)
    }
  }
  if (!short) sign(k, 0, 1.887, -2, 1.95, 0.504, teal, 21)
  for (const a of [0, 1]) k.box(0, 0.556, -0.583, a ? 0.103 : 0.312, a ? 0.312 : 0.103, 0.032, milk)
  k.box(1.07, 1.087, -0.974, 0.601, 0.363, 0.069, ink)
  k.cyl(1.07, 0.955, -0.99, 0.044, 0.21, ink)
  cactus(k, -1.34, 0.86, -0.878)
  k.box(-2.61, 0.409, -0.574, 0.723, 0.395, 1.43, teal)
  k.add('round', -2.61, 0.638, -0.574, 0.742, 0.111, 1.431, paper)
  k.ball(-2.61, 0.76, -1.09, 0.577, 0.162, 0.286, milk)
}
