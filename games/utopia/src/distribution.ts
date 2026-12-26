import type { Car, Person, Simulation } from './simulation.ts'
import type { Node } from './map.ts'
import { dist, clamp, cos, sin } from './math.ts'
import { spaces, type Garage } from './parking.ts'
import { address } from './routines.ts'
export type RoboCab = {
  id: number
  soc: number
  toPlug?: Garage
  order?: { p: Person; pickup: Node; drop: Node; aboard: boolean; time: number }
}
const surnames = [...'唐宋顾许赵杨于陆黎莫施温宋陈舒贺潘江常徐赵石冯叶李何张高唐郑']
const names =
  '和明 远航 清越 予川 静言 广安 瑞禾 海辰 维新 星河 清源 宇森 向南 沐阳 之恒 韵心 洛云 知桐 梓航 阳舒'.split(
    ' ',
  )
export const operator = (w: Simulation, c: Car) =>
  c === w.driver
    ? '玩家本人'
    : c.ev
      ? '星环智行 · 无人驾驶'
      : c === w.trip.car && w.trip.owner && w.trip.phase === 'drive'
        ? w.trip.owner.name
        : w.drivers.who(c)
export function vehicleTask(c: Car) {
  const ev = c.ev
  if (!ev) return c.action
  if (c.parking?.phase === 'park') return ev.soc < 98 ? '泊位充电' : '充电完成'
  if (c.parking) return c.action
  if (ev.toPlug) return '前往充电'
  if (ev.order) return (ev.order.aboard ? '送乘客 · ' : '去接 · ') + ev.order.p.name
  return '空车候单'
}
export class Distribution {
  cabs: Car[] = []
  retry = 0
  register(w: Simulation) {
    const pool = w.cars.filter((c) => [0, 4, 6, 7].includes(c.kind) && !c.shuttle && c.id !== 56)
    this.cabs = [
      ...pool
        .filter((c) => c.parking && c.parking.space.garage.from.z < -224)
        .filter((_, i) => i % 7 === 0)
        .slice(0, 4),
      ...pool.filter((c) => !c.parking && (c.kind === 6 || c.kind === 4)),
    ].slice(0, 12)
    for (const c of w.cars)
      c.operator = surnames[((c.id * 73) % 240) % 12] + names[Math.floor(((c.id * 73) % 240) / 12)]
    for (const [i, c] of this.cabs.entries()) {
      c.name = '星环 ' + String(i + 1).padStart(2, '0')
      c.operator = ''
      c.color = 0xe6fffa
      c.ev = { soc: w.supply.state.cells[i], id: i }
    }
  }
  release(w: Simulation, c: Car, arrived = false) {
    const ev = c.ev!,
      o = ev.order
    if (!o) return
    const p = o.p
    p.cab = undefined
    ev.order = undefined
    p.action = p.purpose || '步行'
    p.speed = 0
    if (o.aboard) {
      // Resume on the arrival side pavement, then reuse the building's ordinary entrance route.
      p.hidden = false
      p.node = o.drop
      p.x = o.drop.center.x - 4 * cos(c.a) + 3.94 * sin(c.a)
      p.z = o.drop.center.z + 4 * sin(c.a) + 3.94 * cos(c.a)
      p.y = 0.24
      p.back = []
      p.route = []
      if (arrived) {
        w.supply.state.rides++
        w.plan(p, true, p.goal)
      }
    }
  }
  cancel(w: Simulation, moving?: ReadonlySet<Person>) {
    for (const c of this.cabs) {
      const o = c.ev!.order
      if (!o || (moving && !moving.has(o.p))) continue
      this.release(w, c)
      if (moving) c.dest = '空车候单'
      else if (o.aboard) w.startDay(o.p)
    }
  }
  eligible(w: Simulation, p: Person) {
    if (
      p.age < 18 ||
      !p.home ||
      p.visit ||
      p.gate ||
      p.farm !== undefined ||
      p.at ||
      p.ride ||
      p.cab ||
      w.trip.owner === p ||
      !p.goal ||
      p.hidden ||
      p.route.length < 10 ||
      p.route[0]?.started ||
      p.route[0]?.bridge ||
      p.y > 1
    )
      return
    if (p.home.x > 117 && p.home.x < 121 && p.home.z > -68 && p.home.z < -63) return
    const { nodes, hub } = w.network
    const drop = hub(p.goal)
    // Both ends must use world coordinates, including on the rotated north grid.
    if (dist(p, drop.center) < 30 || drop.rotary || drop.fillet || !drop.drives.length) return
    let nearest = 8,
      start: Node | undefined
    for (const n of nodes) {
      if (!n.drives.length || n.rotary || n.fillet) continue
      const d = dist(n.center, p)
      if (d < nearest) {
        start = n
        nearest = d
      }
    }
    if (start && start !== drop) return { pickup: start, drop }
  }
  hail(w: Simulation, replan: (v: Car) => Node, customer?: Person) {
    const free = this.cabs.filter(
      (c) => !c.parking && !c.ev!.order && !c.ev!.toPlug && c.ev!.soc > 32 && c.turn < 0 && c !== w.driver,
    )
    if (!free.length) return
    let best = customer ? 800 : 160,
      booking: { c: Car; p: Person; pickup: Node; drop: Node } | undefined
    for (const p of customer ? [customer] : w.people) {
      if (!customer && p.walkInstead) continue
      const stop = this.eligible(w, p)
      if (!stop) continue
      for (const c of free) {
        const d = dist(c.to.center, stop.pickup.center) + dist(c, c.to.center)
        if (d < best && (customer || w.hasDirectCabRoute(c, stop.pickup, stop.drop))) {
          best = d
          booking = { p, c, ...stop }
        }
      }
    }
    if (booking) {
      const { p, c, pickup, drop } = booking
      c.ev!.order = { p, pickup, drop, time: w.t, aboard: false }
      c.goal = pickup
      c.next = replan(c)
      c.dest = '接客 · ' + p.name
      p.cab = c
      p.speed = 0
      p.action = '等候 ' + c.name
      return c
    }
  }
  assign(w: Simulation, c: Car, replan: (c: Car) => Node) {
    const ev = c.ev!
    const choices = spaces.filter(
      (s) =>
        !w.parking.taken.has(s) &&
        !w.parking.active.has(s.garage) &&
        s.garage.from !== c.from &&
        s.garage.from !== c.to,
    )
    choices.sort((a, b) => dist(a.garage.p, c.to.center) - dist(b.garage.p, c.to.center))
    const g = choices[0]?.garage
    if (g) {
      ev.toPlug = g
      c.goal = g.from
      c.next = replan(c)
      c.dest = g.name + ' · 充电站'
    }
  }
  arrive(w: Simulation, c: Car) {
    const { nodes } = w.network
    const ev = c.ev!,
      o = ev.order
    if (o) {
      c.wait = 1.6
      if (!o.aboard) {
        o.aboard = true
        o.p.hidden = true
        o.p.action = '乘坐 ' + c.name
        c.goal = o.drop
        c.dest = address(o.p.goal!)
        return
      }
      this.release(w, c, true)
    }
    if (ev.toPlug && c.to === ev.toPlug.from && c.from !== ev.toPlug.to) {
      c.goal = ev.toPlug.to
    } else {
      if (ev.toPlug && c.to === ev.toPlug.from) {
        // Enter from the curb lane. Go around the block if we arrived on the opposing lane.
        c.goal = nodes[c.to.drives.find((i) => i !== c.from.id)!]
        return
      }
      if (ev.toPlug && c.to !== ev.toPlug.to) {
        c.goal = ev.toPlug.from
        return
      }
      ev.toPlug = undefined
      c.goal = nodes[(c.to.id + 31 + ev.id) % nodes.length]
      if (!c.goal.drives.length || c.goal === c.to) c.goal = nodes[c.to.drives[0]]
    }
  }
  tick(w: Simulation, dt: number, replan: (v: Car) => Node) {
    for (const c of this.cabs) {
      const ev = c.ev!,
        o = ev.order
      if (o) {
        if (!o.aboard && w.t - o.time > 75) {
          o.p.walkInstead = true
          this.release(w, c)
        }
      }
      if (c.parking?.phase === 'park') {
        ev.toPlug = undefined
        ev.soc = Math.min(98, ev.soc + dt * 1.3 * w.supply.chargeRate(ev.soc))
        c.parking.rest = ev.soc < 98 ? 2 : 0
      } else {
        ev.soc = clamp(ev.soc - c.speed * dt * 0.012, 0, 100)
        if (
          ev.toPlug &&
          c.from === ev.toPlug.from &&
          c.to === ev.toPlug.to &&
          c.run > ev.toPlug.start + 0.01 &&
          !c.parking
        )
          ev.toPlug = undefined
        if (!o && !c.parking && ev.soc <= 32 && !ev.toPlug && c.turn < 0) this.assign(w, c, replan)
      }
      w.supply.state.cells[ev.id] = ev.soc
    }
    if ((this.retry -= dt) <= 0) {
      this.retry = 3.7
      this.hail(w, replan)
    }
  }
}
