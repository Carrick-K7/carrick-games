import { type Kit, land, labels, sign, paper, cream, iron, ink, gold } from './kit.ts'
import { sin, cos, pi, TAU, smooth, clamp, mod, lerp, rand, type Point } from './math.ts'
import { grass, tree } from './botany.ts'
import { limits, type Supply } from './supply.ts'

// A short service viaduct extends south from the manufacturing island's perimeter road.
const teal = 0x107975,
  cyan = 0x4ae4f1,
  lagoon = 0x278e99,
  blue = 0x33799e,
  navy = 0x183f52,
  dark = 0x193344,
  steel = 0x9eb8c5,
  mango = 0xf2a440,
  flame = 0xe5723f,
  mint = 0x6bb6a1
const basins = [358.8, 376.1],
  outlets = [397, 405.5, 414],
  bins = [0x449f8d, 0xda8444, 0x4a89b5]
const bz = -202.7
export const cycleViews = [
  { name: '海上循环站', eye: [429, 59, -127], look: [397, 2, -208] },
  { name: '循环净水', eye: [372.5, 13.9, -182], look: [366.9, 1.4, -205] },
  { name: '再生分选', eye: [413.3, 11.7, -191.7], look: [404, 1.5, -208.6] },
  { name: '备件仓库', eye: [443.7, 7.8, -200.7], look: [435.1, 2.5, -217.5] },
]
export const cycleOutline: number[][] = []
for (let i = 0; i < 4; i++) {
  const x = i === 0 || i === 1 ? 446 : 350,
    z = i <= 1 ? (i === 0 ? -233 : -186) : i === 2 ? -186 : -233
  for (let j = 0; j <= 10; j++) {
    const a = ((i - 1 + j / 10) * pi) / 2
    cycleOutline.push([x + 6 * cos(a), z + 6 * sin(a)])
  }
}
const quay = land(cycleOutline)
export function cycleArea(p: Point) {
  const { x, z } = p
  if (x < 344 || x > 452 || z < -260.3 || z > -180) return false
  if (Math.abs(x - 396) < 3.87 && z <= -237) return true
  return Math.max(0, Math.abs(x - 398) - 48) ** 2 + Math.max(0, Math.abs(z + 209.5) - 23.5) ** 2 < 5.09 ** 2
}
// Keep first-person walking on the apron and behind the yellow guide rails.
export function cycleWalk(p: Point) {
  const { x, z } = p
  if (!cycleArea(p)) return false
  if (z < -237) return true
  const rect = (l: number, r: number, b: number, f: number) => x > l && x < r && z > b && z < f
  if (
    rect(347.9, 385.9, -226.8, -212.2) ||
    rect(387.6, 421.1, -226.8, -196.3) ||
    rect(423, 448.8, -226.8, -197.8)
  )
    return false
  if (rect(349.95, 385.1, -213, -210.8) || basins.some((u) => Math.hypot(x - u, z - bz) < 8.31)) return false
  if (rect(349, 385.1, -194.8, -190.4)) return false
  if (rect(354.8, 361.1, -190.5, -180) || rect(373.8, 379.4, -190.5, -180)) return false
  if (rect(389, 446.7, -186, -180)) return false
  if (z < -234.4 && (x < 389 || x > 403)) return false
  return true
}

