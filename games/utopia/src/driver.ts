import type { Car, Person, Simulation } from './simulation.ts'
import { type Node, nodes } from './map.ts'
import { clock, dist, cos, sin } from './math.ts'
import { unitName } from './units.ts'
import { address, remoteWork } from './routines.ts'
import { district } from './city.ts'
import { spaces, garages, stay } from './parking.ts'
import type { RoboCab } from './distribution.ts'
import { streetEdit } from './roadRouting.ts'

type Order = NonNullable<RoboCab['order']>
type Dispatch = (c: Car) => Node
type Run = {
  viaRamp?: boolean
  owner?: Person
  previous: number
  lastTime: number
  watch: number
  relief: number
  calls: number
  handover?: number
  stops?: number[]
  stop: number
  shiftName: string
  arrival?: number
  departure?: number
  order?: Order
}
const bus = (c: Car) => c.kind === 2 || c.kind === 11 || c.kind === 13
const truck = (c: Car) => c.kind === 3 || c.kind === 10
const service = (c: Car) => bus(c) || truck(c) || c.kind === 1
const eastResident = (p: Person) =>
  p.age >= 18 && p.home && p.home.x > 117 && p.home.x < 121 && p.home.z > -68 && p.home.z < -63
const shift = (m: number) => Math.floor(((m + 1080) % 1440) / 480)
const privateRide = (c: Car) => !c.ev && !c.response && !service(c)
const wet = (w: Simulation) => w.weather === 2 || w.weather === 3
const stopName = (n: Node) => {
  const g = garages.find((g) => g.from === n)
  if (g) return g.name + '停车场'
  if (n.x === 183 && n.z === -16) return '湾区空港站'
  if (n.x === 99 && n.z === 44) return '白沙路站'
  return district(n.center) + ' · ' + String(n.id + 1).padStart(3, '0') + ' 号路口'
}
const lines = [
  [
    [-120, -166],
    [-60, -76],
    [0, 14],
    [99, 44],
    [129, -76],
    [69, -136],
  ],
  [
    [-90, -330],
    [-270, -430],
    [-90, -536],
    [159, -484],
    [129, -46],
    [0, -46],
  ],
  [
    [69, 44],
    [0, 44],
    [-120, 14],
    [-120, -136],
    [69, -136],
    [129, 14],
  ],
].map((points) =>
  points
    .map(
      ([x, z]) =>
        nodes.find((n) => n.x === x && n.z === z && n.drives.length >= 2 && !n.rotary && !n.fillet)?.id,
    )
    .filter((v): v is number => v !== undefined),
)
const badges = ['海岸环线', '北郊快线', '港湾观光线']
const lineId = (c: Car) => (c.kind === 11 ? 2 : c.kind === 13 ? 1 : 0)
const passengerButton = (p: Person) =>
  '<button type="button" class="drvLink" data-do="person-' + p.id + '">' + p.name + ' ↗</button>'
