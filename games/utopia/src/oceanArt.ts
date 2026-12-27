import * as T from 'three'
import { Kit, custom, paper, cream } from './kit.ts'
import { cos, sin, pi, TAU, clamp, rand } from './math.ts'

// The craft, fins and foliage are lofted across a shared, smooth parametric
// surface. +X is forward for the swimmers and animals, +Y points out of water.
type Warp = (x: number, y: number, z: number) => [number, number, number]
function sculpt(orient: Warp, sides = 24, rows = 14) {
  const g = new T.SphereGeometry(0.5, sides, rows).rotateZ(pi / 2)
  const p = g.getAttribute('position')
  for (let j = 0; j < p.count; j++) p.setXYZ(j, ...orient(p.getX(j), p.getY(j), p.getZ(j)))
  g.computeVertexNormals()
  // Smooth normals at both the seam and the poles where UVs are split.
  const n = g.getAttribute('normal'),
    v = new T.Vector3()
  for (let j = 0; j <= rows; j++) {
    const b = j * (sides + 1),
      step = j === 0 || j === rows ? 1 : sides
    v.set(0, 0, 0)
    for (let i = b; i <= b + sides; i += step) {
      v.x += n.getX(i)
      v.y += n.getY(i)
      v.z += n.getZ(i)
    }
    v.normalize()
    for (let i = b; i <= b + sides; i += step) n.setXYZ(i, v.x, v.y, v.z)
  }
  return custom(g)
}
const hull = sculpt((x, y, z) => [
  x * 0.99,
  y * (1.1 - x * 0.5) + Math.max(0, x) * x * 1.1,
  z * (1.06 - 0.57 * x + 0.43 * y),
])
const plank = sculpt((x, y, z) => [x, y + Math.pow(Math.abs(x), 3) * (2.5 + 4 * x), z * (1.02 - 0.28 * x)])
const fluke = sculpt((x, y, z) => [x - 1.32 * z * z, y, z * (0.97 - 0.27 * x)], 16, 10)
const roll = new T.Matrix4()
const navy = 0x152940,
  teal = 0x00c2be,
  lemon = 0xffdd42,
  tangerine = 0xff5736,
  skin = 0xe49c72,
  hair = 0x412833
