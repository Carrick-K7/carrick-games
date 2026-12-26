import { airportShift } from './places.ts'
import { clamp, cos, sin, dist, pi, smooth, type Point } from './math.ts'

// The old block addresses stay stable across saves. Streets, plots and entrances
// in the northern peninsula share the same change of coordinate frame.
const tilt = -0.45
export const zoneYaw = (p: Point & { axis?: number }) =>
  p.axis ?? (p.x > 38 && p.z < -90 && p.z > -224 ? tilt : 0)
export const lotAngle = (p: Point & { turn: number }) => zoneYaw(p) + (p.turn * pi) / 2
export function offset(p: Point, a: number, u: number, v: number) {
  return { x: p.x + cos(a) * u + sin(a) * v, z: p.z - sin(a) * u + cos(a) * v }
}
export function localPoint(p: Point, c: Point, a: number) {
  return offset({ x: 0, z: 0 }, -a, p.x - c.x, p.z - c.z)
}
export const project = (p: Point) =>
  p.z > -224 && zoneYaw(p) ? offset({ x: 99, z: -120 }, tilt, p.x - 99, p.z + 90) : { x: p.x, z: p.z }
export const toGrid = (p: Point) =>
  p.z > -224 && zoneYaw(p) ? offset({ x: 99, z: -90 }, -tilt, p.x - 99, p.z + 120) : { x: p.x, z: p.z }
export type Junction = Point & { id: number; center: Point; yaw: number; rotary: boolean; fillet?: Path }
export function layout(x: number, z: number) {
  const yaw = zoneYaw({ x, z }),
    center = project({ x, z })
  if (x === 183) center.x += airportShift
  const rotary = (x === -90 && z === -16) || (x === 99 && z === -136)
  if (x === -120)
    center.x -=
      (
        { '-196': 3, '-166': 5, '-106': 9, '-76': 2, '-46': 5, '-16': 1, '14': 5, '44': 2 } as Record<
          number,
          number
        >
      )[z] ?? 0
  if (x === 0)
    center.x +=
      ({ '-166': 5, '-106': 4, '-76': 5, '-46': 1, '-16': 5.2, '14': 1, '44': 4 } as Record<number, number>)[
        z
      ] ?? 0
  if (z === -196 && (x === -90 || x === -30)) center.z -= 4.8
  if (z === 44 && (x === -90 || x === -60)) center.z += x === -90 ? 3.7 : 1
  if (x === 99 && z === 74) {
    center.x = 102
    center.z = 75
  }
  // Leave a straight tangent along the Coral Bay car park.
  if (x === 129 && z === -16) center.x = 133
  if (x === 69 && z === -16) center.x = 65
  return { center, yaw, rotary }
}
export const margin = (n: Junction) => (n.rotary || n.fillet ? 8.65 : 5.75)
export const moon = (a: Point, b: Point) => a.x === -30 && a.z === 44 && b.x === 69 && b.z === 74
export const cape = (a: Point, b: Point) => a.x === 129 && a.z === 44 && b.x === 99 && b.z === 74
export const bearing = (a: Junction, b: Junction) =>
  a.yaw +
  (moon(a, b) || cape(a, b) ? -pi / 2 : moon(b, a) ? pi : cape(b, a) ? 0 : Math.atan2(a.z - b.z, b.x - a.x))