function plate(k: Kit, x: number, y: number, z: number, w: number, name: string, bg = navy) {
  const i = labels.indexOf(name)
  k.add('round', x, y, z, w, 0.229 * w, 0.298, bg)
  if (i >= 0) sign(k, x, y, z + 0.155, w * 0.95, w * 0.191, bg, i)
  k.box(x, y - 0.102 * w, z + 0.147, w * 0.841, 0.041, 0.026, gold, 16)
}
function pier(k: Kit) {
  k.at().add(quay, 0, -0.704, 0, 1, 1.544, 1, 0x708690)
  k.add(quay, 0, 0.104, 0, 1, 0.132, 1, 0xc9c9b9, 7)
  for (const [i, [x, z]] of cycleOutline.entries()) {
    const [X, Z] = cycleOutline[(i + 1) % cycleOutline.length]
    const a = Math.atan2(z - Z, X - x),
      len = Math.hypot(X - x, Z - z)
    k.at((x + X) / 2, 0, (z + Z) / 2, a)
    k.box(0, -0.249, 0, len + 0.031, 0.158, 0.232, paper)
    k.box(0, -0.521, 0, len + 0.031, 0.132, 0.224, navy)
    k.box(0, 0.068, 0, len + 0.031, 0.185, 0.211, cream)
  }
  k.at()
  for (const side of [-1, 1]) {
    for (let i = 0; i < 10; i++) {
      const z = -231 + 4.77 * i
      const x = 398 + 54 * side
      k.cyl(x, -0.434, z, 0.648, 1.287, navy)
      k.cyl(x, 0.251, z, 0.657, 0.134, cream)
      k.cyl(x, 0.381, z, 0.224, 0.204, iron)
      k.cyl(x, 0.49, z, 0.294, 0.065, gold, 16)
    }
    for (let i = 0; i < 14; i++) {
      const x = 351.2 + 7.198 * i,
        z = -209.5 + side * 29.5
      if (side < 0 && Math.abs(x - 396) < 6) continue
      k.cyl(x, -0.484, z, 0.782, 1.294, navy)
      k.cyl(x, 0.244, z, 0.799, 0.17, mango)
      k.box(x, 0.397, z, 0.283, 0.164, 0.424, iron)
      k.box(x, 0.484, z, 0.711, 0.094, 0.466, paper)
    }
  }
  // The centre lane meets the original east-west road at z=-259.53.
  k.box(396, -0.032, -245.427, 8.12, 0.403, 28.202, 0x526976, 7)
  for (let n = 0; n < 10; n++) k.box(396, 0.179, -258.51 + n * 2.674, 0.092, 0.009, 1.496, cream)
  for (let side of [-1, 1]) {
    k.box(396 + 2.637 * side, 0.18, -246.011, 0.106, 0.009, 27.02, paper)
    k.box(396 + 3.43 * side, 0.164, -246.097, 1.121, 0.053, 26.85, 0xd7c4a6)
    const x = 396 + 4.02 * side
    k.box(x, 0.661, -246.181, 0.052, 0.065, 21.908, iron)
    k.box(x, 0.951, -246.181, 0.063, 0.082, 21.908, cream)
    for (let i = 0; i < 10; i++) {
      const z = -257.091 + i * 2.432
      k.cyl(x, 0.539, z, 0.084, 0.831, navy)
      if (i === 0 || i === 9) k.cyl(x, 1.057, z, 0.151, 0.162, gold, 9)
    }
    k.rod(x + 0.19 * side, -0.041, -252.801, x + 0.19 * side, -0.041, -237.478, 0.364, teal)
    for (let i = 0; i < 3; i++) {
      const z = -251.6 + 6.49 * i
      k.cyl(396 + 3.39 * side, -0.623, z, 0.745, 1.088, iron)
      k.box(x, -0.219, z, 1.026, 0.141, 0.351, navy)
    }
    for (let j = 0; j < 2; j++) {
      const z = -251.2 + 12 * j
      k.rod(x, 0.232, z, x, 2.096, z, 0.227, paper)
      k.cyl(x, 2.171, z, 0.26, 0.312, gold, 9)
      k.rod(x, 2.018, z, x, 1.021, z + (j === 0 ? 1 : -1) * 2.31, 0.101, steel)
    }
  }
  k.add('round', 398, 0.172, -231.324, 99.1, 0.011, 5.927, 0x647680, 7)
  for (let i = 0; i < 28; i++) {
    const x = 351.6 + i * 3.42
    if (Math.abs(x - 396) > 3) k.box(x, 0.183, -231.324, 1.73, 0.007, 0.087, cream)
    if (i % 3 !== 0) k.box(x, 0.183, -228.87, 2.925, 0.006, 0.113, paper)
  }
  for (let side of [-1, 1]) k.box(396 + 25.974 * side, 0.184, -233.799, 42.107, 0.008, 0.106, cream)
  const r = rand(10895)
  for (let i = 0; i < 11; i++) {
    const x = 352 + i * 9.14
    if (Math.abs(x - 396) < 6) continue
    k.add('round', x, 0.367, -236.15, 6.559, 0.379, 2.008, paper)
    k.add('round', x, 0.562, -236.15, 6.314, 0.065, 1.864, 0x6a9147, 8)
    if (i % 2) tree(k, x, -236.15, 2.82 + r(), r, 0.586)
    for (let m = 0; m < 5; m++) grass(k, x + (m - 2) * 1.165, 0.596, -236, 0.986, 0.61 + r() * 0.319, i * m)
    k.cyl(x + 3.599, 1.493, -235.24, 0.105, 2.703, navy)
    k.box(x + 3.599, 2.828, -235.041, 0.23, 0.144, 0.677, navy)
    k.box(x + 3.599, 2.757, -234.95, 0.167, 0.048, 0.421, gold, 9)
  }
}