const shiftSurnames = [...'庄邵罗蓝俞石韩黎杜余柯陶金熊钟奚卢伍洪施']
const shiftNames = '书禾 念秋 曾安 宁昀 海韵 鸣帆 于川 辰新 依橙 浩林'.split(' ')
const numeric = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && v >= lo && v <= hi && Number.isFinite(v)
const index = (v: unknown, n: number): v is number => numeric(v, 0, n - 1) && Number.isInteger(v)
type RideData = { i: number; a: boolean; b: number; d: number; g: number; t: number; x: number; z: number }
type TrafficRow = {
  viaRamp?: boolean
  f: number
  t: number
  n: number
  g: number
  r: number
  v: number
  w: number
  y: number
  u: number
  h: number
  p: number
  l: number
  k: number
  s: number
  id: number
  home?: number
  entr?: number
  off?: number
  a?: RideData
  q?: [number, number, number, number]
  plug?: number
}
const guests = (c: Car, r: Run) => privateRide(c) && (!r.owner || c.kind === 9)
const terminal = nodes.find((n) => n.x === 183 && n.z === -16)!
export class Drivers {
  book: Run[] = []
  timer = 0
  owners = new Map<number, Car>()
  trips = 0
  changes = 0
  // Visitors to the new interchange start from the live traffic stream. They
  // obey ordinary queues and yield their trip to bookings or player control.
  tourInterchange(w: Simulation) {
    const free = w.cars.filter(
      (c) => privateRide(c) && !w.reserved(c) && !c.shuttle && !c.parking && !c.wait &&
        c.turn < 0 && c !== w.driver && !c.from.custom && !c.to.custom && c.to.z < -224,
    )
    const trips: Car[] = []
    for (const e of [w.network.edges.find((e) => e.raised), w.network.edges.find((e) => e.custom && e.rapid)]) {
      if (!e || !free.length) continue
      const goal = e.raised ? e.a : e.b
      const cost = (c: Car) => dist(c.to, goal) + dist(c, c.to)
      const c = free.sort((a,b) => cost(a) - cost(b)).shift()!
      this.book[c.id].viaRamp = !!e.raised
      c.goal = goal
      c.dest = e.raised ? '潮汐高架 · 入口' : '潮汐快速路'
      c.next = w.route(c)
      trips.push(c)
    }
    return trips
  }
  init(w: Simulation, replan: Dispatch) {
    this.book = w.cars.map((c) => {
      const rec: Run = {
        previous: c.from.id,
        lastTime: w.minutes,
        watch: shift(w.minutes),
        relief: 0,
        calls: 0,
        stop: 0,
        shiftName: shiftSurnames[c.id % 20] + shiftNames[Math.floor(c.id / 20)],
      }
      if (bus(c) && !c.shuttle) {
        const line = lines[lineId(c)]
        if (line.length >= 2) {
          rec.stops = line
          rec.stop = line.reduce(
            (a, x, j) => (dist(c, nodes[x].center) < dist(c, nodes[line[a]].center) ? j : a),
            0,
          )
          c.goal = nodes[line[rec.stop]]
          c.dest = stopName(c.goal)
          c.next = replan(c)
        }
      }
      if (c.kind === 9) rec.arrival = w.minutes
      return rec
    })
    this.assign(w)
  }
  assign(w: Simulation) {
    if (!this.book.length) return
    this.owners.clear()
    const available = w.people.filter(
      (p) =>
        p.age >= 18 &&
        p.home &&
        p.work &&
        !p.gate &&
        p.farm === undefined &&
        !p.breakShop &&
        p.job !== '咖啡师' &&
        !eastResident(p),
    )
    const seen = new Set<string>()
    const key = (p: Person) => p.home!.id + unitName(p.home!, p.id)
    const take = (c: Car, p: Person) => {
      this.book[c.id].owner = p
      this.owners.set(p.id, c)
      seen.add(key(p))
    }
    const pool = w.cars.filter(privateRide)
    for (const c of pool) {
      const a = this.book[c.id],
        p = a.owner
      a.owner = undefined
      if (p && available.includes(p) && !seen.has(key(p))) take(c, p)
    }
    for (const c of pool) {
      const rec = this.book[c.id]
      if (rec.owner) continue
      const east = c.id === 56 && w.people.find(eastResident)
      const ref = c.parking?.space.garage.p ?? c.to.center
      let score = Infinity,
        best: Person | undefined
      for (const p of available) {
        if (seen.has(key(p)) || this.owners.has(p.id)) continue
        const d = dist(p.home!, ref) + (remoteWork(p) ? 70 : 0) - Math.min(dist(p.work!, p.home!), 100) * 0.85
        if (d < score) {
          best = p
          score = d
        }
      }
      if (east || best) take(c, east || best!)
    }
  }
  who(c: Car) {
    const r = this.book[c.id]
    if (!r) return c.operator
    if (r.order?.aboard && privateRide(c)) return r.order.p.name
    return r.relief ? r.shiftName : c.operator
  }
  role(c: Car) {
    const r = this.book[c.id]
    if (c.ev) return '无人驾驶'
    if (c.delivery) return '温室配送'
    if (c.response) return { health: '医疗急救', fire: '消防救援', police: '治安巡逻' }[c.response]
    if (bus(c)) return c.shuttle ? '空港快线 A1' : badges[lineId(c)]
    if (truck(c)) return '园区货运'
    if (c.kind === 1) return '巡游出租'
    return r?.order?.aboard
      ? '车主自驾'
      : r && guests(c, r)
        ? r.owner
          ? '来访亲友代驾'
          : '外地访客'
        : '家庭授权驾驶'
  }
  html(w: Simulation, c: Car) {
    const r = this.book[c.id]
    if (!r) return ''
    const o = c.ev?.order ?? r.order
    const transfer = w.trip.car === c ? w.trip.owner : undefined
    const member = r.owner
    const row = (k: string, s: string) =>
      '<div class="drvRow"><small>' + k + '</small><span>' + s + '</span></div>'
    const title = w.driver === c ? '玩家驾驶' : transfer ? '空港接驳' : this.role(c)
    return (
      '<div class="drvInfo">' +
      row('出行方式', title) +
      (member?.home
        ? row('车辆归属', passengerButton(member)) +
          row('常住地', address(member.home) + unitName(member.home, member.id))
        : '') +
      (o && o.aboard && privateRide(c) && w.driver !== c
        ? row('同行亲友', c.operator)
        : o
          ? row(o.aboard ? '乘车人' : '等候接送', passengerButton(o.p))
          : transfer && (w.trip.phase === 'pickup' || w.trip.phase === 'walk')
            ? row('预约旅客', passengerButton(transfer))
            : transfer && w.trip.phase === 'drive'
              ? row('驾驶中', passengerButton(transfer))
              : !c.parking && c.kind === 1
                ? row('载客状态', '巡游候客')
                : '') +
      (c.delivery
        ? row('配送进度', w.breakfast.status + ' · ' + w.breakfast.cargo + ' 份')
        : row(
            r.calls ? '上一站' : '本程起点',
            clock(r.lastTime) + '　' + stopName(w.network.nodes[r.previous]),
          )) +
      (o?.p.goal ? row('行程终点', address(o.p.goal)) : '') +
      (service(c) && !c.delivery
        ? row(
            '当班',
            ['早班', '午班', '夜班'][r.watch] + ' · ' + (r.watch === shift(w.minutes) ? '在岗' : '下站交班'),
          ) + (r.handover !== undefined ? row('交班地点', stopName(w.network.nodes[r.handover])) : '')
        : '') +
      (guests(c, r)
        ? row('入城登记', r.arrival !== undefined ? clock(r.arrival) + ' · 空港' : '空港换乘中') +
          (r.departure !== undefined ? row('离城登记', clock(r.departure) + ' · 空港') : '')
        : '') +
      '</div>'
    )
  }
  // One reservation per resident. Household members can take the wheel
  // from an authorised relative at a safe curb, or hail a licensed taxi.
  dispatch(w: Simulation, dt: number, replan: Dispatch) {
    if ((this.timer -= dt) > 0) return
    this.timer = wet(w) ? 1.5 : 3
    const cabs = w.cars.filter(
      (c) => c.kind === 1 && c !== w.driver && !c.parking && c.turn < 0 && !this.book[c.id].order,
    )
    const buses = w.cars.filter(
      (c) => this.book[c.id].stops && c !== w.driver && !this.book[c.id].order && c.turn < 0 && c.wait <= 0,
    )
    let hired = 0
    for (const p of w.people) {
      const family = this.owners.get(p.id)
      if (
        p.age < 18 ||
        p.walkInstead ||
        p === w.trip.owner ||
        p === w.breakfast.guest ||
        p.cab ||
        p.at ||
        p.hidden ||
        p.visit ||
        p.gate ||
        !p.goal ||
        p.ride ||
        p.breakShop ||
        p.job === '咖啡师' ||
        p.route.length < 14
      )
        continue
      const d = dist(p, p.goal)
      if (d < (wet(w) ? 28 : 39)) continue
      const taxi = (!family || family.parking) && (wet(w) ? p.id % 3 === 0 : p.id % 7 === 0) && hired < 2
      if (!taxi && !family && !buses.length) continue
      const stop = w.fleet.eligible(w, p)
      if (!stop || stop.drop === stop.pickup) continue
      const pick = stop.pickup
      // A request stop must be the next junction, never a detour. Retain
      // the scheduled terminus in r.stop throughout the intermediate stops.
      for (const local of buses) {
        if (local.to !== pick || dist(local, pick.center) > 60) continue
        const r = this.book[local.id],
          stops = r.stops!
        const goal = local.goal === pick ? nodes[stops[(r.stop + 1) % stops.length]] : local.goal
        const drop = w.busExit(local, goal, p.goal)
        if (!drop) continue
        r.order = { p, pickup: pick, drop, time: w.t, aboard: false }
        local.goal = pick
        local.dest = stopName(pick)
        p.cab = local
        p.speed = 0
        p.action = '等候' + this.role(local)
        buses.splice(buses.indexOf(local), 1)
        break
      }
      if (p.cab) continue
      if (!taxi && !family) continue
      const free =
        family &&
        family !== w.trip.car &&
        family !== w.driver &&
        !family.parking &&
        family.turn < 0 &&
        !this.book[family.id].order
      const score = (c: Car) => dist(c.to.center, pick.center) + dist(c, c.to.center)
      const nearest = taxi
        ? cabs.reduce<Car | undefined>((a, b) => (!a || score(b) < score(a) ? b : a), undefined)
        : undefined
      const c =
        family && free && score(family) < Math.min(wet(w) ? 168 : 129, d * 2.1)
          ? family
          : nearest && score(nearest) < Math.min(wet(w) ? 86 : 64, d)
            ? nearest
            : undefined
      if (!c || c.delivery || !w.hasDirectCabRoute(c, pick, stop.drop)) continue
      if (c.kind === 1) {
        hired++
        cabs.splice(cabs.indexOf(c), 1)
      }
      this.book[c.id].order = { p, ...stop, aboard: false, time: w.t }
      this.book[c.id].viaRamp = false
      c.goal = pick
      c.next = replan(c)
      c.dest = '接送 · ' + p.name
      p.cab = c
      p.speed = 0
      p.action = c.kind === 1 ? '等候巡游出租' : '等待家庭用车'
    }
  }
  sync(w: Simulation, c: Car) {
    const o = this.book[c.id]?.order
    if (!o) return
    const p = o.p
    if (o.aboard) {
      p.x = c.x
      p.z = c.z
      p.y = c.y + 0.51
      p.a = c.a
      p.speed = c.speed
    } else if (w.t - o.time > 70 || c === w.driver) {
      this.book[c.id].order = undefined
      p.cab = undefined
      this.resumeLine(c)
      p.walkInstead = true
      p.action = p.purpose || '步行'
    }
  }
  private resumeLine(c: Car) {
    const r = this.book[c.id]
    if (!r.stops) return
    c.goal = nodes[r.stops[r.stop]]
    c.dest = stopName(c.goal)
  }
  cancel(w: Simulation, moving?: ReadonlySet<Person>) {
    for (const c of w.cars) {
      const r = this.book[c.id],
        o = r?.order
      if (!o || (moving && !moving.has(o.p))) continue
      r.order = undefined
      c.onboard = undefined
      this.resumeLine(c)
      const p = o.p
      p.cab = undefined
      if (moving) {
        if (!r.stops) c.dest = stopName(c.goal)
      } else if (o.aboard) w.startDay(p)
      else p.action = p.purpose || '步行'
    }
  }
  arrive(w: Simulation, c: Car) {
    const r = this.book[c.id]
    if (!r || c.delivery) return false
    r.previous = c.to.id
    r.lastTime = w.minutes
    r.calls++
    if (r.viaRamp) {
      r.viaRamp = false
      const deck = w.network.edges.find((e) => e.raised && e.a === c.to)
      if (deck && c !== w.driver && !w.reserved(c) && !r.order && privateRide(c)) {
        c.goal = deck.b
        c.dest = '潮汐高架 · 出口'
        return true
      }
    }
    const duty = shift(w.minutes)
    if (service(c) && c !== w.driver && !r.order?.aboard && duty !== r.watch) {
      r.watch = duty
      r.relief = 1 - r.relief
      r.handover = c.to.id
      this.changes++
      c.wait = Math.max(c.wait, 1.8)
    }
    if (r.stops && c !== w.driver && !r.order) {
      r.stop = (r.stop + 1) % r.stops.length
      c.goal = nodes[r.stops[r.stop]]
      c.dest = stopName(c.goal)
      c.wait = 2.4
      return true
    }
    const o = r.order
    if (!o) {
      if (c !== w.driver && c !== w.trip.car && privateRide(c)) {
        if (guests(c, r) && c.to === terminal) {
          r.departure = w.minutes
          c.wait = 7
          if (r.calls > 1) {
            r.arrival = undefined
          }
        }
        if (guests(c, r) && r.arrival === undefined) r.arrival = w.minutes
        const goal =
          guests(c, r) && r.calls % 4 === 3
            ? terminal
            : r.owner && r.calls % 4 === 2
              ? w.network.hub(w.minutes >= 430 && w.minutes < 960 ? r.owner.work! : r.owner.home!)
              : undefined
        if (goal && goal !== c.to && goal.drives.length && !goal.rotary && !goal.fillet) {
          c.goal = goal
          c.dest = goal === terminal ? '空港 · 送别' : stopName(goal)
          return true
        }
      }
      return false
    }
    const p = o.p
    if (!o.aboard) {
      o.aboard = true
      c.onboard = p
      p.hidden = true
      p.action = c.kind === 1 ? '乘坐出租车' : r.stops ? '乘坐' + this.role(c) : '驾驶家庭用车'
      if (r.stops && r.stops[r.stop] === c.to.id) r.stop = (r.stop + 1) % r.stops.length
      c.goal = o.drop
      c.dest = r.stops ? stopName(c.goal) : address(p.goal!)
      c.wait = 1.6
      return true
    }
    p.cab = undefined
    r.order = undefined
    c.onboard = undefined
    p.node = o.drop
    p.x = o.drop.center.x - 4 * cos(c.a) + 3.94 * sin(c.a)
    p.z = o.drop.center.z + 4 * sin(c.a) + 3.94 * cos(c.a)
    p.y = 0.24
    p.speed = 0
    p.hidden = false
    p.route = []
    p.back = []
    w.plan(p, true, p.goal)
    this.trips++
    if (r.stops && c !== w.driver) {
      if (r.stops[r.stop] === c.to.id) r.stop = (r.stop + 1) % r.stops.length
      this.resumeLine(c)
      c.wait = 2.4
      return true
    }
    return false
  }
  save(w: Simulation): TrafficRow[] {
    return w.cars.map((c) => {
      const r = this.book[c.id],
        q = c.parking,
        o = c.ev?.order ?? r.order
      const row: TrafficRow = {
        f: c.from.id,
        t: c.to.id,
        n: c.next.id,
        g: c.goal.id,
        r: c.run,
        v: c.speed,
        w: c.wait,
        y: c.turn,
        u: r.relief,
        h: r.handover ?? -1,
        p: r.previous,
        l: r.lastTime,
        k: r.calls,
        s: r.stop,
        id: r.watch,
      }
      if (r.owner) row.home = r.owner.id
      if (r.viaRamp) row.viaRamp = true
      if (r.arrival !== undefined) row.entr = r.arrival
      if (r.departure !== undefined) row.off = r.departure
      if (q)
        row.q = [spaces.indexOf(q.space), ['enter', 'park', 'back', 'exit'].indexOf(q.phase), q.d, q.rest]
      if (c.ev?.toPlug) row.plug = garages.indexOf(c.ev.toPlug)
      if (o?.p.goal)
        row.a = {
          i: o.p.id,
          a: o.aboard,
          b: o.pickup.id,
          d: o.drop.id,
          g: o.p.goal.id,
          t: w.t - o.time,
          x: o.p.x,
          z: o.p.z,
        }
      return row
    })
  }

