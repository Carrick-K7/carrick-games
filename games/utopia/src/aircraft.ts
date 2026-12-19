import * as T from 'three'
import { Kit, custom, ink, iron, paper, land } from './kit.ts'
import { pi } from './math.ts'
import { type Flight } from './flights.ts'

// Cross sections run tail to nose. Raising the centre of the rear sections gives
// clearance on rotation, while the flight deck sits above the rounded radome.
function shell() {
  const stations = [
    [-9, 0.082, 0.48],
    [-8.55, 0.26, 0.41],
    [-7, 0.59, 0.24],
    [-5, 0.94, 0.03],
    [-3.8, 1, 0],
    [5.72, 1, 0],
    [6.44, 0.958, -0.025],
    [6.95, 0.896, -0.074],
    [7.51, 0.708, -0.196],
    [8.05, 0.546, -0.274],
    [8.48, 0.326, -0.313],
    [8.67, 0.144, -0.31],
    [8.72, 0.01, -0.31],
  ]
  const g = new T.LatheGeometry(
    stations.map(([x, r]) => new T.Vector2(r, x)),
    24,
  ).rotateZ(-pi / 2)
  const p = g.getAttribute('position')
  for (let j = 0; j < p.count; j++) p.setY(j, p.getY(j) + stations[j % stations.length][2])
  g.computeVertexNormals()
  return custom(g)
}
const fuselage = shell()
const wing = land([
  [2.12, 0.56],
  [-2.12, 8.52],
  [-3.17, 8.47],
  [-1.87, 3.12],
  [-1.89, 0.56],
])
const stabilizer = land([
  [-5.68, 0.25],
  [-7.93, 3.31],
  [-8.58, 3.31],
  [-7.61, 0.25],
])
const tail = land([
  [-4.91, -0.29],
  [-6.04, -1.26],
  [-8.05, -3.86],
  [-8.94, -3.86],
  [-8.26, -0.29],
])
const stripe = land([
  [-6.48, -1.51],
  [-8.67, -2.85],
  [-8.59, -2.24],
  [-6.22, -1.25],
])
const paints = [0x267895, 0xb64e3b, 0x17416c, 0x1a867e, 0xdc6a34, 0x3c5889]
const trim = [0xf0b35d, 0xf3c486, 0x47ccc0, 0xefe3a0, 0xfbd464, 0xe8b268]
export function aircraft(k: Kit, f: Flight, style: number, mobile = true) {
  const { x, y, z, yaw, pitch, gear, roll } = f
  const hull = 0xf9f9f3,
    col = paints[style],
    accent = trim[style],
    tire = 0x242e35
  const H = 1.72
  k.at(x, y, z, yaw).grade(pitch)
  if (roll) k.base.multiply(new T.Matrix4().makeRotationX(roll))
  k.add(fuselage, 0, H, 0, 1, 1, 1, hull)
  k.add(tail, 0, H + 0.29, 0, 1, 0.193, 1, col, 0, 0, pi / 2)
  k.add(stripe, 0, H + 0.29, 0, 1, 0.2, 1, accent, 0, 0, pi / 2)
  k.ball(-8.4, H + 4.13, 0, 0.085, 0.089, 0.11, 0xffe7bd, 9)
  for (const s of [-1, 1]) {
    k.add(wing, 0, 1.28, 0, 1, 0.179, 1, 0xc6d3d8, 0, 0, (s === 1 ? 0 : pi) - s * 0.064)
    k.add(stabilizer, 0, 2.17, 0, 1, 0.131, 1, paper, 0, 0, (s === 1 ? 0 : pi) - s * 0.11)
    k.add('b', -2.71, 2.16, s * 8.59, 0.81, 0.996, 0.112, col, 0, s * 0.12, -s * 0.37, 0.29)
    k.ball(-2.25, 1.89, s * 8.38, 0.193, 0.132, 0.211, s === 1 ? 0xff4830 : 0x28d9a2, 10)
    k.rod(1.89, 1.43, s * 1.02, -2.11, 1.903, s * 8.408, 0.075, 0xfafbf6)
    k.box(0.581, 1.203, s * 3.11, 1.41, 0.65, 0.174, iron)
    // Paired underwing turbofans with nacelle rims and recessed fans.
    k.add('c', 1.188, 0.961, s * 3.11, 1.225, 1.827, 1.225, col, 0, 0, 0, pi / 2)
    k.add('c', 0.102, 0.961, s * 3.11, 0.89, 0.601, 0.89, iron, 0, 0, 0, pi / 2)
    for (const [u, diameter, tint] of [
      [2.085, 1.214, 0xe3e8ea],
      [2.168, 1.001, tire],
      [2.192, 0.295, iron],
      [-0.197, 0.71, tire],
    ]) {
      k.add('disc', u, 0.961, s * 3.11, diameter, 0.126, diameter, tint, 0, 0, 0, pi / 2)
    }
    k.box(0.76, H + 0.005, s * 0.999, 9.49, 0.151, 0.027, col)
    k.box(0.76, H + 0.115, s * 0.997, 9.49, 0.047, 0.024, accent)
    for (const j of [0, 1, 2]) {
      const dx = [-4, 0.66, 5.71][j]
      k.add('round', dx, H + 0.08, s * 0.986, 0.368, 1.137, 0.037, 0x98a7ae)
      k.add('round', dx, H + 0.08, s * 1.01, 0.326, 1.081, 0.026, paper)
      k.box(dx, H + 0.21, s * 1.029, 0.173, 0.176, 0.022, ink)
    }
    for (let j = -10; j <= 14; j++) {
      const u = j * 0.374
      if (Math.abs(u - 0.66) < 0.36 || Math.abs(u + 4) < 0.36) continue
      k.add('round', u, H + 0.302, s * 0.95, 0.207, 0.268, 0.076, 0x5f706f, 3)
    }
    k.add('b', 6.893, H + 0.296, s * 0.801, 0.619, 0.323, 0.066, 0x193041, 0, s * 0.32, s * 0.37, -0.273)
    k.add('b', 7.334, H + 0.264, s * 0.351, 0.185, 0.33, 0.675, 0x203542, 0, s * 0.49, 0, 0.63)
    if (gear > 0) {
      for (const [u, v, r] of [
        [-1.24, 1.222, 0.311],
        [6.17, 0.132, 0.226],
      ]) {
        const y0 = r + 0.81 * (1 - gear)
        k.rod(u, y0, v * s, u, 1.18, v * s, 0.138, iron)
        k.add('c', u, y0, v * s, 2 * r, 0.25, 2 * r, tire, 0, 0, pi / 2)
        k.add('c', u, y0, (v + 0.126) * s, 1.1 * r, 0.033, 1.1 * r, iron, 0, 0, pi / 2)
      }
    }
    if (mobile && gear > 0.1) k.ball(1.18, 1.478, 2.31 * s, 0.261, 0.14, 0.214, 0xfff1c6, 10)
  }
  k.ball(0, H + 1, 0, 0.164, 0.11, 0.136, 0xff543a, mobile ? 10 : 0)
  k.at()
}
export function parked(k: Kit, style: number, z: number) {
  aircraft(
    k,
    {
      x: 223,
      y: 0.126,
      z,
      yaw: pi,
      pitch: 0,
      roll: 0,
      gear: 1,
      id: style,
      phase: 0,
      action: '停靠',
      visible: true,
      city: '',
      runway: 0,
    },
    style,
    false,
  )
}
