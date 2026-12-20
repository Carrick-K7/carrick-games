import { type Kit, cream, iron, paper } from './kit.ts'
import { clamp, lerp, pi, sin, smooth } from './math.ts'
import { offset, measured, sampleAt } from './curves.ts'
import type { Breakfast } from './breakfast.ts'
import { approach } from './venues.ts'

export const loadingBay = { x: 388.3, z: -268 }

// The landing is measured from the rear doors every time. A relocated or
// rotated cafe uses the same last few metres of pavement as its customers.
export function cratePath(b: Breakfast) {
  const c = b.truck
  const rear = offset(c, c.a, -2.09, 0.28)
  if (b.phase === 'crate') return measured([loadingBay, { x: 387.15, z: -266 }, rear])
  if (b.phase !== 'unload' || !b.shop) return
  const curb = offset(c, c.a, -2.09, 1.82)
  return measured([rear, curb, ...approach(b.shop, 0, curb)])
}

export function courierPose(b: Breakfast) {
  if (b.phase !== 'crate' && b.phase !== 'unload') return
  const path = cratePath(b)
  if (!path) return
  const loading = b.phase === 'crate',
    t = b.elapsed
  const dock = loading ? 8 : 7
  const back = t > dock
  const u = back ? clamp((t - dock) / (loading ? 3 : 5)) : clamp(t / dock)
  const d = path.span * (back ? 1 - u : u)
  const p = sampleAt(path, d)
  const pivot = smooth((t - dock + 0.42) / 0.84)
  const yaw = p.a + pi * pivot
  return { loading, p, d, yaw, back, u, t, dock }
}

export function courier(k: Kit, b: Breakfast) {
  const pose = courierPose(b)
  if (!pose) return
  const { loading, p, d, yaw, back, u, t, dock } = pose
  const walk = sin(d * 8.4)
  const bounce = Math.abs(walk) * 0.029
  const y = loading ? 0.16 : lerp(0.11, 0.222, smooth(d / 1.9))
  const vest = 0x117269,
    pants = 0x26465b,
    skin = 0xe0ae82
  const carry = 1 - smooth((t - dock + 0.29) / 0.35)
  const lift = sin(pi * u)
  const crateY = 0.55 + bounce + 0.04 * lift + (loading ? 0.13 : -0.19) * smooth((u - 0.86) / 0.14)
  k.at(p.x, y, p.z, yaw)
  k.add('round', 0, 0.533 + bounce, 0, 0.234, 0.352, 0.334, vest)
  k.box(0, 0.504 + bounce, 0, 0.242, 0.047, 0.342, 0xffcf59)
  k.ball(0.015, 0.812 + bounce, 0, 0.336, 0.353, 0.323, skin)
  k.ball(0, 0.916 + bounce, 0, 0.368, 0.202, 0.35, vest)
  k.add('round', 0.147, 0.912 + bounce, 0, 0.205, 0.029, 0.29, vest)
  for (const side of [-1, 1]) {
    k.ball(0.17, 0.834 + bounce, side * 0.069, 0.017, 0.026, 0.026, iron)
    const knee = walk * side * 0.095,
      foot = walk * side * 0.167
    const ankle = 0.07 + 0.081 * Math.max(0, sin(d * 8.4 + pi / 2) * side)
    k.rod(0, 0.4 + bounce, side * 0.085, knee + 0.026, 0.237, side * 0.085, 0.138, pants)
    k.rod(knee + 0.026, 0.237, side * 0.085, foot, ankle, side * 0.085, 0.107, pants)
    k.add('round', foot + 0.039, ankle - 0.025, side * 0.085, 0.186, 0.087, 0.118, iron)
    const grip = lerp(-side * 0.12 * walk, 0.344, carry)
    const gripY = lerp(0.363, crateY + 0.022, carry)
    k.rod(0, 0.643 + bounce, side * 0.163, 0.118, 0.48 + bounce, side * 0.214, 0.101, vest)
    k.rod(0.118, 0.48 + bounce, side * 0.214, grip, gripY, side * 0.226, 0.083, cream)
    k.ball(grip, gripY, side * 0.226, 0.103, 0.087, 0.087, iron)
  }
  if (!back) {
    k.add('round', 0.353, crateY, 0, 0.361, 0.241, 0.428, paper)
    k.add('round', 0.353, crateY + 0.117, 0, 0.37, 0.04, 0.438, vest)
    k.box(0.353, crateY + 0.033, 0, 0.366, 0.053, 0.432, 0xf7ad49)
    for (let i = -1; i <= 1; i++) k.box(0.541, crateY - 0.037, i * 0.09, 0.015, 0.04, 0.038, vest)
  }
  k.at()
}
