import { nodes } from './map.ts'
import { offset } from './curves.ts'
import { railY, stops, entrance } from './northLine.ts'
import { type Point, mod, smooth, lerp } from './math.ts'

// Station dimensions in world units. Shared by the static decks, animated
// equipment, commuter routing, clock seeking and first-person station walk.
export const concourse = 7.58,
  platform = railY + 0.37,
  pavement = 0.24
export type Gate = { station: number; id: number }
export type Shaft = Point & { base: number; top: number; offset: number }
export type Landing = Point & {
  level: number
  shaft?: Shaft
  board?: number
  belt?: boolean
  bridge?: string
}
export type Link = Point & { high: number; low: number; run: number; side: number }
export const widthAt = (i: number) => (i === 0 || i === 4 ? 2.58 : 4.1)
export const liftAt = (i: number, side: number): Shaft => ({
  x: stops[i].x + side * (widthAt(i) + 2.265),
  z: stops[i].z + 2.89,
  base: concourse,
  top: platform,
  offset: i * 1.63 + side * 0.71,
})
export const bank = (i: number, side: number): Link => ({
  x: liftAt(i, side).x,
  z: stops[i].z - 8.64,
  high: platform,
  low: concourse,
  run: 7.56,
  side,
})
export const riverbank: Link = { x: 11.48, z: -14.68, high: concourse, low: pavement, run: 13.31, side: 1 }
export function gateLayout(g: Gate) {
  const s = stops[g.station],
    p = entrance(g.station, g.id)
  const side = p.x < s.x ? -1 : 1,
    central = g.station === 4
  const end = { x: s.x + side * (widthAt(g.station) + 4.36), z: s.z }
  const foot = central ? { x: riverbank.x, z: p.z } : offset(p, nodes[g.id].yaw, -side * 1.59, -0.46)
  const entryYaw = Math.atan2(p.z - foot.z, foot.x - p.x)
  const ux = Math.cos(entryYaw),
    uz = -Math.sin(entryYaw)
  const lift: Shaft = { ...foot, base: pavement, top: concourse, offset: g.id * 0.43 }
  const start = central ? { x: lift.x, z: s.z } : { x: lift.x + ux * 1.49, z: lift.z + uz * 1.49 }
  const a = Math.atan2(start.z - end.z, end.x - start.x)
  return { s, p, side, central, end, a, lift, start, entryYaw }
}
export const gates = stops.flatMap((s) => s.gates.map((id) => ({ station: s.index, id })))
export const shafts = [
  ...gates.map((g) => gateLayout(g).lift),
  ...stops.flatMap((s) => [-1, 1].map((t) => liftAt(s.index, t))),
]
export const links = [riverbank, ...stops.flatMap((s) => [-1, 1].map((t) => bank(s.index, t)))]
export const beltSpeed = 1.61
export const halfCycle = (l: Shaft) => 1.8 + (l.top - l.base) / 2.67
export function liftY(l: Shaft, time: number) {
  const half = halfCycle(l)
  const f = mod(time + l.offset, 2 * half)
  const t = smooth(((f % half) - 1.8) / (half - 1.8))
  return lerp(l.base, l.top, f >= half ? 1 - t : t)
}
export function skyway(g: Gate, side: number, id: number, out = false, accessible = id % 5 === 0) {
  const { s, p, lift, central, end, start } = gateLayout(g),
    w = widthAt(g.station)
  const pts: Landing[] = []
  const add = (x: number, z: number, level = concourse, shaft?: Shaft) => pts.push({ x, z, level, shaft })
  const slope = (b: Link) => {
    const x = b.x + b.side * (out ? 0.479 : -0.479)
    add(x, b.z + b.run + (b.high === platform ? 0.72 : 1.34), b.low)
    add(x, b.z + b.run, b.low)
    add(x, b.z, b.high)
    add(x, b.z - (b.high === platform ? 1.251 : 0.72), b.high)
  }
  add(p.x, p.z, pavement)
  if (central && !accessible) {
    add(9.48, -11.74, pavement)
    add(9.65, -0.03, pavement)
    slope(riverbank)
  } else {
    add(lift.x, lift.z, pavement, lift)
    add(lift.x, lift.z, concourse, lift)
    if (central) add(lift.x, lift.z + 1.42)
  }
  add(start.x, start.z)
  add(end.x, end.z)
  const up = liftAt(g.station, side)
  add(up.x, s.z)
  if (accessible) {
    add(up.x, s.z + 1.36)
    add(up.x, up.z, concourse, up)
    add(up.x, up.z, platform, up)
    add(up.x, s.z + 1.36, platform)
  } else slope(bank(g.station, side))
  const x = s.x + side * (w - 0.23)
  add(x, pts.at(-1)!.z, platform)
  // Align waiting positions with the five two-door cars, clear of both portals.
  add(x, s.z + (((id * 7) % 5) - 2) * 4.46 + (id % 2 ? 1 : -1) * 0.87, platform)
  if (out) pts.reverse()
  const route: Landing[] = []
  for (const q of pts) {
    const prev = route.at(-1)
    if (q.shaft && q.shaft === prev?.shaft) route.pop()
    else if (prev && Math.abs(q.level - prev.level) > 1 && q.x === prev.x) q.belt = true
    route.push(q)
  }
  return route
}
type Traveller = Point & { y: number; a: number; speed: number; walk: number; action: string }
export function stationStep(p: Traveller, b: Landing, dt: number, now: number) {
  const dx = b.x - p.x,
    dz = b.z - p.z
  if (Math.hypot(dx, dz) > 0.001) p.a = Math.atan2(-dz, dx)
  if (b.shaft) {
    const l = b.shaft,
      half = halfCycle(l)
    // A car has an actual timetable. Passengers only step in while it is stopped.
    const phase = b.level === l.top ? 0 : half
    if (b.board === undefined) {
      const age = mod(now + l.offset - phase, 2 * half)
      b.board = now + (age < 1.04 ? 0 : 2 * half - age)
    }
    if (now < b.board) {
      p.speed = 0
      p.action = b.bridge ? '等候天桥直梯' : '等候直梯'
      return 0
    }
    const t = now - b.board
    const d = Math.hypot(dx, dz),
      f = d > 0 ? Math.min(1, (dt * 3.55) / d) : 1
    p.x += dx * f
    p.z += dz * f
    p.walk += d * f * 6.9
    p.speed = d > 0.001 ? 3.55 : 0
    p.y = liftY(l, now)
    p.action = t < 0.45 ? '走进直梯' : b.level === l.top ? '乘直梯上行' : '乘直梯下行'
    if (t > 0.71 && Math.abs(b.level - p.y) < 0.0001) {
      p.y = b.level
      return 1
    }
    return 0
  }
  const dy = b.level - p.y
  const d = Math.hypot(dx, dz, dy),
    v = b.belt ? beltSpeed : 3.7
  const f = d > 0 ? Math.min(1, (dt * v) / d) : 1
  p.x += dx * f
  p.z += dz * f
  p.y += dy * f
  p.action = b.bridge
    ? b.level === pavement
      ? '走出天桥'
      : '步行过天桥'
    : b.belt
      ? dy > 0
        ? '乘扶梯上行'
        : '乘扶梯下行'
      : b.level === platform
        ? '步行经过站台'
        : b.level === concourse
          ? '步行经过站厅连廊'
          : '步行经过出入口'
  p.speed = b.belt ? 0 : v
  if (!b.belt) p.walk += d * f * 6.9
  return f
}
