import { type Kit, land, cream, iron, ink, paper } from './kit.ts'
import { worksOutline, linkZ } from './places.ts'
import { robotMark, robotPath, automaton, worksArt, worksMotion } from './worksArt.ts'
import { duty } from './supply.ts'
import { cycleArt } from './cycleArt.ts'
import type { Simulation } from './simulation.ts'
import { dist, lerp } from './math.ts'
export function worksGround(k: Kit) {
  k.at().add(land(worksOutline), 0, -0.66, 0, 1, 1.4, 1, 0x97b976, 8)
  for (const [j, [x, z]] of worksOutline.entries()) {
    const [X, Z] = worksOutline[(j + 1) % worksOutline.length]
    k.at((x + X) / 2, 0, (z + Z) / 2, Math.atan2(z - Z, X - x))
    k.box(0, -0.7, 0, Math.hypot(X - x, Z - z) + 0.036, 1.475, 1.05, 0xb8b7a8)
  }
  const len = 63.3,
    mid = 311.1
  k.at(mid, 0, linkZ(mid), Math.atan(0.1535))
  k.box(0, -0.126, 0, len, 0.56, 6.34, 0x546d74, 7)
  for (let i = -14; i <= 14; i++) k.box(i * 2.04, 0.166, 0, 1.04, 0.015, 0.105, cream)
  for (const side of [-1, 1]) {
    k.box(0, 0.022, side * 3.45, len, 0.39, 1.6, 0xcabeb1)
    k.box(0, 0.162, side * 2.414, len, 0.014, 0.088, paper)
    k.box(2, 0.89, 4.13 * side, 59, 0.052, 0.079, iron)
    for (let j = 0; j < 24; j++) {
      const x = -27 + j * 2.54
      k.cyl(x, 0.55, 4.13 * side, 0.074, 0.7, iron)
      if (j % 4 === 2) {
        k.cyl(x, 1.66, 4.08 * side, 0.104, 2.94, ink)
        k.add('round', x, 3.22, 4 * side, 0.36, 0.21, 0.65, 0xffdb9c, 9)
      }
    }
    for (const x of [8, 17, 26]) k.cyl(x, -0.79, side * 2.87, 0.91, 1.78, iron)
  }
  worksArt(k)
  cycleArt(k)
}
const paths = Array.from({ length: 24 }, (_, i) => {
  const pts = robotPath(i),
    steps = pts.slice(1).map((b, j) => dist(b, pts[j]))
  return { pts, steps, length: steps.reduce((a, b) => a + b, 0) }
})
export function machine(id: number, t: number) {
  const d = duty(id, t)
  if (d.pose !== 'walk') return { ...d, ...robotMark(id, d.pose === 'rest') }
  const { pts, steps, length } = paths[id]
  let m = length * d.progress,
    i = 0
  while (i < steps.length - 1 && m > steps[i]) m -= steps[i++]
  const a = pts[i],
    b = pts[i + 1],
    u = m / steps[i]
  return {
    ...d,
    x: lerp(a.x, b.x, u),
    y: a.y,
    z: lerp(a.z, b.z, u),
    a: Math.atan2(a.z - b.z, b.x - a.x) + (d.returning ? Math.PI : 0),
  }
}
export const robotName = (i: number) => '澄光 · R' + String(i + 1).padStart(2, '0')
export function working(k: Kit, w: Simulation, eye: { x: number; y: number; z: number }) {
  const s = w.supply.state
  worksMotion(k, s.productionTime, eye, w.supply.rate, s.rotor)
  for (let i = 0; i < 24; i++) {
    const m = machine(i, s.time),
      d = Math.hypot(m.x - eye.x, m.z - eye.z, eye.y)
    if (d < 149)
      automaton(k, i, m.x, m.y, m.z, m.a, m.pose, m.pose === 'work' ? s.productionTime : s.time, d < 26)
  }
  k.at()
}
