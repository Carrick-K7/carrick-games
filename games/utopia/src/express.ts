// The centre of the grade-separated crossing. Directions run clockwise: E S W N.
import { clamp, smooth, type Point } from './math.ts'
export const IX = -60,
  IZ = -136,
  radius = 32,
  offset = 1.44
export const pt = (x: number, z: number) => ({ x, z })
const unit = [pt(1, 0), pt(0, 1), pt(-1, 0), pt(0, -1)]
export const world = (i: number, x: number, z: number) =>
  pt(IX + unit[i].x * x - unit[i].z * z, IZ + unit[i].z * x + unit[i].x * z)
export const arm = (p: Point) =>
  p.z === IZ && Math.abs(p.x - IX) === 60
    ? p.x > IX
      ? 0
      : 2
    : p.x === IX && Math.abs(p.z - IZ) === 60
      ? p.z > IZ
        ? 1
        : 3
      : -1
export const isSlip = (a: Point, b: Point) => arm(a) >= 0 && arm(b) === (arm(a) + 3) % 4
export const through = (a: Point, b: Point) => arm(a) >= 0 && arm(b) === (arm(a) + 2) % 4
export const deckY = (x: number) => 4.95 * smooth((54 - Math.abs(x)) / 40)
export const crest = (p: Point) => (Math.abs(p.z - IZ) < 4.2 ? deckY(p.x - IX) : 0)
export const arcLen = (radius - offset) * Math.PI * 0.5,
  lead = 60 - radius
export const rampLen = 2 * lead + arcLen
export const len = (a: Point, b: Point) => (isSlip(a, b) ? rampLen : Math.hypot(a.x - b.x, a.z - b.z))
// Each ramp is tangent to both traffic lanes. Vertical tangents match the road grades.
export function ramp(i: number, d: number) {
  const theta = (clamp((d - lead) / arcLen) * Math.PI) / 2
  const x = -radius + (radius - offset) * Math.sin(theta) + Math.min(0, d - lead)
  const z = radius - (radius - offset) * Math.cos(theta) + Math.max(0, d - lead - arcLen)
  const p = world(i, x, z)
  const y = i % 2 === 0 ? deckY(x) * smooth((-x - 4.8) / 13) : deckY(z) * smooth((z - 4.8) / 13)
  return { ...p, y, a: (-i * Math.PI) / 2 - theta }
}
export const expressPoint = (a: Point, b: Point, d: number) => {
  const i = (arm(a) + 2) % 4
  if (isSlip(a, b)) return ramp(i, d)
  return { ...world(i, d - 60, offset), y: i % 2 ? 0 : deckY(d - 60), a: (-i * Math.PI) / 2 }
}
export const inJunction = (p: Point) => Math.abs(p.x - IX) < 36 && Math.abs(p.z - IZ) < 36
