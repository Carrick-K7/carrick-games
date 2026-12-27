import { clockRate } from './math.ts'
import type { Simulation, Train, Person, Car } from './simulation.ts'
import { garages, spaces } from './parking.ts'
import { street } from './interiors.ts'
import { entrance } from './units.ts'
import { clock } from './math.ts'
import { record } from './routines.ts'
import { nodes } from './map.ts'

type Way = [number, number, number?]
type Phase =
  | 'idle'
  | 'pickup'
  | 'walk'
  | 'drive'
  | 'transfer'
  | 'wait'
  | 'rail'
  | 'bridge'
  | 'hall'
  | 'gate'
  | 'away'
export type Away = {
  id: number
  destination: '舟岚市'
  returnAt: number
  remaining: number
  vehicle: number
  slot: number
}
const bay = garages[0],
  east = garages[1]
const turn = nodes.find((n) => n.x === 99 && n.z === 44)!
// Only one narrated airport trip at a time. It borrows the actual resident,
// street vehicle, bay stall and eastbound service, never a duplicate actor.
export class AirportTrip {
  phase: Phase = 'idle'
  owner?: Person
  car?: Car
  train?: Train
  slot?: (typeof spaces)[number]
  pickup?: (typeof spaces)[number]
  get destination() {
    return this.pickup ?? this.slot
  }
  path: Way[] = []
  timer = 0
  returnAt = 0
  remaining = 0
  get indoor() {
    return this.phase === 'hall' || this.phase === 'gate' || (this.phase === 'bridge' && this.owner!.x >= 268)
  }
  get detail() {
    return this.phase === 'away'
      ? '舟岚市 · 预计 ' + clock(this.returnAt) + ' 返城'
      : this.owner?.action + ' · ' + this.owner?.dest
  }
  start(w: Simulation) {
    if (this.owner) return ''
    const p = w.people.find(
      (p) => p.age >= 18 && p.home && p.home.x > 117 && p.home.x < 121 && p.home.z > -68 && p.home.z < -63,
    )
    if (!p?.home) return '东麓联排住宅暂时没有住户'
    if (p.cab || p.ride) return '住户正在乘车，请在到站后再出发'
    const pool = w.cars.filter(
      (c) =>
        !c.ev &&
        !c.delivery &&
        !w.drivers.book[c.id].order &&
        c !== w.driver &&
        c.parking?.phase === 'park' &&
        c.parking.space.garage === east,
    )
    const s = spaces.find((s) => s.garage === bay && !w.parking.taken.has(s))
    if (!s) return '珊瑚湾车场暂时满位，请稍后再试'
    const parked = pool.find((c) => c.id === 56) ?? pool[0]
    const pickup = parked ? undefined : spaces.find((s) => s.garage === east && !w.parking.taken.has(s))
    const c = parked ?? (pickup && w.requestTransfer(east))
    if (!c) return '东麓车场暂时无法接车，请稍后再试'
    this.pickup = pickup
    if (pickup) w.parking.taken.add(pickup)
    this.slot = s
    w.parking.taken.add(s)
    this.car = c
    if (c.parking) c.parking.rest = 99999
    this.owner = p
    const e = entrance(p.home, p.id)
    w.rooms.drop(p)
    Object.assign(p, street(p.home, e.x, e.z + 0.18), {
      at: undefined,
      goal: undefined,
      route: [],
      hidden: false,
      y: 0.24,
      ox: 0,
      oz: 0,
    })
    this.path = [
      [p.x, -69.6],
      [124.9, -69.6],
      [125, -70.7],
      [133.3, -70.7],
      [133.3, -68.2],
    ]
    if (pickup) this.change(w, 'pickup', '步行至接车点', '东麓停车场', -3)
    else this.walkToCar(w, c)
    return ''
  }
  private walkToCar(w: Simulation, c: Car) {
    this.path.push([136.1, -68.2], [136.1, c.z], [c.x - 1.38, c.z])
    this.change(w, 'walk', '步行取车', '东麓停车场', -3)
  }
  goal(c: Car) {
    if (this.pickup) return c.to === east.from ? east.to : east.from
    return c.goal === turn ? bay.from : bay.to
  }
  get first() {
    return turn
  }
  change(w: Simulation, phase: Phase, action: string, dest: string, id: number) {
    const p = this.owner!
    this.phase = phase
    this.timer = 0
    p.action = action
    p.dest = dest
    p.speed = 0
    record(p, w.minutes, id, phase === 'wait' || phase === 'gate' || phase === 'away' ? 1 : 0)
  }
  release(w: Simulation) {
    if (this.pickup && this.car?.parking?.space !== this.pickup) w.parking.taken.delete(this.pickup)
    this.pickup = undefined
    if (this.slot && this.car?.parking?.space !== this.slot) w.parking.taken.delete(this.slot)
    if (this.car?.parking?.phase === 'park') this.car.parking.rest = 48
    this.owner = this.car = this.train = this.slot = undefined
    this.phase = 'idle'
    this.path = []
  }
  save(): Away | undefined {
    if (this.phase === 'away')
      return {
        id: this.owner!.id,
        vehicle: this.car!.id,
        slot: this.slot!.slot,
        destination: '舟岚市',
        returnAt: this.returnAt,
        remaining: this.remaining,
      }
  }
  restore(w: Simulation, a?: Away, traffic = false) {
    if (!a) return
    const p = w.people.find((p) => p.id === a.id)
    if (!p?.home || p.age < 18 || p.cab) return
    const saved = traffic
      ? w.cars.find(
          (c) =>
            c.id === a.vehicle &&
            !c.ev &&
            !c.delivery &&
            c.parking?.phase === 'park' &&
            c.parking.space.garage === bay &&
            c.parking.space.slot === a.slot,
        )
      : undefined
    const car =
      saved ??
      w.cars.find((c) => !c.ev && c.id === a.vehicle && c.parking?.space.garage === east) ??
      w.cars.find((c) => !c.ev && c.parking?.space.garage === east)
    const spot =
      saved?.parking?.space ??
      spaces.find((s) => s.garage === bay && s.slot === a.slot && !w.parking.taken.has(s)) ??
      spaces.find((s) => s.garage === bay && !w.parking.taken.has(s))
    if (!car || !spot) return
    w.parking.taken.delete(car.parking!.space)
    w.parking.reserve(car, spot, 99999)
    this.slot = spot
    this.car = car
    this.owner = p
    this.returnAt = a.returnAt
    this.remaining = a.remaining
    w.rooms.drop(p)
    Object.assign(p, {
      at: undefined,
      goal: undefined,
      route: [],
      hidden: true,
      x: 300,
      y: 4.67,
      z: -16,
      ox: 0,
      oz: 0,
    })
    this.change(w, 'away', '外出 · 预计 ' + clock(this.returnAt) + ' 返城', '舟岚市', -9)
  }
  tick(w: Simulation, dt: number) {
    const p = this.owner
    if (!p) return
    this.timer += dt
    const c = this.car!
    const ride = (a: Car | Train) => {
      p.x = a.x
      p.z = a.z
      p.a = a.a
      p.y = a.y + 0.42
      p.hidden = true
      p.speed = a.speed
      p.ox = p.oz = 0
    }
    if (this.path.length) {
      const [x, z, y = 0.24] = this.path[0],
        dx = x - p.x,
        dz = z - p.z,
        dy = y - p.y
      const d = Math.hypot(dx, dz, dy)
      const f = Math.min(1, (dt * 1.09) / Math.max(0.0001, d))
      if (d > 0.001) p.a = Math.atan2(-dz, dx)
      p.x += dx * f
      p.z += dz * f
      p.y += dy * f
      p.walk += d * f * 6.9
      p.speed = 1.09
      if (f === 1) this.path.shift()
      return
    }
    p.speed = 0
    switch (this.phase) {
      case 'pickup':
        if (c.parking?.phase === 'park' && c.parking.space === this.pickup) {
          this.pickup = undefined
          c.parking.rest = 99999
          this.walkToCar(w, c)
        } else p.action = '等待车辆驶入东麓停车场'
        break
      case 'walk':
        this.change(w, 'drive', '驾车前往车站', '珊瑚湾停车场', -4)
        c.parking!.rest = 0
        ride(c)
        break
      case 'drive':
        ride(c)
        if (c.parking?.phase === 'park' && c.parking.space === this.slot) {
          c.parking.rest = 99999
          p.hidden = false
          p.x = c.x - 1.3
          p.y = 0.24
          this.change(w, 'transfer', '步行换乘', '珊瑚湾站', -5)
          this.path = [
            [136, p.z],
            [136, 36],
            [133, 36],
            [133, 48.2],
            [95, 48.2],
            [94.4, 48.72],
            [94.4, 55.7, 5.71],
            [94.4, 57.24, 5.71],
            [85.42, 57.24, 5.71],
          ]
        }
        break
      case 'transfer':
        p.a = -Math.PI / 2
        this.change(w, 'wait', '站台候车', '珊瑚湾站', -5)
        break
      case 'wait': {
        const tr = w.trains.find((t) => !t.north && t.station === 1 && t.hold > 1.1)
        if (tr) {
          this.train = tr
          this.change(w, 'rail', '乘坐轻轨', '湾区空港站', -6)
          ride(tr)
        }
        break
      }
      case 'rail':
        ride(this.train!)
        if (this.train!.station === 2 && this.train!.hold > 0) {
          this.change(w, 'bridge', '经连廊步行', '空港航站楼', -7)
          p.x = 266.52
          p.z = -15.26
          p.y = 5.71
          p.hidden = false
          this.path = [
            [268.32, -15.26, 5.71],
            [270.36, -16, 4.67],
            [284.62, -16, 4.67],
          ]
        }
        break
      case 'bridge':
        this.change(w, 'hall', '办理值机', 'A3 登机口', -8)
        this.path = [
          [287.8, -16, 4.67],
          [289.1, -17.69, 4.67],
          [290.2, -17.69, 4.67],
          [291.1, -16, 4.67],
          [295.9, -16, 4.67],
          [297.33, -15.45, 4.67],
        ]
        break
      case 'hall':
        this.change(w, 'gate', '候机 · 舟岚市', 'A3 登机口', -8)
        p.a = 0
        break
      case 'gate':
        if (this.timer > 21) {
          this.remaining = 425
          this.returnAt = (w.minutes + this.remaining) % 1440
          this.change(w, 'away', '外出 · 预计 ' + clock(this.returnAt) + ' 返城', '舟岚市', -9)
          p.hidden = true
        }
        break
      case 'away':
        if (!w.locked && (this.remaining -= dt * clockRate) <= 0) {
          this.release(w)
          record(p, w.minutes, -7, 1)
          w.startDay(p)
        }
    }
  }
}
