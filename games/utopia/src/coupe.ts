import { localPoint, offset, sampleAt } from './curves.ts'
import { DriveSurface, insideGarage } from './freeRoad.ts'
import { carLength } from './fleet.ts'
import { clamp, cos, dist, mod, pi, sin, TAU, type Point } from './math.ts'
import { garages, spaces } from './parking.ts'
import type { Simulation, Car } from './simulation.ts'

type Pose = Point & { y: number; a: number }
type Slot = (typeof spaces)[number]
export const bayPose = (s: Slot) => ({ ...sampleAt(s.stop, s.stop.span), y: 0.213 })
export const finishes = [0xf15b35, 0x18b8ae, 0xf4c350, 0x5081ff, 0x81356e]
function overlaps(p: Pose, c: Car, margin: number) {
  if (Math.abs(c.y - p.y) > 1.08 || Math.abs(c.x - p.x) > 7 || Math.abs(c.z - p.z) > 7) return false
  const d = c.a - p.a,
    u = Math.abs(cos(d)),
    v = Math.abs(sin(d))
  const l = carLength(c.kind) / 2,
    b = l > 1.4 ? 0.67 : 0.57
  const a = localPoint(c, p, p.a),
    q = localPoint(p, c, c.a)
  return (
    Math.abs(a.x) < 0.85 + l * u + b * v + margin &&
    Math.abs(a.z) < 0.46 + l * v + b * u + margin &&
    Math.abs(q.x) < l + 0.85 * u + 0.46 * v + margin &&
    Math.abs(q.z) < b + 0.85 * v + 0.46 * u + margin
  )
}
function obstacle(w: Simulation, p: Pose) {
  for (const c of w.cars) if (overlaps(p, c, 0.09)) return '前后有车'
  for (const person of w.people) {
    if (
      person.hidden ||
      person.cab ||
      Math.abs(person.y - p.y) > 1.1 ||
      Math.abs(person.x - p.x) > 1.6 ||
      Math.abs(person.z - p.z) > 1.6
    )
      continue
    const q = localPoint(person, p, p.a)
    if (Math.abs(q.x) < 1.2 && Math.abs(q.z) < 0.8) return '请礼让行人'
  }
  return ''
}

