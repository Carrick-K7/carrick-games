import { parkingPaint } from './driveMap.ts'
import { cockpitArt, coupeArt } from './coupeArt.ts'
import { incidentArt } from './incidentArt.ts'
import { emergencyVehicle } from './emergencyArt.ts'
import { cafeMotion, cafeHands } from './cafeArt.ts'
import { petScene } from './petView.ts'
import { courier } from './courier.ts'
import { cycleMotion } from './cycleArt.ts'
import { lotAngle } from './curves.ts'
import { working } from './works.ts'
import { parkMotion } from './parkArt.ts'
import { liftCars } from './stationModels.ts'
import { bridgeCars } from './bridgeModels.ts'
import { trainPoint } from './northLine.ts'
import { building } from './architecture.ts'
import { gardens } from './gardens.ts'
import type { Lot } from './city.ts'
import { household } from './living.ts'
import { dwelling } from './units.ts'
import { amuse } from './park.ts'
import { ferry } from './places.ts'
import { harvest } from './village.ts'
import { cabins } from './heights.ts'
import { traffic } from './airport.ts'
import { vessels } from './water.ts'
import { pedestrian } from './residents.ts'
import { fleet } from './fleet.ts'
import { Kit, sign, labels, ink, cream, paper, glass, gold, iron } from './kit.ts'
import { signals } from './landscape.ts'
import { spin } from './architecture.ts'
import { pi, sin } from './math.ts'
import { type Car, type Train, type Simulation } from './simulation.ts'
import { Frustum, Matrix4, Sphere, type PerspectiveCamera } from 'three'
import { cabin, type Street } from './street.ts'
const frustum = new Frustum(),
  matrix = new Matrix4(),
  ball = new Sphere()
function visible(a: { x: number; y: number; z: number }, r: number) {
  ball.center.set(a.x, a.y + 0.65, a.z)
  ball.radius = r
  return frustum.intersectsSphere(ball)
}
const black = 0x213344,
  red = 0xfe5134,
  warm = 0xffeca8
