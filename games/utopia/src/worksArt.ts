import { TorusGeometry } from 'three'
import { type Kit, custom, ink, paper, iron, gold, cream, labels, sign } from './kit.ts'
import { cos, sin, pi, TAU, rand, smooth } from './math.ts'
import { tree, palm, shrub, grass } from './botany.ts'
import { loadingBay } from './courier.ts'

const arch = custom(new TorusGeometry(0.5, 0.008, 6, 36, Math.PI))
const sea = 0x237974,
  deep = 0x184654,
  sky = 0x37edff,
  enamel = 0xf2f8ff
const honey = 0xd99754,
  copper = 0xc27b4f,
  saffron = 0xea9144
const night = 0x152937,
  floor = 0.18
const lane = (i: number) => -368 + 9 * i
const consoleX = (i: number) => 373 + 6 * i
const chairX = (i: number) => 476 + (i - 3.5) * 3.6

// The dock mark is just ahead of the cushion. The resting rig backs into its cradle.
export function robotMark(id: number, rest: boolean) {
  const column = id % 8
  return rest
    ? { x: chairX(column), y: floor, z: -292.353, a: -pi / 2 }
    : { x: consoleX(column), y: floor, z: lane(Math.floor(id / 8)) + 1.54, a: pi / 2 }
}

export function robotPath(id: number) {
  const work = robotMark(id, false),
    chair = robotMark(id, true)
  const point = (x: number, z: number) => ({ x, y: floor, z })
  const aisle = 422 + 0.57 * (Math.floor(id / 8) - 1)
  const crossing = 430 + 0.42 * ((id % 5) - 2)
  return [
    work,
    point(work.x, work.z + 1.88),
    point(aisle, work.z + 1.88),
    point(aisle, -337),
    point(crossing, -337),
    point(crossing, -316),
    point(451, -316),
    point(451, -290.2),
    point(chair.x, -290.2),
    chair,
  ]
}

export function automaton(
  k: Kit,
  id: number,
  x: number,
  y: number,
  z: number,
  a: number,
  pose: 'work' | 'walk' | 'rest',
  t: number,
  detail: boolean,
) {
  const rest = pose === 'rest',
    walk = pose === 'walk'
  const wave = sin(6.3 * t + id),
    reach = sin(t * 3.8 + id * 2.34)
  const bob = walk ? 0.029 * wave * wave : 0.008 * reach
  const hip = (rest ? 0.365 : 0.45) + bob,
    shoulder = hip + 0.26,
    head = hip + 0.49
  const lean = rest ? -0.07 : walk ? 0.022 : 0.028 + 0.019 * reach
  const accent = [sea, 0x397ca0, 0xe79f3d][Math.floor(id / 8)]
  k.at(x - (rest ? 0.647 * cos(a) : 0), y, z + (rest ? 0.647 * sin(a) : 0), a)
  k.cyl(0, hip, 0, 0.245, 0.14, ink)
  k.rod(0, hip + 0.05, 0, lean, shoulder + 0.135, 0, 0.114, night)
  k.add('round', lean * 0.62, hip + 0.183, 0, 0.252, 0.254, 0.34, enamel, 0, 0, 0, -lean * 2.4)
  k.ball(lean, head, 0, 0.392, 0.365, 0.454, enamel)
  k.ball(lean + 0.096, head - 0.009, 0, 0.259, 0.249, 0.426, 0x102535)
  k.add('lowring', lean, head + 0.265 + 0.012 * reach, 0, 0.486, 0.486, 1.16, sky, 10, 0, pi / 2)
  if (detail) {
    k.add('lowring', lean, head + 0.265 + 0.012 * reach, 0, 0.451, 0.451, 0.6, sky, 11, 0, pi / 2)
    k.add('round', -0.135 + lean * 0.62, hip + 0.17, 0, 0.09, 0.18, 0.25, accent)
    k.ball(0.126 + lean * 0.62, hip + 0.185, 0, 0.01, 0.067, 0.067, accent)
    k.ball(0.132 + lean * 0.62, hip + 0.185, 0, 0.012, 0.039, 0.039, sky, 10)
    for (let j = 0; j < 3; j++)
      k.box(
        -0.181 + lean * 0.62,
        hip + 0.126 + 0.04 * j,
        0,
        0.012,
        0.019,
        0.16,
        j === 2 ? sky : night,
        j === 2 ? 10 : 0,
      )
  }
  for (const s of [-1, 1]) {
    const step = walk ? s * wave : 0,
      foot = rest ? 0.328 : step * 0.152
    const lift = rest ? 0.147 : walk ? 0.066 * Math.max(0, s * cos(6.3 * t + id)) : 0
    const knee = rest ? 0.302 : 0.043 + foot * 0.46 + lift
    const ky = rest ? 0.361 : 0.253 + bob + lift * 0.55
    const hand = rest ? 0.212 : walk ? -0.145 * step + 0.03 : 0.322 + 0.026 * s * reach
    const hy = rest ? 0.432 : walk ? 0.405 + bob : 0.594 + 0.049 * s * reach
    const elbow = rest ? 0.024 : walk ? hand * 0.52 - 0.046 : 0.112
    const ey = rest ? 0.41 : shoulder - 0.166
    k.rod(0, hip, s * 0.091, knee, ky, s * 0.092, 0.117, enamel)
    k.rod(knee, ky, s * 0.092, foot, 0.071 + lift, s * 0.092, 0.103, enamel)
    k.add('round', foot + 0.039, 0.046 + lift, s * 0.092, 0.202, 0.092, 0.144, night)
    k.rod(lean, shoulder, s * 0.186, elbow, ey, s * 0.218, 0.113, enamel)
    k.rod(elbow, ey, s * 0.218, hand, hy, s * 0.173, 0.103, enamel)
    if (detail) {
      k.ball(lean + 0.216, head, s * 0.064, 0.024, rest ? 0.012 : 0.062, 0.035, sky, 10)
      k.ball(lean + 0.182, head + 0.055, s * 0.117, 0.018, 0.019, 0.045, 0x6d9db6, 11)
      k.rod(lean - 0.036, head, s * 0.19, lean - 0.036, head, s * 0.235, 0.137, accent)
      k.rod(lean - 0.036, head, s * 0.235, lean - 0.036, head, s * 0.241, 0.079, sky, 11)
      k.ball(lean, shoulder, s * 0.184, 0.145, 0.149, 0.127, accent)
      k.ball(elbow, ey, s * 0.218, 0.112, 0.112, 0.112, night)
      k.ball(hand, hy, s * 0.173, 0.104, 0.092, 0.097, ink)
      k.ball(knee, ky, s * 0.092, 0.12, 0.127, 0.127, night)
      k.add('round', foot + 0.052, 0.079 + lift, s * 0.092, 0.154, 0.05, 0.132, enamel)
    }
  }
  if (!detail) k.box(lean + 0.214, head, 0, 0.018, 0.044, 0.152, sky, 10)
  k.at()
}

