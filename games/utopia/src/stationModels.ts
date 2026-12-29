export { liftCars } from './liftCabin.ts'
import { Kit, cream, ink, iron, sign, labels } from './kit.ts'
import {
  concourse as C,
  platform as P,
  pavement,
  type Link,
  type Shaft,
  liftAt,
  widthAt,
  links,
  riverbank,
  gateLayout,
  gates,
  beltSpeed,
} from './stationAccess.ts'
import { pi, dist } from './math.ts'
import { stops } from './northLine.ts'

const jade = 0x146e67,
  trim = 0xaecdc6,
  warm = 0xf5b141,
  black = 0x243f4a,
  panel = 0x75b4ba
function plaque(
  k: Kit,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  label: string,
  yaw = 0,
  c = jade,
) {
  k.box(x, y, z, w + 0.12, h + 0.09, 0.082, c, 0, yaw)
  sign(k, x + 0.048 * Math.sin(yaw), y, z + 0.048 * Math.cos(yaw), w, h, c, labels.indexOf(label), yaw)
}
function deck(k: Kit, x: number, y: number, z: number, w: number, d: number) {
  k.box(x, y - 0.183, z, w, 0.35, d, cream)
  k.box(x, y - 0.291, z, w + 0.029, 0.076, d + 0.029, jade)
  k.box(x, y - 0.027, z, w + 0.006, 0.051, d + 0.006, 0xd4d3c6)
}
function rail(k: Kit, x: number, y: number, z: number, dx: number, dz: number) {
  k.box(x, y + 0.222, z, dx || 0.065, 0.394, dz || 0.065, panel)
  k.box(x, y + 0.494, z, dx || 0.083, 0.057, dz || 0.083, cream, 9)
  const n = Math.ceil((dx + dz) / 1.48)
  for (let i = 0; i <= n; i++)
    k.box(x + dx * (i / n - 0.5), y + 0.259, z + dz * (i / n - 0.5), 0.056, 0.509, 0.056, iron)
}
function escalator(k: Kit, b: Link) {
  const { x, z, high, low, run, side } = b
  const dy = high - low,
    length = Math.hypot(run, dy),
    slope = Math.atan2(dy, run)
  k.at(x, high, z)
  function slat(u: number, h: number, w: number, d: number, c: number, f = 0) {
    k.add('b', u, h - dy / 2, run / 2, w, d, length, c, f, 0, slope)
  }
  slat(0, -0.359, 2.213, 0.431, 0xe1dfcf)
  slat(0, -0.13, 2.126, 0.115, iron)
  for (const u of [-1.027, 0, 1.027]) {
    k.add('b',u,.161-dy/2,run/2,.082,.535,length,panel,[35,length,.535],0,slope)
    slat(u,.481,.046,.137,trim,49)
    slat(u, 0.421, 0.085, 0.049, warm, 3)
    slat(u, 0.571, 0.098, 0.079, black, 50)
    slat(u, -0.189, 0.097, 0.176, jade)
    for (const [d, h, dir] of [
      [0, 0, -1],
      [run, -dy, 1],
    ]) {
      k.box(u, h + 0.237, d + dir * 0.29, 0.087, 0.449, 0.592, panel,[35,.592,.449])
      k.box(u, h + 0.566, d + dir * 0.244, 0.099, 0.061, 0.52, black)
      k.add('c', u, h + 0.364, d + dir * 0.51, 0.446, 0.102, 0.446, black, 0, 0, 0, pi / 2)
      k.add('c', u, h + 0.364, d + dir * 0.51, 0.337, 0.107, 0.337, panel, 49, 0, 0, pi / 2)
      k.add('c',u,h+.364,d+dir*.51,.164,.114,.164,ink,49,0,0,pi/2)
      k.add('c',u,h+.364,d+dir*.51,.106,.119,.106,warm,49,0,0,pi/2)
      k.box(u,h+.498,d+dir*.142,.047,.129,.314,trim,49)
    }
  }
  for (const u of [-1, 1]) {
    const up = side * u < 0,
      mid = u * 0.479
    const n = Math.round(run / 0.202)
    for (const [z, y] of [
      [0, 0],
      [run, -dy],
    ]) {
      k.box(mid, y + 0.009, z, 0.87, 0.031, 0.133, warm, 3)
      k.box(mid, y + 0.009, z + (z ? 0.47 : -0.47), 0.873, 0.019, 0.634, iron)
      k.box(
        mid,
        y + 0.02,
        z + (z ? 0.52 : -0.52),
        0.414,
        0.012,
        0.232,
        up === (z !== 0) ? 0x4ce8ac : 0xd67862,
        3,
      )
    }
    // Each tread advances by one pitch and wraps. The comb plates cover the join.
    k.near = true
    for (let j = 0; j < n; j++) {
      const t = (j + 0.5) / n
      const fx = [22, ((up ? -1 : 1) * beltSpeed * n) / length, -dy / n, run / n]
      k.box(mid, -t * dy - 0.065, t * run, 0.918, 0.129, run / n + 0.011, 0x546473, fx)
      k.box(mid, -t * dy + 0.002, t * run + (run / n) * 0.424, 0.883, 0.013, 0.036, 0xefbc69, fx)
    }
    k.near = false
  }
  k.at()
}
// Open-frame lift with a separate car, suspension ropes, guides, threshold
// and headboard. There is no solid wall across the path at either landing.
function tower(k: Kit, l: Shaft, station: string, upper = false, yaw = 0) {
  const h = l.top - l.base + 1.89
  k.at(l.x, l.base, l.z, yaw)
  for (const x of [-0.841, 0.841])
    for (const z of [-0.838, 0.838]) {
      k.box(x, h / 2, z, 0.107, h, 0.107, cream)
      k.box(x * 1.069, h / 2, z, 0.026, h, 0.051, jade)
      k.box(x*.931,h/2,z*.951,.036,h,.034,0x9ab0b4,49)
    }
  for (const z of [-0.81, 0.81]) {
    if (z > 0 && (upper || l.x !== riverbank.x)) k.box(0, h / 2, z, 0.217, h, 0.063, ink)
    for (const x of [-0.68, 0.68]) k.box(x, h / 2, z, 0.238, h, 0.049, panel)
  }
  for(const side of [-1,1]){
    k.add('c',side*.33,h-.059,0,.153,.069,.153,ink,49,0,0,pi/2)
    k.box(side*.332,h-.042,0,.123,.082,.176,iron,49)
  }
  for(const y of [0,l.top-l.base]){
    const cross=upper || (y>0 && l.x===riverbank.x)
    const dir=y>0&&!upper?1:-1
    const angle=cross?(dir>0?0:pi):dir*pi/2
    k.at(l.x,l.base+y,l.z,yaw+angle)
    k.box(0,1.268,.834,1.534,.11,.098,black,49)
    k.box(0,1.266,.887,.871,.033,.017,warm,9)
    for(const j of [-1,1]){
      k.box(.652*j,.617,.838,.06,1.224,.073,trim,49)
      k.box(.65*j,.519,.881,.069,.172,.033,black,49)
      k.box(.65*j,.534,.899,.038,.036,.011,0xffe0a5,9)
    }
  }
  k.at(l.x,l.base,l.z,yaw)
  for (let i = 0.025; i < h; i += 1.747) {
    for (const j of [-1, 1]) {
      k.box(0.834 * j, i, 0, 0.079, 0.064, 1.751, iron)
      k.box(0, i, 0.832 * j, 1.74, 0.064, 0.079, iron)
    }
  }
  k.add('round', 0, h + 0.064, 0, 2.043, 0.194, 2.046, jade)
  k.box(0, h - 0.104, 0, 1.823, 0.09, 1.835, cream, 9)
  if (!upper) {
    plaque(k, -0.977, 1.815, 0, 2.713, 0.612, station, -pi / 2)
    plaque(k, -0.953, 1.28, 0, 1.504, 0.356, '直梯 ↑', -pi / 2, black)
    plaque(k, 0, l.top - l.base + 1.417, 0.936, 1.87, 0.392, '↓ 地面', 0, black)
    k.box(0, -0.167, 0, 1.944, 0.32, 1.949, iron)
  } else {
    for (const y of [1.48, h - 0.352])
      plaque(k, 0, y, -0.96, 1.936, 0.461, y > 2 ? '↓ 站厅' : '↑ 站台', pi, black)
  }
  k.at()
}
function promenade(k: Kit) {
  const b = riverbank
  k.at()
  deck(k, 11.52, pavement, -10.06, 3.67, 22.084)
  // Walkway on the west side stays open below both the aerial bridge and lift.
  k.box(9.543, 0.215, -10.312, 1.197, 0.041, 20.32, 0xe3e2d9)
  k.box(9.674, 0.248, -10.332, 0.139, 0.018, 19.497, warm)
  k.box(10.74, 0.249, -0.048, 2.204, 0.021, 0.144, warm)
  for (let i = 0; i < 5; i++) {
    k.cyl(12.915, -0.641, -20 + i * 4.84, 0.54, 1.814, iron)
    k.box(13.005, 0.301, -19.748 + i * 4.843, 0.62, 0.165, 1.342, jade)
  }
  rail(k, 13.274, pavement, -10.112, 0, 21.667)
  rail(k, 11.525, pavement, 0.854, 3.52, 0)
  for (const z of [-13.76, -9.12, -4.621]) {
    const h = b.high - pavement - ((z - b.z) * (b.high - b.low)) / b.run - 0.473
    k.add('round', b.x, pavement + h / 2, z, 0.854, h, 0.844, trim)
    k.box(b.x, pavement + h - 0.066, z, 1.722, 0.227, 0.914, jade)
  }
  for (const j of [-1, 1]) {
    k.cyl(b.x + j * 1.065, 1.131, 0.484, 0.069, 1.812, ink)
    k.cyl(b.x + j * 1.092, 8.214, -15.49, 0.081, 1.654, ink)
  }
  plaque(k, b.x, 2.081, 0.484, 2.613, 0.583, '中环站')
  plaque(k, b.x, 1.62, 0.484, 2.473, 0.302, '↑ 进站   出站 ↓', 0, black)
  sign(k, b.x, 2.081, 0.433, 2.592, 0.552, jade, labels.indexOf('滨河步道 →'), pi)
  sign(k, b.x, 1.62, 0.433, 2.443, 0.289, black, labels.indexOf('中环商务区 →'), pi)
  sign(k, b.x, 9.138, -15.438, 2.318, 0.512, black, labels.indexOf('↑ 站台'))
  plaque(k, b.x, 9.138, -15.49, 2.318, 0.513, '↓ 地面', pi, black)
}
export function stationModels(k: Kit) {
  for (const s of stops) {
    const i = s.index,
      w = widthAt(i)
    k.at(s.x, 0, s.z)
    deck(k, 0, C, 0, (w + 4.41) * 2, 3.354)
    rail(k, 0, C, -1.62, 2 * w + 2.29, 0)
    rail(k, 0, C, 1.62, 2 * w + 2.27, 0)
    k.box(0, C + 0.011, 0, 2 * w + 7.473, 0.014, 0.135, warm)
    for (const side of [-1, 1]) {
      const x = side * (w + 2.265)
      k.at(s.x, 0, s.z)
      deck(k, x, P, -9.587, 2.38, 1.953)
      deck(k, x, P, 1.26, 2.381, 1.637)
      deck(k, x, C, 2.756, 2.367, 2.172)
      for (const j of [-1, 1])
        k.rod(x + j * 0.801, C - 0.254, 3.319, x + j * 0.409, C - 1.07, 0.307, 0.189, iron, 0, 'b')
      for (const z of [-10.49, 0.495]) rail(k, x, P, z, 2.233, 0)
      rail(k, x + side * 1.121, P, -9.582, 0, 1.869)
      rail(k, x + side * 1.121, P, 1.28, 0, 1.581)
      rail(k, x + side * 1.112, C, 1.04, 0, 1.215)
      rail(k, x + side * 1.112, C, -1.315, 0, 0.499)
      for (const j of [-1, 1]) {
        k.box(x + j * 1.071, P + 1.025, -10.423, 0.067, 2.074, 0.073, iron)
        k.rod(x + j * 0.927, C - 0.256, -0.98, x + j * 0.927, C + 2.416, -5.81, 0.125, iron)
      }
      plaque(k, x, P + 2, -10.423, 2.338, 0.457, '↓ 出站', pi, black)

      // Seen from the end of the descending flight. Right is west when facing south.
      const west = i === 4 || side < 0
      plaque(k, x, C + 2.065, 1.886, 2.536, 0.524, west ? '地面出口 →' : '← 地面出口', pi, jade)
      const dir = west ? -1 : 1
      const arrowX = x + dir * 0.424
      k.box(arrowX, C + 0.024, 0, 0.789, 0.011, 0.073, black)
      for (const t of [-1, 1])
        k.box(arrowX + dir * 0.234, C + 0.023, t * 0.109, 0.333, 0.017, 0.091, black, 0, dir * t * 0.78)
      tower(k, liftAt(i, side), s.name, true)
    }
  }
  for (const gate of gates) {
    const { s, lift, central, a, end, start, entryYaw } = gateLayout(gate)
    tower(k, lift, s.name, false, entryYaw)
    if (!central) {
      k.at(lift.x, 0, lift.z, entryYaw)
      deck(k, 1.49, C, 0, 1.493, 2.247)
    }
    const n = dist(end, start)
    k.at(start.x, 0, start.z, a)
    const extra = central ? 0 : 0.29
    deck(k, (n - extra) / 2, C, 0, n + extra + 0.096, 2.33)
    for (const side of [-1, 1]) if (!central) rail(k, (n - extra) / 2, C, side * 1.09, n + extra, 0)
    if (central) {
      deck(k, 0, C, -1.879, 2.64, 2.978)
      rail(k, -1.269, C, -1.085, 0, 4.46)
      rail(k, 1.244, C, -2.315, 0, 2.013)
    }
  }
  for (const b of links) escalator(k, b)
  promenade(k)
  k.at()
}