const both = [-1, 1]
function riderHead(k: Kit, x: number, y: number, helmet: boolean) {
  k.ball(x - 0.01, y - 0.087, 0, 0.081, 0.135, 0.078, skin)
  k.ball(x, y, 0, 0.167, 0.198, 0.167, skin)
  k.ball(x - 0.024, y + 0.042, 0, 0.189, 0.145, 0.188, hair)
  if (helmet) {
    k.ball(x - 0.012, y + 0.053, 0, 0.213, 0.169, 0.212, lemon)
    k.ball(x - 0.005, y + 0.122, 0, 0.154, 0.036, 0.039, tangerine)
    k.ball(x + 0.073, y + 0.073, 0, 0.132, 0.033, 0.192, lemon)
    k.ball(x + 0.054, y + 0.005, 0, 0.099, 0.067, 0.181, navy)
    k.ball(x + 0.066, y + 0.009, 0, 0.09, 0.045, 0.167, 0x468ab2)
  } else {
    k.ball(x - 0.111, y + 0.052, 0, 0.096, 0.12, 0.112, hair)
    k.ball(x - 0.093, y + 0.04, 0, 0.052, 0.087, 0.093, lemon)
    k.ball(x + 0.033, y + 0.08, 0.038, 0.123, 0.063, 0.084, hair)
    for (const s of both) k.ball(x + 0.076, y + 0.001, s * 0.034, 0.013, 0.023, 0.017, navy)
  }
  k.ball(x + 0.081, y - 0.015, 0, 0.022, 0.029, 0.025, skin)
  for (const s of both) k.ball(x, y - 0.01, s * 0.082, 0.031, 0.047, 0.019, skin)
}
function jetski(k: Kit) {
  k.add(hull, 0, 0.034, 0, 1.98, 0.335, 0.665, navy)
  k.add(hull, 0, 0.122, 0, 2.02, 0.203, 0.727, teal)
  k.add(hull, 0.016, 0.184, 0, 1.96, 0.127, 0.737, paper)
  k.add(hull, 0.471, 0.224, 0, 0.996, 0.326, 0.576, teal, 0, 0, 0, -0.12)
  k.add(hull, 0.45, 0.327, 0, 0.709, 0.17, 0.493, navy, 0, 0, 0, -0.17)
  k.add('orb', 0.39, 0.404, 0, 0.351, 0.103, 0.355, 0x407891, 0, 0, 0, -0.29)
  k.ball(-0.28, 0.251, 0, 1.053, 0.22, 0.33, navy)
  k.ball(-0.338, 0.319, 0, 0.89, 0.11, 0.294, 0x405165)
  k.add('round', -0.802, 0.139, 0, 0.316, 0.068, 0.5, navy)
  k.rod(-0.75, 0.058, 0, -1.004, 0.035, 0, 0.132, navy)
  k.rod(0.297, 0.293, 0, 0.178, 0.52, 0, 0.061, navy)
  k.rod(0.18, 0.52, -0.206, 0.18, 0.52, 0.206, 0.033, navy)
  k.ball(0.183, 0.518, 0, 0.081, 0.057, 0.107, 0x689faa)
  for (const s of both) {
    k.ball(-0.32, 0.196, s * 0.22, 0.889, 0.088, 0.171, navy)
    k.add('orb', 0.51, 0.264, s * 0.232, 0.34, 0.033, 0.062, lemon, 0, 0.25 * s, 0, -0.21)
    k.add('orb', 0.688, 0.28, s * 0.161, 0.123, 0.06, 0.085, cream, 9, 0.28 * s)
    k.ball(-0.751, 0.211, s * 0.171, 0.13, 0.053, 0.064, tangerine, 9)
    k.rod(-0.69, 0.299, s * 0.12, -0.83, 0.196, s * 0.175, 0.03, paper)
    k.rod(0.39, 0.299, s * 0.2, 0.354, 0.377, s * 0.262, 0.024, navy)
    k.ball(0.35, 0.379, s * 0.261, 0.045, 0.063, 0.11, navy)
    k.ball(0.334, 0.381, s * 0.26, 0.027, 0.05, 0.092, 0x91d8df)
    k.ball(-0.041, 0.246, s * 0.203, 0.16, 0.057, 0.075, tangerine)
    k.rod(-0.07, 0.25, s * 0.206, 0.02, 0.398, s * 0.165, 0.075, navy)
    k.ball(0.02, 0.398, s * 0.165, 0.094, 0.098, 0.08, navy)
    k.rod(0.02, 0.398, s * 0.165, -0.207, 0.422, s * 0.062, 0.104, navy)
    k.rod(-0.09, 0.634, s * 0.104, -0.006, 0.522, s * 0.174, 0.073, navy)
    k.ball(-0.006, 0.522, s * 0.174, 0.071, 0.07, 0.07, skin)
    k.rod(-0.006, 0.522, s * 0.174, 0.18, 0.52, s * 0.156, 0.055, skin)
    k.ball(0.18, 0.52, s * 0.156, 0.071, 0.072, 0.066, navy)
  }
  k.ball(-0.206, 0.42, 0, 0.2, 0.153, 0.194, navy)
  k.add('orb', -0.148, 0.546, 0, 0.189, 0.327, 0.246, tangerine, 0, 0, 0, -0.465)
  k.add('orb', -0.168, 0.509, 0, 0.196, 0.063, 0.249, navy, 0, 0, 0, -0.465)
  k.add('orb', -0.128, 0.598, 0, 0.184, 0.046, 0.245, lemon, 0, 0, 0, -0.465)
  riderHead(k, -0.029, 0.763, true)
}
function surfer(k: Kit, t: number, tilt: number) {
  k.add(plank, 0, 0.035, 0, 1.61, 0.091, 0.501, tangerine)
  k.add(plank, 0, 0.048, 0, 1.605, 0.085, 0.466, cream)
  k.add(plank, 0.015, 0.059, 0, 1.556, 0.071, 0.088, teal)
  k.add(plank, -0.437, 0.077, 0, 0.545, 0.044, 0.297, navy)
  k.rod(-0.572, 0.018, 0, -0.686, -0.146, 0, 0.05, teal)
  const crouch = 0.043 * sin(t * 3) + 0.064 * Math.abs(tilt)
  const h = 0.487 - crouch,
    bend = tilt * 0.084
  for (const s of both) {
    const x = s * 0.284 - 0.055
    k.add('orb', x, 0.123, s * 0.039, 0.152, 0.055, 0.068, skin, 0, 1.1)
    k.rod(x - 0.016, 0.14, s * 0.055, x * 0.74, 0.285, s * 0.135 + 0.074, 0.071, skin)
    k.ball(x * 0.74, 0.285, s * 0.135 + 0.074, 0.079, 0.083, 0.077, skin)
    k.rod(x * 0.74, 0.285, s * 0.135 + 0.074, -0.071 + s * 0.058, h, 0, 0.092, navy)
    k.rod(
      -0.031 + s * 0.098,
      h + 0.211,
      bend,
      0.016 + 0.247 * s,
      h + 0.19 + s * 0.066,
      0.149 * s + bend,
      0.057,
      teal,
    )
    k.ball(0.016 + 0.247 * s, h + 0.19 + s * 0.066, 0.149 * s + bend, 0.063, 0.06, 0.064, skin)
    k.rod(
      0.016 + 0.247 * s,
      h + 0.19 + s * 0.066,
      0.149 * s + bend,
      0.05 + 0.396 * s,
      h + 0.131 + s * 0.084,
      0.185 * s + bend,
      0.046,
      skin,
    )
    k.ball(0.05 + 0.396 * s, h + 0.131 + s * 0.084, 0.185 * s + bend, 0.088, 0.039, 0.056, skin)
  }
  k.ball(-0.071, h, 0, 0.216, 0.159, 0.174, navy)
  k.add('orb', -0.047, h + 0.126, bend * 0.53, 0.223, 0.321, 0.178, teal, 0, 0.39, -tilt * 0.37, -0.19)
  k.ball(-0.036, h + 0.214, bend, 0.263, 0.101, 0.163, teal)
  k.ball(-0.07, h + 0.038, bend * 0.16, 0.232, 0.051, 0.196, lemon)
  riderHead(k, 0.019, h + 0.346, false)
}
function snorkeler(k: Kit, t: number, power: number) {
  k.ball(-0.005, -0.072, 0, 0.548, 0.196, 0.247, navy)
  k.ball(0.096, -0.057, 0, 0.225, 0.187, 0.262, teal)
  k.ball(0.28, -0.084, 0, 0.214, 0.192, 0.192, skin)
  k.ball(0.25, -0.044, 0, 0.229, 0.171, 0.209, navy)
  k.ball(0.288, -0.081, 0, 0.053, 0.216, 0.216, lemon)
  k.ball(0.297, -0.159, 0, 0.151, 0.084, 0.221, navy)
  k.ball(0.3, -0.18, 0, 0.13, 0.054, 0.199, 0x75dbee)
  k.rod(0.352, -0.124, 0, 0.351, -0.145, -0.109, 0.029, navy)
  k.rod(0.351, -0.145, -0.109, 0.266, -0.046, -0.109, 0.032, navy)
  k.rod(0.266, -0.046, -0.109, 0.218, 0.175, -0.109, 0.033, lemon)
  k.rod(0.218, 0.15, -0.109, 0.209, 0.193, -0.109, 0.038, tangerine)
  for (const s of both) {
    const kick = s * (0.036 + 0.085 * power) * sin(5.42 * t)
    const reach = 0.12 + 0.069 * s * sin(t * 2.5)
    k.rod(0.132, -0.092, s * 0.097, 0.282, -0.16, s * (0.141 + reach), 0.064, navy)
    k.ball(0.282, -0.16, s * (0.141 + reach), 0.069, 0.066, 0.064, navy)
    k.rod(0.282, -0.16, s * (0.141 + reach), 0.442, -0.175, s * (0.061 + reach), 0.055, navy)
    k.ball(0.452, -0.175, s * (0.061 + reach), 0.094, 0.047, 0.065, skin)
    k.rod(-0.197, -0.086, s * 0.054, -0.401, -0.105 + kick * 0.48, s * 0.092, 0.098, navy)
    k.ball(-0.401, -0.105 + kick * 0.48, s * 0.092, 0.092, 0.092, 0.084, navy)
    k.rod(-0.401, -0.105 + kick * 0.48, s * 0.092, -0.632, -0.085 + kick, s * 0.102, 0.066, navy)
    k.add(fluke, -0.714, -0.087 + kick, s * 0.106, 0.398, 0.048, 0.154, lemon, 0, 0, 0, -kick * 2)
    k.ball(-0.634, -0.085 + kick, s * 0.104, 0.152, 0.066, 0.081, teal)
  }
}

