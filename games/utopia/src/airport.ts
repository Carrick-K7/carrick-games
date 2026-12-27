import { airportShift, runways } from './places.ts'
import { Kit, cream, ink, iron, paper, land, sign, labels } from './kit.ts'
import { airIsland } from './map.ts'
import { pi, sin, cos, rand } from './math.ts'
import { aircraft, parked } from './aircraft.ts'
import { flightAt, gates, scheduled } from './flights.ts'
import { tree, shrub, grass, palm } from './botany.ts'

const asphalt = 0x586573,
  concrete = 0xb5bcb8,
  navy = 0x183e5b,
  line = 0xf9c149,
  steel = 0x89a5ac
const island = land(airIsland)
const paint = 0.093

function apron(k: Kit) {
  k.box(232, 0.017, -16, 48, 0.103, 188, concrete, 7)
  for (let i = -104; i <= 77; i += 6) k.box(232, 0.073, i, 47.94, 0.009, 0.047, 0x9ba4a6)
  for (let x = 212; x < 255; x += 6) k.box(x, 0.073, -16, 0.047, 0.009, 188, 0x9ba4a6)
  k.box(219, 0.086, -16, 0.16, 0.014, 181, paper)
  for (let i = 0; i < gates.length; i++) {
    const z = gates[i],
      moving = scheduled.includes(i)
    if (!moving) parked(k, i, z)
    k.at(0, 0, z)
    k.box(212.58, 3.532, 2.86, 0.144, 0.93, 2.14, navy)
    sign(k, 212.669, 3.532, 2.86, 1.86, 0.85, navy, labels.indexOf('A' + (i + 1)), pi / 2)
    k.box(231, paint, 0, 38, 0.01, 0.123, line)
    for (const X of [214, 216, 218]) k.box(X, paint, 0, 0.125, 0.01, 1.81, line)
    for (const s of [-1, 1]) {
      k.box(224, paint, s * 10.4, 23, 0.01, 0.106, 0xbd6951)
      k.box(235.5, paint, s * 8.4, 0.11, 0.01, 4.12, 0xbd6951)
      k.box(223, paint, s * 9.74, 19, 0.01, 0.082, paper)
    }
    // An enclosed boarding bridge with glazed sides, retracting for live gates.
    k.box(211.1, 2.14, 2.86, 4.13, 1.53, 1.72, steel, [1, 4, 1, i])
    k.box(211.1, 2.94, 2.86, 4.3, 0.151, 1.84, paper)
    k.box(211.1, 1.378, 2.86, 4.3, 0.18, 1.83, navy)
    k.cyl(213.1, 1.296, 2.86, 0.542, 2.592, iron)
    k.cyl(213.1, 2.23, 2.86, 2.12, 1.84, cream)
    k.cyl(213.1, 3.19, 2.86, 2.28, 0.143, navy)
    if (!moving) jetway(k, 1)
    k.at()
    // Luggage trains and ground tractors on the service lane.
    for (let j = 0; j < 4; j++) {
      const X = 215.66 + j * 1.25,
        Z = z - 6.83
      k.box(X, 0.331, Z, 1.15, 0.211, 0.75, ink)
      k.box(X, 0.613, Z, 0.96, 0.49, 0.67, j === 0 ? 0xf0a44b : paper)
      if (!j) k.box(X - 0.21, 1.024, Z, 0.608, 0.395, 0.65, navy)
      else k.box(X, 0.701, Z, 0.441, 0.357, 0.681, i % 2 ? 0x2d7882 : 0xe2a94c)
      for (let s of [-1, 1])
        for (let u of [-1, 1])
          k.add('c', X + 0.329 * s, 0.245, Z + u * 0.354, 0.345, 0.123, 0.345, ink, 0, 0, pi / 2)
    }
    k.cyl(212.5, 4.31, z + 9.37, 0.15, 8.62, iron)
    k.box(212.5, 8.67, z + 9.37, 0.369, 0.51, 2.29, ink)
    for (let j = -2; j <= 2; j++) k.box(212.74, 8.67, z + 9.37 + j * 0.453, 0.178, 0.359, 0.345, cream, 9)
  }
}
function jetway(k: Kit, extend: number) {
  const l = 1.65 + 2.59 * extend
  k.at(213.11, 0, k.base.elements[14] + 2.86, 0.348)
  k.box(l * 0.5, 2.172, 0, l, 1.227, 1.352, steel, [1, 5, 1, 4])
  k.box(l * 0.5, 2.82, 0, l + 0.05, 0.151, 1.379, paper)
  k.box(l * 0.5, 1.512, 0, l + 0.06, 0.174, 1.392, navy)
  k.box(l, 2.16, 0, 0.706, 1.414, 1.301, ink)
  k.rod(l - 0.31, 0.15, 0, l - 0.31, 1.66, 0, 0.24, iron)
  k.box(l - 0.31, 0.269, 0, 0.605, 0.34, 0.773, ink)
}
export function traffic(k: Kit, t: number) {
  for (let id = 0; id < 2; id++) {
    const f = flightAt(t, id)
    if (f.visible) aircraft(k, f, scheduled[id])
    const e = Math.max(0, Math.min(1, Math.max(12 - f.phase, f.phase - 187) / 4))
    k.originX = airportShift
    k.at(0, 0, gates[scheduled[id]])
    jetway(k, e)
    k.originX = 0
  }
  k.at()
}
function terminal(k: Kit) {
  for (const z of [-73.7, 41.7]) {
    k.box(206.78, 1.918, z, 4.87, 3.8, 14.38, steel, [1, 7, 2, 321])
    k.box(206.78, 3.99, z, 5.392, 0.422, 14.818, paper)
  }
  const X = 200.7
  k.at(X, 0, -16)
  for (const s of [-1, 1]) {
    k.add('round', 0, 2.864, s * 31.4, 16.84, 5.58, 38.8, 0x46798c, [1, 15, 3, 73])
    k.box(0, 5.483, s * 31.4, 17.18, 0.273, 38.8, cream)
  }
  for (const y of [0.42, 2.91]) k.box(0, y, 0, 17.18, 0.273, 101.6, cream)
  k.box(0, 2.36, 0, 16.85, 4.34, 24, 0x46798c, [1, 11, 2, 27])
  k.box(0, 4.553, 0, 17.8, 0.223, 24, 0xf5e1c3)
  k.box(0, 4.672, 0, 17.42, 0.012, 2.31, 0x68a2a0)
  for (const s of [-1, 1]) {
    k.box(0, 5.93, s * 11.852, 16.9, 3.62, 0.152, 0x366274)
    for (const x of [-8.44, 8.44]) {
      k.box(x, 4.913, s * 6.83, 0.128, 0.517, 10.23, navy)
      k.box(x, 5.211, s * 6.83, 0.163, 0.087, 10.23, cream)
    }
    for (let z = 3; z < 11; z += 2.5) {
      k.box(-2.49, 5.037, s * z, 1.07, 0.755, 1.993, navy)
      k.box(-2.49, 5.425, s * z, 1.195, 0.099, 2.04, cream)
      k.box(-2.897, 5.66, s * z, 0.089, 0.422, 0.724, ink)
      k.box(-2.954, 5.667, s * z, 0.025, 0.339, 0.62, 0x65bdd0, 3)
    }
    for (const x of [1.92, 4.975]) {
      k.box(x, 4.837, s * 6.83, 0.088, 0.087, 7.61, iron)
      for (let i = 0; i < 10; i++) {
        const z = s * (3.56 + i * 0.726)
        k.add('round', x, 4.975, z, 0.507, 0.106, 0.65, i % 4 ? 0x386073 : 0xd58c4e)
        k.add('round', x - 0.233, 5.214, z, 0.078, 0.465, 0.629, i % 4 ? 0x386073 : 0xd58c4e)
        k.cyl(x, 4.812, z, 0.077, 0.298, steel)
      }
    }
    for (let i = 0; i < 4; i++) {
      k.box(-7.46 + i * 3.59, 7.27, s * 3, 3.13, 0.11, 0.127, 0xffe2b3, 10)
      k.box(-7.46 + i * 3.59, 7.45, s * 8, 3.13, 0.11, 0.127, 0xffe2b3, 10)
    }
    for (const x of [-5.74, 6.78]) {
      k.cyl(x, 4.975, s * 4.02, 0.847, 0.641, cream)
      for (let j = 0; j < 9; j++)
        k.add(
          'orb',
          x + 0.277 * sin(j * 2),
          5.747,
          s * 4.02 + 0.277 * cos(j * 2),
          0.278,
          1.185,
          0.225,
          j % 2 ? 0x537654 : 0x78994e,
          4,
          j * 2,
          0,
          0.416,
        )
    }
    k.box(6.35, 5.119, s * 0.951, 0.832, 0.918, 0.354, navy)
    k.box(6.35, 5.599, s * 0.951, 0.874, 0.084, 0.38, 0xb0ddd5, 3)
  }
  for (const x of [-2.5, 6.165]) {
    k.box(x, 6.553, 0, 0.189, 0.758, 2.817, navy)
    sign(k, x - 0.11, 6.56, 0, 2.665, 0.681, navy, labels.indexOf(x > 0 ? 'A3' : '出发大厅'), -pi / 2)
    for (const z of [-1.235, 1.235]) k.cyl(x, 7.41, z, 0.055, 1.39, iron)
  }
  for (let z = -50; z <= 50; z += 2.5) {
    for (const side of [-1, 1]) {
      if (z !== 0) k.box(side * 8.487, 3, z, 0.175, 5.42, 0.153, 0xb3c9c8)
      if (z % 5 === 0 && Math.abs(z) > 5) k.rod(side * 8.511, 0.46, z, side * 9.61, 5.82, z, 0.185, paper)
    }
  }
  // Shallow barrel vault, long roof lights and white ribs.
  const arch = (x: number) => 6.05 + 2.59 * cos((x * pi) / 21)
  for (let j = 0; j < 18; j++) {
    const a = (j - 9) * 1.18,
      b = a + 1.18,
      h = arch(a),
      H = arch(b),
      theta = Math.atan2(H - h, 1.18)
    k.add(
      'b',
      (a + b) / 2,
      (h + H) * 0.5,
      0,
      Math.hypot(1.18, H - h) + 0.055,
      0.298,
      103.01,
      [5, 6, 11, 12].includes(j) ? 0x68a1b0 : 0xecece3,
      0,
      0,
      0,
      theta,
    )
    for (const z of [-51.61, 51.61]) {
      k.box((a + b) / 2, (h + H) * 0.25 + 0.239, z, 1.18, (h + H) * 0.5 - 0.54, 0.243, steel, [1, 1, 3, 31])
      k.add('b', (a + b) / 2, (h + H) * 0.5, z, 1.35, 0.362, 0.425, paper, 0, 0, 0, theta)
    }
  }
  for (let j = -51; j <= 51; j += 3) {
    for (let i = -4; i < 4; i++) {
      const a = i * 2.65,
        b = a + 2.65
      k.rod(a, arch(a) + 0.29, j, b, arch(b) + 0.29, j, j % 9 === 0 ? 0.27 : 0.107, paper)
    }
  }
  for (const side of [-1, 1]) {
    k.box(side * 10.59, 6.018, 0, 0.248, 0.245, 103.49, 0xffda98, 3)
    k.box(side * 8.819, 3.084, 0, 0.426, 1.954, 10.462, navy)
    sign(k, side * 9.049, 3.084, 0, 9.71, 1.88, navy, 14, (side * pi) / 2)
  }
  k.box(-10.427, 2.86, 0, 4.829, 0.232, 56.8, cream)
  k.box(-12.883, 2.752, 0, 0.137, 0.223, 56.8, navy)
  for (let z = -27; z <= 27; z += 6) {
    k.cyl(-12.379, 1.519, z, 0.19, 2.781, iron)
    k.box(-12.59, 2.557, z, 0.162, 0.114, 4.211, cream, 3)
    k.box(-8.658, 1.424, z, 0.187, 2.253, 3.197, navy)
    k.box(-8.847, 2.49, z, 0.23, 0.193, 3.23, 0xf3cf83, 3)
  }
  k.at()
  const x = 191,
    z = 54
  k.cyl(x, 1.1, z, 6.27, 2.14, ink)
  k.cyl(x, 8.94, z, 2.712, 16.79, cream)
  for (let j = 0; j < 12; j++) {
    const a = (j * pi) / 6
    k.box(x + 1.32 * cos(a), 8.74, z + 1.32 * sin(a), 0.18, 15, 0.18, steel)
  }
  for (const [H, D, h, tint] of [
    [15.5, 3.1, 0.485, navy],
    [16.14, 3.87, 0.788, paper],
    [16.96, 4.93, 0.91, paper],
    [17.491, 6.43, 0.371, ink],
    [17.842, 5.91, 0.293, cream],
    [19.879, 6.27, 0.39, paper],
    [20.18, 4.462, 0.226, navy],
    [20.63, 3.18, 0.72, paper],
    [22.56, 0.168, 4.66, iron],
    [24.96, 0.216, 0.223, 0xff6555],
  ])
    k.cyl(x, H, z, D, h, tint, H === 24.96 ? 10 : 0)
  k.cyl(x, 18.87, z, 5.923, 1.708, 0x35607a, [13, 18, 1, 19])
  for (let j = 0; j < 12; j++) {
    const a = (j * pi) / 6
    k.rod(x + 2.8 * cos(a), 17.99, z + 2.8 * sin(a), x + 3.01 * cos(a), 19.83, z + 3.01 * sin(a), 0.113, navy)
  }
}
function runway(k: Kit) {
  k.at()

  k.box(250, 0.033, -6, 11, 0.09, 182, 0x818783, 7)
  for (const z of [-91, 79]) {
    k.box(326.5, 0.032, z, 164, 0.083, 10.92, 0x818783, 7)
    k.box(326.5, paint - 0.005, z, 129.23, 0.016, 0.149, line)
    const side = z < 0 ? -1 : 1
    for (let j = 0; j <= runways.length; j++)
      for (let i = 0; i < 14; i++) {
        const t = ((i + 0.5) * pi) / 28,
          a = j === 0 ? -1 : 1,
          x = (j === 0 ? 262 : runways[j - 1] - 12) + 12 * a * cos(t),
          Z = z + side * (sin(t) - 1) * 12
        k.add('b', x, paint, Z, 1.392, 0.013, 0.124, line, 0, Math.atan2(-side * cos(t), -a * sin(t)))
        if (i % 3 === 0)
          k.box(x + 4.38 * a * cos(t), 0.151, Z + 4.38 * side * sin(t), 0.162, 0.15, 0.162, 0x8abaff, 9)
      }
  }
  for (let i = -79; i < 66; i += 4) k.box(250, paint, i, 0.143, 0.011, 4, line)
  for (const [idx, strip] of runways.entries()) {
    k.at()
    k.box(strip, 0.024, -6, 18, 0.105, 228, asphalt, 7)
    for (let j = -99; j <= 86; j += 6.5) k.box(strip, paint, j, 0.327, 0.013, 3.75, paper)
    for (const s of [-1, 1]) {
      k.box(strip + s * 8.31, paint, -6, 0.144, 0.015, 227, paper)
      for (let j = -118; j < 108; j += 3.2) {
        if (Math.min(Math.abs(j - 79), Math.abs(j + 91)) > 5.5)
          k.box(strip + s * 8.916, 0.153, j, 0.242, 0.133, 0.332, cream, 9)
        if (idx === 0 && j > -78 && j < 65 && s === 1)
          k.box(255.369, 0.136, j, 0.173, 0.173, 0.173, 0x93b4fb, 9)
      }
      for (const j of [-1, 1]) {
        for (let i = 0; i < 6; i++)
          k.box(strip + s * (1.12 + i * 1.18), paint, -6 + 105.9 * j, 0.719, 0.02, 8.21, paper)
        for (let i = 0; i < 3; i++)
          k.box(
            strip + s * 4.28,
            paint,
            -6 + j * (71 - i * 15),
            i === 0 ? 1.94 : 0.76,
            0.021,
            i === 0 ? 8.13 : 4.94,
            cream,
          )
        for (let i = 0; i < 9; i++)
          k.box(
            strip + s * (i + 0.5) * 0.936,
            0.181,
            -6 + j * 112.819,
            0.562,
            0.158,
            0.181,
            j === 1 ? 0x54efa5 : 0xff6338,
            9,
          )
        for (let i = 1; i <= 4; i++)
          k.box(strip + s * 0.93, 0.487, -6 + j * (114 + i * 2), 0.731, 0.158, 0.181, cream, 9)
      }
    }
    // Painted runway designators, 36 and 18, readable in the approach direction.
    for (const s of [-1, 1]) {
      k.at(strip, paint, -6 + s * 95, s === 1 ? 0 : pi)
      const digits =
        s === 1
          ? idx < 2
            ? ['1111001', '1011011']
            : ['1111001', '1011111']
          : idx < 2
            ? ['0110000', '1110000']
            : ['0110000', '1111111']
      const right = idx % 2 === Number(s > 0)
      k.box(-0.76, 0, 5.04, 0.36, 0.021, 2.42, paper)
      k.box(-0.03, 0, 6.11, 1.69, 0.021, 0.35, paper)
      if (right) {
        k.box(0.02, 0, 3.98, 1.55, 0.021, 0.36, paper)
        k.box(0.74, 0, 4.54, 0.36, 0.021, 1.4, paper)
        k.box(0, 0, 5.1, 1.5, 0.021, 0.32, paper)
        k.box(0.43, 0, 5.6, 0.38, 0.021, 1.42, paper, 0, -0.57)
      }
      for (let i = 0; i < 2; i++) {
        const X = (i - 0.5) * 3.43
        for (const [idx, seg] of Array.from(digits[i]).entries()) {
          if (seg === '0') continue
          if ([0, 3, 6].includes(idx)) k.box(X, 0, (idx / 3 - 1) * 2.617, 2.49, 0.016, 0.53, paper)
          else
            k.box(
              X + ([1, 2].includes(idx) ? 1 : -1),
              0,
              ([1, 5].includes(idx) ? -1 : 1) * 1.29,
              0.529,
              0.016,
              2.57,
              paper,
            )
        }
      }
    }
  }
  k.at()
}
function stop(k: Kit, x: number, z: number, yaw: number) {
  k.at(x, 0, z, yaw)
  k.box(0, 0.221, 0, 5.456, 0.133, 1.593, concrete)
  k.box(0, 1.079, 0.624, 5.091, 1.736, 0.132, steel, [1, 4, 1, 9])
  k.box(0, 2.11, 0, 5.429, 0.203, 1.653, navy)
  k.box(0, 1.945, -0.72, 5.36, 0.419, 0.145, navy)
  sign(k, 0, 1.943, -0.801, 3.163, 0.377, navy, labels.indexOf('A1 空港快线'), pi)
  for (const s of [-1, 1]) {
    k.box(s * 2.511, 1.084, 0, 0.119, 1.964, 1.362, navy)
    k.box(s * 1.272, 0.53, 0.172, 1.954, 0.11, 0.571, cream)
  }
  k.at()
}
export function airport(k: Kit) {
  k.at()
  k.add(island, 0, -0.709, 0, 1, 1.418, 1, 0x99aa71, 8)
  const r = rand(932)
  for (let i = 0; i < airIsland.length; i++) {
    const [x, z] = airIsland[i],
      [X, Z] = airIsland[(i + 1) % airIsland.length]
    const angle = Math.atan2(z - Z, X - x),
      d = Math.hypot(X - x, Z - z)
    k.at((X + x) / 2, 0, (Z + z) / 2, angle)
    k.box(0, -0.466, 0, d + 0.12, 1.011, 0.864, iron)
    for (let j = -d / 2; j < d / 2; j += 2.25) {
      if (
        x === 170 + airportShift &&
        Math.min(Math.abs((Z + z) / 2 - j * sin(angle) + 46), Math.abs((Z + z) / 2 - j * sin(angle) - 14)) < 6
      )
        continue
      for (let m = 0; m < 3; m++) {
        const u = 0.7 + r() * 1.23
        k.add(
          'boulder',
          j + r() * 1.4,
          -0.59 - r() * 0.32,
          -0.36 - r() * 1.38,
          u * 1.47,
          u * 1.05,
          u,
          r() < 0.5 ? 0x7a8077 : 0x939086,
          60,
          r() * pi,
          0.3 * r(),
          0.4 * r(),
        )
      }
    }
  }
  k.originX = airportShift
  k.at()
  k.box(190, 0.086, -16, 3.539, 0.162, 101.92, 0xd6d1c0)
  k.box(187.969, 0.096, -16, 1.833, 0.19, 7.137, 0xd6d1c0)
  for (let i = -60; i <= 30; i += 5) {
    if (i >= -49 && i <= 16) continue
    k.add('round', 186.15, 0.21, i, 2.437, 0.389, 4.69, concrete)
    for (let j = 0; j < 4; j++) shrub(k, 186.15, i - 1.5 + j, 1.454, r, 0.363)
  }
  for (let j = -92; j < 87; j += 3.97) {
    if (Math.min(Math.abs(j + 46), Math.abs(j - 14)) > 6.9) {
      if (Math.abs(j + 16) > 18 && Math.abs(j + 87) > 5 && Math.abs(j - 60) > 6 && r() < 0.65)
        tree(k, 175.4 + r() * 1.2, j, 2.6 + r() * 1.27, r)
      if (Math.abs(j + 16) > 14) shrub(k, 175 + r() * 2, j, 1.7 + r(), r)
    }
    if (Math.abs(j + 16) > 34 && Math.abs(j - 54) > 7) palm(k, 188.8, j, 3.42 + r(), r)
  }
  for (let j = 0; j < 228; j++) {
    const z = -112 + r() * 211
    grass(k, 294 + r() * 7, 0.01, z, 1.35 + r() * 2, 0.21 + r() * 0.23, r() * 6, 0x819450)
  }
  for (const j of [-1, 1]) {
    const Z = -16 + j * 76.13
    k.box(211, 1.637, Z, 20.13, 3.15, 11.65, steel)
    k.box(211, 3.35, Z, 20.64, 0.323, 12.174, paper)
    for (let i = -2; i <= 2; i++) {
      k.box(211 + 3.754 * i, 1.568, Z + 5.885, 3.513, 2.743, 0.222, navy)
      k.box(211 + 3.754 * i, 2.95, Z + 5.961, 3.585, 0.144, 0.166, cream, 3)
      k.box(211 + 3.754 * i, 3.773, Z, 1.71, 0.524, 7.41, concrete)
    }
  }
  terminal(k)
  apron(k)
  runway(k)
  stop(k, 187.42, -10.14, pi / 2)
  k.originX = 0
  stop(k, 92.863, 48.58, 0)
  k.at()
}