export class Coupe {
  x = 0
  y = 0.213
  z = 0
  a = 0
  slope = 0
  steer = 0
  speed = 0
  color = finishes[0]
  braking = false
  owned = false
  active = false
  cockpit = false
  bay = -1
  distance = 0
  parks = 0
  stamps: string[] = []
  message = ''
  road = ''
  gas = 0
  wheel = 0
  private surface?: DriveSurface
  private clear(w: Simulation) {
    if (this.bay >= 0) w.parking.taken.delete(spaces[this.bay])
    this.bay = -1
  }
  private dock(w: Simulation, slot: Slot) {
    this.cancel(w)
    this.occupy(w)
    this.clear(w)
    this.owned = true
    this.bay = spaces.indexOf(slot)
    w.parking.taken.add(slot)
    Object.assign(this, bayPose(slot), { slope: 0 })
    this.stop()
    this.road = slot.garage.name + '停车场'
  }
  stop() {
    this.speed = this.steer = this.gas = this.wheel = 0
    this.braking = this.handbrake = false
    this.message = ''
  }
  garage(w: Simulation, which = 0) {
    const free = spaces.find(
      (s) => s.garage === garages[which] && !w.parking.taken.has(s) && !obstacle(w, bayPose(s)),
    )
    if (!free) return false
    this.dock(w, free)
    return true
  }
  assist?: { slot: Slot; phase: 'back' | 'exit' | 'in' | 'park'; d: number }
  private busy?: Slot['garage']
  private occupy(w: Simulation, g?: Slot['garage']) {
    if (this.busy === g) return true
    if (g && w.parking.active.has(g)) return false
    if (this.busy) w.parking.active.delete(this.busy)
    this.busy = g
    if (g) w.parking.active.add(g)
    return true
  }
  get nearby() {
    return garages.find((g) => dist(g.p, this) < g.finish - g.mid + 8)
  }
  queued = false
  park(w: Simulation) {
    if (this.assist || this.queued) {
      this.cancel(w)
      return '已切回手动驾驶'
    }
    if (Math.abs(this.speed) > 3.5) return '请减速至 12 km/h 以下'
    if (this.bay >= 0) {
      const s = spaces[this.bay]
      if (!this.occupy(w, s.garage)) {
        this.queued = true
        return (this.message = '有车出入 · 已排队出库')
      }
      this.assist = { slot: s, phase: 'back', d: s.stop.span }
      this.clear(w)
      this.stop()
      return '自动出库'
    }
    const g = this.nearby
    if (!g) return '请前往蓝色 P 停车场'
    const bays = spaces.filter((s) => s.garage === g && !w.parking.taken.has(s))
    if (!bays.length) return '车位已满'
    const dock = bays.find((s) => dist(this, bayPose(s)) < 0.72 && Math.cos(this.a - bayPose(s).a) > 0.84)
    if (dock) {
      this.dock(w, dock)
      this.parks++
      return '泊车完成 · 可以下车'
    }
    const s = bays[Math.floor(bays.length / 2)]
    const entrance = sampleAt(s.incoming, 0)
    if (dist(this, entrance) > 1.7 || cos(this.a - entrance.a) < 0.72)
      return '沿右车道靠近蓝色 P 入口，或手动停进空位'
    if (!this.occupy(w, g)) return '有车出入，请稍候'
    this.stop()
    this.assist = { slot: s, phase: 'in', d: 0 }
    w.parking.taken.add(s)
    return '自动入库'
  }
  cancel(w: Simulation) {
    this.queued = false
    const a = this.assist
    if (a && (a.phase === 'in' || a.phase === 'park')) w.parking.taken.delete(a.slot)
    this.assist = undefined
    this.stop()
    if (this.bay >= 0 || !insideGarage(this, this.y, 0.92)) this.occupy(w)
  }
  private maneuver(w: Simulation, dt: number) {
    const m = this.assist!
    const { slot: s, phase } = m
    const path = phase === 'in' ? s.incoming : phase === 'exit' ? s.exit : s.stop
    if (
      phase === 'exit' &&
      path.span - m.d < 4.35 &&
      path.span - m.d > 4.1 &&
      w.cars.some(
        (c) =>
          !c.parking &&
          c.from === s.garage.from &&
          c.to === s.garage.to &&
          c.run > s.garage.finish - 11.5 &&
          c.run < s.garage.finish + 3.8,
      )
    ) {
      this.message = '等待汇入车流'
      this.speed = 0
      return
    }
    const sign = phase === 'back' ? -1 : 1
    const v = sign < 0 ? 1.24 : 2.12
    const d = clamp(m.d + dt * v * sign, 0, path.span)
    const target = sampleAt(path, d)
    const gap = dist(target, this),
      u = gap ? Math.min(1, (dt * v) / gap) : 1
    const a = this.a + clamp(mod(target.a - this.a + pi, TAU) - pi, -dt * 2, dt * 2)
    const p = { x: this.x + (target.x - this.x) * u, z: this.z + (target.z - this.z) * u, y: this.y, a }
    if (!this.move(w, p)) {
      this.speed = 0
      return
    }
    this.speed = sign * v
    this.steer = 0
    if (u < 0.9999) return
    m.d = d
    if (sign < 0 ? d > 0 : d < path.span) return
    if (phase === 'in') {
      m.phase = 'park'
      m.d = 0
    } else if (phase === 'back') {
      m.phase = 'exit'
      m.d = 0
    } else {
      this.assist = undefined
      this.occupy(w)
      if (phase === 'park') {
        this.dock(w, s)
        this.parks++
        this.message = '泊车完成 · 可以下车'
      } else {
        this.stop()
        this.a = s.garage.p.a
        this.message = '出库完成 · 按加速起步'
      }
    }
  }
  private move(w: Simulation, p: Pose) {
    const ground = (this.surface ??= new DriveSurface(w.network)).footprint(p)
    if (!ground) {
      this.message = '道路边界 · 请反向调整'
      return false
    }
    this.message = obstacle(w, p)
    if (this.message) return false
    if (!this.assist && !this.occupy(w, insideGarage(p, p.y, 0.89)?.g)) {
      this.message = '停车场有车出入'
      return false
    }
    this.distance += dist(this, p)
    this.road = ground.name
    Object.assign(this, p, { y: ground.y, slope: ground.slope })
    return true
  }
  // Acquire the aisle as soon as the previous driver has released it.
  // A complete simulation tick may otherwise give the turn to another NPC.
  wake(w: Simulation) {
    if (!this.queued || w.parking.active.has(spaces[this.bay].garage)) return
    this.queued = false
    this.park(w)
  }
  private unattended = 0
  tick(w: Simulation, elapsed: number) {
    // Leaving street view should never leave an obstacle across a junction.
    // Allow a short return window, then relocate to the closest vacant bay.
    if (!this.active) {
      if (!this.owned || this.bay >= 0) return
      this.unattended += elapsed
      if (this.unattended >= 15) {
        const order = garages.map((g, index) => ({ index, d: dist(g.p, this) })).sort((a, b) => a.d - b.d)
        if (!order.some((g) => this.garage(w, g.index))) {
          this.cancel(w)
          this.occupy(w)
          this.owned = false
        }
        this.unattended = 0
      }
      return
    }
    this.unattended = 0
    if (this.queued) return
    const count = Math.ceil(elapsed / 0.02),
      dt = elapsed / count
    for (let i = 0; i < count; i++) {
      if (this.assist) {
        this.maneuver(w, dt)
        continue
      }
      if (this.bay >= 0 && this.gas > 0) {
        this.message = '车头朝内 · P 出库或按 S 倒车'
        continue
      }
      const speed = Math.abs(this.speed)
      const target = this.wheel * Math.min(0.67, 1.8 / (speed + 0.35))
      this.steer += clamp(target - this.steer, -dt * 3.9, dt * 3.9)
      const braking = this.speed * this.gas < 0
      this.braking = braking || this.handbrake
      if (!this.gas || this.braking) {
        this.speed -= Math.sign(this.speed) * Math.min(speed, dt * (this.handbrake ? 12 : braking ? 8 : 1.8))
      } else
        this.speed = clamp(
          this.speed + this.gas * dt * (this.gas > 0 ? 4.1 : 2.63),
          -3.6,
          this.busy ? 3.62 : 15,
        )
      if (!this.speed) continue
      const d = this.speed * dt,
        turn = (d * Math.tan(this.steer)) / 1.062
      const p = offset(this, this.a + turn / 2, d, 0)
      if (!this.move(w, { ...p, a: mod(this.a + turn + pi, TAU) - pi, y: this.y })) {
        this.speed = 0
        break
      }
      this.clear(w)
    }
  }
  handbrake = false
  blocksWalker(p: Pose, b: Point, t: number) {
    if (
      !this.owned ||
      this.bay >= 0 ||
      Math.abs(p.y - this.y) > 1.12 ||
      Math.abs(p.x - this.x) > 2 ||
      Math.abs(p.z - this.z) > 2
    )
      return false
    const q = localPoint({ x: p.x + (b.x - p.x) * t, z: p.z + (b.z - p.z) * t }, this, this.a)
    // A pedestrian already in the safety margin must still be able to leave.
    return Math.abs(q.x) < 1.1 && Math.abs(q.z) < 0.71 && dist(q, { x: 0, z: 0 }) < dist(p, this)
  }
  blocks(c: Car, dt: number) {
    if (
      !this.owned ||
      this.bay >= 0 ||
      Math.abs(c.x - this.x) > 7 ||
      Math.abs(c.z - this.z) > 7 ||
      Math.abs(this.y - c.y) > 1.1
    )
      return false
    const q = localPoint(this, c, c.a)
    if (q.x <= 0) return false
    // Project forward only. Inflating the whole body by the braking
    // distance can strand two drivers yielding to one another at a curb.
    const future = offset(c, c.a, dt * Math.max(1, c.speed + 0.32), 0)
    return overlaps(this, { ...c, ...future }, 0.045)
  }
  save() {
    const { x, y, z, a, bay, owned, color, parks, distance, stamps } = this
    return { x, y, z, a, bay, owned, color, parks, distance, stamps }
  }
  restore(w: Simulation, raw: unknown) {
    if (!raw || typeof raw !== 'object') return
    const s = raw as ReturnType<Coupe['save']>
    if (finishes.includes(s.color)) this.color = s.color
    if (Number.isSafeInteger(s.parks) && s.parks > 0) this.parks = s.parks
    if (Number.isFinite(s.distance) && s.distance > 0 && s.distance < 1e10) this.distance = s.distance
    if (Array.isArray(s.stamps))
      this.stamps = [
        ...new Set(s.stamps.filter((v) => typeof v === 'string' && /^[\u4e00-\u9fff]{1,12}$/.test(v))),
      ].slice(0, 16)
    if (s.owned !== true) return
    const slot = Number.isInteger(s.bay) ? spaces[s.bay] : undefined
    if (slot && !w.parking.taken.has(slot)) {
      this.dock(w, slot)
      return
    }
    if (!slot && [s.x, s.y, s.z, s.a].every(Number.isFinite) && Math.abs(s.a) <= TAU) {
      this.surface = new DriveSurface(w.network)
      const ground = this.surface.footprint(s)
      if (ground && !obstacle(w, s) && this.occupy(w, insideGarage(s, s.y, 0.89)?.g)) {
        Object.assign(this, {
          x: s.x,
          z: s.z,
          a: s.a,
          y: ground.y,
          slope: ground.slope,
          owned: true,
          road: ground.name,
        })
        return
      }
    }
    if (slot && this.garage(w, garages.indexOf(slot.garage))) return
    garages.some((_, i) => this.garage(w, i))
  }
}