export function waterPlayer(
  k: Kit,
  kind: 'ski' | 'surf' | 'dive',
  x: number,
  y: number,
  z: number,
  a: number,
  t: number,
  speed: number,
  tilt: number,
) {
  const ski = kind === 'ski',
    dive = kind === 'dive',
    drive = clamp(speed / (ski ? 14 : dive ? 2.2 : 7))
  k.at(x, y, z, a)
  if (!dive) k.grade(sin(3.9 * t) * 0.024 + drive * (ski ? 0.067 : 0.014))
  k.base.multiply(roll.makeRotationX(-tilt * (ski ? 0.29 : dive ? 0.13 : 0.21) + 0.024 * sin(2 * t)))
  if (ski) jetski(k)
  else if (dive) snorkeler(k, t, drive)
  else surfer(k, t, tilt)
  // Breaking crests stay level with the water even when the rider banks.
  k.at(x, y, z, a)
  if (drive > 0.025) {
    const count = ski ? 26 : dive ? 8 : 17
    for (const s of both)
      for (let j = 0; j < count; j++) {
        const u = ((j + t * (ski ? 9 : dive ? 3 : 6)) % count) / count
        const L = dive ? 0.76 + 0.8 * drive : ski ? 1.21 + 5.15 * drive : 1.07 + 3.05 * drive
        const r = (1 - u * 0.78) * (0.24 + 0.15 * sin(j * 173 + s)) * (dive ? 0.52 : 1)
        const sz = (dive ? 0.149 : ski ? 0.318 : 0.239) + u * L * (0.18 + 0.032 * cos(j * 9))
        const side = s * sz + u * u * tilt * L * 0.34
        k.add(
          spot,
          -u * L,
          0.011,
          side,
          (L / count) * 1.65,
          r * 0.27,
          r * (1.14 + 1.9 * u),
          j % 3 ? paper : 0xa8e7ec,
          0,
          0.18 * s + u * tilt * 0.54,
        )
        if (ski && j % 2 === 0)
          k.add(
            spot,
            -0.68 - u * 1.46,
            0.068 + drive * (0.36 + sin(j * 9) * 0.18) * sin(pi * u),
            s * (0.172 + u * 0.41),
            r * 0.42,
            r * 0.35,
            r * 0.26,
            paper,
          )
      }
  }
  k.at()
}