function car(k: Kit, c: Car, close: boolean, far = false) {
  k.at(c.x, c.y, c.z, c.a).grade(c.slope)
  const t = c.kind,
    bus = t === 2 || t === 11 || t === 13,
    truck = t === 3 || t === 10,
    suv = t === 7,
    [_, L, w] = fleet[t],
    col = c.color,
    paint = close ? 'round' : 'b',
    sports = t === 5,
    mini = t === 6,
    pickup = t === 8,
    camper = t === 9,
    high = t === 12 || camper || suv || pickup,
    glassCol = 0x293e50,
    belt = bus ? 0.73 : truck ? 0.68 : sports ? 0.58 : high ? 0.77 : 0.677,
    rad = high || bus ? 0.24 : sports ? 0.193 : 0.208
  k.add(paint, 0, (belt + 0.16) * 0.5, 0, L, belt - 0.16, w, col)
  if (c.ev) {
    const Y = high ? 1.41 : 1.265
    k.cyl(0, Y, 0, 0.37, 0.134, 0x1f4155)
    k.cyl(0, Y + 0.064, 0, 0.34, 0.066, c.ev.order ? 0xffbd61 : 0x56fff1, 10)
    if (close) {
      for (const s of [-1, 1]) k.box(0, 0.51, s * w * 0.505, L * 0.7, 0.057, 0.014, 0x008d90)
      if (c.parking?.phase === 'park' && c.ev.soc < 98)
        k.add('lowring', 0, 1.77, 0, 0.58, 0.58, 0.58, 0x48ffe6, 10, 0, Math.PI / 2)
    }
  }
  if (far) {
    const H = bus ? (t === 11 ? 1.96 : 1.43) : truck ? 1.32 : high ? 0.56 : 0.389
    k.box(
      0,
      belt + H * 0.44,
      0,
      L * (bus ? 0.988 : truck ? 0.844 : 0.682),
      H * 0.92,
      w * 0.926,
      truck ? 0xe5ddd4 : black,
    )
    k.box(0, belt + H * 0.902, 0, L * (bus ? 0.975 : truck ? 0.824 : 0.605), 0.113, w * 0.89, col)
    k.box(0.5 * L, belt * 0.626, 0, 0.046, 0.162, w * 0.726, warm, 9)
    k.box(-0.5 * L, belt * 0.611, 0, 0.048, 0.139, w * 0.788, red, 9)
    return
  }
  k.box(0, 0.204, 0, L - 0.11, 0.166, w * 0.968, 0x243844)
  const occupant = (x: number, y: number, z: number, h: number, side: number) => {
    const rider = c.ev?.order?.aboard ? c.ev.order.p : c.onboard
    const person = side > 0 === (!!c.ev || c.kind === 1 || bus) ? rider : undefined
    const index = person?.id ?? c.id
    const skin = [0xb5a58b, 0xceab8b, 0x916c5d, 0xaf9982][index % 4]
    const hair = index % 2 ? 0x1b2d37 : 0x3d393c
    k.ball(x, y - h * 0.26, z, 0.295, h * 0.54, 0.038, person?.clothes ?? 0x38586a)
    k.ball(x, y + h * 0.04, z, 0.171, h * 0.51, 0.041, skin)
    k.ball(x - 0.021, y + h * 0.17, z + side * 0.007, 0.187, h * 0.35, 0.045, hair)
    k.ball(x + 0.049, y + h * 0.042, z + side * 0.021, 0.021, 0.026, 0.011, ink)
    k.rod(x + 0.043, y - 0.07, z, x + 0.205, y - 0.038, z, 0.037, 0x798e93)
  }
  if (bus) {
    if (close) occupant(L * 0.5 - 0.34, 1.052, -w * 0.496, 0.46, -1)
    if (close && c.onboard) occupant(-0.38, 1.052, w * 0.496, 0.46, 1)
    const h = t === 11 ? 1.96 : t === 13 ? 1.28 : 1.48
    k.box(0, (h + belt) / 2, 0, L - 0.075, h - belt, w - 0.032, black, [
      1,
      t === 13 ? 5 : 7,
      t === 11 ? 2 : 1,
      14,
    ])
    k.add(paint, 0, h, 0, L, 0.125, w, cream)
    k.box(-L * 0.18, h + 0.09, 0, L * 0.32, 0.135, w * 0.69, iron)
    k.box(0, 0.631, 0, L + 0.02, 0.125, w + 0.018, t === 11 ? gold : paper)
    if (c.shuttle) {
      for (const s of [-1, 1]) {
        k.box(0, 0.521, s * 0.5 * w, 2.194, 0.244, 0.044, 0x1e477b)
        sign(
          k,
          0,
          0.49,
          s * 0.522 * w,
          1.746,
          0.24,
          0x1e477b,
          labels.indexOf('A1 空港快线'),
          s === 1 ? 0 : pi,
        )
        k.box(0, 1.44, s * 0.492 * w, L, 0.065, 0.055, 0xe6ba5f)
      }
      sign(k, L * 0.528, h - 0.162, 0, 0.753, 0.192, ink, labels.indexOf('A1'), pi / 2)
    }
    if (t === 11) k.box(0, 1.293, 0, L - 0.026, 0.15, w, red)
    if (close) {
      for (const side of [-1, 1]) {
        k.box(L * 0.306 * side, 0.785, w * 0.49, 0.544, 1.115, 0.055, ink)
        k.box(L * 0.306 * side, 0.795, w * 0.52, 0.043, 1.112, 0.035, iron)
        for (const f of [-0.22, -0.06, 0.11, 0.33])
          k.box(L * f, 0.5 + h * 0.405, -w * 0.499, 0.044, h - 0.73, 0.036, paper)
      }
      k.box(L * 0.5, h - 0.16, 0, 0.068, 0.188, w * 0.86, ink)
      for (let i = -3; i < 4; i++) k.box(L * 0.51, h - 0.16, i * 0.12, 0.045, 0.075, 0.079, gold, 9)
    }
  } else if (truck) {
    const cc = t === 10 ? 0x85bbc7 : cream
    k.box(-0.568, 0.985, 0, L - 1.12, 1.29, w + 0.022, cc)
    k.add(paint, L * 0.5 - 0.56, 0.96, 0, 0.974, 0.64, w * 0.95, black)
    k.box(L * 0.5 - 0.56, 1.31, 0, 1.02, 0.12, w, col)
    k.box(-0.573, 0.82, 0, L - 1.11, 0.136, w + 0.032, t === 10 ? paper : col)
    if (close) occupant(L * 0.5 - 0.536, 0.98, -w * 0.48, 0.55, -1)
    if (t === 10) k.box(L * 0.5 - 1.06, 1.471, 0, 0.34, 0.249, 0.97, cream)
    if (c.delivery && close) {
      const label = labels.indexOf('鲜送 117')
      k.box(-L / 2 - 0.061, 1.164, 0, 0.032, 0.305, 0.987, 0x117269)
      sign(k, -L / 2 - 0.082, 1.164, 0, 1.02, 0.285, 0x117269, label, -pi / 2)
      for (const side of [-1, 1]) {
        k.box(-0.6, 1.198, side * w * 0.539, 1.75, 0.418, 0.025, 0x117269)
        sign(k, -0.6, 1.198, side * w * 0.555, 1.76, 0.396, 0x117269, label, side > 0 ? 0 : pi)
      }
    }
    if (close)
      for (let j of [-1, 1]) {
        k.box(-L * 0.5 - 0.028, 1, j * 0.27, 0.042, 0.98, 0.039, iron)
        for (let a = 0; a < 5; a++)
          k.box(-L * 0.5 + 0.16 + a * 0.37, 1.24, j * w * 0.516, 0.033, 0.786, 0.04, paper)
      }
  } else {
    const f = camper
      ? 0.94
      : t === 12
        ? 0.81
        : suv
          ? 0.738
          : pickup
            ? 0.49
            : mini
              ? 0.72
              : t === 4
                ? 0.76
                : 0.635
    const cx = pickup ? 0.266 : mini ? 0 : t === 4 || suv ? -0.165 : -0.068,
      cw = f * L,
      ch = camper ? 0.57 : t === 12 ? 0.48 : high ? 0.445 : mini ? 0.39 : sports ? 0.255 : 0.343,
      roof = belt + ch
    k.add(paint, cx, belt + ch * 0.47, 0, cw, ch, w * 0.916, glassCol)
    k.add(
      paint,
      cx - 0.032,
      roof,
      0,
      cw * (camper ? 0.997 : high ? 0.94 : 0.832),
      0.092,
      w * 0.904,
      camper || mini ? cream : col,
    )
    if (close && c.parking?.phase !== 'park') {
      if (!c.ev) occupant(cx + 0.146, belt + ch * 0.49, -w * 0.457, ch, -1)
      if (c.onboard || c.ev?.order?.aboard) occupant(cx - 0.237, belt + ch * 0.49, w * 0.457, ch, 1)
    }
    if (t === 1) k.box(0, roof + 0.123, 0, 0.316, 0.155, 0.444, cream, 9)
    if (sports) {
      k.box(-0.935, 0.675, 0, 0.132, 0.07, 1.043, ink)
      k.box(0.711, 0.591, 0, 0.706, 0.025, 0.142, cream)
    }
    if (camper || t === 4) k.add('round', -0.2, roof + 0.103, 0, 0.86, 0.132, 0.72, camper ? cream : ink)
    if (camper) k.box(0, 0.679, 0, L + 0.002, 0.178, w + 0.013, cream)
    if (pickup) {
      k.box(-0.846, 0.778, 0, 0.94, 0.044, 0.86, ink)
      for (let j of [-1, 1]) k.box(-0.846, 0.83, j * 0.491, 0.963, 0.14, 0.092, col)
    }
    if (suv) k.add('c', -L * 0.5, 0.627, 0, 0.533, 0.179, 0.533, ink, 0, 0, 0, pi / 2)
    if (close) {
      for (let j of [-1, 1]) {
        const inset = camper ? 0.024 : high ? 0.068 : 0.125
        k.add(
          'b',
          cx + j * (cw * 0.5 - inset * 0.5),
          belt + ch * 0.49,
          0,
          0.063,
          Math.hypot(ch, inset),
          w * 0.845,
          0x405767,
          0,
          0,
          0,
          j * Math.atan(inset / ch),
        )
        k.box(cx - 0.07, belt + ch * 0.5, j * w * 0.46, 0.051, ch, 0.032, col)
        if (t === 4 || t === 12 || suv || camper) {
          k.box(cx - cw * 0.277, belt + ch * 0.5, j * w * 0.466, 0.061, ch, 0.029, col)
          k.box(cx, roof + 0.08, j * w * 0.343, cw * 0.78, 0.054, 0.07, iron)
        }
        k.box(cx, belt - 0.022, j * w * 0.503, cw, 0.035, 0.022, iron)
        k.box(cx + 0.078, belt - 0.11, j * w * 0.502, 0.13, 0.031, 0.023, iron)
        k.add('round', cx + cw * 0.39, belt + 0.055, j * w * 0.529, 0.15, 0.094, 0.131, col)
      }
    }
  }
  for (const j of [-1, 1]) {
    k.box(
      L * 0.5,
      belt - 0.158,
      j * w * 0.323,
      0.058,
      sports ? 0.077 : 0.123,
      w * 0.239,
      warm,
      c.parking?.phase === 'park' ? 0 : 9,
    )
    k.box(
      -L * 0.5,
      belt - 0.152,
      j * w * 0.33,
      0.055,
      0.106,
      w * 0.218,
      red,
      c.parking?.phase === 'park' ? 0 : c.speed < 0.2 ? 10 : 9,
    )
    if (close) {
      for (const side of [-1, 1]) {
        const x = side * L * (camper ? 0.344 : 0.317)
        k.add('c', x, rad, w * 0.462 * j, 2 * rad, 0.164, 2 * rad, 0x192530, 0, 0, pi / 2)
        k.add('c', x, rad, (w * 0.462 + 0.085) * j, rad * 1.22, 0.038, rad * 1.22, 0xc4d1d0, 0, 0, pi / 2)
        k.add('c', x, rad, (w * 0.462 + 0.105) * j, rad * 0.6, 0.018, rad * 0.6, ink, 0, 0, pi / 2)
      }
      k.box(j * L * 0.502, 0.32, 0, 0.05, 0.15, w * 0.548, black)
      k.box(j * (L * 0.5 + 0.034), 0.315, 0, 0.027, 0.089, 0.28, t === 1 ? gold : paper)
    }
  }
}
const trainColors = [0xea4434, 0x008f88, 0x376cbd]
function express(k: Kit, tr: Train, near: boolean) {
  for (let i = -2; i <= 2; i++) {
    const p = trainPoint(tr, i * 4.46),
      c = tr.north ? 0x137f72 : trainColors[tr.id]
    k.at(p.x, tr.y - 0.01, p.z, p.a)
    k.add('round', 0, 1, 0, 4.32, 1.52, 1.95, paper)
    k.add('round', 0, 1.25, 0, 4.35, 0.64, 1.98, black, [1, 5, 1, 2])
    k.add('round', 0, 0.72, 0, 4.36, 0.207, 2, c, 3)
    k.add('round', 0, 1.79, 0, 4.25, 0.21, 1.87, 0xedece3)
    k.box(0, 0.211, 0, 3.7, 0.31, 1.47, ink)
    if (i < 2) k.box(2.19, 0.89, 0, 0.56, 1.22, 1.36, ink)
    for (let s of [-1, 1]) {
      k.box(1.38 * s, 1.01, 0, 0.13, 1.34, 1.993, paper)
      if (near) {
        k.box(0.42 * s, 1.25, 0, 0.061, 0.612, 1.998, iron)
        k.box(0, 1.94, 0.34 * s, 1.96, 0.17, 0.49, iron)
      }
      if (Math.abs(i) === 2)
        k.box(Math.sign(i) * 2.18, 0.86, s * 0.617, 0.072, 0.236, 0.41, i > 0 ? warm : red, 10)
    }
  }
}
export function boat(k: Kit, x: number, z: number, a: number, t: number, style: number) {
  k.at(x, -0.85 + sin(t * 1.43 + x) * 0.046, z, a)
  if (style === 3) {
    // Local catamaran. Its narrow twin hulls skim over the shallows at both piers.
    for (const s of [-1, 1]) {
      k.add('round', 0, 0.09, s * 0.94, 6.54, 0.79, 0.58, 0x154b63)
      k.add('round', 0.08, 0.39, s * 0.94, 6.46, 0.21, 0.61, 0xe69442)
      k.add('round', 0, 0.86, s * 1.11, 4.98, 0.52, 0.14, paper)
      k.box(0, 1.53, 1.06 * s, 4.38, 0.77, 0.1, glass, [1, 7, 1, 4])
      for (let i = -2; i <= 2; i++) k.box(i * 0.84, 1.54, 1.135 * s, 0.076, 0.81, 0.1, paper)
      k.add('ring', -0.96, 1.01, 1.24 * s, 0.6, 0.6, 1.2, red)
      for (const x of [-2.88, 2.63]) {
        k.cyl(x, 0.92, s * 1.08, 0.055, 0.66, iron)
        k.box(x, 1.21, 0, 0.06, 0.058, 2.17, iron)
      }
      k.ball(1.9, 2.09, s * 1.05, 0.136, 0.14, 0.14, s < 0 ? red : 0x58d8b4, 9)
    }
    k.add('round', 0, 0.57, 0, 6.53, 0.24, 2.52, cream)
    k.add('round', 0, 1.04, 0, 4.48, 0.77, 2.12, 0x286678)
    k.add('round', 0, 1.6, 0, 4.39, 0.67, 2.06, 0x25445c, [1, 3, 1, 11])
    k.add('round', 0, 2, 0, 4.97, 0.2, 2.41, paper)
    k.add('round', -0.85, 2.16, 0, 1.61, 0.32, 1.42, red)
    k.cyl(0.47, 2.64, 0, 0.096, 1.23, iron)
    k.cyl(0.47, 3.23, 0, 0.24, 0.13, gold, 9)
    k.box(0.2, 2.89, 0, 0.57, 0.29, 0.04, red)
    return
  }
  if (style === 5) {
    k.add('round', 0, 0.08, 0, 5.48, 0.63, 2.14, 0x156d70)
    k.box(0, 0.43, 0, 5.24, 0.12, 2.02, cream)
    k.add('round', -1.8, 1.04, 0, 1.36, 1.09, 1.62, paper)
    k.box(-1.8, 1.2, 0, 1.38, 0.43, 1.64, glass, [1, 3, 1, 3])
    k.box(-1.8, 1.64, 0, 1.52, 0.13, 1.78, gold)
    for (let j = 0; j < 3; j++) {
      const x = -0.44 + j * 1.14
      k.box(x, 0.855, 0, 0.99, 0.74, 1.8, [0x4475a0, 0xd98943, 0x579868][j])
      k.box(x, 1.24, 0, 1.05, 0.08, 1.84, iron)
    }
    return
  }
  if (style === 4) {
    k.add('round', 0, 0.13, 0, 10.28, 1.23, 3.57, 0x194959)
    k.add('round', 0, 0.013, 0, 10.34, 0.27, 3.6, red)
    k.box(-3.57, 1.58, 0, 2.32, 1.75, 2.91, paper)
    k.box(-3.57, 2.55, 0, 2.39, 0.61, 3.18, glass, [1, 5, 1, 2])
    k.box(-3.57, 2.91, 0, 2.53, 0.14, 3.34, cream)
    k.cyl(-3.51, 3.56, 0, 0.096, 1.31, iron)
    k.ball(-3.51, 4.26, 0, 0.19, 0.17, 0.19, gold, 9)
    for (let j = 0; j < 3; j++)
      for (let m = 0; m < 3; m++) {
        const c = [0xcf613d, 0xcf9634, 0x4f968e, 0xa84433][(j + 2 * m) % 4]
        for (let h = 0; h < (j === 2 ? 1 : 2); h++)
          k.box(-1.24 + 2.21 * j, 1.24 + h * 0.97, m * 1.062 - 1.062, 2.15, 0.935, 1.02, c)
      }
    return
  }
  k.add('round', 0, 0.08, 0, 5.13, 0.63, 1.94, style ? paper : 0x195577)
  k.add('round', 0, 0.45, 0, 5.26, 0.18, 2, cream)
  k.add('round', -0.57, 0.9, 0, 2.82, 0.86, 1.6, glass, [1, 4, 1, 5])
  k.add('round', -0.65, 1.39, 0, 3, 0.2, 1.71, style === 1 ? red : paper)
  k.cyl(-0.83, 1.71, 0, 0.083, 0.61, ink)
  k.ball(-0.83, 2.04, 0, 0.164, 0.16, 0.164, gold, 9)
  if (style === 2) {
    k.cyl(0.23, 3.27, 0, 0.094, 5.53, cream)
    for (let j = 0; j < 14; j++) {
      const w = (14 - j) * 0.127
      k.box(0.3 + w * 0.5, 1.76 + j * 0.3, 0, w, 0.31, 0.047, j === 5 || j === 6 ? 0xf79b36 : paper)
    }
  }
}
function surroundings(k: Kit, t: number) {
  vessels(t).forEach((v, i) =>
    boat(k, v.x, v.y, i === 3 ? ferry(t).a : Math.atan2(-v.w, v.z), t, [2, 0, 4, 3, 5][i]),
  )
  traffic(k, t)
}
export function move(k: Kit, w: Simulation, cam: PerspectiveCamera, street: Street | null, moving?: Lot | null) {
  const eye = cam.position
  frustum.setFromProjectionMatrix(matrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
  k.reset()
  if (eye.y < -1 && w.rides.mode === 'dive') {
    w.rides.breakers.draw(k, 'dive', w.t)
    k.flush()
    return
  }
  const enclosed = cam.userData.closedRoom
  const shop = w.breakfast.shop
  const cafe =
    shop &&
    ((enclosed && shop === enclosed) || (!enclosed && Math.hypot(eye.x - shop.x, eye.z - shop.z, eye.y) < 18))
      ? w.breakfast.scene(w)
      : undefined
  if (cafe && shop) {
    k.at(shop.x, 0, shop.z, lotAngle(shop))
    cafeMotion(k, cafe)
    k.at()
  }
  if (enclosed) {
    const j = street?.unit ?? w.rooms.watching?.visit?.unit ?? 0
    const floor = street?.upstairs ? 1 : w.rooms.watching?.visit?.floor ?? 0
    if (dwelling(enclosed)) {
      household(k, w, enclosed, j)
      const pet = !floor && w.pets.at(enclosed, j)
      if (pet) petScene(k, pet)
    } else building(k, enclosed)
    for (const p of w.rooms.blocks.get(enclosed.id) ?? [])
      if (p.visit?.unit === j && ((p.visit.floor ?? 0) === floor || p.visit.motion?.stair) && !p.visit.waiting && visible(p, 1.84))
        pedestrian(k, p, 4, false, w.t, cafeHands(cafe, p.id))
    k.flush()
    return
  }
  const near = (a: { x: number; z: number }, d: number) =>
    (eye.x - a.x) ** 2 + (eye.z - a.z) ** 2 + eye.y * eye.y < d * d
  gardens(k, w, eye, visible, moving)
  incidentArt(k, w)
  const coupe = w.coupe
  if (coupe?.active) {
    parkingPaint(k,w)
    if (coupe.cockpit) cockpitArt(k,coupe)
  }
  if (coupe?.owned && !(coupe.active && coupe.cockpit) && visible(coupe,2)) coupeArt(k,coupe,near(coupe,62))
  for (const c of w.cars) if (c !== w.driver && visible(c, 3.2)) {
    if (c.response) emergencyVehicle(k,c,c.response,w.t,near(c,50),!!w.services.current(c))
    else car(k, c, near(c, 50), !near(c, 132))
  }
  if (near(w.breakfast.truck, 80) && visible(w.breakfast.truck, 32)) courier(k, w.breakfast)
  for (const p of w.people)
    if ((!p.hidden || (p.visit && !p.visit.waiting && near(p, 28))) && visible(p, 1.84))
      pedestrian(
        k,
        p,
        (eye.x - p.x) ** 2 + (eye.y - p.y) ** 2 + (eye.z - p.z) ** 2,
        !p.visit &&
          !p.route[0]?.shaft &&
          !(w.trip.owner === p && w.trip.indoor) &&
          (w.weather === 2 || w.weather === 3),
        w.t,
        cafeHands(cafe, p.id),
      )
  if (visible({ x: 174, y: 0, z: 246 }, 111)) {
    k.at()
    w.rides.breakers.draw(k, w.rides.mode, w.t)
  }
  if (visible({ x: 428, y: 12, z: -325 }, 125)) working(k, w, eye)
  if (visible({ x: 398, y: 3, z: -209 }, 69)) cycleMotion(k, w.supply, eye)
  if (visible({ x: 162, y: 10, z: 145 }, 108)) parkMotion(k, w.t, eye)
  liftCars(k, w.t, eye.x, eye.z)
  bridgeCars(k, w.t, eye, w.network)
  for (const tr of w.trains) if (visible(tr, 13)) express(k, tr, near(tr, 76))
  for (const l of w.lots) if (l.kind === 'wheel' && visible({ ...l, y: 8 }, 13)) spin(k, l, w.t)
  const current = street?.building ?? w.rooms.watching?.visit?.l
  if (current && dwelling(current)) {
    const j = street?.unit ?? w.rooms.watching?.visit?.unit ?? 0
    household(k, w, current, j)
    const pet = !street?.upstairs && !w.rooms.watching?.visit?.floor && w.pets.at(current, j)
    if (pet) petScene(k, pet)
  }
  if (street?.car) cabin(k, street)
  signals(k, w.t, (n) => visible({ ...n.center, y: 1 }, 6.6), w.network)
  surroundings(k, w.t)
  if (visible({ x: 102, y: 4, z: 102 }, 41)) amuse(k, w.rides, w.t)
  if (w.rides.mode === 'climb') {
    const { x, y, z, a } = w.rides.hike
    const hiker = {
      ...w.profiles[0],
      id: 901,
      x,
      y: y + 0.036,
      z,
      ox: 0,
      oz: 0,
      a,
      walk: w.rides.distance * 4.7,
      speed: Math.abs(w.rides.climbDirection),
      clothes: 0xea5234,
    }
    pedestrian(k, hiker, 13, false, w.t)
    k.at(x, y, z, a)
    k.add('round', -0.147, 0.565, 0, 0.211, 0.41, 0.335, 0xe9a333)
    k.box(-0.259, 0.56, 0, 0.044, 0.079, 0.257, 0xfff0ed)
  }
  if (visible({ x: -308, y: 3, z: 0 }, 64)) harvest(k, w.t, eye)
  if (visible({ x: -172, y: 25, z: -98 }, 47)) cabins(k, w.t)
  k.at()
  k.flush()
}
