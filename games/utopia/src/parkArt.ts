import * as T from 'three'
import { Kit, cream, paper, gold, ink, glass, custom, labels, sign } from './kit.ts'
import { pi, TAU, cos, sin, mod, rand, clamp } from './math.ts'
import { palm, grass } from './botany.ts'

const red = 0xe75742,
  teal = 0x14828d,
  marine = 0x255270,
  blue = 0x37b8c6,
  brass = 0xe69b42,
  sand = 0xecc38d,
  cedar = 0xa45f3b,
  colors = [red, blue, 0xffb62c, 0x49ab94, 0xec8260, 0x5185bc]
const opposite = [-1, 1]
const V = T.Vector3
// The four rails, banked cross ties, train bogies and first-person seat all
// use the same arc-length frame. Separate timing keeps the cars coupled.
const route = new T.CatmullRomCurve3(
  [
    [185, 1.18, 137],
    [198, 1.18, 137],
    [211, 5, 136],
    [223, 10, 130],
    [226, 14, 116],
    [216, 19, 104],
    [201, 23, 100],
    [193, 20, 100],
    [174, 3, 102],
    [161, 6, 107],
    [156, 10, 117],
    [165, 12, 130],
    [176, 11, 129],
    [193, 6, 115],
    [204, 4, 111],
    [214, 5, 119],
    [207, 8, 126],
    [196, 15, 125],
    [177, 13, 116],
    [168, 4, 117],
    [162, 2.1, 126],
    [169, 1.2, 136],
    [176, 1.18, 137],
  ].map(([x, y, z]) => new V(x, y, z)),
  true,
)
route.arcLengthDivisions = 1800
route.updateArcLengths()
const segments = 480,
  length = route.getLength(),
  frames: T.Quaternion[] = []
