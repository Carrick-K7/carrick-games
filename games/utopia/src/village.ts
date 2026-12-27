import { Kit, cream, iron, ink, gold, glass, land, paper } from './kit.ts'
import { tree, grass, shrub } from './botany.ts'
import { rand, cos, sin, pi, TAU } from './math.ts'
import { inside } from './map.ts'
import { farmOutline } from './places.ts'
import { homesteads, cropPhase } from './islanders.ts'
const earth = 0xad7350,
  cedar = 0x896245,
  plaster = 0xf9dfa7
export function village(k: Kit) {
  const r = rand(3681)
  k.at().add(land(farmOutline), 0, -0.7, 0, 1, 1.4, 1, 0x99b765, 8)
  for (let i = 0; i < 1240; i++) {
    const x = -363 + r() * 111,
      z = -44 + 99 * r()
    if (!inside({ x, z }, farmOutline) || Math.abs(z) < 2.6 || (Math.abs(x + 270) < 2.46 && z > 0)) continue
    if ((x > -342 && x < -278 && Math.abs(z) < 35) || Math.hypot(x + 268, z + 9) < 7.3) continue
    const m = sin(x * 0.37) + cos(z * 0.43) + sin((x + z) * 0.27)
    if (m > 0.06 && r() < 0.56) tree(k, x, z, 2.8 + 3.84 * r(), r, 0.01, r() < 0.1)
    else if (r() < 0.23) shrub(k, x, z, 1.47 + r(), r)
    else grass(k, x, 0.004, z, 1 + r(), 0.32 + r() * 0.55, r() * 6)
  }
  for (let i = 0; i < farmOutline.length; i++) {
    const [x, z] = farmOutline[i],
      [X, Z] = farmOutline[(i + 1) % farmOutline.length]
    for (let j = 0; j < 6; j++) {
      const u = j / 6,
        s = 0.89 + 1.85 * r()
      k.add(
        'boulder',
        x + (X - x) * u,
        -0.59 + r() * 0.31,
        z + (Z - z) * u,
        s,
        s * (0.54 + r() * 0.4),
        s * 0.86,
        r() < 0.58 ? 0x9a947e : 0xb3aa8a,
        60,
        r() * pi,
        r(),
        0.1,
      )
    }
  }
  k.add('round', -305, 0.018, 0, 88, 0.05, 3.4, 0xe2c691)
  k.add('round', -270, 0.027, 22, 2.83, 0.068, 45, 0xe5c796)
  for (const [i, { x, s, roof }] of homesteads.entries()) {
    k.at(x, 0, 0)
    k.box(0, 0.026, s * 9, 1.31, 0.05, 18, 0xdfc18d)
    k.box(0, 0.036, s * 17.33, 15.9, 0.062, 1.49, 0xe4cf9a)
    k.box(0, 0.038, s * 26.5, 14, 0.068, 14, earth)
    for (let j = -6; j <= 6; j++) {
      if (j !== 0) k.add('round', j, 0.108, s * 26.5, 0.68, 0.19, 13.13, 0x85543a)
      if (j % 2 === 0 && j) k.cyl(j, 0.42, s * 33.54, 0.16, 0.84, cedar)
    }
    for (const side of [-1, 1]) {
      k.box(3.58 * side, 0.58, s * 33.54, 5.43, 0.11, 0.09, cream)
      k.box(3.58 * side, 0.29, s * 33.54, 5.43, 0.11, 0.09, cream)
      for (const z of [4, 9, 14]) {
        tree(k, side * 5.57, s * z, 3.7 + r() * 1.77, r, 0, r() < 0.28)
        shrub(k, side * 5.1, s * z + 0.93, 1.67, r)
      }
    }
    // A pond-side wash stand, hay stacks and a small lean-to break up
    // the roofline while retaining a clear route between every door and crop.
    if (i % 3 === 1) {
      for (let j = 0; j < 4; j++) {
        k.add(
          'c',
          2.9 + 1.04 * (j % 2),
          0.48 + 0.85 * Math.floor(j / 2),
          4.22 * s,
          0.96,
          1.48,
          0.96,
          0xd6a856,
          0,
          0,
          pi / 2,
        )
        for (const dz of [-0.42, 0.42])
          k.add(
            'c',
            2.9 + 1.04 * (j % 2),
            0.48 + 0.85 * Math.floor(j / 2),
            4.22 * s + dz,
            0.966,
            0.075,
            0.966,
            cedar,
            0,
            0,
            pi / 2,
          )
      }
    } else if (i % 3 === 2) {
      k.cyl(-2.73, 0.34, s * 4.38, 1.82, 0.74, 0xb3aa94)
      k.cyl(-2.73, 0.72, s * 4.38, 1.48, 0.062, 0x3e879c)
      for (const dx of [-0.8, 0.8]) k.cyl(-2.73 + dx, 1.4, s * 4.38, 0.11, 2.27, cedar)
      k.add('wedge', -2.73, 2.75, s * 4.38, 2.32, 0.89, 2.24, roof)
    }
    k.at(x, 0, s * 9.84, s === 1 ? 0 : pi)
    if (i % 2) {
      k.add('b', -4.76, 2.16, 0, 2.8, 0.2, 4.23, roof, 0, 0, 0, 0.31)
      for (let j of [-1, 1]) k.cyl(-5.92, 0.89, j * 1.87, 0.17, 1.79, cedar)
    } else {
      k.box(-1.29, 4.15, 1.63, 1.73, 1.32, 1.54, cream)
      k.box(-1.29, 4.22, 2.43, 1.11, 0.88, 0.13, glass, [1, 2, 1, i])
      k.add('wedge', -1.29, 5.16, 1.6, 2.11, 0.77, 2.06, roof)
    }
    k.box(0, 0.26, 0, 7.59, 0.49, 5.64, 0x8f8576)
    k.box(0, 1.87, 0, 7.21, 3.03, 5.18, i % 3 ? cream : plaster)
    k.box(0, 3.34, 0, 7.4, 0.23, 5.61, cedar)
    for (const a of [-1, 1]) {
      k.add('b', 0, 4.06, 1.58 * a, 8.26, 0.33, 3.68, roof, 0, 0.0, 0.51 * a)
      for (let j = -4; j <= 4; j++)
        k.add('b', j * 0.98, 4.21, 1.58 * a, 0.069, 0.085, 3.66, roof, 0, 0, 0.51 * a)
      for (const b of [-1, 1]) {
        k.box(2.22 * a, 1.94, b * 2.606, 1.69, 1.68, 0.14, glass, [1, 2, 1, i + 1])
        k.box(2.22 * a, 1.94, b * 2.71, 0.086, 1.64, 0.096, paper)
        k.box(2.22 * a, 1.17, b * 2.83, 1.89, 0.32, 0.48, cedar)
        for (let j = -2; j <= 2; j++)
          k.ball(2.22 * a + j * 0.33, 1.39, b * 2.87, 0.39, 0.38, 0.4, j % 2 ? 0xe2664b : 0x78994a)
      }
      k.box(3.62 * a, 1.94, 0, 0.17, 1.57, 2.5, glass, [1, 3, 1, i])
      for (let j = 0; j < 8; j++) k.box(3.62 * a, 3.38 + j * 0.19, 0, 0.15, 0.21, 5.5 - j * 0.68, cream)
      k.box(0, 1.43, a * 2.67, 1.26, 2.34, 0.17, cedar)
      k.box(0, 0.21, a * 2.94, 1.48, 0.35, 0.69, 0xb6a78f)
      k.box(0, 2.76, a * 2.76, 0.34, 0.16, 0.22, gold, 9)
    }
    k.box(0, 4.98, 0, 8.23, 0.18, 0.28, roof)
    k.box(2.32, 4.7, -1, 0.77, 2, 0.73, 0xba7253)
    k.box(2.32, 5.71, -1, 0.92, 0.21, 0.88, ink)
  }
  k.at(-268, 0, -9)
  for (let i = 0; i < 11; i++) k.cyl(0, 0.55 + i, 0, 6.83 - i * 0.242, 1.03, i === 0 ? cedar : cream)
  k.add('cone', 0, 12.28, 0, 6.18, 3.41, 6.18, 0x366579)
  k.box(0, 1.55, 3.32, 1.72, 3, 0.34, cedar)
  for (let i = 0; i < 8; i++) {
    const a = (i * pi) / 4
    k.box(sin(a) * 2.87, 4.83, cos(a) * 2.87, 0.83, 1.26, 0.15, glass, [1, 1, 1, i], a)
  }
  // Landing stage extends across the shallow eastern tip.
  k.at()
  for (const [x, z, len] of [
    [-270, 43.26, 14],
    [-111, 72.4, 2.5],
  ]) {
    k.box(x, -0.11, z, 3.2, 0.45, len, cedar)
    k.box(x, -0.08, z + len / 2, 9, 0.49, 2.21, earth)
    for (let a = -4; a <= 4; a += 2) k.cyl(x + a, -0.14, z + len / 2, 0.27, 1.91, ink)
    for (let a of [-4, 4]) k.ball(x + a, 0.9, z + len / 2, 0.32, 0.28, 0.32, gold, 9)
  }
  k.cyl(-266, 0.9, 49, 0.103, 3, iron)
}
export function harvest(k: Kit, t: number, eye: { x: number; y: number; z: number }) {
  k.at(-268, 9.21, -5.44)
  for (let i = 0; i < 4; i++) {
    const a = t * 0.39 + (i * TAU) / 4
    k.rod(0, 0, 0, cos(a) * 7, sin(a) * 7, 0, 0.17, cedar)
    k.add('b', 4.46 * cos(a), 4.46 * sin(a), 0, 4.99, 1.02, 0.134, paper, 0, 0, 0, a)
    for (let j = 0; j < 5; j++)
      k.add('b', (2.5 + j) * cos(a), (2.5 + j) * sin(a), 0.079, 0.078, 1.05, 0.06, cedar, 0, 0, 0, a)
  }
  k.ball(0, 0, 0, 0.98, 0.98, 0.81, 0xba4b2e)
  for (const [i, { x, s }] of homesteads.entries()) {
    const stage = cropPhase(t, i)
    const detailed = Math.hypot(eye.x - x, eye.y, eye.z - s * 26.5) < 40
    k.at(x, 0, 26.5 * s)
    for (let j = -6; j <= 6; j++) {
      if (j === 0) continue
      const scale = (0.23 + stage * 0.65) * (0.89 + 0.11 * cos(i + j))
      const leaf = stage < 0.44 ? 0x7ea24e : [0xe0b247, 0x5a8739, 0xf2d438, 0x95b962][i % 4]
      for (let b = -4; b <= 4; b++) {
        if (detailed) {
          const phase = j * 14.44 + b * 7.83
          for (const q of [-1, 1]) {
            const z = b * 1.47 + 0.364 * q,
              dx = j + 0.055 * sin(phase + q)
            if (i % 4 === 3) {
              k.add(
                'leaf',
                dx,
                0.205 + 0.23 * scale,
                z,
                scale * 0.79,
                scale * 0.76,
                0.78 * scale,
                leaf,
                4,
                phase,
              )
              grass(k, dx, 0.166, z, 0.42 + scale * 0.86, 0.25 + 0.66 * scale, phase, 0x76a34b)
            } else if (i % 4 === 1) {
              k.cyl(dx, 0.19 + 0.52 * scale, z, 0.045, 1.18 * scale, cedar)
              grass(k, dx, 0.19, z, 0.85, scale * 1.42, phase, 0x619546)
              if (stage > 0.48)
                for (let u = 0; u < 4; u++)
                  k.ball(
                    dx + 0.148 * cos(phase + u * 1.5),
                    0.18 + scale * (0.47 + 0.127 * u),
                    z + 0.17 * sin(phase + u * 1.5),
                    0.14,
                    0.14,
                    0.14,
                    0xe25635,
                  )
            } else {
              grass(k, dx, 0.17, z, 1.08, 0.27 + scale * 1.2, phase, stage < 0.44 ? leaf : 0x97a448)
              for (let m = 0; m < 6; m++)
                k.add(
                  'tuft',
                  dx + 0.27 * cos(phase + m),
                  0.28 + scale * (0.63 + 0.19 * sin(phase + 3 * m)),
                  z + 0.27 * sin(phase + m),
                  0.123,
                  scale * 0.3,
                  0.14,
                  leaf,
                  4,
                  phase,
                  0.12,
                  sin(phase) * 0.18,
                )
            }
          }
        } else {
          k.add(
            'tuft',
            j,
            0.16 + scale * 0.37,
            b * 1.47,
            scale + 0.17,
            scale * 1.25,
            1.53,
            leaf,
            4,
            0.12 * sin(b + j),
          )
          if (i % 4 === 1 && stage > 0.55)
            k.ball(j + 0.26, 0.24 + scale * 0.68, b * 1.47, 0.31, 0.3, 0.3, 0xda542b)
        }
      }
    }
  }
}