function basin(k: Kit, x: number, i: number) {
  k.at(x, 0, bz)
  const rim = i === 0 ? teal : blue
  // Metal waterline, a recessed launder and circular Clarifier race.
  k.add('disc', 0, 0.425, 0, 15.629, 0.501, 15.629, steel)
  k.add('disc', 0, 1.039, 0, 15.232, 1.38, 15.232, cream)
  k.add('disc', 0, 1.137, 0, 15.29, 0.462, 15.29, rim)
  k.add('disc', 0, 1.694, 0, 15.446, 0.18, 15.446, paper)
  k.add('disc', 0, 1.803, 0, 14.847, 0.082, 14.847, navy)
  k.add('disc', 0, 1.849, 0, 14.315, 0.044, 14.315, i === 0 ? 0x419f93 : 0x48b5c2, 14)
  k.add('ring', 0, 1.877, 0, 14.541, 14.541, 3.909, paper, 0, 0, pi / 2)
  k.cyl(0, 2.031, 0, 1.861, 0.44, navy)
  k.cyl(0, 2.243, 0, 1.719, 0.081, gold, 16)
  k.cyl(0, 2.429, 0, 1.501, 0.311, paper)
  for (let j = 0; j < 18; j++) {
    const a = (j * TAU) / 18
    k.box(7.593 * cos(a), 1.021, -7.593 * sin(a), 0.263, 1.407, 0.311, steel, 0, a)
  }
  for (const side of [-1, 1]) {
    k.cyl(7.826, 1.118, 0.404 * side, 0.078, 1.901, navy)
    k.rod(7.826, 2.063, 0.404 * side, 7.497, 1.93, 0.404 * side, 0.078, navy)
  }
  for (let j = 0; j < 6; j++) k.box(7.844, 0.405 + j * 0.273, 0, 0.112, 0.062, 0.856, steel)
  // Separate low-level inlets leave clearance for the rotating bridge.
  for (const s of [-1, 1]) {
    k.rod(0.93 * s, 1.991, -11.41, 0.93 * s, 1.991, -6.781, 0.239, lagoon)
    k.rod(0.93 * s, 1.991, -6.781, 0.93 * s, 1.913, -6.311, 0.254, ink)
    k.box(0.93 * s, 1.817, -7.489, 0.519, 0.062, 0.251, gold, 16)
    k.cyl(0.93 * s, 0.983, -8.31, 0.163, 1.676, iron)
  }
  k.at()
}
function waterWorks(k: Kit) {
  // Protective intake headers draw below the surface, outboard of the pedestrian deck.
  k.add('round', 367.11, 0.289, -192.731, 34.932, 0.233, 3.315, steel)
  for (const [i, x] of basins.entries()) {
    basin(k, x, i)
    for (const side of [-1, 1]) {
      const u = x + side * 0.751
      k.rod(u, -1.262, -178.461, u, 1.083, -178.461, 0.781, teal)
      k.ball(u, 1.085, -178.461, 0.793, 0.789, 0.788, teal)
      k.rod(u, 1.087, -178.461, u, 1.087, -195.156, 0.775, teal)
      k.cyl(u, 0.297, -178.461, 0.841, 0.222, cream)
      for (let j = 0; j < 5; j++) {
        const z = -179.18 - j * 3.59
        k.rod(u, 1.087, z, u, 1.087, z - 0.197, 0.853, paper)
        if (j > 0) k.box(u, 0.489, z, 0.91, 0.601, 0.252, navy)
      }
    }
    k.add('round', x, 0.592, -191.84, 4.18, 0.916, 3.311, navy)
    k.add('round', x, 1.488, -191.84, 3.701, 1.183, 2.881, cream)
    k.add('round', x, 2.14, -191.84, 4.013, 0.213, 2.984, teal)
    for (let j = 0; j < 9; j++) k.box(x - 1.151 + j * 0.289, 1.693, -190.37, 0.113, 0.389, 0.071, ink)
    k.box(x, 2.012, -190.328, 3.13, 0.053, 0.078, cyan, 3)
  }
  // Membrane gallery. A bank of stacked pressure tubes and two flanking buffer tanks.
  k.add('round', 366.94, 0.246, -219.351, 37, 0.171, 12.986, 0xb4c7c7)
  k.add('round', 367.09, 2.446, -222.46, 22.618, 4.276, 6.72, 0x428590, [1, 15, 3, 3])
  k.add('round', 367.09, 4.642, -222.422, 23.118, 0.246, 7.361, cream)
  k.box(367.09, 4.468, -219.052, 22.957, 0.104, 0.384, cream, 16)
  for (const x of [352.27, 381.86]) {
    k.add('disc', x, 0.578, -219.254, 6.716, 0.551, 6.716, navy)
    k.add('disc', x, 4.083, -219.254, 6.218, 6.548, 6.218, paper)
    k.ball(x, 7.32, -219.254, 6.249, 1.65, 6.249, steel)
    for (const y of [1.403, 5.99, 7.177])
      k.add('disc', x, y, -219.254, 6.274, y === 5.99 ? 0.734 : 0.217, 6.274, teal)
    k.cyl(x, 8.176, -219.254, 1.631, 0.416, navy)
    k.cyl(x, 8.413, -219.254, 1.344, 0.091, gold, 16)
    k.rod(x, 8.313, -219.254, x, 8.311, -214.79, 0.391, iron)
    k.ball(x, 8.315, -214.79, 0.399, 0.39, 0.391, iron)
    k.cyl(x, 4.356, -214.79, 0.391, 7.97, iron)
    k.box(x, 3.538, -216.117, 0.541, 4.144, 0.119, navy)
    for (let j = 0; j < 6; j++) k.box(x + 0.191, 1.749 + 0.686 * j, -216.029, 0.083, 0.048, 0.091, paper)
  }
  for (let j = 0; j < 4; j++) {
    const x = 359.11 + j * 5.27
    for (let h = 0; h < 4; h++) {
      const y = 1.066 + h * 0.712
      k.rod(x - 2.378, y, -216.87, x + 2.378, y, -216.87, 0.512, cream)
      for (let s of [-1, 1]) {
        k.rod(x + s * 2.123, y, -216.87, x + s * 2.46, y, -216.87, 0.587, teal)
        k.rod(x + s * 2.163, y, -216.87, x + s * 2.163, y, -216.21, 0.137, navy)
      }
    }
    for (let s of [-1, 1]) {
      k.cyl(x + s * 2.163, 1.896, -216.215, 0.144, 3.119, navy)
      k.box(x + s * 2.446, 2.047, -216.87, 0.092, 3.411, 1.319, iron)
    }
    k.box(x, 0.516, -216.87, 5.192, 0.35, 1.431, navy)
  }
  for (let i = 0; i < 9; i++) {
    const x = 357.619 + i * 2.363
    k.add('b', x, 5.171, -222.514, 2.25, 0.149, 4.85, 0x3e5f85, 0, 0, 0.144)
    k.box(x, 4.981, -224.465, 0.171, 0.49, 0.141, ink)
  }
  plate(k, 367.063, 4.36, -218.534, 9.522, '循环净水', teal)
  for (const x of basins) {
    for (const s of [-1, 1]) {
      k.cyl(x + s * 0.93, 1.277, -214.539, 0.242, 1.487, lagoon)
      k.rod(x + s * 0.93, 0.574, -214.539, x + s * 0.93, 0.574, -216.944, 0.241, lagoon)
    }
  }
}
function circulate(k: Kit, t: number, level: number, active: boolean, near: boolean) {
  for (const x of [352.27, 381.86]) {
    const h = 3.81 * level
    if (h > 0.013) k.box(x - 0.043, 1.613 + h / 2, -216.049, 0.241, h, 0.061, cyan, 11)
  }
  for (const [i, x] of basins.entries()) {
    k.at(x, 0, bz, t * (i ? -0.41 : 0.46) + i * 1.51)
    k.add('round', 0, 2.411, 0, 14.881, 0.233, 0.831, navy)
    k.box(0, 2.542, 0, 14.775, 0.085, 0.78, steel)
    k.cyl(0, 2.799, 0, 1.149, 0.477, teal)
    k.cyl(0, 3.06, 0, 0.986, 0.087, paper)
    for (const s of [-1, 1]) {
      k.cyl(7.148 * s, 2.105, 0, 0.431, 0.497, ink)
      k.box(6.958 * s, 2.673, 0, 1.043, 0.181, 0.781, mango)
      k.box(0, 3.092, 0.4 * s, 14.49, 0.055, 0.048, cream)
      if (near) {
        for (let n = -5; n <= 5; n++) k.cyl(1.43 * n, 2.827, 0.4 * s, 0.049, 0.561, gold)
        for (let n = 1; n < 5; n++) k.box(s * 1.383 * n, 2.082, 0, 0.218, 0.443, 0.713, lagoon)
      }
    }
    if (!active) continue
    for (let n = 0; n < (near ? 22 : 7); n++) {
      const r = 1.564 + 4.68 * mod(n * 0.381966, 1),
        a = pi * (n % 2) + 0.069 * n
      const u = mod(t * 1.393 + n * 0.641, 1)
      const size = 0.017 + 0.137 * sin(pi * u)
      k.ball(r * cos(a), 1.873 + 0.145 * sin(pi * u), r * sin(a), size, size * 0.81, size, paper)
    }
    k.at(x, 0, bz)
    for (const s of [-1, 1]) {
      k.rod(0.93 * s, 1.953, -6.312, 0.93 * s, 1.825, -5.78, 0.147, 0x80d4d7, 11)
      for (let j = 0; j < (near ? 7 : 2); j++) {
        const u = mod(j * 0.586 + t * 2.3, 1)
        k.ball(
          0.93 * s + sin(7 * j) * u * 0.33,
          1.856 + 0.127 * sin(u * pi),
          -5.863 + 0.768 * u,
          0.087,
          0.093,
          0.175,
          cream,
        )
      }
    }
  }
  k.at()
}