const centers = route.getSpacedPoints(segments)
const times = [0]
for (let i = 0; i <= segments; i++) {
  const forward = route.getTangentAt(i / segments)
  const before = route.getTangentAt(mod(i - 4, segments) / segments)
  const after = route.getTangentAt(mod(i + 4, segments) / segments)
  const bank = clamp(after.z * before.x - before.z * after.x, -0.48, 0.48)
  const right = new V()
    .crossVectors(forward, new V(0, 1, 0))
    .normalize()
    .applyAxisAngle(forward, bank)
  const up = new V().crossVectors(right, forward)
  frames.push(new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(forward, up, right)))
  if (i) {
    const { y, z, x } = centers[i]
    const run = (24 - y) ** 0.5 * 3.15
    const station = z > 133 && x < 208 && x > 165
    const speed = station ? 3.2 + clamp((Math.abs(x - 185) - 6) / 15) * 5 : i < segments * 0.32 ? 5.4 : run
    times.push(times[i - 1] + 1 / speed)
  }
}
function train(t: number, car = 0) {
  const time = (mod(t, 32) / 32) * times[segments]
  let lo = 0,
    hi = segments
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (times[mid] <= time) lo = mid
    else hi = mid
  }
  const u = mod(
    lo + (time - times[lo]) / (times[hi] - times[lo]) - (car * 2.04 * segments) / length,
    segments,
  )
  const j = Math.floor(u),
    f = u - j
  return {
    p: centers[j].clone().lerp(centers[j + 1], f),
    q: frames[j].clone().slerp(frames[j + 1], f),
  }
}
function trackPoint(i: number, y: number, z: number) {
  return new V(0, y, z).applyQuaternion(frames[i]).add(centers[i])
}
function rail(y: number, z: number, r: number) {
  const pts = centers.slice(0, -1).map((_, i) => trackPoint(i, y, z).sub(new V(190, 0, 120)))
  const path = new T.CatmullRomCurve3(pts, true)
  path.arcLengthDivisions = 1400
  return custom(new T.TubeGeometry(path, segments, r, 8, true))
}
const rails = [rail(-0.52, 0, 0.235), rail(0, 0.63, 0.105), rail(0, -0.63, 0.105), rail(-0.35, 0, 0.091)]
const matrix = new T.Matrix4()
function coaster(k: Kit) {
  k.at(190, 0, 120)
  rails.forEach((r, i) => k.add(r, 0, 0, 0, 1, 1, 1, i === 3 ? gold : red, i === 3 ? 9 : 0))
  for (let i = 0; i < segments; i += 2) {
    const p = centers[i],
      b = trackPoint(i, -0.49, 0)
    k.at(p.x, p.y, p.z).base.multiply(matrix.makeRotationFromQuaternion(frames[i]))
    k.box(0, -0.125, 0, 0.158, 0.132, 1.55, cream)
    for (const s of opposite) k.rod(0, -0.53, 0, 0, -0.14, 0.6 * s, 0.093, red, 0, 'pole')
    if (i % 10) continue
    // Leave a clear envelope at both crossings under the upper track.
    const clear = (x: number, z: number) =>
      !centers.some((c) => c.y < p.y - 1.75 && (c.x - x) ** 2 + (c.z - z) ** 2 < 6)
    if (!clear(b.x, b.z)) continue
    k.at(b.x, 0, b.z)
    const h = b.y - 0.05
    k.cyl(0, h * 0.5, 0, 0.46, h, teal)
    k.cyl(0, 0.2, 0, 0.96, 0.42, cream)
    k.cyl(0, h - 0.22, 0, 0.65, 0.34, brass)
    if (h > 5) {
      const side = new V(0, 0, 1).applyQuaternion(frames[i])
      for (const s of opposite) {
        const x = s * side.x * h * 0.174,
          z = s * side.z * h * 0.174
        if (!clear(b.x + x, b.z + z) || !clear(b.x + x * 0.5, b.z + z * 0.5)) continue
        k.rod(x, 0.14, z, 0, h * 0.81, 0, 0.289, teal)
        k.cyl(x, 0.18, z, 0.82, 0.34, cream)
      }
    }
    if (i % 20 === 0) k.cyl(0, h - 0.35, 0, 0.71, 0.115, gold, 9)
  }
  k.at(185, 0, 137)
  for (const s of opposite) {
    k.add('round', 0, 0.77, s * 2.25, 16, 1.48, 2.42, teal)
    k.box(0, 1.49, s * 2.25, 16, 0.14, 2.42, cream)
    for (let x = -7; x <= 7; x += 3.5) {
      k.cyl(x, 2.99, s * 3.22, 0.21, 3, marine)
      k.ball(x, 3.99, s * 3.22, 0.35, 0.35, 0.35, gold, 9)
    }
    k.add('b', 0, 4.84, s * 1.9, 16.8, 0.24, 4.18, red, 0, s < 0 ? pi : 0, 0.233)
    k.box(0, 4.3, s * 3.93, 16.85, 0.22, 0.19, cream)
  }
  for (let j = 0; j < 10; j++)
    k.box(0, 1.44 - j * 0.147, 3.66 + j * 0.37, 3.38, 0.215, 0.403, j % 2 ? sand : cream)
  for (const s of opposite) k.rod(1.62 * s, 2.31, 3.48, 1.62 * s, 0.83, 7.21, 0.08, marine)
  k.box(0, 5.36, 0, 16.98, 0.28, 0.37, gold)
  for (let j = -8; j <= 8; j++) k.ball(j, 4.28, 4.04, 0.13, 0.14, 0.132, gold, 9)
}
function gateway(k: Kit, x: number, z: number, name: string, paint: number) {
  k.at(x, 0, z)
  k.add('round', 0, 0.071, 0, 7.3, 0.081, 3.6, sand)
  for (const s of opposite) {
    k.cyl(2.13 * s, 1.78, 0, 0.242, 3.55, paint)
    k.cyl(2.13 * s, 0.32, 0, 0.57, 0.64, cream)
    k.ball(2.13 * s, 3.72, 0, 0.375, 0.43, 0.375, gold, 9)
    for (let j = 1; j < 6; j++) k.cyl(2.13 * s, 0.54 + 0.37 * j, 0, 0.26, 0.115, cream)
    k.add('round', 1.47 * s, 0.59, 0, 0.38, 1, 0.92, paint)
    k.box(s * 1.47, 1.1, 0, 0.392, 0.097, 0.94, gold, 9)
  }
  k.add('round', 0, 3.01, 0, 4.91, 1.22, 0.39, cream)
  k.box(0, 3.01, 0.204, 4.78, 1.07, 0.07, paint)
  sign(k, 0, 3.01, 0.246, 4.65, 0.99, paint, labels.indexOf(labels.includes(name) ? name : '南湾乐园'))
}
function podium(k: Kit, x: number, z: number, w: number, d: number, paint: number) {
  k.at(x, 0, z)
  k.add('round', 0, 0.091, 0, w, 0.156, d, paint)
  k.add('round', 0, 0.19, 0, w - 0.81, 0.11, d - 0.81, cream)
  k.add('round', 0, 0.25, 0, w - 2.04, 0.063, d - 2.04, sand)
  for (const s of opposite) {
    for (let j = 0; j <= 12; j++) {
      const u = (2.44 + ((w * 0.5 - 4.78) * j) / 12) * s
      k.cyl(u, 0.67, d * 0.5 - 1.12, 0.088, 1.12, paint)
      if (j % 3 === 0) k.ball(u, 1.26, d * 0.5 - 1.12, 0.213, 0.214, 0.212, gold, 9)
    }
    for (const y of [0.6, 1.03])
      k.box((1.22 + (w * 0.5 - 2.34) / 2) * s, y, d * 0.5 - 1.12, w * 0.5 - 4.78, 0.064, 0.08, paint)
  }
}
function wheel(k: Kit) {
  podium(k, 98, 157, 35, 20, teal)
  k.at(98, 0, 157)
  for (const s of opposite) {
    for (const side of opposite) {
      k.rod(7.7 * s, 0.29, 6.7 * side, 0, 20.1, 2.44 * side, 0.79, paper)
      k.rod(6.52 * s, 0.29, 6.4 * side, 0, 20.1, 2.44 * side, 0.29, teal)
      k.add('round', 7.02 * s, 0.78, 6.59 * side, 2.5, 1.17, 1.54, teal)
    }
    k.rod(0, 20.1, s * 2.35, 0, 20.1, s * 3.17, 4.3, teal)
    k.rod(0, 20.1, s * 3.11, 0, 20.1, s * 3.32, 3.5, cream, 9)
    k.rod(0, 20.1, s * 3.25, 0, 20.1, s * 3.55, 2.91, red)
    k.ball(0, 20.1, s * 3.52, 1.94, 1.94, 0.84, gold, 9)
    for (const [d, c] of [
      [31.8, paper],
      [29.2, teal],
      [26.7, cream],
      [11.8, brass],
    ])
      k.add('ring', 0, 20.1, 1.3 * s, d, d, d, c, d === 29.2 ? 9 : 0)
  }
  k.rod(0, 20.1, -3, 0, 20.1, 3, 2.66, marine)
  k.add('round', 0, 0.72, 3.02, 10, 1.28, 3.38, teal)
  k.box(0, 1.36, 3.02, 10, 0.17, 3.38, cream)
  for (let i = 0; i < 8; i++) k.box(0, 1.32 - 0.14 * i, 4.9 + i * 0.38, 3.86, 0.21, 0.4, cedar)
}
const hull = (() => {
  const s = new T.Shape()
  s.moveTo(-7.35, 1.64)
  s.bezierCurveTo(-5, 1, -3, 0.83, 0, 0.83)
  s.bezierCurveTo(3, 0.83, 5, 1, 7.35, 1.64)
  s.bezierCurveTo(6, -1.37, 4, -1.53, 0, -1.53)
  s.bezierCurveTo(-4, -1.53, -6, -1.37, -7.35, 1.64)
  return custom(
    new T.ExtrudeGeometry(s, {
      depth: 3,
      bevelEnabled: true,
      bevelThickness: 0.29,
      bevelSize: 0.28,
      bevelSegments: 4,
    }).translate(0, 0, -1.5),
  )
})()
function ship(k: Kit) {
  podium(k, 151, 168, 31.2, 20, marine)
  k.at(151, 0, 168)
  k.add('round', 0, 0.29, 0, 25, 0.05, 8.4, blue)
  for (const s of opposite) {
    for (const f of opposite) {
      k.rod(f * 7, 0.31, s * 5, 0, 14, s * 3.55, 0.74, marine)
      k.rod(f * 6, 0.31, s * 5, 0, 14, s * 3.55, 0.24, brass)
      k.add('round', f * 6.52, 0.78, s * 5, 2.1, 1.01, 1.17, cream)
    }
    k.rod(0, 14, 3.43 * s, 0, 14, 4.29 * s, 2.96, brass)
    k.rod(0, 14, 4.26 * s, 0, 14, 4.38 * s, 2.27, red)
    k.ball(0, 14, 4.37 * s, 1.52, 1.52, 0.42, gold, 9)
    k.box(0, 2.88, s * 5, 11.49, 0.22, 0.25, brass)
  }
  k.rod(0, 14, -4, 0, 14, 4, 1.34, marine)
}
function sky(k: Kit) {
  k.at(197, 0, 175)
  k.add('disc', 0, 0.19, 0, 22.9, 0.35, 22.9, teal)
  k.add('disc', 0, 0.4, 0, 22.1, 0.13, 22.1, cream)
  k.add('disc', 0, 0.485, 0, 20.6, 0.065, 20.6, 0xf0b46b)
  k.add('ring', 0, 0.56, 0, 16, 16, 8, cream, 0, 0, pi / 2)
  k.cyl(0, 6, 0, 2.8, 11.9, teal)
  k.cyl(0, 2.3, 0, 4.12, 3.65, marine)
  for (let i = 0; i < 12; i++) {
    const a = (i * TAU) / 12
    k.cyl(cos(a) * 1.4, 7.5, sin(a) * 1.4, 0.17, 6.89, cream)
    k.cyl(cos(a) * 2.02, 2.3, sin(a) * 2.02, 0.22, 3.65, brass)
  }
  for (const h of [4.2, 4.61, 9.11, 9.53]) k.cyl(0, h, 0, 4.33, 0.25, gold, 9)
  for (const [y, d, c] of [
    [10.1, 7, red],
    [10.4, 10, cream],
    [10.7, 11.5, teal],
    [11.2, 12.5, red],
    [11.6, 12.8, cream],
  ])
    k.add('disc', 0, y, 0, d, 0.43, d, c)
  k.add('cone', 0, 13.48, 0, 12.77, 3.48, 12.77, teal)
  for (let i = 0; i < 24; i++) {
    const a = (i * TAU) / 24
    k.rod(6.36 * cos(a), 11.79, 6.36 * sin(a), 0, 15.28, 0, 0.14, cream)
    k.ball(6.22 * cos(a), 11.23, 6.22 * sin(a), 0.31, 0.3, 0.31, gold, 9)
  }
  k.cyl(0, 15.5, 0, 0.175, 2.12, brass)
  k.ball(0, 16.34, 0, 1.16, 1.16, 1.16, gold, 9)
}
export function parkArt(k: Kit) {
  coaster(k)
  wheel(k)
  ship(k)
  sky(k)
  gateway(k, 185, 142.96, '追浪飞车', red)
  gateway(k, 98, 167.65, '海湾之眼', teal)
  gateway(k, 151, 178.65, '远航海盗船', marine)
  gateway(k, 197, 185.7, '云端飞椅', red)
  k.at()
  const r = rand(9855)
  for (const [x, z] of [
    [82, 149],
    [83, 165],
    [114, 150],
    [113, 166],
    [135.7, 175],
    [166, 174],
    [163, 159],
    [157, 140],
    [201, 142],
    [221, 139],
    [177, 110],
    [197, 118],
    [220, 111],
  ]) {
    k.cyl(x, 0.28, z, 3.46, 0.6, cream)
    k.cyl(x, 0.6, z, 3.12, 0.115, 0xa0bd67)
    palm(k, x, z, 3.55 + r() * 2.8, r)
    for (let i = 0; i < 12; i++) {
      const a = (i * TAU) / 12
      grass(k, x + 1.21 * cos(a), 0.58, z + 1.21 * sin(a), 0.6 + r() * 0.66, 0.55 + r() * 0.38, a)
      if (i % 2) k.ball(x + 1.1 * cos(a), 1.13, z + 1.1 * sin(a), 0.29, 0.252, 0.29, i % 3 ? gold : red)
    }
  }
  k.at()
}
const turn = (t: number) => (t * TAU) / 88 - pi * 0.5
const arc = (t: number) => sin((t * TAU) / 8) * 0.94
const spin = (t: number) => (t * TAU) / 12
export function parkSeat(kind: 'coaster' | 'wheel' | 'ship' | 'swing', t: number) {
  if (kind === 'coaster') {
    const { p, q } = train(t)
    const { x, y, z } = new V(0.31, 1.47, 0).applyQuaternion(q).add(p)
    const f = new V(1, 0, 0).applyQuaternion(q)
    return { x, y, z, a: Math.atan2(-f.z, f.x), rise: f.y }
  }
  if (kind === 'ship')
    return { x: 151 + 9.46 * sin(arc(t)), y: 14 - 9.46 * cos(arc(t)), z: 169.22, a: -pi / 2 }
  if (kind === 'swing')
    return { x: 197 + 9.15 * cos(spin(t)), y: 5.28, z: 175 - 9.15 * sin(spin(t)), a: spin(t) + pi / 2 }
  return { x: 98 + 16 * cos(turn(t)), y: 18.88 + 16 * sin(turn(t)), z: 157.28, a: -pi / 2 }
}
function riders(k: Kit, t: number, near: boolean) {
  for (let j = 0; j < 6; j++) {
    const { p, q } = train(t, j)
    k.at(p.x, p.y, p.z).base.multiply(matrix.makeRotationFromQuaternion(q))
    k.add('round', 0, 0.51, 0, 1.92, 0.59, 1.93, j % 2 ? brass : red)
    k.box(0, 0.68, 0, 1.94, 0.107, 1.94, cream, 9)
    k.add('round', -0.5, 0.969, 0, 0.32, 0.71, 1.65, marine)
    if (!near) continue
    k.box(0, 0.28, 0, 2.14, 0.23, 0.81, ink)
    k.add('round', 0.612, 0.87, 0, 0.42, 0.243, 1.76, red)
    for (const s of opposite) {
      for (const end of opposite) k.rod(0.524 * end, 0.22, 0.54 * s, 0.524 * end, 0.22, 0.77 * s, 0.28, ink)
      k.rod(0.28, 0.88, 0.8 * s, 0.28, 1.06, 0.8 * s, 0.079, cream)
      if (j && j !== 3) {
        k.ball(-0.211, 1.1, 0.42 * s, 0.52, 0.61, 0.61, colors[(j + s + 1) % 6])
        k.ball(-0.107, 1.54, 0.42 * s, 0.445, 0.47, 0.453, 0xf6be8a)
        k.ball(-0.14, 1.69, 0.42 * s, 0.491, 0.251, 0.49, ink)
      }
    }
    k.box(0.28, 1.075, 0, 0.08, 0.105, 1.72, cream)
  }
}
function cabins(k: Kit, t: number, near: boolean) {
  k.at(98, 20.1, 157)
  for (let i = 0; i < 24; i++) {
    const a = turn(t) + (TAU * i) / 24,
      x = cos(a) * 16,
      y = sin(a) * 16
    const c = colors[i % 6]
    const dx = cos(a + pi / 24),
      dy = sin(a + pi / 24)
    for (const s of opposite) {
      k.rod(0, 0, 0.95 * s, x, y, 1.3 * s, 0.114, paper)
      if (near) {
        k.rod(x, y, 1.3 * s, dx * 13.36, dy * 13.36, 1.3 * s, 0.138, teal)
        k.rod(x, y, 1.3 * s, cos(a - pi / 24) * 13.36, sin(a - pi / 24) * 13.36, 1.3 * s, 0.135, teal)
        k.rod(dx * 13.36, dy * 13.36, 1.3 * s, 0, 0, 1.15 * s, 0.053, gold, 9)
        k.ball(x, y, 1.37 * s, 0.39, 0.39, 0.28, gold, 9)
      }
    }
    k.rod(x, y, -1.51, x, y, 1.51, 0.176, brass)
    k.cyl(x, y - 0.251, 0, 0.263, 0.52, marine)
    k.add('round', x, y - 1.35, 0, 2.19, 1.18, 2.05, glass, [1, 2, 1, i])
    k.add('round', x, y - 2.15, 0, 2.31, 0.61, 2.15, c)
    k.add('round', x, y - 0.641, 0, 2.43, 0.32, 2.23, c)
    if (!near) continue
    k.add('round', x, y - 1.849, 0, 2.39, 0.13, 2.22, cream, 9)
    for (const s of opposite) {
      k.cyl(x + s * 0.963, y - 1.31, 0.949, 0.129, 1.05, paper)
      k.cyl(x + s * 0.963, y - 1.31, -0.949, 0.129, 1.05, paper)
      k.box(x + 0.38, y - 1.31, s * 1.037, 0.092, 1.17, 0.05, paper)
    }
  }
}
function galleon(k: Kit, t: number, near: boolean) {
  k.at(151, 14, 168).grade(arc(t))
  k.add(hull, 0, -11.23, 0, 1, 0.98, 1, cedar)
  k.add(hull, 0, -11.13, 0, 1.011, 0.91, 1.024, marine)
  k.add(hull, 0, -10.955, 0, 1.016, 0.86, 1.04, brass)
  k.box(0, -9.87, 0, 9.23, 0.19, 2.82, sand)
  for (const s of opposite) {
    for (const v of opposite) {
      k.rod(0, 0, s * 2.16, v * 5.5, -10.2, s * 1.6, 0.211, red)
      k.rod(0, 0, s * 2.16, v * 2.45, -10.2, s * 1.6, 0.108, cream)
    }
    k.rod(0, 0, s * 2.17, 0.63, -10.01, s * 1.71, 0.156, brass)
    k.rod(7.21 * s, -9.96, 0, 7.61 * s, -7.63, 0, 0.127, brass)
    k.ball(7.61 * s, -7.6, 0, 0.32, 0.32, 0.32, gold, 9)
    k.add('b', 6.86 * s, -8.02, 0, 1.45, 0.73, 0.107, red, 0, 0, 0, -s * 0.14)
    k.add('round', 5.45 * s, -9.55, 0, 1.73, 0.59, 3.13, red)
    for (let j = 0; j < 8; j++) {
      const u = (j - 3.5) * 1.336
      if (s > 0) k.add('round', u, -9.48, 0, 0.58, 0.91, 2.69, red)
      if (!near) continue
      k.rod(u, -11 + u * u * 0.023, s * 1.82, u, -11 + u * u * 0.023, s * 1.95, 0.69, cream)
      k.rod(u, -11 + u * u * 0.023, s * 1.93, u, -11 + u * u * 0.023, s * 2, 0.48, teal)
      k.ball(u, -10.43 + u * u * 0.021, s * 1.9, 0.182, 0.19, 0.172, gold, 9)
      k.box(u, -9.38, 0.56 * s, 1.21, 0.14, 0.86, marine)
    }
  }
}
function chairs(k: Kit, t: number, near: boolean) {
  for (let j = 0; j < 14; j++) {
    const a = spin(t) + (j * TAU) / 14,
      c = colors[j % 6]
    k.at(197, 0, 175, a)
    for (const s of opposite) k.rod(5.67, 10.63, s * 0.59, 9.15, 4.65, s * 0.52, 0.067, marine)
    k.add('round', 9.15, 4.37, 0, 1.28, 0.23, 1.38, c)
    k.add('round', 9.15, 4.81, 0.57, 1.27, 0.82, 0.21, c)
    if (!near) continue
    k.box(9.15, 4.896, -0.443, 1.31, 0.116, 0.11, cream)
    k.box(9.15, 4.493, 0, 1.09, 0.151, 1.02, cream)
    k.ball(9.15, 4.721, 0.694, 0.32, 0.32, 0.13, gold, 9)
    if (j % 3) {
      k.ball(9.15, 4.93, 0, 0.609, 0.76, 0.48, colors[(j + 3) % 6])
      k.ball(9.15, 5.432, -0.06, 0.529, 0.523, 0.49, 0xf8c094)
      k.ball(9.15, 5.62, -0.06, 0.561, 0.26, 0.539, ink)
      for (const s of opposite)
        k.rod(9.15 + s * 0.189, 4.68, -0.18, 9.15 + s * 0.21, 4.19, -0.854, 0.194, ink)
    }
  }
}
export function parkMotion(k: Kit, t: number, eye: { x: number; y: number; z: number }) {
  const distance = (x: number, z: number) => Math.hypot(eye.x - x, eye.y - 9, eye.z - z)
  const w = distance(98, 157),
    c = distance(190, 120),
    g = distance(151, 168),
    s = distance(197, 175)
  if (w < 650) cabins(k, t, w < 110)
  if (c < 476) riders(k, t, c < 105)
  if (g < 600) galleon(k, t, g < 104)
  if (s < 470) chairs(k, t, s < 84)
  k.at()
}