// Gentle ridges in the substrate. The coral anchors sample the same height
// function used by the bed so shells don't float above a trough.
const sandY = (x: number, z: number) =>
  -6 +
  0.13 * sin(0.37 * x + 0.26 * z) +
  0.1 * sin(0.61 * z - 0.09 * x) +
  0.047 * cos(2.4 * x + 0.41 * sin(z) + 0.52 * z)
let floorShape = ''
function bed() {
  if (!floorShape) {
    const g = new T.PlaneGeometry(168, 136, 278, 172).rotateX(-pi / 2).translate(99, 0, 255)
    const p = g.getAttribute('position')
    for (let j = 0; j < p.count; j++) p.setY(j, sandY(p.getX(j), p.getZ(j)))
    g.computeVertexNormals()
    floorShape = custom(g)
  }
  return floorShape
}
const blade = sculpt((x, y, z) => [z * 0.47 + sin(8 * x) * 0.58 + 1.92 * x * x, x, y * (1.2 - x)], 6, 7)
const shelf = sculpt(
  (x, y, z) => {
    const wave = 1 + 0.062 * sin(19 * x + 9 * z) + 0.05 * sin(18 * z - 10 * x)
    return [x * wave, y * 0.62 + 1.81 * (x * x + z * z) + 0.074 * sin(21 * x - 15 * z), z * wave]
  },
  16,
  9,
)
const chimney = custom(
  new T.LatheGeometry(
    [
      [0.04, 0],
      [0.4, 0.04],
      [0.49, 0.18],
      [0.37, 0.66],
      [0.472, 0.949],
      [0.46, 0.989],
      [0.37, 1],
      [0.325, 0.96],
      [0.249, 0.74],
      [0, 0.55],
    ].map(([x, y]) => new T.Vector2(x, y)),
    12,
  ),
)
const antler = custom(
  new T.LatheGeometry(
    [
      [0.02, -0.5],
      [0.5, -0.48],
      [0.37, 0.38],
      [0.299, 0.48],
      [0, 0.5],
    ].map(([x, y]) => new T.Vector2(x, y)),
    8,
  ),
)
const spot = sculpt((x, y, z) => [x, y, z], 8, 5)
const gardens = [0x38a67d, 0x47906e, 0x76ae69, 0x71be83, 0x54b1a0]
const fans = [0xf57d59, 0xfc5860, 0xf7a257, 0xc3649b, 0xe383ab]
const sandstones = [0x92a499, 0x698c87, 0x779c90, 0x90ada0, 0x94a090]

