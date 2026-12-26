import {
  stationStep,
  skyway,
  gateLayout,
  gates,
  riverbank,
  type Gate,
  type Landing,
} from './stationAccess.ts'
import { stops } from './northLine.ts'
import { isSite, precinctPath } from './quarters.ts'
import { unit, unitCount, dwelling, homeSeat, entrance } from './units.ts'
import { banks } from './valley.ts'
import { worksOutline, onLink, farmOutline, beachOutline, trailGround, ridgeY } from './places.ts'
import { cycleArea, cycleWalk } from './cycleArt.ts'
import { play } from './pets.ts'
import { localPoint, offset, lotAngle, near, nearest, sampleAt } from './curves.ts'
import { wood } from './botany.ts'
import { type Point, clamp, dist, cos, sin, pi, lerp } from './math.ts'
import { inside, east, west, edges, nodes, highway, len, tideBridge, onBridge, between } from './map.ts'
import { protectedRoad, nearestBridge, crossOnFoot, insideShaft, type bridges } from './bridges.ts'
import { type Lot, size, blocksBridge } from './city.ts'
import { quayInset } from './districtArt.ts'
import { gate, inDistrict } from './planning.ts'
import { through, inJunction, arm, isSlip, lead } from './express.ts'
import { type Simulation, type Car, choices, onExpress } from './simulation.ts'
import { local, street, room, depth, walkable } from './interiors.ts'
import { fleet } from './fleet.ts'
import { Kit, ink, iron } from './kit.ts'

export type StreetMode = 'walk' | 'drive' | 'inside'
const isGreen = (l: Lot) => l.kind === 'park' || l.kind === 'garden'
const corners = nodes.filter((n) => n.fillet),
  rotaries = nodes.filter((n) => n.rotary)
const crossings = new WeakMap<Lot[], boolean>()
function openBridge(w: Simulation) {
  let open = crossings.get(w.lots)
  if (open === undefined) {
    open = !w.lots.some(blocksBridge)
    crossings.set(w.lots, open)
  }
  return open
}