const beltZ = -209,
  entryX = 390.42
function belt(k: Kit, x: number, z: number, length: number, angle: number) {
  k.at(x, 0, z, angle)
  k.box(0, 1.249, 0, length, 0.298, 1.329, dark)
  for (const s of [-1, 1]) {
    k.box(0, 1.002, s * 0.629, length, 0.301, 0.372, iron)
    k.box(0, 1.244, s * 0.688, length, 0.102, 0.164, mango)
  }
  const n = Math.ceil(length / 0.385)
  for (let i = 0; i < n; i++) {
    const u = ((i + 0.5) / n - 0.5) * length
    k.box(u, 1.394, 0, 0.07, 0.021, 1.258, iron)
    if (i % 6 === 2) {
      k.box(u, 0.559, 0, 0.182, 0.736, 1.249, navy)
      k.box(u, 0.281, 0, 0.431, 0.157, 1.577, steel)
    }
  }
  k.at()
}
function sorter(k: Kit) {
  k.add('round', 404.37, 0.192, -211.5, 32.817, 0.035, 29.816, 0xb4c6c2)
  k.add('round', 404.37, 0.214, -208.353, 31.412, 0.018, 19.991, 0x819fa4)
  k.add('round', 404.37, 3.267, -221.54, 31.357, 6.106, 8.921, navy)
  k.box(404.37, 4.969, -217.024, 30.18, 2.121, 0.279, 0x437284, [1, 21, 2, 4])
  for (let i = 0; i < 5; i++) {
    const x = 392.076 + i * 6.16
    k.add('b', x, 6.941, -221.521, 6.295, 0.199, 9.38, cream, 0, 0, 0, 0.189)
    k.add('b', x, 7.091, -221.521, 3.782, 0.132, 8.704, 0x709ba8, 0, 0, 0, 0.189)
    k.box(x + 2.938, 6.953, -221.521, 0.153, 1.181, 9.094, steel)
    for (let n = 0; n < 7; n++)
      k.box(x, 1.158 + n * 0.33, -216.967, 5.654, 0.248, 0.377, i === 0 ? iron : steel)
    k.box(x, 3.722, -216.911, 5.368, 0.079, 0.531, cream, 16)
  }
  for (let i = 0; i < 6; i++) {
    const x = 388.995 + 6.164 * i
    k.box(x, 3.328, -216.898, 0.399, 6.199, 0.535, paper)
    k.box(x, 0.812, -216.898, 0.52, 1.157, 0.642, teal)
  }
  plate(k, 405.386, 5.124, -216.491, 10.288, '再生分选')
  k.box(404.371, 6.285, -217.126, 31.511, 0.258, 0.821, paper)
  k.box(404.371, 6.207, -217.536, 31.553, 0.094, 0.341, gold, 16)
  // The delivery chute is enclosed between the receiving dock and the scanner.
  k.add('round', 390.415, 1.532, -213.716, 2.987, 2.415, 6.623, teal)
  for (let i = 0; i < 6; i++) k.box(390.415, 2.742, -211.411 - i * 0.919, 2.732, 0.095, 0.09, cream)
  k.add('round', entryX, 1.548, beltZ, 3.207, 2.643, 3.08, teal)
  k.add('round', entryX, 2.894, beltZ, 3.344, 0.119, 3.199, gold)
  k.add('round', entryX, 3.075, beltZ, 3.1, 0.281, 2.934, navy)
  for (const s of [-1, 1]) {
    k.box(entryX + s * 1.411, 3.494, beltZ, 0.153, 0.703, 2.783, steel)
    k.box(entryX, 3.494, beltZ + s * 1.353, 2.932, 0.703, 0.134, steel)
  }
  k.box(entryX, 1.882, beltZ + 1.548, 2.24, 0.579, 0.13, navy)
  k.box(entryX + 1.608, 1.891, beltZ, 0.053, 1.086, 1.531, dark)
  belt(k, 403.877, beltZ, 23.791, 0)
  // Optical scanner with a recessed light curtain.
  for (const s of [-1, 1]) {
    k.box(393.842, 1.471, beltZ + s * 0.911, 0.778, 2.538, 0.293, paper)
    k.box(393.842, 1.273, beltZ + s * 0.919, 0.827, 0.266, 0.308, teal)
  }
  k.add('round', 393.842, 2.741, beltZ, 0.94, 0.394, 2.302, paper)
  k.box(393.842, 2.521, beltZ, 0.549, 0.052, 1.525, cyan, 11)
  k.cyl(393.842, 3.099, beltZ, 0.243, 0.301, navy)
  for (const [i, x] of outlets.entries()) {
    const c = bins[i]
    belt(k, x, -204.641, 7.329, -pi / 2)
    k.add('round', x, 0.927, beltZ - 2.165, 1.775, 1.343, 2.644, c)
    k.box(x, 1.713, beltZ - 2.319, 1.81, 0.254, 2.193, paper)
    k.add('round', x, 1.627, beltZ - 1.51, 1.103, 0.78, 1.599, navy)
    k.box(x, 1.79, beltZ - 1.519, 0.826, 0.481, 1.619, iron)
    k.box(x, 1.955, beltZ - 2.423, 0.711, 0.088, 0.399, c)
    k.cyl(x, 2.073, beltZ - 2.429, 0.183, 0.236, c, 3)
    // Exchangeable collection boxes; open at the receiving lip.
    k.add('round', x, 0.453, -199.719, 3.242, 0.386, 2.731, navy)
    k.box(x, 0.713, -199.719, 2.821, 0.352, 2.287, ink)
    for (const s of [-1, 1]) {
      k.box(x + s * 1.478, 1.002, -199.719, 0.193, 0.92, 2.544, c)
      k.box(x, 1.003, -199.719 + s * 1.206, 2.973, s > 0 ? 0.947 : 0.319, 0.172, c)
      k.box(x + s * 1.478, 1.487, -199.719, 0.22, 0.087, 2.612, paper)
    }
    k.box(x, 1.477, -198.517, 3.079, 0.086, 0.193, paper)
    k.box(x, 1.066, -198.415, 1.456, 0.382, 0.082, navy)
    k.box(x, 1.066, -198.353, 1.254, 0.104, 0.049, c, 11)
    for (let h = 0; h < 6; h++) {
      const u = x - 1.244 + (h % 2) * 2.417
      const z = -200.526 + Math.floor(h / 2) * 0.781
      k.add('round', u, 1.087 + 0.078 * sin(h * 5), z, 0.379, 0.386, 0.426, c, 0, h * 2.01)
    }
    for (const s of [-1, 1]) {
      k.box(x + s * 2.237, 0.236, -203.672, 0.09, 0.019, 11.854, cream)
      k.box(x + s * 1.764, 0.236, -197.769, 1.04, 0.019, 0.092, cream)
      for (let n = 0; n < 5; n++)
        k.box(x + s * 1.276, 0.231, -202.36 - n * 1.063, 0.511, 0.013, 0.166, gold, 0, s * 0.69)
    }
    // Covered balers on the upper side of the line.
    for (const s of [-1, 1]) {
      const u = x + 1.769 * s
      k.add('round', u, 1.05, -214.916, 2.457, 1.714, 2.213, c)
      k.add('round', u, 1.894, -214.916, 2.484, 0.23, 2.31, steel)
      k.box(u, 1.177, -213.803, 1.96, 1.103, 0.086, navy)
      for (let j = 0; j < 3; j++) k.box(u, 1.018 + 0.24 * j, -213.737, 1.75, 0.055, 0.06, steel)
    }
  }
  for (let i = 0; i < 6; i++) {
    const x = 391.437 + i * 5.196
    k.box(x, 0.236, -197.084, 3.71, 0.013, 0.097, cream)
  }
}
// The matching ram is commanded from exactly the same belt coordinate as its item.
// At the end of each branch the item tips into its bin instead of looping in view.
function item(k: Kit, x: number, y: number, z: number, kind: number, angle: number, detail: boolean) {
  k.at(x, y, z, angle)
  if (!detail) {
    k.add('round', 0, 0.195, 0, 0.583, 0.389, 0.481, bins[kind])
    return
  }
  if (kind === 0) {
    k.add('round', 0, 0.118, 0, 0.553, 0.228, 0.529, mint)
    k.rod(-0.273, 0.259, 0, 0.161, 0.259, 0, 0.226, 0x319587)
    k.rod(0.143, 0.259, 0, 0.285, 0.259, 0, 0.128, 0x7aced0)
    k.rod(0.258, 0.259, 0, 0.323, 0.259, 0, 0.134, cream)
  } else if (kind === 1) {
    k.box(0, 0.183, 0, 0.611, 0.366, 0.511, 0xc48a4c)
    k.box(0, 0.362, 0, 0.111, 0.028, 0.512, cream)
    k.box(0, 0.221, 0.252, 0.111, 0.25, 0.023, cream)
    k.box(-0.139, 0.173, 0.253, 0.156, 0.121, 0.027, paper)
  } else {
    for (const s of [-1, 1]) {
      k.cyl(s * 0.137, 0.197, 0, 0.247, 0.387, 0x81acc2)
      k.cyl(s * 0.137, 0.198, 0, 0.252, 0.193, blue)
      k.cyl(s * 0.137, 0.399, 0, 0.242, 0.027, paper)
    }
  }
}
function sortMotion(k: Kit, t: number, load: number, active: boolean, near: boolean) {
  const parcels = near ? 14 : 5
  const count = Math.ceil(load * parcels)
  for (let n = 0; n < count; n++) {
    const x = entryX + cos(n * 4.55) * (0.641 + 0.198 * sin(5 * n))
    k.add(
      'round',
      x,
      3.411 + 0.327 * load + 0.094 * sin(n),
      beltZ + 0.718 * sin(n * 4.55),
      0.493,
      0.394,
      0.514,
      bins[n % 3],
      0,
      n,
    )
  }
  if (load > 0.001)
    k.box(entryX - 1 + load, 1.887, beltZ + 1.631, 2 * load, 0.24, 0.042, load > 0.75 ? mango : cyan, 11)
  k.cyl(393.842, 3.251, beltZ, 0.232, 0.13, active ? cyan : iron, active ? 10 : 0)
  const light = active ? cyan : steel
  for (const [i, u] of outlets.entries()) {
    let reach = 0
    for (let j = 0; j < 3; j++) {
      const position = mod(t + 4.25 * i + 12.75 * j, 38.25)
      const branch = position - (u - entryX)
      if (branch > -1.16 && branch < 1.758) {
        reach = smooth((branch + 1.16) / 1.04) * 0.55 + smooth(branch / 0.79) * 0.74
        reach *= 1 - smooth((branch - 0.808) / 0.95)
      }
      if (position < 1.323 || branch > 9.775) continue
      const x = entryX + Math.min(position, u - entryX)
      const z = beltZ + Math.max(0, branch)
      const fall = smooth((branch - 8.03) / 1.25)
      const y = 1.411 - fall * 0.523 - smooth((branch - 9.252) / 0.523) * 0.393
      item(k, x, y, z, i, (-pi / 2) * smooth((branch + 0.309) / 0.714), near)
    }
    k.at()
    k.box(u, 1.688, beltZ - 0.729 + reach * 0.5, 0.292, 0.185, 0.485 + reach, iron)
    k.box(u, 1.684, beltZ - 0.499 + reach, 0.91, 0.441, 0.127, bins[i])
    k.box(u, 1.695, beltZ - 0.427 + reach, 0.712, 0.076, 0.038, light, active ? 11 : 0)
  }
}