export const eastWest = (a: Junction, b: Junction) => Math.abs(cos(bearing(a, b) - a.yaw)) > 0.5
export type Station = Point & { a: number; y: number; d: number }
export type Path = { line: Station[]; span: number; minX: number; maxX: number; minZ: number; maxZ: number }
export function cubic(p: Point, q: Point, r: Point, s: Point, t: number) {
  const u = 1 - t
  return {
    x: p.x * u ** 3 + 3 * q.x * t * u * u + 3 * r.x * t * t * u + s.x * t ** 3,
    z: p.z * u ** 3 + 3 * q.z * t * u * u + 3 * r.z * t * t * u + s.z * t ** 3,
  }
}
export function measured(points: Point[]): Path {
  let span = 0,
    minX = Infinity,
    maxX = -Infinity,
    minZ = Infinity,
    maxZ = -Infinity
  const line = points.map((p, i) => {
    const prev = points[i - 1] ?? p,
      next = points[i + 1] ?? p
    span += dist(p, prev)
    minX = Math.min(minX, p.x)
    maxX = Math.max(maxX, p.x)
    minZ = Math.min(minZ, p.z)
    maxZ = Math.max(maxZ, p.z)
    return { x: p.x, z: p.z, a: Math.atan2(prev.z - next.z, next.x - prev.x), y: 0, d: span }
  })
  return { line, span, minX, maxX, minZ, maxZ }
}
export function trace(a: Junction, b: Junction, bridge: boolean): Path {
  const A = bearing(a, b),
    B = bearing(b, a)
  const bayside = moon(a, b),
    head = bayside ? 13 : a.yaw && !b.yaw && b.z > -224 ? 20 : margin(a)
  const start = offset(a.center, A, head, 0),
    end = offset(b.center, B, margin(b), 0)
  const points = [a.center]
  if (head > margin(a))
    for (let i = margin(a); i < head - 0.05; i += 0.5) points.push(offset(a.center, A, i, 0))
  points.push(start)
  const draw = (q: Point, r: Point, s: Point, shift = 0) => {
    const p = points[points.length - 1],
      steps = Math.ceil(dist(p, s) * 2)
    for (let i = 1; i <= steps; i++) {
      const t = i / steps,
        v = cubic(p, q, r, s, t)
      if (shift) v.z += shift * sin(pi * clamp(shift > 0 ? (v.x - 10) / 53 : (v.x - 6.8) / 51)) ** 2
      points.push(v)
    }
  }
  if (bayside) {
    draw({ x: -30, z: 85 }, { x: -6, z: 100 }, { x: 24, z: 92 })
    draw({ x: 42, z: 87.2 }, { x: 47, z: 74 }, end)
  } else if (cape(a, b)) draw({ x: 132, z: 65 }, { x: 122, z: 75 }, end)
  else {
    const h = dist(start, end) / 3
    draw(
      offset(start, A, h, 0),
      offset(end, B, h, 0),
      end,
      a.x === 0 ? (a.z === 14 ? -4.8 : a.z === -46 ? 6.45 : 0) : 0,
    )
  }
  points.push(b.center)
  const path = measured(points)
  path.line[points.indexOf(start)].a = A
  path.line.at(-2)!.a = Math.atan2(sin(B + pi), cos(B + pi))
  if (bridge) {
    const from = bayside ? 16 : a.x === 129 ? 15 : margin(a),
      to = path.span - margin(b)
    const height = bayside ? 3.9 : a.x === 129 ? 1.38 : 2.32
    for (const p of path.line) p.y = height * sin(pi * clamp((p.d - from) / (to - from))) ** 2
  }
  return path
}
// Keep both turns level. The first permitted crossing is 30 m from either
// end, so even a short overpass is at full clearance above the street below.
export function flyover(a: Junction, b: Junction): Path {
  const path = trace(a, b, false)
  for (const p of path.line) {
    const rise = smooth((p.d - margin(a)) / (30 - margin(a)))
    const fall = smooth((path.span - p.d - margin(b)) / (30 - margin(b)))
    p.y = 6.75 * Math.min(rise, fall)
  }
  return path
}
export function sampleAt(e: Path, d: number, side = 0, reverse = false) {
  const { line, span } = e
  if (reverse) {
    d = span - d
    side = -side
  }
  let lo = 0,
    hi = line.length - 1
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1
    if (line[m].d < d) lo = m
    else hi = m
  }
  const p = line[lo],
    q = line[hi],
    t = clamp((d - p.d) / (q.d - p.d))
  const da = q.a - p.a,
    a = p.a + t * (Math.abs(da) > pi ? da - Math.sign(da) * pi * 2 : da)
  return {
    x: p.x + (q.x - p.x) * t + sin(a) * side,
    z: p.z + (q.z - p.z) * t + cos(a) * side,
    y: p.y + (q.y - p.y) * t,
    a: a + (reverse ? pi : 0),
  }
}
export function near(p: Point, e: Path, r: number) {
  return p.x > e.minX - r && p.x < e.maxX + r && p.z > e.minZ - r && p.z < e.maxZ + r
}
export function nearest(p: Point, e: Path) {
  let sq = Infinity,
    y = 0,
    d = 0
  for (let i = 1; i < e.line.length; i++) {
    const a = e.line[i - 1],
      b = e.line[i],
      dx = b.x - a.x,
      dz = b.z - a.z
    const t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz))
    const q = (p.x - a.x - t * dx) ** 2 + (p.z - a.z - t * dz) ** 2
    if (q < sq) {
      sq = q
      y = a.y + (b.y - a.y) * t
      d = a.d + (b.d - a.d) * t
    }
  }
  return { gap: Math.sqrt(sq), y, d }
}

// Two streets meeting at a right angle become one continuous quarter-circle.
// Keep a short tangent at each end for a level pedestrian crossing.
export function fillet(n: Junction, a: Junction, b: Junction) {
  const A = bearing(n, a),
    B = bearing(n, b),
    R = 5.75
  const points = [offset(n.center, A, 8.65, 0)]
  for (let i = 0; i <= 32; i++) {
    const t = (i * pi) / 64
    const p = offset(n.center, A, R * (1 - sin(t)), 0)
    points.push(offset(p, B, R * (1 - cos(t)), 0))
  }
  points.push(offset(n.center, B, 8.65, 0))
  const path = measured(points)
  path.line[1].a = path.line[0].a
  path.line.at(-2)!.a = path.line.at(-1)!.a
  return path
}