function coralTree(k: Kit, r: () => number, s: number, c: number) {
  const cap = c === fans[2] ? 0xffdf92 : 0xffb0a7
  k.rod(0, 0, 0, 0, 0.38 * s, 0, 0.152 * s, c, 0, antler)
  for (let j = 0; j < 5; j++) {
    const x = (j - 2) * s * 0.226,
      y = s * (0.432 + r() * 0.219),
      z = s * (r() - 0.5) * 0.37
    k.rod(0, s * (0.115 + r() * 0.145), 0, x, y, z, s * 0.101, c, 0, antler)
    for (const d of both) {
      const X = x + d * (0.071 + 0.049 * r()) * s,
        Y = y + s * (0.15 + r() * 0.247),
        Z = z + s * (r() - 0.5) * 0.25
      k.rod(x * 0.88, y - 0.08 * s, z * 0.9, X, Y, Z, 0.078 * s, c, 0, antler)
      k.add(spot, X, Y, Z, s * 0.056, s * 0.069, s * 0.056, cap)
    }
  }
}
function seagrass(k: Kit, r: () => number, x: number, z: number, tall: number) {
  k.at(x, sandY(x, z) - 0.08, z, r() * TAU)
  for (let j = 0; j < 8; j++) {
    const a = 2.4 * j,
      w = 0.083 + r() * 0.11,
      h = tall * (0.61 + r() * 0.55),
      f = 0.09 + 0.28 * r()
    k.add(blade, cos(a) * f, h * 0.44, -sin(a) * f, w * 0.72, h, w, gardens[j % 5], 0, a, 0, -f * 1.1)
  }
}
export function reefArt(k: Kit) {
  const r = rand(92257)
  k.at()
  k.add(bed(), 0, 0, 0, 1, 1, 1, 0xf8dfb5)
  // Several arcs of patch reefs, leaving sandy channels through the lagoon.
  for (let i = 0; i < 41; i++) {
    const x = 66 + (i % 8) * 8.15 + 4 * (r() - 0.5),
      z = 227 + Math.floor(i / 8) * 9.2 + 5.6 * sin(i * 1.54) + r() * 1.62
    const s = 0.86 + r() * 0.86
    for (let j = 0; j < 6; j++) {
      const a = j * 2.4,
        w = s * (j === 0 ? 1.24 : 0.41 + 0.49 * r())
      const X = x + cos(a) * 1.11 * s * (j === 0 ? 0 : 1),
        Z = z + sin(a) * 1.16 * s * (j === 0 ? 0 : 1),
        Y = sandY(X, Z)
      k.at(X, Y, Z, r() * TAU)
      k.add('boulder', 0, w * 0.06, 0, w * 1.98, w, w * 1.5, sandstones[Math.floor(r() * 5)], 60)
      k.add(shelf, 0, w * 0.355, 0, w * 1.48, w * 0.39, w * 1.034, 0x759f73, 0, 0, 0.1, 0.075)
      if ((i + j) % 4 === 0) {
        k.at(X, Y + 0.35 * w, Z, a)
        coralTree(k, r, 0.61 + 0.36 * w, fans[i % 5])
      } else if ((i + j) % 4 === 1) {
        for (let b = 0; b < 5; b++) {
          const h = (0.24 + 0.24 * r()) * w
          k.add(
            chimney,
            0.268 * w * cos(2.4 * b),
            0.346 * w,
            0.223 * w * sin(2.4 * b),
            0.211 * w,
            h,
            0.211 * w,
            b % 2 ? 0xd791dc : 0xb073bb,
            0,
            2.4 * b,
            0,
            -0.236,
          )
        }
      } else {
        for (let b = 0; b < 6; b++) {
          const R = b * 0.061 * w,
            h = (1 - 0.11 * b) * w
          const c = (i + j) % 4 === 2 ? [0xf6b065, 0xffd88d] : [0xed8471, 0xffaea1]
          k.add(
            shelf,
            cos(b * 2.4) * R,
            0.64 * w - b * 0.044 * w,
            sin(b * 2.4) * R,
            h * 0.911,
            h * 0.224,
            h * 0.725,
            c[b % 2],
            0,
            b * 2.4,
            0,
            -0.139,
          )
        }
      }
      seagrass(k, r, X + w * cos(a), Z + w * sin(a), 0.43 + r() * 0.63)
    }
    for (let j = 0; j < 10; j++) {
      const a = j * 2.398,
        R = 2.34 * s + r() * 1.64,
        X = x + cos(a) * R,
        Z = z + sin(a) * R
      const w = 0.12 + r() * 0.44
      k.at(X, sandY(X, Z), Z, a)
      k.add('boulder', 0, 0.015, 0, w, 0.55 * w, 0.72 * w, sandstones[j % 5], 60)
      k.add(spot, w * 0.64, 0.022, w * 0.304, w * 0.39, w * 0.186, 0.22 * w, 0xbeb393)
    }
    // Five-armed sea stars and scallops with radiating ribs.
    for (let j = 0; j < 3; j++) {
      const X = x + sin(i * 17 + j * 4) * 3.17,
        Z = z + cos(i * 17 + j * 4) * 3.62
      k.at(X, sandY(X, Z) + 0.042, Z, r() * TAU)
      if (j === 0) {
        k.ball(0, 0, 0, 0.22, 0.095, 0.22, tangerine)
        for (let b = 0; b < 5; b++) {
          const a = (TAU * b) / 5
          k.add(spot, cos(a) * 0.125, 0, -sin(a) * 0.125, 0.32, 0.067, 0.105, tangerine, 0, a)
          for (let u = 1; u <= 3; u++)
            k.add(spot, cos(a) * u * 0.058, 0.038, -sin(a) * u * 0.058, 0.03, 0.021, 0.03, 0xffb969)
        }
      } else {
        k.add(spot, 0.097, 0, 0, 0.19, 0.073, 0.247, cream)
        for (let b = -3; b <= 3; b++) {
          const a = 0.28 * b
          k.add(
            spot,
            0.086 * cos(a),
            0.015,
            -0.086 * sin(a),
            0.214,
            0.066,
            0.033,
            b % 2 ? 0xfac9a4 : paper,
            0,
            a,
          )
        }
      }
    }
  }
  k.at()
}