function plaque(k: Kit, x: number, y: number, z: number, w: number, name: string, bg = deep) {
  const i = labels.indexOf(name)
  k.add('round', x, y, z, w, w * 0.212, 0.32, bg)
  sign(k, x, y, z + 0.166, w * 0.92, w * 0.188, bg, i < 0 ? labels.indexOf('UTOPIA') : i)
}

function hall(k: Kit) {
  k.add('round', 394, 0.098, -359, 64, 0.164, 36, 0xc6d4d3)
  k.box(394, 3.99, -375.3, 61.5, 7.7, 0.56, deep)
  for (const side of [-1, 1]) {
    const x = 394 + side * 30.75
    k.box(x, 2.43, -359, 1, 4.5, 31, 0xb7ced3)
    k.box(x, 5.84, -359, 0.67, 2.46, 31, 0x3c758a, [1, 19, 2, x])
    k.box(x, 7.34, -359, 1.28, 0.55, 32, paper)
    k.box(x, 6.96, -359, 1.32, 0.094, 32, sky, 3)
    for (let i = 0; i < 7; i++) {
      k.box(x, 3.8, -374 + i * 5, 1.39, 7.23, 0.43, paper)
      k.box(x, 1.07, -374 + i * 5, 1.53, 1.87, 0.6, sea)
    }
    for (let i = 0; i < 6; i++) {
      k.box(x, 4.9, -371.5 + i * 5, 1.42, 0.17, 3.7, cream, 16)
      k.rod(x, 5.1, -374 + i * 5, x, 7.1, -369 + i * 5, 0.15, paper)
    }
  }
  for (let i = 0; i < 10; i++) {
    const x = 367 + i * 6
    k.box(x, 5.52, -374.93, 5.63, 2.85, 0.38, 0x497384, [1, 6, 2, i])
    k.box(x, 2.23, -374.69, 5.7, 3.43, 0.8, 0x7b9a9d)
    for (let j = 0; j < 6; j++) k.box(x, 1 + j * 0.46, -374.22, 5.56, 0.088, 0.28, ink)
    k.box(x, 3.78, -374.18, 4.64, 0.12, 0.25, cream, 16)
    k.box(x - 2.94, 3.8, -374.54, 0.46, 7.46, 1.13, paper)
  }
  k.box(394, 7.53, -374.95, 62, 0.83, 2, paper)
  plaque(k, 394, 5.97, -371.573, 11, '智能制造')
  for (let j = 0; j < 3; j++) {
    const z = lane(j)
    k.box(393.5, 0.182, z, 54, 0.008, 5.18, 0x859fa8)
    k.box(394, 0.19, z + 3.39, 55, 0.013, 1.71, 0x6a9998)
    for (const s of [-1, 1]) {
      k.box(394, 0.199, z + 3.39 + s * 0.92, 55, 0.012, 0.077, cream)
      k.box(394, 0.473, z + s * 0.572, 49, 0.385, 0.119, ink)
      k.box(394, 0.62, z + s * 0.59, 48.8, 0.069, 0.148, saffron)
      k.box(394, 0.685, z + s * 0.619, 48.8, 0.037, 0.063, gold, 3)
    }
    k.box(394, 0.543, z, 49, 0.327, 1.072, 0x273f50)
    for (let n = 0; n < 50; n++) k.box(369.5 + n, 0.71, z, 0.073, 0.012, 0.996, iron)
    for (const s of [-1, 1]) {
      const x = 394 + s * 24.7
      k.add('round', x, 1.19, z, 2.86, 2.02, 2.25, sea)
      k.box(x, 1.19, z + 1.114, 2.32, 1.5, 0.073, deep)
      k.box(x, 1.49, z + 1.159, 1.92, 0.78, 0.067, ink)
      k.box(x, 2.15, z, 2.46, 0.26, 1.97, paper)
      k.box(x, 1.15, z + 1.18, 1.85, 0.05, 0.083, sky, 10)
      k.box(x - s * 1.432, 1.1, z, 0.04, 1.11, 1.46, night)
      k.cyl(x, 2.46, z, 0.167, 0.38, saffron, 9)
      for (let h = 0; h < 4; h++)
        k.box(x - 0.75 + h * 0.5, 1.44, z + 1.2, 0.29, 0.19 + 0.11 * h, 0.024, h < 3 ? sky : saffron, 3)
    }
    for (let i = 0; i < 8; i++) {
      const x = consoleX(i)
      k.cyl(x, 0.445, z - 1.94, 1.44, 0.515, deep)
      k.cyl(x, 0.714, z - 1.94, 1.31, 0.09, gold, 3)
      k.cyl(x, 0.926, z - 1.94, 1.08, 0.363, paper)
      k.box(x, 0.397, z + 1.016, 0.45, 0.431, 0.229, deep)
      k.add('b', x, 0.702, z + 1.079, 0.781, 0.437, 0.075, ink, 0, 0, -0.7)
      k.add('b', x, 0.728, z + 1.116, 0.692, 0.361, 0.013, 0x225767, 0, 0, -0.7)
      for (let n = 0; n < 5; n++) {
        const h = 0.084 + 0.103 * (1 + sin(i * n + 2 * j + n)) * 0.5
        k.add('b', x - 0.23 + n * 0.113, 0.697, z + 1.152, 0.067, h, 0.02, n === 4 ? gold : sky, 11, 0, -0.7)
      }
      k.add('lowring', x, 0.193, z + 1.54, 1.17, 1.17, 0.8, cream, 0, 0, pi / 2)
      k.box(x, 0.207, z + 3.41, 0.83, 0.009, 0.1, paper)
      k.cyl(x, 1.37, z - 1.94, 0.628, 0.51, ink)
    }
  }
  // An overhead transfer rail keeps return pallets above the working envelope.
  for (const side of [-1, 1]) {
    const x = 394 + side * 26
    k.box(x, 2.869, -372.07, 0.48, 5.349, 0.48, ink)
    k.box(x, 0.604, -372.07, 0.854, 0.88, 0.854, saffron)
    k.rod(x, 3.587, -372.07, x - 1.913 * side, 5.319, -372.07, 0.278, iron)
  }
  k.box(394, 5.47, -372.07, 53.27, 0.32, 0.44, iron)
  k.box(394, 5.701, -372.07, 53.52, 0.111, 0.573, saffron)
  k.box(394, 5.291, -372.07, 53.52, 0.111, 0.573, saffron)
  for (let i = 0; i < 10; i++) {
    const x = 369.94 + 5.349 * i
    const n = i % 3
    k.box(x, 5.163, -372.07, 1.019, 0.337, 0.73, deep)
    for (const s of [-1, 1]) k.cyl(x + s * 0.386, 4.778, -372.07, 0.052, 0.466, iron)
    k.add('round', x, 4.368, -372.07, 1.479, 0.428, 0.901, paper)
    k.box(x, 4.378, -371.603, 1.192, 0.159, 0.047, n === 0 ? gold : sky, 3)
    for (let j = 0; j <= n; j++) {
      k.box(x + 2.094, 0.639 + 0.82 * j, -372.067, 1.431, 0.778, 1.12, j === 1 ? sea : iron)
      k.box(x + 2.094, 0.928 + 0.82 * j, -372.067, 1.477, 0.099, 1.164, cream)
    }
  }
  // The south forecourt stays clear for the cutaway and the common exit at x422.
  k.box(422, 0.19, -353, 2.37, 0.021, 33, 0x6a9998)
  for (const x of [369, 381, 393, 405, 417]) {
    k.add('round', x, 0.323, -342.51, 7.5, 0.28, 1.61, paper)
    k.add('round', x, 0.462, -342.51, 7.19, 0.058, 1.38, 0x61864d, 8)
    for (let j = 0; j < 9; j++) grass(k, x - 3 + j * 0.75, 0.48, -342.5, 0.97, 0.77, j)
  }
}