  restore(w: Simulation, raw: unknown, previous?: Simulation) {
    const { nodes, hub } = w.network
    const isNode = (v: unknown): v is number => index(v, nodes.length)
    if (!Array.isArray(raw) || raw.length !== w.cars.length) return false
    // Do not partially restore an invalid graph or a duplicated parking space.
    let rows: TrafficRow[] = raw
    if (previous) {
      const edit = streetEdit(w, previous)
      rows = rows.map((r, i) => {
        const c = previous.cars[i]
        if (!r || c.delivery) return r
        const leg = edit.leg(c)
        return {
          ...r,
          f: leg.from.id,
          t: leg.to.id,
          n: leg.next.id,
          g: leg.goal.id,
          r: leg.run,
          v: leg.speed,
          y: leg.turn,
          h: edit.id(r.h),
          p: edit.id(r.p),
          a: r.a && { ...r.a, b: edit.id(r.a.b), d: edit.id(r.a.d) },
        }
      })
    }
    const park = new Set<number>(),
      intersections = new Set<number>(),
      riders = new Set<number>()
    const active = new Set<(typeof garages)[number]>()
    for (const [i, a] of rows.entries()) {
      if (w.cars[i].delivery) continue
      if (
        !a ||
        ![a.f, a.t, a.n, a.g, a.p].every(isNode) ||
        !nodes[a.f].drives.includes(a.t) ||
        !nodes[a.t].drives.includes(a.n) ||
        !numeric(a.r, 0, 2000) ||
        !numeric(a.v, 0, 13) ||
        !numeric(a.w, 0, 99) ||
        !numeric(a.y, -1, 1) ||
        !index(a.u, 2) ||
        !index(a.id, 3) ||
        !numeric(a.l, 0, 1440) ||
        !index(a.k, 1e9) ||
        !index(a.s, 20)
      )
        return false
      const stops = this.book[i].stops
      if (stops && a.s >= stops.length) return false
      if (a.a) {
        if (!index(a.a.i, w.profiles.length) || riders.has(a.a.i) || a.q || a.plug !== undefined) return false
        riders.add(a.a.i)
      }
      if (a.y >= 0) {
        if (intersections.has(a.t)) return false
        intersections.add(a.t)
      }
      if (a.q !== undefined) {
        const q = a.q
        if (
          !Array.isArray(q) ||
          !index(q[0], spaces.length) ||
          !index(q[1], 4) ||
          !numeric(q[2], 0, 100) ||
          !numeric(q[3], -1e7, 1e7) ||
          park.has(q[0]) ||
          spaces[q[0]].garage.from.id !== a.f ||
          spaces[q[0]].garage.to.id !== a.t ||
          a.y !== -1
        )
          return false
        park.add(q[0])
        const { garage, incoming, stop, exit } = spaces[q[0]]
        if (q[2] > [incoming.span + stop.span, 0, stop.span, exit.span][q[1]] + 0.001) return false
        if (q[1] !== 1) {
          if (active.has(garage)) return false
          active.add(garage)
        }
      }
    }
    const terminal = w.trip.car?.parking?.space
    if (terminal && rows.some((a, i) => w.trip.car!.id !== i && a?.q?.[0] === spaces.indexOf(terminal)))
      return false
    // Restore household registration before passenger bookings, even after a move.
    this.owners.clear()
    for (const c of w.cars.filter(privateRide)) {
      const id = rows[c.id].home,
        r = this.book[c.id]
      const p = index(id, w.profiles.length) ? w.profiles[id] : undefined
      r.owner = p?.home && p.age >= 18 && p.farm === undefined && !this.owners.has(p.id) ? p : undefined
      if (r.owner) this.owners.set(r.owner.id, c)
      if (numeric(rows[c.id].entr, 0, 1440)) r.arrival = rows[c.id].entr
      if (numeric(rows[c.id].off, 0, 1440)) r.departure = rows[c.id].off
    }
    this.assign(w)
    w.parking.taken.clear()
    w.parking.active.clear()
    for (const [node, id] of w.occupied) if (!w.cars[id].delivery) w.occupied.delete(node)
    if (terminal) w.parking.taken.add(terminal)
    for (const c of w.cars) {
      if (c.delivery || c === w.trip.car) continue
      const a = rows[c.id],
        r = this.book[c.id],
        q = a.q
      c.from = nodes[a.f]
      c.to = nodes[a.t]
      c.goal = nodes[a.g]
      c.next = nodes[a.n]
      c.run = a.r
      c.turn = a.y
      c.wait = a.w
      c.speed = a.v
      c.slope = 0
      c.dest = stopName(c.goal)
      c.action = c.wait ? '到站停靠' : '行驶中'
      r.viaRamp = a.viaRamp === true && privateRide(c) && !a.a && !q &&
        w.network.edges.some((e) => e.raised && e.a === c.goal)
      if (r.viaRamp) c.dest = '潮汐高架 · 入口'
      r.watch = a.id
      r.relief = a.u
      r.handover = isNode(a.h) ? a.h : undefined
      r.previous = a.p
      r.lastTime = a.l
      r.calls = a.k
      r.stop = a.s
      if (a.y >= 0) w.occupied.set(a.t, c.id)
      if (q) {
        const space = spaces[q[0]]
        const phases = ['enter', 'park', 'back', 'exit'] as const
        // The unfinished airport demonstration is restarted from the home.
        // Its long reservation must not strand an ordinary car on reload.
        c.parking = { space, phase: phases[q[1]], d: q[2], rest: Math.min(q[3], 247) }
        w.parking.taken.add(space)
        if (q[1] !== 1) w.parking.active.add(space.garage)
        stay(c, c.parking)
      } else {
        c.parking = undefined
        w.positionCar(c)
      }
      if (c.ev && index(a.plug, garages.length)) {
        c.ev.toPlug = garages[a.plug]
        c.dest = c.ev.toPlug.name + ' · 充电站'
      }
      const b = a.a
      if (
        !b ||
        q ||
        !index(b.i, w.profiles.length) ||
        !isNode(b.b) ||
        !isNode(b.d) ||
        !numeric(b.t, 0, 99999) ||
        !numeric(b.x, -1200, 1200) ||
        !numeric(b.z, -1200, 1200) ||
        typeof b.a !== 'boolean' ||
        (b.a ? b.d : b.b) !== a.g ||
        (!c.ev && !privateRide(c) && c.kind !== 1 && !r.stops)
      )
        continue
      const p = w.profiles[b.i],
        goal = w.lots.find((l) => l.id === b.g)
      if (
        !goal ||
        !p?.home ||
        p.age < 18 ||
        p.cab ||
        p.farm !== undefined ||
        p === w.trip.owner ||
        p.gate ||
        eastResident(p) ||
        (privateRide(c) && r.owner !== p) ||
        (!r.stops && hub(goal).id !== b.d)
      )
        continue
      w.rooms.drop(p)
      const order = { p, pickup: nodes[b.b], drop: nodes[b.d], aboard: b.a, time: w.t - b.t }
      p.at = undefined
      p.route = []
      p.back = []
      p.ride = undefined
      p.goal = goal
      p.node = order.pickup
      p.ox = p.oz = 0
      p.dest = address(goal)
      if (!order.aboard) {
        p.x = b.x
        p.z = b.z
        p.y = 0.24
        p.speed = 0
        w.plan(p, true, goal)
        if (p.at) continue
      } else {
        p.x = c.x
        p.z = c.z
        p.y = c.y + 0.51
        p.a = c.a
        p.speed = c.speed
      }
      p.cab = c
      p.hidden = order.aboard
      if (!c.ev && order.aboard) c.onboard = p
      if (c.ev) c.ev.order = order
      else r.order = order
      c.dest = r.stops ? stopName(c.goal) : order.aboard ? address(goal) : '接送 · ' + p.name
      p.action = order.aboard ? (privateRide(c) ? '驾驶家庭用车' : '乘坐 ' + c.name) : '等候 ' + c.name
    }
    return true
  }
}