const rackZ = -220.408,
  railZ = -217.73,
  releaseZ = -214.741,
  chuteX = 436
const bayX = (n: number) => chuteX + ((n % 7) - 3) * 2.836
const bayY = (n: number) => 0.651 + Math.floor(n / 7) * 1.301
function parts(k: Kit) {
  k.add('round', 436, 0.198, -212.335, 24.69, 0.032, 27.651, 0xbfc6bd)
  k.add('round', 436, 0.228, -219.588, 24.097, 0.031, 12.489, 0x8babae)
  k.add('round', 436, 3.612, -223.875, 24.211, 6.773, 3.802, navy)
  k.box(436, 5.083, -221.891, 22.716, 2.539, 0.322, 0x4e8794, [1, 14, 2, 9])
  k.add('round', 436, 7.031, -223.049, 24.722, 0.447, 6.029, paper)
  k.box(436, 6.782, -220.313, 23.083, 0.104, 0.217, gold, 16)
  plate(k, 436, 5.998, -220.173, 8.133, '备件仓库', navy)
  for (let j = 0; j < 8; j++) {
    const x = 426.074 + j * 2.836
    k.box(x, 2.779, rackZ, 0.156, 5.101, 2.107, navy)
    k.box(x, 2.779, rackZ + 1.046, 0.139, 5.102, 0.176, steel)
  }
  for (let n = 0; n < 4; n++) {
    const y = bayY(n * 7)
    k.box(436, y - 0.202, rackZ, 20.091, 0.106, 2.174, steel)
    k.box(436, y - 0.208, rackZ + 1.077, 20.127, 0.154, 0.121, flame)
    for (let j = 0; j < 7; j++) {
      for (const s of [-1, 1]) k.box(bayX(j) + 0.604 * s, y - 0.074, rackZ, 0.178, 0.151, 1.379, navy)
      k.box(bayX(j), y - 0.207, rackZ + 1.159, 0.456, 0.094, 0.039, cream)
    }
  }
  // The crane runs in the free aisle with just enough fork clearance under every case.
  k.box(436, 0.31, railZ, 22.484, 0.112, 0.546, navy)
  k.box(436, 0.379, railZ, 22.484, 0.067, 0.293, iron)
  k.box(436, 6.455, railZ, 23.594, 0.217, 0.483, navy)
  k.box(436, 6.596, railZ, 23.646, 0.095, 0.642, mango)
  for (const side of [-1, 1]) {
    const x = 436 + 11.422 * side
    k.box(x, 3.432, railZ, 0.371, 6.438, 0.561, navy)
    k.rod(x, 6.423, railZ, x, 6.764, -221.455, 0.276, steel)
    k.box(x, 1.156, railZ, 0.502, 1.974, 0.752, mango)
    k.box(x, 6.731, railZ, 0.778, 0.12, 0.833, paper)
    k.cyl(x, 6.86, railZ, 0.223, 0.151, cyan, 9)
    k.box(436 + side * 1.297, 0.236, -208.341, 0.098, 0.023, 15.951, cream)
    k.box(436 + side * 0.965, 0.974, -209.091, 0.143, 0.311, 11.716, mango)
    for (let j = 0; j < 5; j++) {
      k.box(436 + side * 0.846, 0.609, -214.133 + 2.452 * j, 0.151, 0.764, 0.221, ink)
    }
  }
  k.box(436, 0.884, -209.072, 1.951, 0.247, 11.725, navy)
  for (let i = 0; i < 36; i++) {
    const z = -214.669 + i * 0.319
    k.rod(435.101, 1.053, z, 436.899, 1.053, z, 0.248, steel)
  }
  k.add('round', 436, 1.431, -202.092, 3.371, 2.387, 3.227, teal)
  k.add('round', 436, 2.628, -202.092, 3.535, 0.211, 3.385, paper)
  k.box(436, 1.639, -203.731, 2.19, 1.056, 0.09, dark)
  k.box(436, 1.228, -200.484, 2.621, 1.887, 0.149, navy)
  for (let j = 0; j < 7; j++) k.box(436, 0.56 + j * 0.23, -200.382, 2.456, 0.173, 0.077, iron)
  k.box(436, 2.326, -200.416, 2.147, 0.091, 0.114, cyan, 11)
  // Twin repair bays beside the dispatch line, with diagnostic terminal, sockets and tool drawers.
  for (const s of [-1, 1]) {
    const x = 436 + s * 7.17
    k.add('round', x, 0.247, -207.449, 7.659, 0.054, 11.819, 0x658b8d)
    k.add('round', x, 0.782, -210.746, 6.27, 1.031, 1.778, navy)
    k.add('round', x, 1.292, -210.746, 6.471, 0.132, 1.888, cream)
    k.box(x, 2.202, -211.614, 6.106, 1.744, 0.149, teal)
    k.box(x, 3.179, -211.563, 6.291, 0.231, 0.442, paper)
    k.box(x, 3.049, -211.404, 5.547, 0.066, 0.147, cream, 16)
    for (let j = 0; j < 3; j++) {
      const u = x - 2.053 + j * 2.052
      for (let h = 0; h < 3; h++) {
        k.box(u, 0.457 + h * 0.291, -209.83, 1.794, 0.24, 0.141, j === 1 ? blue : iron)
        k.box(u, 0.482 + h * 0.291, -209.739, 0.463, 0.039, 0.067, cream)
      }
      k.box(u, 2.085, -211.508, 1.491, 0.942, 0.124, ink)
      for (let m = 0; m < 5; m++) {
        const h = 0.284 + 0.349 * (0.5 + 0.5 * sin(j * 7 + m * 2 + s))
        k.box(u - 0.482 + m * 0.241, 1.746 + h * 0.5, -211.434, 0.16, h, 0.027, m === 4 ? gold : cyan, 11)
      }
      k.cyl(u, 1.411, -210.624, 0.604, 0.104, iron)
      k.cyl(u, 1.489, -210.624, 0.426, 0.076, mango)
      k.cyl(u, 1.569, -210.624, 0.246, 0.094, steel)
    }
    k.cyl(x, 0.478, -205.594, 4.609, 0.405, navy)
    k.cyl(x, 0.704, -205.594, 4.417, 0.049, mango)
    k.cyl(x, 0.756, -205.594, 3.991, 0.058, ink)
    k.add('lowring', x, 0.809, -205.594, 3.145, 3.145, 1.386, cream, 0, 0, pi / 2)
    k.cyl(x, 1.126, -205.594, 1.528, 0.692, iron)
    k.cyl(x, 1.492, -205.594, 1.156, 0.141, paper)
    k.cyl(x, 1.657, -205.594, 0.567, 0.213, navy)
    for (let i = 0; i < 6; i++) {
      const a = (TAU * i) / 6
      k.cyl(x + 0.959 * cos(a), 0.911, -205.594 + 0.959 * sin(a), 0.216, 0.244, steel)
    }
  }
}