const turbineXs = [367, 409, 451, 493]
type Eye = { x: number; y: number; z: number }
function shutters(
  k: Kit,
  eye: Eye,
  x: number,
  y: number,
  z: number,
  width: number,
  depth: number,
  near: number,
) {
  // Two nested stacks of slats. Slide the skylights clear as the viewer gets close.
  const closed = smooth((Math.hypot(eye.x - x, eye.y - y, eye.z - z) - near) / 19)
  const pitch = width / 16
  for (const side of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const u = x + side * (width / 2 - pitch * (i + 0.5) * closed)
      const h = y + 0.12 * i
      k.add('round', u, h, z, pitch + 0.1, 0.22, depth, paper)
      if (i === 3 || i === 6) k.box(u, h + 0.134, z, pitch * 0.72, 0.064, depth - 0.96, 0x689ba9)
      else k.box(u, h + 0.111, z, 0.109, 0.12, depth - 0.51, 0xabbfc4)
      if (i === 7) k.box(u, h - 0.03, z + depth * 0.5, 0.72, 0.127, 0.088, sky, 3)
    }
  }
}
function arms(k: Kit, t: number, eye: Eye, power: number) {
  const d = Math.hypot(eye.x - 394, eye.y, eye.z + 359)
  if (d > 107) return
  for (let j = 0; j < 3; j++) {
    const z = lane(j)
    const travel = t * 0.91 + j * 1.5
    for (let i = 0; i < 8; i++) {
      const x = consoleX(i)
      const near = Math.hypot(eye.x - x, eye.y, eye.z - z) < 35
      // The wrist follows a travelling component, descends, then rises to reset.
      const angle = (travel / 6 + (j === 1 ? 0.04 : 0)) * TAU
      const reach = cos(angle)
      const xx = x + 0.91 * sin(angle)
      const wrist = 1.697 - 0.459 * reach
      const elbow = 2.758 + 0.31 * sin(angle + 0.3)
      const ex = x + 0.21 * sin(angle)
      const paint = j === 1 ? 0xeda740 : 0xea7331
      k.rod(x, 1.47, z - 1.94, ex, elbow, z - 1.69, 0.456, paint)
      k.rod(ex, elbow, z - 1.69, xx, wrist + 0.34, z, 0.339, paint)
      k.rod(ex - 0.287, elbow, z - 1.69, ex + 0.287, elbow, z - 1.69, 0.551, ink)
      k.cyl(xx, wrist + 0.198, z, 0.291, 0.412, paper)
      if (near) {
        k.rod(ex - 0.302, elbow, z - 1.69, ex + 0.302, elbow, z - 1.69, 0.31, iron)
        k.rod(x, 1.42, z - 1.57, ex, elbow - 0.42, z - 1.42, 0.086, paper)
        k.rod(ex, elbow + 0.22, z - 1.56, xx, wrist + 0.57, z, 0.06, night)
        k.cyl(xx, wrist + 0.117, z, 0.313, 0.071, sky, power > 0.03 ? 10 : 0)
        for (const s of [-1, 1]) {
          k.box(xx, wrist, z + s * 0.21, 0.116, 0.283, 0.061, ink)
          k.box(xx + 0.03, wrist - 0.11, z + s * 0.181, 0.117, 0.056, 0.109, ink)
        }
      }
      const u = 370 + 6 * i + ((travel + 3) % 6)
      k.add('round', u, 0.79, z, 1.17, 0.142, 0.91, iron)
      k.add('round', u, 0.954, z, 0.81, 0.214, 0.611, [paper, honey, sea][j])
      if (near) {
        k.add('round', u, 1.068, z, 0.652, 0.04, 0.476, night)
        for (let c = -1; c <= 1; c++)
          k.box(u + c * 0.142, 1.098, z, 0.086, 0.027, 0.363, sky, power > 0.03 ? 11 : 0)
      }
    }
  }
}
export function worksMotion(k: Kit, t: number, eye: Eye, power: number, rotor: number) {
  k.at()
  shutters(k, eye, 394, 7.97, -359, 62, 33, 55)
  shutters(k, eye, 476, 4.96, -296, 38, 17, 37)
  arms(k, t, eye, power)
  for (const x of turbineXs) {
    for (let j = 0; j < 3; j++) {
      k.at(x, 25, -384.75).grade(rotor * 0.58 + x * 0.29 + (j * TAU) / 3)
      k.rod(0.067, 0, 0, 2.35, 0.06, 0, 0.41, paper)
      k.add('orb', 4.07, 0, 0, 5.26, 0.831, 0.33, enamel, 0, 0, 0, -0.052)
      k.add('orb', 8.14, -0.206, 0, 6.74, 0.512, 0.24, enamel, 0, 0, 0, -0.016)
      k.add('orb', 11.05, -0.26, 0, 1.91, 0.212, 0.141, saffron)
    }
  }
  k.at()
}
function chaise(k: Kit, x: number) {
  k.at(x, floor, -293, -pi / 2)
  // Induction pedestal with embedded contact plates and a warm bentwood shell.
  k.cyl(-0.144, 0.049, 0, 1.097, 0.097, deep)
  k.cyl(-0.144, 0.102, 0, 1.033, 0.039, sky, 11)
  k.cyl(-0.144, 0.153, 0, 0.949, 0.082, copper)
  k.add('round', 0.322, 0.114, 0, 0.196, 0.069, 0.487, cream)
  k.add('round', -0.061, 0.192, 0, 0.76, 0.111, 0.942, 0xb67c48)
  k.add('round', 0.028, 0.242, 0, 0.512, 0.093, 0.632, cream)
  k.add('round', -0.321, 0.586, 0, 0.163, 1.02, 0.855, honey, 0, 0, 0, 0.209)
  k.add('round', -0.201, 0.58, 0, 0.147, 0.895, 0.659, 0xf1d2a8, 0, 0, 0, 0.209)
  k.ball(-0.325, 0.957, 0, 0.182, 0.216, 0.594, cream)
  for (const s of [-1, 1]) {
    k.add('round', -0.018, 0.293, s * 0.376, 0.656, 0.212, 0.123, honey)
    k.add('round', -0.018, 0.391, s * 0.376, 0.643, 0.068, 0.124, cream)
    k.rod(-0.213, 0.288, s * 0.433, -0.369, 1.027, s * 0.433, 0.03, sky, 10)
    k.cyl(0.217, 0.427, s * 0.382, 0.083, 0.018, sky, 10)
  }
  k.cyl(-0.468, 0.541, 0.671, 0.191, 1.07, ink)
  k.cyl(-0.468, 1.111, 0.671, 0.191, 0.214, sky, 10)
  k.ball(-0.468, 1.221, 0.671, 0.198, 0.137, 0.198, paper)
  k.at()
}
function lounge(k: Kit) {
  const r = rand(234)
  k.add('round', 476, 0.096, -292, 49, 0.168, 26, 0xe2c99d)
  k.add('round', 476, 0.186, -292, 38, 0.012, 15, 0xefdcb7)
  k.add('round', 476, 2.385, -303, 38, 4.43, 1.52, deep)
  for (const side of [-1, 1]) {
    const x = 476 + side * 18.4
    k.box(x, 1.98, -299, 0.917, 3.62, 8.01, 0x366779, [1, 6, 2, x])
    k.box(x, 4.047, -299, 1.5, 0.587, 9.63, honey)
    k.box(x, 4.39, -299, 1.51, 0.078, 9.64, cream, 16)
    for (let i = 0; i < 7; i++) k.cyl(x, 2.37, -302 + 1.24 * i, 0.222, 4.52, copper)
    k.add('round', x, 4.61, -295.8, 1.81, 0.43, 18, cream)
    k.cyl(x, 2.3, -288, 0.49, 4.34, honey)
    k.cyl(x, 0.341, -288, 0.61, 0.377, copper)
    k.cyl(x, 4.209, -288, 0.88, 0.402, gold, 16)
  }
  k.add('round', 476, 4.643, -302.68, 38.4, 0.544, 3.81, paper)
  k.box(476, 4.31, -302, 35, 0.135, 1.081, gold, 16)
  for (let i = 0; i < 17; i++) {
    const x = 459.8 + i * 2.024
    k.box(x, 2.31, -302.121, 1.816, 3.62, 0.231, i % 3 === 0 ? honey : copper)
    k.box(x, 3.781, -301.979, 1.563, 0.081, 0.079, cream, 16)
    k.box(x, 0.831, -301.979, 1.563, 0.081, 0.079, gold, 16)
  }
  plaque(k, 476, 2.686, -301.77, 8.1, '云端休憩')
  // Tea bar, ceramics and downlights along the oak screen.
  k.add('round', 476, 0.674, -299.7, 14, 0.98, 1.751, copper)
  k.add('round', 476, 1.172, -299.7, 14.34, 0.104, 1.91, cream)
  k.add('round', 476, 0.472, -299.7, 14.188, 0.093, 1.83, gold, 16)
  for (let i = 0; i < 7; i++) {
    const x = 470 + i * 2
    k.cyl(x, 0.43, -297.78, 0.19, 0.531, ink)
    k.cyl(x, 0.722, -297.78, 0.719, 0.152, sea)
    k.cyl(x, 1.348, -299.39, 0.214, 0.247, cream)
    k.cyl(x, 1.472, -299.39, 0.178, 0.008, 0x9d682f)
    k.cyl(x, 3.731, -300.944, 0.029, 1.319, ink)
    k.ball(x, 3.041, -300.944, 0.508, 0.45, 0.508, gold, 16)
  }
  for (let i = 0; i < 8; i++) {
    const x = chairX(i)
    k.cyl(x, 0.205, -293, 2.519, 0.024, 0x75a8a0)
    k.add('lowring', x, 0.218, -293, 2.322, 2.322, 0.394, cream, 0, 0, pi / 2)
    chaise(k, x)
    const u = x + 1.4
    k.cyl(u, 0.391, -292.72, 0.119, 0.441, copper)
    k.cyl(u, 0.635, -292.72, 0.536, 0.084, paper)
    k.cyl(u, 0.763, -292.72, 0.172, 0.172, honey)
    grass(k, u, 0.843, -292.72, 0.232, 0.29, i)
  }
  for (const side of [-1, 1]) {
    for (let n = 0; n < 2; n++) {
      const x = 476 + side * (10.3 + n * 5.5)
      k.add('round', x, 0.428, -299.64, 4.413, 0.537, 2.443, cream)
      k.add('round', x, 0.701, -299.64, 4.117, 0.046, 2.187, 0x8eac63, 8)
      tree(k, x, -299.64, 2.93, r, 0.703, n === 0 && side === 1)
      shrub(k, x - 1.168, -299.1, 0.881, r, 0.71)
      shrub(k, x + 1.32, -299.83, 1.121, r, 0.71)
    }
    for (let i = 0; i < 6; i++) {
      const x = 476 + side * (14 + i * 0.66)
      k.add('round', x, 0.392, -285, 0.535, 0.421, 2.273, honey)
      k.add('round', x, 0.619, -285, 0.531, 0.146, 2.214, cream)
      k.add('round', x, 0.838, -285.672, 0.529, 0.134, 0.866, 0x77afa1, 0, 0, 0.515)
    }
  }
  // Tile-lined infinity basin with an overflow gutter and a shallow sun shelf.
  k.add('round', 476, 0.117, -276, 42, 0.171, 14, cream)
  k.add('round', 476, 0.21, -276, 40.9, 0.069, 13, 0x27898e, 14)
  k.add('round', 476, 0.23, -276, 40.28, 0.05, 12.34, 0x54c9c0, 14)
  k.box(476, 0.198, -269.39, 35, 0.107, 0.082, sky, 3)
  for (let i = 0; i < 9; i++) k.box(460 + 4 * i, 0.231, -282.175, 1.9, 0.091, 0.067, cream, 16)
  for (let i = 0; i < 4; i++) {
    const x = 464 + i * 8
    k.cyl(x, 0.952, -285, 0.091, 1.57, copper)
    k.add('cone', x, 1.994, -285, 3.646, 0.56, 3.646, i % 2 ? cream : 0xdb9a60)
    k.ball(x, 2.294, -285, 0.186, 0.226, 0.186, copper)
    for (const s of [-1, 1]) {
      k.cyl(x + s * 1.076, 0.354, -285, 0.377, 0.337, deep)
      k.cyl(x + s * 1.076, 0.53, -285, 0.731, 0.103, 0xf5bd77)
    }
  }
  for (const x of [451, 455, 497, 501])
    for (const z of [-282, -273, -267]) {
      palm(k, x + 0.55 * r(), z + 0.81 * r(), 4 + r() * 2, r)
      shrub(k, x - 0.792, z - 0.77, 1.391, r)
    }
}