// Worldline shared with the observation camera. Heading follows the actual
// derivative of each ellipse rather than a linear angular interpolation.
const routes = [
  [78, 241, 4.6, 3.43, 0.26, 2.1, -3.24],
  [93, 253, 6.1, 4.3, -0.226, 5.34, -2.9],
  [108, 240, 4.54, 4.2, 0.268, 0.63, -3.1],
  [113, 254, 6.74, 4.97, 0.155, 3.85, -2.41],
  [91, 237, 7.05, 4.84, -0.21, 2.24, -2.84],
]
export function speciesAt(i: number, t: number) {
  const [X, Z, R, S, v, p, Y] = routes[i % 5],
    u = p + t * v
  return {
    x: X + cos(u) * R,
    y: Y + 0.286 * sin(2.58 * u),
    z: Z + sin(u) * S,
    a: Math.atan2(-v * S * cos(u), -v * R * sin(u)),
  }
}
const fishBody = sculpt((x, y, z) => [x, y * (1 + x * 0.6), z * (1 + x * 0.33)], 16, 11)
const tail = sculpt((x, y, z) => [x - 1.24 * y * y, y * (1 - 0.71 * x), z], 10, 8)
// Curved latitudinal bands wrap around both sides of the clownfish.
function band(start: number, end: number, radius: number) {
  const profile: T.Vector2[] = []
  for (let j = 0; j <= 8; j++) {
    const x = start + ((end - start) * j) / 8
    profile.push(new T.Vector2(Math.sqrt(0.25 - x * x) * (1 + 0.48 * x) * radius, x))
  }
  return custom(new T.LatheGeometry(profile, 18).rotateZ(-pi / 2))
}
const stripes = [
  [-0.341, -0.228],
  [-0.147, 0.003],
  [0.181, 0.294],
].map(([l, h]) => [band(l - 0.015, h + 0.015, 1.019), band(l, h, 1.035)])
const clown = sculpt((x, y, z) => [x, y * (1 + x * 0.48), z * (1 + x * 0.48)], 18, 16)
const paint = [0xff762b, 0x2d75f5, 0xffdf24]
function fish(k: Kit, i: number, t: number, s: number, detail: boolean) {
  const h = [0.379, 0.421, 0.542][i] * s,
    L = 0.734 * s,
    w = 0.202 * s
  const c = paint[i],
    rim = i === 2 ? 0xffac17 : navy
  const wag = 0.35 * sin(7.47 * t),
    fin = sin(t * 5.42)
  k.add(i === 0 ? clown : fishBody, 0, 0, 0, L, h, w, c)
  k.add(tail, -0.413 * s, 0, 0.109 * s * wag, 0.241 * s, 0.297 * s, 0.047 * s, rim, 0, wag)
  k.add(tail, -0.414 * s, 0, 0.109 * s * wag, 0.188 * s, 0.234 * s, 0.057 * s, i === 1 ? lemon : c, 0, wag)
  k.add('orb', -0.047 * s, h * 0.42, 0, 0.41 * s, h * (i === 2 ? 0.5 : 0.428), 0.063 * s, rim, 0, 0, 0, -0.23)
  k.add('orb', -0.03 * s, h * 0.41, 0, 0.387 * s, h * 0.377, 0.073 * s, c, 0, 0, 0, -0.197)
  k.add('orb', -0.154 * s, -h * 0.317, 0, 0.254 * s, h * 0.31, 0.052 * s, rim, 0, 0, 0, 0.26)
  if (i === 0) {
    for (const [edge, middle] of stripes) {
      k.add(edge, 0, 0, 0, L, h, w, navy)
      k.add(middle, 0, 0, 0, L, h, w, paper)
    }
  }
  if (i === 2) k.add(spot, 0.346 * s, -0.036 * s, 0, 0.125 * s, 0.067 * s, 0.08 * s, c)
  for (const d of both) {
    if (i === 1) {
      k.add(spot, 0.009 * s, h * 0.18, d * 0.09 * s, 0.501 * s, 0.105 * s, 0.042 * s, navy, 0, 0, 0, 0.084)
      k.add(spot, -0.117 * s, 0.003 * s, d * 0.086 * s, 0.234 * s, 0.157 * s, 0.051 * s, navy)
      k.add(spot, -0.121 * s, 0.023 * s, d * 0.109 * s, 0.121 * s, 0.084 * s, 0.027 * s, c)
    }
    if (detail)
      k.add(
        spot,
        0.248 * s,
        0.05 * s,
        d * 0.076 * s,
        0.091 * s,
        0.091 * s,
        0.038 * s,
        i === 2 ? cream : lemon,
      )
    k.add(spot, 0.251 * s, 0.05 * s, d * 0.084 * s, 0.067 * s, 0.067 * s, 0.036 * s, navy)
    if (detail) k.add(spot, 0.261 * s, 0.064 * s, d * 0.102 * s, 0.019 * s, 0.019 * s, 0.012 * s, paper)
    k.add(
      spot,
      0.051 * s,
      -h * 0.082,
      0.128 * s * d,
      0.188 * s,
      0.092 * s,
      0.039 * s,
      i === 1 ? lemon : c,
      0,
      d * (0.45 + 0.225 * fin),
      0,
      0.322,
    )
  }
}
function turtle(k: Kit, t: number) {
  const jade = 0x4e9374,
    jadeLight = 0xa6c77e,
    moss = 0x527951
  k.ball(0, 0, 0, 1.248, 0.534, 0.922, 0x355d52)
  k.ball(0.026, -0.074, 0, 1.282, 0.404, 0.93, 0xe2c995)
  k.ball(0, -0.016, 0, 1.29, 0.116, 0.971, jadeLight)
  k.ball(0.626, -0.028, 0, 0.561, 0.237, 0.23, jade)
  k.ball(0.771, 0.048, 0, 0.392, 0.294, 0.287, jadeLight)
  k.ball(0.775, 0.088, 0, 0.384, 0.247, 0.291, jade)
  k.ball(0.836, -0.017, 0, 0.274, 0.093, 0.239, 0xe8d497)
  k.ball(-0.589, -0.03, 0, 0.35, 0.129, 0.134, jade)
  for (let j = -1; j <= 1; j++) {
    k.add('orb', j * 0.304, 0.245 - 0.037 * j * j, 0, 0.34, 0.096, 0.354, moss, 0, 0, 0, -0.22 * j)
    k.add('orb', j * 0.304, 0.276 - 0.037 * j * j, 0, 0.19, 0.055, 0.162, 0x719962, 0, 0, 0, -0.22 * j)
  }
  for (const d of both) {
    const stroke = 0.418 * sin(t * 2.09)
    k.add(
      fluke,
      0.237,
      -0.061 - sin(stroke) * 0.42,
      d * (0.364 + 0.372 * cos(stroke)),
      0.47,
      0.112,
      0.923,
      jade,
      0,
      0.364 * d,
      d * stroke,
    )
    k.add(fluke, -0.539, -0.081, d * 0.387, 0.359, 0.103, 0.494, jadeLight, 0, d * 0.87, -d * stroke * 0.49)
    k.ball(0.846, 0.103, d * 0.135, 0.083, 0.093, 0.046, 0x22403e)
    k.ball(0.853, 0.121, d * 0.155, 0.029, 0.03, 0.017, cream)
    for (let j = 0; j < 4; j++) {
      const x = (j - 1.5) * 0.237
      k.add(
        'orb',
        x,
        0.167 - x * x * 0.44,
        d * 0.244,
        0.306,
        0.11,
        0.307,
        j % 2 ? 0x729955 : 0x5d925c,
        0,
        0,
        0.512 * d,
        -x * 0.72,
      )
      k.add(spot, 0.681 + j * 0.056, 0.151, d * 0.094, 0.048, 0.04, 0.043, moss)
    }
  }
}
function ray(k: Kit, t: number) {
  const flap = 0.322 * sin(t * 2.51)
  k.ball(0, 0, 0, 1.495, 0.288, 0.738, 0x2b5568)
  k.ball(0.04, -0.041, 0, 1.489, 0.227, 0.708, cream)
  k.ball(0.546, -0.009, 0, 0.572, 0.166, 0.491, 0x40687c)
  let dx = -0.5,
    dz = 0
  for (let j = 1; j <= 10; j++) {
    const X = -0.5 - j * 0.163,
      Z = sin(t * 2.52 - j * 0.345) * 0.022 * j
    k.rod(dx, -0.026, dz, X, -0.026, Z, 0.065 - 0.005 * j, navy, 0, 'pole')
    dx = X
    dz = Z
  }
  for (const d of both) {
    k.add(
      fluke,
      -0.081,
      -0.454 * sin(flap),
      d * (0.249 + 0.46 * cos(flap)),
      0.811,
      0.16,
      1.35,
      0x2b5568,
      0,
      0.341 * d,
      d * flap,
    )
    k.ball(0.52, 0.067, 0.175 * d, 0.084, 0.084, 0.086, navy)
    for (let j = 0; j < 13; j++) {
      // Project each pearl onto the deformed wing before applying the
      // same roll and sweep as the wing. The spots move with the skin.
      const u = 0.207 * sin(2.392 * j),
        w = d * (0.029 * j - 0.143)
      const X = 0.811 * (u - 1.32 * w * w),
        Y = 0.16 * Math.sqrt(0.25 - u * u - w * w),
        Z = 1.35 * w * (0.97 - 0.27 * u)
      const h = cos(flap) * Y - d * sin(flap) * Z,
        span = d * sin(flap) * Y + cos(flap) * Z
      k.add(
        spot,
        -0.081 + cos(0.341) * X + d * sin(0.341) * span,
        -0.454 * sin(flap) + h,
        d * (0.249 + 0.46 * cos(flap)) - d * sin(0.341) * X + cos(0.341) * span,
        0.047,
        0.029,
        0.047,
        paper,
      )
    }
  }
  for (let j = 0; j < 13; j++) {
    const x = (j - 6) * 0.078,
      z = 0.098 * cos(j * 2.37)
    k.add(spot, x, 0.144 * Math.sqrt(1 - (x / 0.747) ** 2 - (z / 0.369) ** 2), z, 0.048, 0.028, 0.045, cream)
  }
}
export function reefLife(k: Kit, t: number) {
  for (let i = 0; i < 5; i++) {
    const { x, y, z, a } = speciesAt(i, t)
    k.at(x, y, z, a).grade(0.097 * cos(t * 0.865 + i))
    if (i === 3) turtle(k, t)
    else if (i === 4) ray(k, t)
    else {
      fish(k, i, t, 1, true)
      for (let j = 1; j <= 6; j++) {
        const behind = 0.54 + j * 0.35,
          off = (j % 2 ? 1 : -1) * (0.396 + j * 0.163 + 0.237 * sin(t + j))
        k.at(
          x - behind * cos(a) + off * sin(a),
          y + 0.4 * sin(0.8 * t + j * 1.75),
          z + behind * sin(a) + off * cos(a),
          a + 0.17 * cos(0.77 * t + j),
        )
        fish(k, i, t + 0.196 * j, 0.49 + 0.117 * cos(j * 8.19), false)
      }
    }
  }
  // Rising pearl bubbles cluster near vents and grow towards the surface.
  for (let j = 0; j < 10; j++) {
    const x = 72 + 5.25 * j,
      z = 247 + 10 * sin(5.125 * j)
    k.at(x, -5.326, z)
    for (let b = 0; b < 9; b++) {
      const u = (t * (0.156 + 0.013 * (b % 3)) + b * 0.113 + j * 0.36) % 1,
        w = 0.018 + u * (0.05 + 0.022 * cos(4 * b))
      k.add(
        spot,
        0.24 * sin(11 * u + j) + 0.06 * cos(8 * b),
        4.414 * u,
        0.23 * cos(7 * u + b),
        w,
        w * 0.88,
        w,
        0xc9f7fa,
      )
    }
  }
  k.at()
}