// The bridge is open to pedestrians even before the first road is drawn.
// An uninterrupted clearance strip stops players stepping through the
// rail at the two ramps where the land below is also walkable.
function districtSurface(p: Point, w: Simulation) {
  if (near(p, tideBridge, 5.24) && openBridge(w)) {
    const { d, gap, y } = nearest(p, tideBridge)
    if (d > 3 && d < tideBridge.span - 5.24) {
      if (gap < 4.31) return y + (gap < 3.04 ? 0.102 : 0.232)
      if (d > 5.24 && gap < 4.76) return null
    }
  }
  if (!inDistrict(p)) return
  const inset = quayInset(p, w.era?.stage ?? 0)
  if (inset < 0.55) return null
  if (inset < 3.22) return 0.102
  let pavement = false
  if (Math.abs(p.x - gate.x) <= 5.24 && Math.abs(p.z - gate.z) <= 5.24 && openBridge(w)) {
    if (p.x < gate.x + 3.04 && Math.abs(p.z - gate.z) < 3.04) return 0.102
    pavement = true
  }
  // Only the short approach aprons touch the ground. The middle of
  // each elevated shortcut leaves the original street below unchanged.
  for (const { a, b } of w.mobility?.raised ?? []) {
    const vertical = a.x === b.x
    const along = vertical ? Math.min(p.z - a.z, b.z - p.z) : Math.min(p.x - a.x, b.x - p.x)
    const across = Math.abs(vertical ? p.x - a.x : p.z - a.z)
    if (along > 3 && along <= 5.24 && across < 3.04) return 0.102
  }
  for (const { a, b } of w.roads ?? []) {
    const x = Math.max(a.x - p.x, p.x - b.x), z = Math.max(a.z - p.z, p.z - b.z)
    if (x < 3.04 && z < 3.04) return 0.102
    if (x <= 5.24 && z <= 5.24) pavement = true
  }
  return pavement ? 0.232 : 0.026
}
function ground(p: Point, w: Simulation) {
  return districtSurface(p, w) ?? cityGround(p)
}
function cityGround(p: Point) {
  if (onLink(p) || cycleArea(p) || inside(p, worksOutline)) return 0.183
  const h = trailGround(p)
  if (h >= 0) return h + 0.048
  if (p.x < -250 && p.z > -224) return 0.087
  if (p.x > 50 && p.z > 82) return 0.057
  let n = Infinity
  for (const e of edges) {
    if (through(e.a, e.b) && e.a.x !== e.b.x) continue
    if (e.walkOnly || !near(p, e, 3.2)) continue
    const q = nearest(p, e)
    if ((e.a.fillet && q.d < 5.75) || (e.b.fillet && e.span - q.d < 5.75)) continue
    n = Math.min(n, q.gap)
  }
  for (const j of corners) if (j.fillet && near(p, j.fillet, 3.2)) n = Math.min(n, nearest(p, j.fillet).gap)
  if (rotaries.some((j) => dist(p, j.center) < 6.48)) n = 0
  return highway(p.x, p.z) + (n < 3.03 ? 0.102 : 0.232)
}
export function canWalk(p: Point, w: Simulation, obstacles: BlockGrid) {
  const surface = districtSurface(p, w)
  if (surface === null || protectedRoad(p, w.network) || insideShaft(p, w.network)) return false
  if (cycleArea(p) && !cycleWalk(p)) return false
  let wharf = false
  for (const l of w.lots) {
    if (Math.abs(p.x - l.x) > 28 || Math.abs(p.z - l.z) > 28 || !isSite(l.kind)) continue
    const q = local(l, p)
    if (Math.max(Math.abs(q.x), Math.abs(q.z)) < size(l) * 0.5) {
      if (!precinctPath(l.kind, q.x, q.z)) return false
      if (l.kind === 'marina' || l.kind === 'depot') wharf = true
    }
  }
  const bridge =
    surface !== undefined ||
    (p.x > 9.18 && p.x < 13.19 && p.z > -20.91 && p.z < 0.76) ||
    wharf ||
    onLink(p) ||
    cycleArea(p) ||
    inside(p, worksOutline) ||
    (p.x > 262 && p.x < 284 && p.z > -54 && p.z < 22) ||
    onBridge(p)
  if (trailGround(p) >= 0) return true
  if (
    p.z > 91 &&
    ((Math.abs(p.x - 98) < 17.8 && Math.abs(p.z - 157) < 5.6) ||
      (Math.abs(p.x - 151) < 18 && Math.abs(p.z - 168) < 7) ||
      Math.hypot(p.x - 197, p.z - 175) < 10.3 ||
      (p.x > 151 && p.x < 232 && p.z > 96 && p.z < 142))
  )
    return false
  if (p.x < -134 && p.x > -251 && p.z < -66 && ridgeY(p.x, p.z) > 0.24) return false
  if (
    p.x > 50 &&
    p.z > 82 &&
    (Math.hypot(p.x - 79, p.z - 103) < 8.5 || (Math.abs(p.x - 115) < 15.56 && Math.abs(p.z - 102) < 11.5))
  )
    return false
  if (
    !bridge &&
    !inside(p, east) &&
    !inside(p, west) &&
    !inside(p, farmOutline) &&
    !inside(p, beachOutline) &&
    !banks.some((b) => inside(p, b))
  )
    return false
  if (rotaries.some((n) => dist(p, n.center) < 3.02)) return false
  if (inJunction(p) && Math.abs(p.x + 60) > 3.96) return false
  if (Math.abs(p.z + 136) < 3.22 && p.x > -118 && p.x < -2 && Math.abs(p.x + 60) > 3.74) return false
  for (const l of w.lots) {
    if (Math.abs(l.x - p.x) > size(l) * 0.71 + 0.12 || Math.abs(l.z - p.z) > size(l) * 0.71 + 0.12) continue
    const q = local(l, p)
    if (isSite(l.kind)) continue
    if (isGreen(l)) {
      if (
        l.kind === 'garden' &&
        Math.hypot(q.x + 0.61, q.z * 1.2) < 6.01 &&
        Math.abs(q.x - 1.24 - q.z * 0.4) > 0.68
      )
        return false
      if (l.kind === 'park' && Math.hypot(q.x, q.z) < 1.74) return false
      continue
    }
    if (room(l) && dwelling(l)) {
      let door = false
      for (let i = 0; i < unitCount(l); i++) {
        const e = entrance(l, i)
        if (q.z > e.z + 0.11 && Math.abs(q.x - e.x) < 0.61) door = true
      }
      if (door) continue
    } else if (room(l) && q.z > depth(l) + 0.13 && Math.abs(q.x) < 0.81) continue
    const side = size(l) * 0.48
    if (Math.abs(q.x) < side && Math.abs(q.z) < side) return false
  }
  const y = surface ?? cityGround(p)
  if (obstacles.hit(p, y)) return false
  const car = w.coupe
  if (car?.owned && Math.abs(car.y - y) < 1.3 && dist(car, p) < 1.5) {
    const q = localPoint(p, car, car.a)
    if (Math.abs(q.x) < 1.06 && Math.abs(q.z) < .7) return false
  }
  for (const c of w.cars) {
    if (Math.abs(c.x - p.x) > 3 || Math.abs(c.z - p.z) > 3 || Math.abs(c.y - y) > 1.3) continue
    const dx = p.x - c.x,
      dz = p.z - c.z
    if (
      Math.abs(dx * cos(c.a) - dz * sin(c.a)) < fleet[c.kind][1] / 2 + 0.2 &&
      Math.abs(dx * sin(c.a) + dz * cos(c.a)) < 0.83
    )
      return false
  }
  return true
}
// Store only solid objects at pedestrian height, once per map. Nearby poles,
// rails, station halls and tree trunks use their oriented footprint.
export class BlockGrid {
  // Movable street furniture is rebuilt separately from the static island.
  overlay?: BlockGrid
  private minX = Infinity
  private minZ = Infinity
  private maxX = -Infinity
  private maxZ = -Infinity
  cells = new Map<number, number[][]>()
  constructor(k?: Kit) {
    if (!k) return
    for (const b of k.buckets.values()) {
      if (!['b', 'c', 'round', wood].includes(b.kind)) continue
      for (let j = 0; j < b.mat.length; j += 16) {
        const m = b.mat,
          x = m[j + 12],
          y = m[j + 13],
          z = m[j + 14],
          w = Math.hypot(m[j], m[j + 2]),
          d = Math.hypot(m[j + 8], m[j + 10]),
          h = Math.abs(m[j + 5])
        if (
          y + h / 2 < 0.43 ||
          y - h / 2 > 3.34 ||
          h < 0.31 ||
          w < 0.01 ||
          Math.max(w, d) > 19 ||
          Math.min(w, d) > 9
        )
          continue
        if (Math.abs(y - 0.35) < 0.005 && w > 1) continue
        const s = [x, z, y, h / 2, w / 2 + 0.15, d / 2 + 0.15, m[j] / w, m[j + 2] / w]
        const r = Math.hypot(w, d) / 2 + 0.38
        this.minX = Math.min(this.minX, x - r)
        this.minZ = Math.min(this.minZ, z - r)
        this.maxX = Math.max(this.maxX, x + r)
        this.maxZ = Math.max(this.maxZ, z + r)
        for (let u = Math.floor((x - r) / 4); u <= Math.floor((x + r) / 4); u++)
          for (let v = Math.floor((z - r) / 4); v <= Math.floor((z + r) / 4); v++) {
            const key = u + 500 * v
            if (!this.cells.has(key)) this.cells.set(key, [])
            this.cells.get(key)!.push(s)
          }
      }
    }
  }
  hit(p: Point, y: number, extra = 0) {
    return this.intersects(p, p, y, extra)
  }
  // Test the complete step against each oriented footprint. The separating
  // axes are the two local box axes and the normal of the walking segment.
  intersects(a: Point, b: Point, y: number, extra: number) {
    // Most residents walk far from the editable roads. Skip the second
    // grid entirely unless a step overlaps its bounding rectangle.
    const layer = this.overlay
    if (
      layer &&
      Math.max(a.x, b.x) >= layer.minX &&
      Math.min(a.x, b.x) <= layer.maxX &&
      Math.max(a.z, b.z) >= layer.minZ &&
      Math.min(a.z, b.z) <= layer.maxZ &&
      layer.intersects(a, b, y, extra)
    )
      return true
    const dx = (b.x - a.x) / 2,
      dz = (b.z - a.z) / 2
    const right = Math.floor(Math.max(a.x, b.x) / 4)
    const bottom = Math.floor(Math.max(a.z, b.z) / 4)
    for (let u = Math.floor(Math.min(a.x, b.x) / 4); u <= right; u++)
      for (let v = Math.floor(Math.min(a.z, b.z) / 4); v <= bottom; v++) {
        const items = this.cells.get(u + 500 * v)
        if (!items) continue
        for (const [x, z, h, r, w, d, c, s] of items) {
          if (h - r >= y + 0.98 || h + r <= y + 0.24) continue
          const rx = a.x + dx - x,
            rz = a.z + dz - z
          const along = Math.abs(dx * c + dz * s),
            across = Math.abs(dz * c - dx * s)
          if (Math.abs(rx * c + rz * s) >= w + extra + along) continue
          if (Math.abs(rz * c - rx * s) >= d + extra + across) continue
          if (Math.abs(rx * dz - rz * dx) <= (w + extra) * across + (d + extra) * along) return true
        }
      }
    return false
  }
}
export class Street {
  mode: StreetMode = 'walk'
  x = 0
  z = 0
  y = 1.12
  yaw = 0
  pitch = 0.035
  glance = 0
  sitting = false
  steps = 0
  nearby: Lot | null = null
  unit = 0
  hall = false
  stationDoor?: { gate: Gate; lift: boolean }
  bridgeDoor?: (typeof bridges)[number]
  guide?: {
    gate?: Gate
    bridge?: string
    out: boolean
    route: Landing[]
    clock: number
    body: { x: number; y: number; z: number; speed: number; a: number; walk: number; action: string }
  }
  rideStation(gate: Gate, out = true, lift = false) {
    const route = skyway(gate, -1, 2, out, lift)
    if (!out && !lift && gate.station === 4) route.splice(0, 2)
    this.beginGuide(route, out, gate)
  }
  crossRoad(b: (typeof bridges)[number], origin: Point = this, yaw = this.yaw) {
    const { from, route } = crossOnFoot(b, origin, yaw)
    const start = origin === this ? { x: this.x, z: this.z } : from
    this.beginGuide([{ ...start, level: 0.24 }, ...route], true, undefined, b.name)
  }
  private beginGuide(route: Landing[], out: boolean, gate?: Gate, bridge?: string) {
    const start = route.shift()!,
      to = route[0]
    const body = {
      x: start.x,
      y: start.level,
      z: start.z,
      a: Math.atan2(start.z - to.z, to.x - start.x),
      speed: 0,
      walk: 0,
      action: bridge ? '前往天桥直梯' : out ? '站台 · 准备出站' : '正在进站',
    }
    this.guide = { gate, bridge, out, route, body, clock: this.w.t }
    this.bridgeDoor = undefined
    this.w.walker = null
    this.nearby = null
    this.stationDoor = undefined
    this.x = start.x
    this.z = start.z
    this.y = start.level + 0.885
    this.yaw = body.a - pi / 2
    this.pitch = 0.133
    this.glance = 0
  }
  get stationText() {
    const q = this.guide
    return q
      ? (q.gate ? stops[q.gate.station].name : q.bridge) +
          ' · ' +
          (!q.route.length ? '站台候车' : !this.w.speed ? '已暂停' : q.body.action)
      : ''
  }
  private guideStep(dt: number) {
    const g = this.guide!,
      p = g.body
    if (!g.route.length) return
    let elapsed = clamp(this.w.t - g.clock, 0, 0.65)
    g.clock = this.w.t - elapsed
    while (elapsed > 1e-6 && g.route.length) {
      const h = Math.min(0.04, elapsed)
      g.clock += h
      if (stationStep(p, g.route[0], h, g.clock) === 1) g.route.shift()
      elapsed -= h
    }
    this.x = p.x
    this.z = p.z
    this.y = p.y + 0.885 + 0.008 * Math.sin(p.walk)
    // Turn towards the bridge during the ascent instead of looking out
    // through the back of the lift until the first step on the deck.
    const next = g.route[1]
    const facing =
      g.bridge && g.route[0]?.shaft && next && p.y > 1 ? Math.atan2(p.z - next.z, next.x - p.x) : p.a
    const a = facing - pi / 2 - this.yaw + this.glance
    this.yaw += Math.atan2(sin(a), cos(a)) * (1 - Math.exp(-dt * 8.4))
    this.glance *= Math.exp(-dt * 0.435)
    if (!g.route.length && g.out) {
      this.guide = undefined
      this.w.walker = this
      this.glance = 0
      this.scan()
    }
  }
  terminal() {
    this.w.rooms.player = null
    this.w.mount(null)
    this.w.walker = null
    this.car = null
    this.sitting = false
    this.building = this.nearby = null
    this.mode = 'inside'
    this.hall = true
    this.x = 288.2
    this.y = 5.61
    this.z = -15.9
    this.pitch = 0.029
    this.yaw = -pi / 2
  }
  upstairs = false
  building: Lot | null = null
  car: Car | null = null
  constructor(
    public w: Simulation,
    public blocks: BlockGrid,
  ) {}
  walk(origin: Point) {
    this.hall = false
    this.w.rooms.player = null
    this.w.mount(null)
    this.car = null
    this.sitting = false
    this.mode = 'walk'
    this.building = null
    let best = Infinity
    const zone = this.w.lots.find((l) => isSite(l.kind) && dist(origin, l) < size(l) * 0.57)
    if (zone && canWalk(origin, this.w, this.blocks)) {
      this.x = origin.x
      this.z = origin.z
      this.yaw = lotAngle(zone)
      best = 0
    } else if (inDistrict(origin) || (near(origin, tideBridge, 5) && openBridge(this.w))) {
      // A click on a planter, lamp or pier still lands beside it. This
      // also works on a completely empty island with no traffic graph.
      for (const radius of [0, 0.54, 1.26, 2.71, 4.85]) {
        const count = radius ? 12 : 1
        for (let i = 0; i < count; i++) {
          const a = (2 * pi * i) / count
          const p = { x: origin.x + radius * cos(a), z: origin.z + radius * sin(a) }
          if (districtSurface(p, this.w) == null || !canWalk(p, this.w, this.blocks)) continue
          this.x = p.x
          this.z = p.z
          this.yaw = near(p, tideBridge, 5) ? sampleAt(tideBridge, nearest(p, tideBridge).d).a - pi / 2 : 0
          best = 0
          break
        }
        if (!best) break
      }
    } else if (
      cycleArea(origin) ||
      inside(origin, worksOutline) ||
      onLink(origin) ||
      inside(origin, farmOutline) ||
      inside(origin, beachOutline) ||
      trailGround(origin) >= 0
    ) {
      const start = canWalk(origin, this.w, this.blocks)
        ? origin
        : cycleArea(origin)
          ? { x: 396, z: -231.3 }
          : origin.x > 330
            ? { x: 430, z: -332 }
            : origin.x < 0
              ? { x: -310, z: 0 }
              : { x: 95, z: 94 }
      this.x = start.x
      this.z = start.z
      this.yaw = 0
      best = 0
    }
    if (best > 0)
      for (const e of this.w.network?.edges ?? edges) {
        if (e.raised || through(e.a, e.b)) continue
        const fractions = [0.25, 0.36, 0.55, 0.73]
        if (e.custom) fractions.unshift(clamp(nearest(origin, e).d, 5.75, e.span - 5.75) / e.span)
        for (const i of fractions)
          for (const j of [-1, 1]) {
            const { x, z, a: angle } = sampleAt(e, e.span * i, j * 3.88)
            const d = dist(origin, { x, z })
            if (d >= best || !canWalk({ x, z }, this.w, this.blocks)) continue
            best = d
            this.x = x
            this.z = z
            this.yaw = angle - pi / 2
          }
      }
    this.pitch = 0.018
    this.y = ground(this, this.w) + 0.891
    this.w.walker = this
    this.scan()
  }
  arrive(l: Lot, index = 0) {
    if (!room(l)) return
    this.w.mount(null)
    this.w.walker = null
    this.car = null
    this.mode = 'inside'
    this.sitting = false
    this.hall = false
    this.building = l
    this.nearby = null
    this.upstairs = false
    this.unit = index % unitCount(l)
    this.w.rooms.player = { l, seat: -1, unit: this.unit }
    this.w.rooms.message = ''
    const e = entrance(l, this.unit)
    Object.assign(this, street(l, e.x, e.z - 0.52))
    this.yaw = lotAngle(l) + (dwelling(l) ? -0.24 * unit(l, this.unit).mirror : 0.148)
    this.pitch = 0.087
    this.y = dwelling(l) ? 1.109 : 1.18
    const dog = this.w.pets.at(l, this.unit)
    if (dog) this.facePet(dog)
  }
  facePet(point = play) {
    const l = this.building
    if (!l || !dwelling(l) || this.upstairs) return
    const u = unit(l, this.unit)
    const aim = street(l, u.x + u.mirror * point.x, u.front - point.back)
    const dx = this.x - aim.x,
      dz = this.z - aim.z
    this.yaw = Math.atan2(dx, dz)
    this.pitch = Math.min(1.05, Math.atan2(this.y - 0.44, Math.hypot(dx, dz)))
  }
  leave() {
    const l = this.building
    if (!l) return
    this.sitting = false
    const e = entrance(l, this.unit)
    this.w.rooms.player = null
    this.w.rooms.message = ''
    const p = street(l, e.x, e.z + 0.58)
    if (!canWalk(p, this.w, this.blocks)) this.walk(p)
    else {
      Object.assign(this, p)
      this.mode = 'walk'
      this.w.walker = this
      this.building = null
      this.y = ground(this, this.w) + 0.89
      this.yaw = lotAngle(l) + pi
      this.pitch = 0.014
      this.scan()
    }
  }
  stairs() {
    const l = this.building
    if (!l || !dwelling(l)) return
    const u = unit(l, this.unit)
    if (this.sitting) this.sit()
    this.upstairs = !this.upstairs
    Object.assign(this, street(l, u.x, u.front - (this.upstairs ? 1.14 : 1.21)))
    this.y = this.upstairs ? 2.964 : 1.105
    this.yaw = lotAngle(l)
    this.pitch = 0.116
    this.w.rooms.message = ''
  }
  sit() {
    const l = this.building!
    const player = this.w.rooms.player!
    const seat = this.w.rooms.free(l, this.unit)
    if (!this.sitting && seat < 0) {
      this.w.rooms.message = '暂时满座，请稍候'
      return
    }
    this.sitting = !this.sitting
    player.seat = this.sitting ? seat : -1
    if (dwelling(l)) {
      this.upstairs = false
      const a = unit(l, this.unit),
        h = homeSeat(l, this.unit, seat)
      Object.assign(this, street(l, this.sitting ? h.x : a.x, this.sitting ? h.z : a.front - 1.25))
      this.y = this.sitting ? 0.941 : 1.097
      this.yaw = lotAngle(l) + (this.sitting ? h.a - pi / 2 : 0)
      this.pitch = 0.14
      return
    }
    const x = l.kind === 'library' ? [-4.41, -2.16, 2.16, 4.41][seat] : seat === 0 ? -1.77 : 1.77
    Object.assign(this, street(l, this.sitting ? x : 0, depth(l) - (this.sitting ? 1.53 : 1.79)))
    this.y = this.sitting ? 0.973 : 1.098
    this.yaw = lotAngle(l) + pi
    this.pitch = this.sitting ? 0.126 : 0.023
  }
  scan() {
    this.bridgeDoor = nearestBridge(this, this.w.network)
    this.stationDoor = undefined
    for (const gate of gates) {
      const s = stops[gate.station]
      if (Math.abs(s.x - this.x) > 72 || Math.abs(s.z - this.z) > 30) continue
      if (gate.station === 4 && dist(this, { x: riverbank.x, z: riverbank.z + riverbank.run + 1.34 }) < 2.65)
        this.stationDoor = { gate, lift: false }
      else if (dist(this, gateLayout(gate).p) < 2.33) this.stationDoor = { gate, lift: true }
      if (this.stationDoor) break
    }
    this.nearby = null
    let best = 3.55
    for (const l of this.w.lots)
      if (room(l)) {
        if (Math.abs(l.x - this.x) > 12 || Math.abs(l.z - this.z) > 12) continue
        for (let j = 0; j < unitCount(l); j++) {
          const e = entrance(l, j),
            d = dist(street(l, e.x, e.z + 0.23), this),
            q = local(l, this)
          if (d < best && q.z > e.z - 0.3) {
            this.nearby = l
            this.unit = j
            best = d
          }
        }
      }
  }
  pilot() {
    const c = this.w.coupe
    this.w.mount(null)
    this.w.walker = this.w.rooms.player = null
    this.mode = 'drive'
    c.active = true
    this.glance = 0
    this.pitch = c.cockpit ? .07 : .34
    this.step(0, new Set())
  }
  dismount() {
    const c = this.w.coupe
    if (c.bay < 0) return false
    this.close()
    this.walk(c)
    // Try both doors. If the neighbouring stall is too close, use the
    // pedestrian side of the aisle instead of spawning inside a parked car.
    for (const u of [0,-1.37,-2.14]) for (const v of [-.86,.86,0]) {
      const p = offset(c,c.a,u,v)
      if (!canWalk(p,this.w,this.blocks)) continue
      Object.assign(this,p,{y:ground(p,this.w)+.89,yaw:c.a+pi/2})
      this.scan()
      return true
    }
    return true
  }
  drive(c: Car) {
    if (this.w.reserved(c)) return
    this.sitting = false
    this.nearby = this.building = null
    this.hall = false
    this.car = c
    this.mode = 'drive'
    this.w.walker = null
    this.w.mount(c)
    this.pitch = 0.027
    this.glance = 0
    this.step(0, new Set())
  }
  look(dx: number, dy: number) {
    if (this.guide?.route.length) this.glance = clamp(this.glance - dx * 0.0048, -2, 2)
    else if (this.car || this.w.coupe?.active) this.glance = clamp(this.glance - dx * 0.0048, -1.25, 1.25)
    else this.yaw -= dx * 0.0048
    this.pitch = clamp(this.pitch + dy * 0.0043, -0.98, 1.05)
  }
  before(keys: Set<string>) {
    const c = this.w.coupe
    if (c?.active) {
      const held = (k: string, alt: string) => Number(keys.has(k) || keys.has(alt))
      c.gas = held('KeyW','ArrowUp') - held('KeyS','ArrowDown')
      c.wheel = held('KeyA','ArrowLeft') - held('KeyD','ArrowRight')
      c.handbrake = !!held('ShiftLeft','ShiftRight')
      return
    }
    this.w.throttle = keys.has('KeyS') ? -1 : keys.has('KeyW') ? 1 : 0
    if (this.w.throttle) this.w.cruise = false
  }
  step(dt: number, keys: Set<string>) {
    if (this.guide) {
      this.guideStep(dt)
      return
    }
    if (this.w.coupe?.active) {
      const c = this.w.coupe
      this.glance *= Math.exp(-dt * 2)
      this.yaw = c.a - pi / 2 + this.glance
      let reach = c.cockpit ? -.16 : 3.72
      if (!c.cockpit) {
        while (reach > 1.2 && this.blocks.intersects(c,offset(c,this.yaw+pi/2,-reach,0),c.y+.95,.14))
          reach -= .32
      }
      this.x = c.x + sin(this.yaw)*reach
      this.z = c.z + cos(this.yaw)*reach
      this.y = c.y + (c.cockpit ? .74 : .75+reach*.42) - reach * sin(c.slope)
      return
    }
    if (this.car) {
      const c = this.car,
        bus = [2, 11, 13].includes(c.kind)
      this.glance *= Math.exp(-dt * 2)
      this.yaw = c.a - pi / 2 + this.glance
      const length = fleet[c.kind][1],
        nose = bus ? length * 0.5 - 0.38 : c.kind === 3 || c.kind === 10 ? 0.825 : 0.124
      this.x = c.x + nose * cos(c.a) - 0.169 * sin(c.a)
      this.z = c.z - nose * sin(c.a) - 0.169 * cos(c.a)
      this.y = c.y + (bus ? 1.19 : 0.858) + nose * Math.sin(c.slope)
      return
    }
    if (this.sitting) return
    const key = (s: string) => Number(keys.has(s))
    const v = key('KeyW') - key('KeyS'),
      u = key('KeyD') - key('KeyA')
    this.yaw += dt * 1.91 * (key('ArrowLeft') - key('ArrowRight'))
    if (!(u || v)) return
    const amount =
      (dt * (this.building ? 1.04 : keys.has('ShiftLeft') || keys.has('ShiftRight') ? 3.67 : 1.84)) /
      Math.hypot(u, v)
    const count = Math.max(1, Math.ceil(amount / 0.091))
    const dx = ((u * cos(this.yaw) - v * sin(this.yaw)) * amount) / count,
      dz = ((-u * sin(this.yaw) - v * cos(this.yaw)) * amount) / count
    const test = (x: number, z: number) => {
      if (this.hall) {
        const d = Math.abs(z + 16)
        if (x < 284.56 || x > 300.7 || d > 11.45) return false
        if (
          (d > 1.54 && Math.abs(x - 290.19) < 0.927) ||
          (d > 3.14 && d < 10.68 && (Math.abs(x - 294.62) < 0.63 || Math.abs(x - 297.675) < 0.63))
        )
          return false
        if (Math.abs(x - 299.05) < 0.73 && Math.abs(d - 0.95) < 0.42) return false
        if (Math.abs(d - 4) < 0.69 && (Math.abs(x - 286.96) < 0.7 || Math.abs(x - 299.48) < 0.7)) return false
        return true
      }
      if (this.building) {
        const q = local(this.building, { x, z })
        return walkable(this.building, q.x, q.z, this.unit, this.upstairs)
      }
      return canWalk({ x, z }, this.w, this.blocks)
    }
    for (let n = 0; n < count; n++) {
      if (test(this.x + dx, this.z)) this.x += dx
      if (test(this.x, this.z + dz)) this.z += dz
    }
    this.steps += amount * 7.8
    if (this.hall) return
    if (!this.building) {
      this.y = lerp(this.y, ground(this, this.w) + 0.89 + 0.016 * sin(this.steps), 1 - Math.exp(-dt * 27))
      this.scan()
    }
  }
  close() {
    if (this.w.coupe?.active) {
      this.w.coupe.cancel(this.w)
      this.w.coupe.active = false
    }
    this.w.rooms.player = null
    this.w.walker = null
    this.w.mount(null)
  }
  get roadName() {
    const c = this.car
    if (!c) return ''
    if (c.turn >= 0) return '通过路口'
    if (onExpress(c) && c.run < lead - 1)
      return (isSlip(c.from, c.to) ? '已选匝道' : '直行') + ' · D 匝道  ↑ 直行'
    if (onExpress(c) && c.run < len(c.from, c.to) - 20)
      return isSlip(c.from, c.to) ? '青岚立交 · 匝道' : '青岚立交 · 主线'
    const can = choices(c)
    const arrow = (id: keyof typeof can, label: string) =>
      can[id] ? (can[id] === c.next ? '【' + label + '】' : label) : ''
    return [
      between(c.from, c.to)?.rapid ?? '',
      arrow('left', 'A 左'),
      arrow('straight', '↑ 直'),
      arrow('right', 'D 右'),
      arm(c.to) >= 0 ? arrow('ramp', 'R 匝道') : '',
    ]
      .filter(Boolean)
      .join(' ')
  }
}
export function cabin(k: Kit, s: Street) {
  const c = s.car!
  k.at(s.x, s.y, s.z, c.a).grade(c.slope)
  const wheel = 0x243441,
    tint = 0x4a5a69
  k.add('round', 0.57, -0.428, 0.156, 0.69, 0.25, 1.36, ink)
  k.box(0.55, -0.297, 0.16, 0.39, 0.024, 1.32, tint)
  k.box(0.395, -0.323, 0.156, 0.035, 0.026, 1.26, 0xc3d1c4)
  k.add('round', 1.056, -0.335, 0.16, 0.608, 0.086, 1.197, c.color)
  k.box(0.481, -0.227, -0.027, 0.205, 0.104, 0.381, wheel)
  // The dash gauge follows simulated speed. Two trim strips frame the vents.
  k.box(0.376, -0.214, -0.025, 0.008, 0.068, 0.304, 0x14242e)
  for (let n = 0; n < 15; n++) {
    const on = n < Math.round(c.speed * 1.25)
    const lit = on ? (n >= 11 ? 0xffac58 : 0x5bd7ce) : 0x37485a
    k.box(0.369, -0.213, 0.018 * (n - 8), 0.008, n % 5 ? 0.018 : 0.032, 0.011, lit, on ? 3 : 0)
  }
  for (const z of [-0.328, 0.314, 0.575]) {
    k.add('round', 0.322, -0.321, z, 0.07, 0.052, 0.174, 0x1a2730)
    for (let n = 0; n < 4; n++) k.box(0.284, -0.332 + 0.008 * n, z, 0.01, 0.003, 0.141, iron)
  }
  k.box(0.394, -0.262, 0.426, 0.024, 0.146, 0.213, ink)
  k.box(0.38, -0.257, 0.426, 0.01, 0.125, 0.195, 0x17313a)
  k.box(0.371, -0.259, 0.426, 0.009, 0.014, 0.157, 0x418695, 9)
  for (let i = 0; i < 3; i++) k.box(0.368, -0.274, 0.37 + i * 0.052, 0.008, 0.078, 0.009, 0x34545f)
  k.box(0.36, -0.226, 0.423, 0.006, 0.041, 0.009, 0x88dad3, 9)
  k.add('ring', 0.38, -0.266, 0, 0.314, 0.314, 1.34, wheel, 0, pi / 2, -0.23)
  k.add('c', 0.38, -0.266, 0, 0.104, 0.069, 0.11, wheel, 0, 0, 0, pi / 2)
  k.box(0.38, -0.264, 0, 0.036, 0.053, 0.28, wheel)
  for (let j of [-1, 1]) {
    const z = 0.15 + j * 0.633
    k.rod(0.71, -0.352, z, 0.354, 0.396, z, 0.069, wheel, 0, 'b')
    k.add('round', 0.643, -0.192, z + j * 0.129, 0.086, 0.098, 0.171, wheel)
    k.box(0.596, -0.19, z + j * 0.129, 0.008, 0.074, 0.145, 0x9bbdcc)
    k.box(0.59, -0.212, z + j * 0.129, 0.004, 0.029, 0.145, 0x61858e)
  }
}