function crate(k: Kit, n: number, x: number, y: number, z: number, detail: boolean) {
  const c = [0x52a38e, 0x65899e, 0xe1a053, 0xbd674c][n % 4]
  k.add('round', x, y + 0.38, z, 1.592, 0.758, 1.349, c)
  if (detail) {
    k.add('round', x, y + 0.69, z, 1.639, 0.135, 1.403, cream)
    k.box(x, y + 0.376, z + 0.681, 0.78, 0.326, 0.047, navy)
    k.box(x, y + 0.376, z + 0.712, 0.457, 0.089, 0.035, cream)
  }
}
function transfer(k: Kit, s: Supply, near: boolean) {
  // One common material clock synchronises fork pickup, crane travel and transfer.
  const stock = clamp(s.central()[3] / limits[3])
  const n = Math.ceil(stock * 28)
  const t = s.state.output[3] * 0.477 + s.state.repaired * 0.736
  const phase = mod(t, 1)
  const current = n ? mod(Math.floor(t) * 11, n) : 0
  const next = n ? mod((Math.floor(t) + 1) * 11, n) : 0
  const place = (v: number) => lerp(bayX(v), chuteX, smooth((phase - 0.279) / 0.241))
  const back = smooth((phase - 0.741) / 0.259)
  const x = lerp(place(current), bayX(next), back)
  const rise = smooth((phase - 0.121) / 0.048) - smooth((phase - 0.618) / 0.053)
  const liftY = lerp(lerp(bayY(current), 1.179, smooth((phase - 0.293) / 0.209)), bayY(next), back)
  const y = liftY + 0.127 * rise
  const extension = smooth(phase / 0.116) - smooth((phase - 0.177) / 0.102)
  const delivery = smooth((phase - 0.522) / 0.091) - smooth((phase - 0.671) / 0.075)
  const z = railZ + extension * (rackZ - railZ) + delivery * (releaseZ - railZ)
  for (let i = 0; i < n; i++) if (i !== current || phase < 0.121) crate(k, i, bayX(i), bayY(i), rackZ, near)
  if (n > 0 && phase >= 0.121) {
    if (phase < 0.671) crate(k, current, x, y, z, near)
    else if (phase < 0.95)
      crate(k, current, chuteX, 1.179, lerp(releaseZ, -202.547, (phase - 0.671) / 0.279), near)
  }
  for (const side of [-1, 1]) {
    k.box(x + 1.131 * side, 3.395, railZ, 0.206, 5.947, 0.343, mango)
    k.box(x + 1.13 * side, 3.395, railZ + 0.195, 0.142, 5.83, 0.062, ink)
    k.box(x + 1.13 * side, y + 0.257, railZ, 0.308, 0.809, 0.498, steel)
    k.box(x + 0.315 * side, y - 0.053, (railZ + z) / 2, 0.211, 0.087, 1.259 + Math.abs(z - railZ), navy)
  }
  k.box(x, y - 0.108, railZ, 2.291, 0.123, 1.368, iron)
  k.box(x, 6.192, railZ, 2.669, 0.273, 0.738, paper)
  k.box(x, 0.478, railZ, 2.551, 0.171, 0.706, iron)
  k.cyl(x, 6.37, railZ + 0.399, 0.156, 0.258, cyan, 11)
  k.box(x, y - 0.084, railZ + 0.704, 1.961, 0.073, 0.082, cyan, 11)
  for (const side of [-1, 1]) {
    const u = 436 + side * 7.17
    const angle = s.state.repaired * 8.27 * side
    k.cyl(u, 1.841, -205.594, 0.719, 0.179, teal)
    for (let j = 0; j < 3; j++)
      k.box(u, 1.933, -205.594, 2.262, 0.174, 0.236, j ? steel : flame, 0, angle + (pi * j) / 3)
  }
}

export function cycleArt(k: Kit) {
  k.at()
  pier(k)
  waterWorks(k)
  sorter(k)
  parts(k)
  k.at()
}
export function cycleMotion(k: Kit, s: Supply, eye: { x: number; y: number; z: number }) {
  if (Math.hypot(eye.x - 398, eye.z + 209, eye.y) > 201) return
  k.at()
  const state = s.state
  const d = Math.hypot(eye.x - 367, eye.z + 204, eye.y)
  if (d < 159)
    circulate(
      k,
      (state.purified + state.marine) * 2.75,
      clamp(state.store[1] / limits[1]),
      s.make[1] > 0.001,
      d < 49,
    )
  const sd = Math.hypot(eye.x - 405, eye.z + 209, eye.y)
  if (sd < 124) sortMotion(k, state.recycled * 17.8, clamp(state.scrap / 160), s.recycling > 0.001, sd < 44)
  const wd = Math.hypot(eye.x - 436, eye.z + 217, eye.y)
  if (wd < 146) transfer(k, s, wd < 42)
  k.at()
}
