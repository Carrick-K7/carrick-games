import { edges, type Edge } from './map.ts'
import { cubic, localPoint, measured, offset, sampleAt, type Path } from './curves.ts'
import { clamp, type Point } from './math.ts'
import type { Car } from './simulation.ts'
import { type Kit, iron, cream, paper, ink, gold } from './kit.ts'

// Each lot has a single aisle and two curb cuts on the near side of its road.
// The same dimensions drive paint, reserved space, paths and the town register.
function facility(name: string, x: number, z: number, X: number, Z: number, count: number) {
  const e = edges.find(
    (e) => [e.a, e.b].some((n) => n.x === x && n.z === z) && [e.a, e.b].some((n) => n.x === X && n.z === Z),
  )!
  const reverse = e.a.x !== x || e.a.z !== z
  const from = reverse ? e.b : e.a,
    to = reverse ? e.a : e.b
  const mid = e.span / 2,
    p = sampleAt(e, mid, 0, reverse)
  const start = mid - (count - 1) * 0.92 - 4.84,
    finish = e.span - start
  return { name, from, to, e, mid, p, count, start, finish, reverse, center: offset(p, p.a, 0, 8.75) }
}
export const garages = [
  facility('珊瑚湾', 129, 44, 129, 14, 5),
  facility('东麓', 129, -46, 129, -76, 5),
  facility('晴川里', -90, -330, -30, -330, 10),
  facility('杉谷', -270, -430, -210, -430, 10),
  facility('白石溪', 159, -484, 219, -484, 10),
  facility('枫林台', -90, -536, -30, -536, 10),
]
export type Garage = (typeof garages)[number]
export const slotCount = garages.reduce((s, g) => s + g.count, 0)
const garageFor = new Map(garages.map((g) => [g.e, g]))
export const garageAt = (e: Edge) => garageFor.get(e)
export function parkingReserve(p: Point, r: number) {
  for (const g of garages) {
    const q = localPoint(p, g.p, g.p.a)
    if (Math.abs(q.x) < g.finish - g.mid + r && q.z > 3 - r && q.z < 12.43 + r) return true
  }
  return false
}
const along = (g: Garage, j: number) => (j - (g.count - 1) / 2) * 1.84
export function parkingLots(k: Kit) {
  for (const g of garages) {
    const { p, count } = g,
      L = g.finish - g.mid
    k.at(p.x, 0, p.z, p.a)
    k.box(0, 0.095, 8.74, 2 * L, 0.19, 7.25, 0x61707b, 7)
    k.box(0, 0.245, 12.24, 2 * L, 0.27, 0.28, cream)
    k.box(0, 0.206, 8.99, count * 1.84, 0.022, 0.065, paper)
    for (let i = 0; i <= count; i++) {
      const x = along(g, i - 0.5)
      k.box(x, 0.204, 10.56, 0.063, 0.025, 3.16, paper)
      if (i < count) {
        k.add('round', x + 0.92, 0.98, 12.18, 0.48, 1.36, 0.31, 0xeaf5f0)
        k.add('round', x + 0.92, 1.31, 12, 0.32, 0.38, 0.055, ink)
        k.box(x + 0.92, 1.37, 11.96, 0.22, 0.081, 0.04, 0x46ffdd, 10)
        k.box(x + 0.62, 0.77, 12.11, 0.072, 0.76, 0.084, ink)
        k.box(x + 0.92, 0.258, 11.84, 1.02, 0.137, 0.19, 0xf6c468)
        for (const s of [-1, 1]) k.box(x + 0.92 + s * 0.29, 0.332, 11.84, 0.18, 0.017, 0.195, ink)
      }
    }
    for (const s of [-1, 1]) {
      k.box(s * (L - 1.37), 0.116, 4.32, 3.52, 0.18, 2.65, 0x7b8890, 7)
      k.box(s * (L - 0.1), 0.235, 9.02, 0.21, 0.22, 6.51, cream)
      k.add('round', s * (L - 1.96), 0.34, 10.9, 3.48, 0.3, 2.38, cream)
      k.add('round', s * (L - 1.96), 0.53, 10.9, 3.19, 0.52, 2.08, 0x749a51, 4)
      k.cyl(s * (L - 0.86), 1.73, 10.41, 0.1, 3.1, iron)
      k.box(s * (L - 0.86), 3.23, 10.09, 0.47, 0.14, 0.95, gold, 9)
    }
    // Raised white P on a blue enamel sign, readable on either side.
    const x = -L + 3.8
    k.cyl(x, 1.17, 4.56, 0.098, 2.13, iron)
    k.add('round', x, 2.29, 4.56, 1.31, 1.36, 0.17, 0x1871a1)
    for (const v of [-1, 1]) {
      const z = 4.56 + v * 0.1
      k.box(x - 0.23 * v, 2.27, z, 0.155, 0.93, 0.052, paper)
      for (const h of [2.68, 2.22]) k.box(x, h, z, 0.6, 0.139, 0.052, paper)
      k.box(x + 0.23 * v, 2.45, z, 0.14, 0.51, 0.052, paper)
    }
    for (let x = -L + 3.7; x < L - 3; x += 5.88) {
      k.box(x, 0.204, 7, 0.97, 0.016, 0.108, cream)
      for (const s of [-1, 1]) k.box(x + 0.28, 0.205, 7 + s * 0.15, 0.49, 0.016, 0.105, cream, s * 0.7)
    }
  }
  k.at()
}
type Space = { garage: Garage; slot: number; incoming: Path; stop: Path; exit: Path }
export type Maneuver = { space: Space; phase: 'enter' | 'park' | 'back' | 'exit'; d: number; rest: number }
function space(g: Garage, j: number): Space {
  const map = (x: number, z: number) => offset(g.p, g.p.a, x, z)
  const x = along(g, j),
    L = g.finish - g.mid
  function road(p: Point, ...controls: Point[]) {
    const a = [p]
    for (let i = 0; i < controls.length; i += 3) {
      const from = a.at(-1)!
      for (let j = 1; j <= 20; j++) a.push(cubic(from, controls[i], controls[i + 1], controls[i + 2], j / 20))
    }
    return measured(a)
  }
  const entry = map(-L, 1.44),
    bend = map(-L + 1.32, 4.56),
    aisle = map(-L + 2.47, 7.06),
    turn = map(x - 2.17, 7.06)
  const incoming = road(
    entry,
    map(-L + 0.95, 1.44),
    map(-L + 1.32, 3.23),
    bend,
    map(-L + 1.32, 5.98),
    map(-L + 1.63, 7.06),
    aisle,
    aisle,
    turn,
    turn,
  )
  const stop = road(
    turn,
    map(x - 0.62, 7.06),
    map(x, 8.15),
    map(x, 9.45),
    map(x, 9.84),
    map(x, 10.2),
    map(x, 10.56),
  )
  const end = map(L - 2.69, 7.06),
    leave = map(L - 1.32, 4.56)
  const exit = road(
    turn,
    turn,
    end,
    end,
    map(L - 1.64, 7.06),
    map(L - 1.32, 5.89),
    leave,
    map(L - 1.32, 3.32),
    map(L - 0.95, 1.44),
    map(L, 1.44),
  )
  return { garage: g, slot: j, incoming, stop, exit }
}
export const spaces = garages.flatMap((g) => Array.from({ length: g.count }, (_, i) => space(g, i)))
export function stay(c: Car, m: Maneuver) {
  const {
    space: { garage: g, incoming, stop, exit },
    phase,
    d,
  } = m
  const into = phase === 'enter' && d < incoming.span
  const path = phase === 'exit' ? exit : into ? incoming : stop
  const t =
    phase === 'back'
      ? stop.span - d
      : phase === 'park'
        ? stop.span
        : phase === 'enter' && !into
          ? d - incoming.span
          : d
  const q = sampleAt(path, t)
  c.a = q.a
  c.x = q.x
  c.z = q.z
  c.y = 0.108 + 0.105 * clamp((localPoint(q, g.p, g.p.a).z - 1.44) / 2)
  c.dest = g.name + '停车场 · ' + (m.space.slot + 1) + ' 号位'
  c.action =
    phase === 'park'
      ? '已停放'
      : phase === 'enter'
        ? '驶入车位'
        : phase === 'back'
          ? '倒车出库'
          : '驶离停车场'
  if (phase === 'park') c.speed = 0
}
export class Parking {
  taken = new Set<Space>()
  active = new Set<Garage>()
  reserve(c: Car, s: Space, rest: number) {
    this.taken.add(s)
    const g = s.garage
    c.from = g.from
    c.to = g.to
    c.run = g.start
    c.turn = -1
    c.slope = 0
    c.parking = { space: s, phase: rest > 0 ? 'park' : 'enter', d: 0, rest }
    if (!rest) this.active.add(g)
    stay(c, c.parking)
  }
  tick(c: Car, dt: number, cars: Car[], minute: number, driver: Car | null) {
    const m = c.parking!,
      { garage: g, stop, incoming, exit } = m.space
    if (m.phase === 'park') {
      m.rest -= dt
      if ((c !== driver && (m.rest > 0 || (!c.ev && (minute < 345 || minute > 1340)))) || this.active.has(g))
        return false
      this.active.add(g)
      m.phase = 'back'
    }
    const remaining =
      m.phase === 'enter'
        ? incoming.span + stop.span - m.d
        : m.phase === 'back'
          ? stop.span - m.d
          : exit.span - m.d
    c.speed = Math.min(m.phase === 'back' ? 0.94 : 1.67, c.speed + dt * 1.64, 0.29 + remaining * 1.2)
    // Once reserved, following traffic yields to this vehicle. Rechecking
    // the same queue here would make both drivers wait for each other.
    if (m.phase === 'exit' && remaining < 3.77 && c.run !== g.finish) {
      if (
        cars.some(
          (a) =>
            a !== c &&
            a.from === g.from &&
            a.to === g.to &&
            (!a.parking || a.parking.phase === 'exit') &&
            a.run > g.finish - 8.8 &&
            a.run < g.finish + 4.1,
        )
      ) {
        c.speed = 0
        c.action = '等待汇入车流'
        return false
      }
      c.run = g.finish
    }
    const step = c.speed * dt
    m.d += Math.min(remaining, step)
    stay(c, m)
    if (step < remaining) return false
    c.speed = 0
    m.d = 0
    if (m.phase === 'enter') {
      this.active.delete(g)
      m.phase = 'park'
      m.rest = 109 + ((c.id * 37) % 139)
      stay(c, m)
    } else if (m.phase === 'back') m.phase = 'exit'
    else {
      this.active.delete(g)
      this.taken.delete(m.space)
      delete c.parking
      return true
    }
    return false
  }
}