function powerStation(k: Kit) {
  for (const x of turbineXs) {
    k.cyl(x, 0.278, -386, 4.63, 0.461, cream)
    k.cyl(x, 0.644, -386, 3.29, 0.417, deep)
    k.cyl(x, 13, -386, 0.833, 24.464, paper)
    k.add('cone', x, 12.55, -386, 1.349, 24.31, 1.349, paper)
    k.cyl(x, 1.071, -386, 1.475, 1.011, sea)
    k.cyl(x, 1.65, -386, 1.341, 0.108, sky, 9)
    k.add('round', x, 25, -386.589, 1.676, 1.272, 3.248, paper)
    k.box(x, 25, -388.196, 1.027, 0.335, 0.097, deep)
    k.ball(x, 25, -384.756, 1.267, 1.266, 1.86, paper)
    k.cyl(x, 25.742, -387.383, 0.244, 0.195, 0xe75541, 9)
  }
  k.add('round', 473, 0.107, -359, 66, 0.141, 41, 0xc4ceca)
  // Pressure vessels share two overhead utility trunks on a separate service pad.
  for (const x of [446, 455]) {
    for (const z of [-371, -361, -351]) {
      k.add('disc', x, 0.411, z, 7.76, 0.48, 7.76, iron)
      k.add('disc', x, 4.24, z, 6.899, 7.24, 6.899, paper)
      k.ball(x, 7.773, z, 6.944, 2.094, 6.944, 0xd4dddb)
      k.cyl(x, 8.905, z, 1.412, 0.474, iron)
      k.cyl(x, 9.201, z, 1.487, 0.141, deep)
      for (const y of [1.39, 4.3, 7.394]) k.add('disc', x, y, z, 6.985, 0.464, 6.985, sea)
      k.add('ring', x, 8.078, z, 6.828, 6.828, 1.74, iron, 0, 0, pi / 2)
      k.rod(x, 9.224, z, x, 10, z, 0.35, ink)
      k.rod(x, 10, z, 450.5, 10, z, 0.35, iron)
      k.ball(x, 10, z, 0.372, 0.372, 0.376, ink)
      for (const s of [-1, 1]) k.cyl(x + 0.342 * s, 4.422, z + 3.543, 0.068, 8.129, honey)
      for (let i = 0; i < 18; i++) k.box(x, 0.784 + 0.437 * i, z + 3.572, 0.759, 0.064, 0.074, honey)
    }
  }
  k.rod(450.5, 10, -371, 450.5, 10, -346, 0.396, iron)
  k.rod(450.5, 10, -346, 450.5, 0.19, -346, 0.396, iron)
  for (let i = 0; i < 4; i++) {
    const x = 466.8 + i * 10.44
    for (let j = 0; j < 5; j++) {
      const z = -374.3 + 4.76 * j
      for (const s of [-1, 1]) k.cyl(x + s * 3.681, 0.827, z, 0.211, 1.226, iron)
      k.add('b', x, 1.494, z, 9.884, 0.164, 4.114, paper, 0, 0, 0.28)
      k.at(x, 1.494, z, pi / 2).grade(-0.28)
      for (let v = 0; v < 2; v++)
        for (let u = 0; u < 5; u++) {
          const a = v * 1.985 - 0.9925,
            b = (u - 2) * 1.95
          k.box(a, 0.112, b, 1.914, 0.108, 1.881, (u + v + j) % 3 === 0 ? 0x325a89 : 0x25496d)
          k.box(a, 0.168, b, 1.894, 0.012, 0.024, 0x7593b2)
        }
      k.at()
    }
  }
  // Flywheel hall with a glazed facade, acoustic ribs and roof fans.
  k.add('round', 482, 2.717, -345.5, 41, 5.08, 9.35, 0x448090, [1, 24, 3, 8])
  k.add('round', 482, 0.476, -345.5, 41.27, 0.674, 9.62, deep)
  k.add('round', 482, 5.297, -345.5, 42, 0.514, 10, cream)
  k.add('round', 482, 4.946, -345.5, 41.45, 0.103, 9.64, sky, 3)
  for (let i = 0; i < 25; i++) {
    const x = 463.4 + i * 1.55
    k.box(x, 2.887, -340.774, 0.186, 4.209, 0.562, cream)
  }
  for (let i = 0; i < 6; i++) {
    const x = 466.3 + i * 6.28
    k.add('round', x, 5.852, -345.648, 5.132, 0.624, 4.833, iron)
    k.cyl(x, 6.217, -345.648, 3.764, 0.222, night)
    k.add('ring', x, 6.321, -345.648, 3.723, 3.723, 1.425, cream, 0, 0, pi / 2)
    for (let j = 0; j < 4; j++) k.box(x, 6.346, -345.648, 3.663, 0.084, 0.429, iron, 0, (j * pi) / 4)
    k.cyl(x, 6.401, -345.648, 0.821, 0.225, paper)
  }
  plaque(k, 482, 3.506, -340.179, 11, '清洁能源')
}
function orchard(k: Kit) {
  const r = rand(7145)
  k.add('round', 391, 0.115, -293, 66, 0.162, 45, 0xc6cfa9)
  for (let i = 0; i < 4; i++) {
    const x = 367.6 + 15.6 * i
    k.add('round', x, 0.246, -295, 14.7, 0.19, 35.1, paper)
    // A curved glass vault over open racks. Keep the front third peeled back.
    for (const s of [-1, 1]) {
      k.box(x + 6.93 * s, 1.54, -298, 0.269, 2.496, 28, 0x5c908e, [1, 19, 2, i])
      k.box(x + 6.93 * s, 2.794, -295, 0.376, 0.204, 34.1, paper)
      k.box(x + 6.93 * s, 0.575, -295, 0.482, 0.541, 34.1, sea)
    }
    for (let n = 0; n < 16; n++) {
      const a = ((n + 0.5) * pi) / 16
      const u = x + cos(a) * 6.94,
        h = 2.773 + sin(a) * 6.94
      k.add(
        'b',
        u,
        h,
        -300,
        1.397,
        0.136,
        24.256,
        [0x77b9af, 0x9acfc2, 0x74b5ae, 0x92c2b8][i],
        0,
        0,
        0,
        a + pi / 2,
      )
      if (n % 4 === 0) k.box(u + 0.134 * cos(a), h + 0.134 * sin(a), -295, 0.127, 0.125, 34.158, paper)
    }
    for (let j = 0; j < 8; j++) {
      const z = -312 + j * 4.846
      k.add(arch, x, 2.781, z, 14.067, 14.067, 14, paper)
      for (const s of [-1, 1]) k.cyl(x + 6.96 * s, 1.546, z, 0.206, 2.546, paper)
    }
    k.box(x, 2.62, -312, 13.8, 4.71, 0.321, deep)
    k.box(x, 5.136, -311.996, 11.271, 0.155, 0.341, cream, 16)
    for (let j = 0; j < 14; j++) {
      const u = (j - 6.5) * 0.97
      const h = Math.sqrt(6.88 * 6.88 - u * u)
      k.box(x + u, 2.77 + h * 0.5, -312.284, 0.97, h, 0.246, sea, [1, 1, 2, j])
    }
    for (let n = 0; n < 6; n++) {
      const b = x + (n - 2.5) * 2
      k.add('round', b, 0.553, -295.77, 1.332, 0.451, 31.818, sea)
      k.add('round', b, 0.778, -295.77, 1.382, 0.111, 31.816, paper)
      k.box(b, 0.844, -295.767, 1.138, 0.057, 31.51, 0x75a252, 8)
      for (let m = 0; m < 9; m++) {
        const u = b + 0.18 * (r() - 0.5)
        const z = -290.51 + m * 1.189
        grass(k, u, 0.882, z, 1.238, 0.624 + r() * 0.412, m, [0x71964a, 0x478454, 0x678e35][i % 3])
        if (n % 2 === 0 && m % 2 === 0)
          k.ball(u + 0.18, 1.11, z + 0.357, 0.166, 0.146, 0.166, i === 1 ? 0xeb6842 : gold)
      }
    }
    for (const s of [-1, 1]) k.box(x + s * 3.7, 3.033, -278.081, 5.811, 0.106, 0.136, cream, 16)
  }
  plaque(k, 391, 4.071, -277.672, 9.13, '生态温室')
  for (const x of [386.887, 395.113]) k.cyl(x, 1.734, -277.763, 0.165, 3.214, deep)
  // Keep the hand-truck route clear between the sorting table and the road.
  const { x: bay, z: front } = loadingBay
  k.box(bay, 0.105, front - 3.1, 4.77, 0.111, 13.4, 0xc4cfc0)
  k.box(bay - 1.17, 0.115, front + 2.8, 4.83, 0.096, 1.54, 0xc4cfc0)
  k.box(bay, 0.504, front - 1.2, 3.24, 0.695, 0.77, deep)
  k.box(bay, 0.87, front - 1.2, 3.38, 0.104, 0.86, paper)
  for (const side of [-1, 1]) {
    const x = bay + 1.81 * side
    for (const z of [front - 1.88, front - 0.34]) k.cyl(x, 1.17, z, 0.086, 2.01, deep)
    k.box(x, 0.172, front + 0.22, 0.09, 0.019, 4.57, gold)
    for (let j = 0; j < 2; j++) {
      const bx = bay + side * (0.555 + j * 0.49)
      k.add('round', bx, 1.05, front - 1.11, 0.43, 0.255, 0.39, cream)
      k.add('round', bx, 1.189, front - 1.11, 0.45, 0.047, 0.405, sea)
      k.box(bx, 1.083, front - 0.91, 0.29, 0.042, 0.018, saffron)
    }
  }
  for (let i = 0; i < 12; i++)
    k.box(bay + (i - 5.5) * 0.36, 2.203, front - 1.13, 0.363, 0.149, 2.32, i % 2 === 0 ? sea : cream)
  k.box(bay, 2.086, front - 0.93, 3.58, 0.062, 0.152, 0xffedbb, 9)
  plaque(k, bay, 2.295, front + 0.045, 2.37, '温室冷链', sea)
  for (let i = 0; i < 12; i++) {
    const x = 363 + i * 5
    if (Math.abs(x - bay) < 2.4) continue
    tree(k, x, -268, 2.17 + 1.23 * r(), r, 0.06, i === 1)
    shrub(k, x + 1, -266.75, 1.721, r)
    shrub(k, x + 2, -268, 1.413, r)
  }
}

