import * as T from 'three'
import { type Kit, custom, cream } from './kit.ts'
import { cos, pi, sin } from './math.ts'

// Sections measured up from the ground, with the origin at the ankle.
// Narrow the heel, roll up the toe and taper the instep back to the cuff.
type Section = [height: number, heel: number, toe: number, radius: number, rocker?: number]
function last(rows: Section[]) {
  const positions: number[] = [], indices: number[] = [], n = 16
  for (const [j, [y, heel, toe, radius, rocker = 0]] of rows.entries()) {
    for (let i = 0; i < n; i++) {
      const angle = i * 2 * pi / n, c = cos(angle)
      positions.push(
        (toe + heel + (toe - heel) * c) / 2,
        y - 0.078 + rocker * Math.max(0, c) ** 3,
        radius * sin(angle) * (1 + 0.09 * c),
      )
      const a = j * n + i, next = j * n + (i + 1) % n
      if (j) indices.push(a - n, a, next - n, a, next, next - n)
    }
  }
  for (const j of [0, rows.length - 1]) {
    const [y, heel, toe] = rows[j], center = positions.length / 3
    positions.push((heel + toe) / 2, y - 0.078, 0)
    for (let i = 0; i < n; i++) {
      const a = j * n + i, next = j * n + (i + 1) % n
      if (j) indices.push(center, next, a)
      else indices.push(center, a, next)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return custom(g)
}

export const outsole = last([
  [0, -0.044, 0.108, 0.043],
  [0.004, -0.056, 0.119, 0.054, 0.009],
  [0.013, -0.058, 0.122, 0.056, 0.012],
  [0.019, -0.056, 0.12, 0.055, 0.013],
])
export const upper = last([
  [0.013, -0.053, 0.116, 0.053, 0.012],
  [0.033, -0.056, 0.119, 0.056, 0.006],
  [0.051, -0.055, 0.108, 0.055],
  [0.065, -0.054, 0.078, 0.054],
  [0.084, -0.054, 0.055, 0.053],
  [0.092, -0.05, 0.048, 0.048],
])
export const wool = 0xfff1db
export const sock = last([
  [0, -0.036, 0.1, 0.034],
  [0.009, -0.049, 0.111, 0.045, 0.003],
  [0.027, -0.051, 0.115, 0.047],
  [0.045, -0.05, 0.104, 0.047],
  [0.062, -0.049, 0.064, 0.048],
  [0.082, -0.05, 0.051, 0.051],
  [0.103, -0.052, 0.052, 0.052],
])

export function drawFoot(k: Kit, x: number, y: number, z: number, angle: number,
  shod: boolean, shoes: number, near: boolean) {
  if (!shod) {
    k.add(sock, x, y, z, 1, 1, 1, wool, 0, 0, 0, angle)
    return
  }
  k.add(outsole, x, y, z, 1, 1, 1, cream, 0, 0, 0, angle)
  k.add(upper, x, y, z, 1, 1, 1, shoes, 0, 0, 0, angle)
  if (!near) return
  // Two short rows of lacing follow the pitch of the foot.
  const c = cos(angle), s = sin(angle)
  // The heel tab follows the back of the last even as the toe comes up.
  k.add('soft', x - .054 * c + .017 * s, y - .054 * s - .017 * c, z, .013, .047, .044, cream, 0, 0, 0, angle)
  k.add('soft', x - .061 * c + .016 * s, y - .061 * s - .016 * c, z, .004, .008, .023, shoes, 0, 0, 0, angle)
  for (let i = 0; i < 2; i++) {
    const dx = 0.054 + i * 0.018, dy = 0.005 - i * 0.015
    const X = x + dx * c - dy * s, Y = y + dx * s + dy * c
    k.rod(X, Y, z - 0.022, X, Y, z + 0.022, 0.008, cream)
  }
}
