import { Kit, iron, ink, gold, land } from './kit.ts'
import { tree, grass, shrub } from './botany.ts'
import { rand, cos, sin, pi } from './math.ts'
import { inside } from './map.ts'
import { farmOutline } from './places.ts'
import { homesteads } from './islanders.ts'
import { farmhouse,farmCenter,porchEnd } from './farmhouse.ts'
import { fields } from './crops.ts'
import { millHouse,rotor } from './mill.ts'
import { hay,well,beds } from './farmyard.ts'
const earth = 0xad7350,
  cedar = 0x896245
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
    // Keep the path flush with the two thresholds and the soil along the
    // existing walk. Break it at intersections rather than stacking planes.
    for (const [lo,hi] of [[0,farmCenter-porchEnd],[farmCenter+porchEnd,16.585],[18.075,19.5]]) {
      k.box(0, .036, s*(lo+hi)*.5, 1.31, .068, hi-lo, 0xdfc18d)
    }
    k.box(0, .036, s*17.33, 15.9, .068, 1.49, 0xe4cf9a)
    k.box(0, .037, s*26.5, 14, .066, 14, earth)
    beds(k,s)
    for (const side of [-1, 1]) {
      for (const z of [4, 9, 14]) {
        tree(k, side * 5.57, s * z, 3.7 + r() * 1.77, r, 0, r() < 0.28)
        shrub(k, side * 5.1, s * z + 0.93, 1.67, r)
      }
    }
    if (i%3===1) hay(k,s,i)
    else if (i%3===2) well(k,-2.73,s*4.38,roof)
    farmhouse(k,i)
  }
  millHouse(k)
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
  rotor(k,t)
  fields(k,t,eye)
}