function campus(k: Kit) {
  const r = rand(234579)
  // A loop truck road with loading spurs, terminating at the west causeway.
  k.box(427, 0.101, -328, 170, 0.112, 5.754, 0x586b73, 7)
  for (let side of [-1, 1]) {
    const x = side < 0 ? 350 : 511
    k.box(x, 0.091, -355, 5.24, 0.103, 54, 0x586b73, 7)
    k.box(x, 0.091, -295, 5.24, 0.103, 66, 0x586b73, 7)
    for (const z of [side < 0 ? -382 : -262]) {
      k.add('round', 430.5, 0.096, z, 166, 0.104, 4.933, 0x586b73, 7)
      for (let i = 0; i < 37; i++) k.box(356 + 4.14 * i, 0.151, z, 1.665, 0.008, 0.089, cream)
      for (const s of [-1, 1]) k.box(430.5, 0.151, z + s * 2.165, 155, 0.007, 0.104, cream)
    }
    for (let i = 0; i < 28; i++) {
      const z = -377 + i * 4.02
      if (Math.abs(z + 328) > 4) k.box(x, 0.153, z, 0.097, 0.009, 1.573, cream)
    }
    for (const s of [-1, 1]) {
      k.box(x + s * 2.312, 0.153, -354.812, 0.084, 0.012, 45.45, paper)
      k.box(x + s * 2.312, 0.153, -294.948, 0.084, 0.012, 58.2, paper)
    }
    k.box(428, 0.162, -328 + side * 2.516, 151, 0.009, 0.113, paper)
    for (let i = 0; i < 12; i++) {
      const x = i === 0 ? 361 : 357.5 + i * 12.777
      k.cyl(x, 1.756, -328 + side * 3.337, 0.095, 3.238, ink)
      k.box(x, 3.359, -328 + side * 3.106, 0.187, 0.089, 0.716, ink)
      k.box(x, 3.268, -328 + side * 2.859, 0.162, 0.089, 0.293, cream, 9)
      const u = x + 0.79
      if ((u < 418 || u > 436) && Math.abs(u - 475) > 4.5) {
        tree(k, u, -328 + side * 5.993, 2.61 + 1.03 * r(), r)
        shrub(k, u + 1.68, -328 + side * 6.247, 1.72, r)
      }
    }
  }
  for (let i = 0; i < 36; i++) {
    const x = 356 + 4.196 * i
    if (Math.abs(x - 430) > 2.8) k.box(x, 0.162, -328, 1.762, 0.008, 0.111, cream)
  }
  for (const x of [356, 438, 475]) {
    k.box(x, 0.114, -337, 4.82, 0.103, 11.99, 0x586b73, 7)
    for (let n = 0; n < 3; n++) k.box(x, 0.17, -333.1 - 3.03 * n, 0.113, 0.009, 1.386, cream)
  }
  k.box(356, 0.115, -304, 4.82, 0.1, 42, 0x586b73, 7)
  for (let n = 0; n < 12; n++) k.box(356, 0.17, -322 + 3.33 * n, 0.113, 0.01, 1.386, cream)
  // Sea-green walking ribbon. The spine, zebra and chair aisle share robotPath's coordinates.
  k.box(426, 0.113, -337, 11.6, 0.133, 3.644, 0x719c96)
  k.box(430, 0.117, -333.312, 3.642, 0.128, 5.51, 0x719c96)
  k.box(430, 0.119, -320.102, 3.642, 0.123, 10.16, 0x719c96)
  k.box(440.5, 0.109, -316, 24.571, 0.131, 3.624, 0x719c96)
  k.box(451, 0.118, -303, 3.632, 0.135, 29.136, 0x719c96)
  k.box(452.026, 0.131, -290.19, 4.044, 0.138, 3.374, 0x719c96)
  for (const sign of [-1, 1]) {
    k.box(426, 0.19, -337 + 1.63 * sign, 8, 0.018, 0.092, cream)
    k.box(430 + 1.63 * sign, 0.19, -333.31, 0.092, 0.018, 5.49, cream)
    k.box(430 + 1.63 * sign, 0.19, -320.41, 0.092, 0.018, 9.29, cream)
    k.box(440.5, 0.19, -316 + 1.64 * sign, 20.82, 0.018, 0.095, cream)
    k.box(451 + 1.63 * sign, 0.196, -302.9, 0.092, 0.018, 25.423, cream)
  }
  for (let i = 0; i < 9; i++) k.box(430, 0.169, -330.191 + i * 0.549, 3.616, 0.012, 0.274, paper)
  for (let i = 0; i < 15; i++) {
    const x = 435.3 + i * 4.914
    const z = -320.044 + 0.74 * r()
    k.add('round', x, 0.293, z, 4.871, 0.413, 1.86, paper)
    shrub(k, x - 1.219, z, 1.761, r, 0.499)
    shrub(k, x + 1.116, z, 1.441, r, 0.498)
    k.cyl(x, 0.991, z, 0.139, 1.092, ink)
    k.cyl(x, 1.637, z, 0.144, 0.282, cream, 9)
  }
  // Narrow boardwalk over the water garden links the greenhouse gate and the lounge.
  k.box(437, 0.32, -287.04, 25.11, 0.271, 1.766, 0xb97e54)
  for (let i = 0; i < 45; i++) k.box(424.911 + i * 0.55, 0.474, -287.04, 0.526, 0.057, 1.811, honey)
  for (const side of [-1, 1]) {
    for (let j = 0; j < 10; j++) k.cyl(425 + j * 2.681, 0.637, -287.04 + side * 0.851, 0.101, 0.912, ink)
    k.box(437.06, 1.091, -287.04 + side * 0.851, 24.259, 0.088, 0.093, cream)
  }
  for (const side of [-1, 1]) {
    k.add('b', 437 + side * 13.501, 0.29, -287.04, 2.116, 0.104, 1.79, honey, 0, 0, 0, -side * 0.151)
  }
  // A reflecting lake and stepped islands between glasshouses and the recovery garden.
  k.add('round', 437, 0.09, -290, 20, 0.091, 39, 0x4c9992, 14)
  for (let i = 0; i < 8; i++) {
    const z = -306 + 4.38 * i + (i < 5 ? -1.57 : 1.01)
    const x = 437 + sin(i * 2.19) * 4.31
    k.add('disc', x, 0.226, z, 4.411, 0.288, 3.46, cream)
    k.add('disc', x, 0.406, z, 4.185, 0.111, 3.31, 0x8da769, 8)
    tree(k, x, z, 2.01 + r() * 2.43, r, 0.45, i === 2)
    shrub(k, x + 0.931, z + 0.389, 1.378, r, 0.421)
  }
  for (let i = 0; i < 12; i++) {
    const x = 359 + i * 5.76
    tree(k, x, -319.302, 2.836 + r(), r, 0.072, i === 9)
    shrub(k, x + 1.668, -319.09, 1.921, r)
  }
  for (let i = 0; i < 12; i++)
    for (const x of [359.724, 433.66, 507.555]) {
      const z = -376.583 + i * 3.06
      if (Math.abs(x - 433.66) < 1 && z > -341.3) continue
      if (i % 2 === 0) tree(k, x, z, 2.893 + r(), r, 0.06)
      shrub(k, x + 0.207, z + 1.16, 1.681, r)
    }
  for (let i = 0; i < 18; i++) {
    const x = 458.247 + (i % 9) * 5.571
    const z = -312.921 + Math.floor(i / 9) * 4.856
    tree(k, x, z, 2.667 + r() * 1.681, r, 0.068, i === 1)
    shrub(k, x + 1.418, z + 0.221, 1.491, r)
  }
}
export function worksArt(k: Kit) {
  k.at()
  campus(k)
  hall(k)
  lounge(k)
  powerStation(k)
  orchard(k)
  k.at()
}
