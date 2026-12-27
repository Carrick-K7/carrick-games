import type { Car, Person, Simulation } from './simulation.ts'
import { between, type Node } from './map.ts'
import { isCoffee } from './designs.ts'
import type { Lot } from './city.ts'
import { clock, dist, clamp } from './math.ts'
import { margin, lotAngle, nearest, measured, sampleAt } from './curves.ts'
import { street } from './interiors.ts'
import { opened } from './venues.ts'
import { isSlip, through } from './express.ts'
import { streetEdit } from './roadRouting.ts'
import type { routine } from './routines.ts'
import { cafePose, type CafeState } from './cafeArt.ts'
const points = (...row: number[][]) => measured(row.map(([x, z]) => ({ x, z })))
// Right hand lanes, from the packing shed to the existing east junction and back.
const outward = points(
  [384, -263.32],
  [355, -263.32],
  [352.8, -263.6],
  [351.65, -264.6],
  [351.26, -267],
  [351.26, -325],
  [351, -327.5],
  [349.6, -329],
  [347, -329.38],
  [343, -329.38],
  [282, -320],
  [276.7, -319.4],
  [271, -319.8],
)
const inward = points(
  [270.98, -317.05],
  [276.71, -316.54],
  [282, -317.16],
  [342, -326.62],
  [345, -326.62],
  [347.5, -325.6],
  [348.7, -323],
  [348.7, -266],
  [349.2, -263],
  [350.8, -261.35],
  [354, -260.94],
  [386, -260.94],
  [387.15, -261.24],
  [387.45, -262.23],
  [387.1, -263.07],
  [386, -263.32],
  [384, -263.32],
)
type Phase = 'ready' | 'crate' | 'link' | 'drive' | 'unload' | 'return' | 'dock'
const phases: Record<Phase, string> = {
  ready: '温室待命',
  crate: '采收装箱',
  link: '驶过接驳桥',
  drive: '冷链配送',
  unload: '卸货入店',
  return: '返回智造岛',
  dock: '回库停放',
}
type Batch = {
  id: number
  day: number
  pick: number
  arrive: number
  total: number
  truck: number
  cold: number
  served: number
  loss: number
}
const steps = ['fetch', 'prep', 'cut', 'plate', 'brew', 'serve'] as const
export const dispatchTimes = [205, 258, 452]
const numeric = (v: unknown, max = 1e6, fallback = 0) =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v, 0, max) : fallback
export const deliveryId = 16
export class Breakfast {
  shop?: Lot
  worker?: Person
  guest?: Person
  truck!: Car
  phase: Phase = 'ready'
  batch: Batch[] = []
  mode = 1
  day = 1

  serial = 0
  elapsed = 0
  distance = 0
  prev = 0
  lastPaid = -1
  lastSale = 0
  receipt = 0
  sold = 0
  shortage = 0
  pickup = -1
  lastCall = -200
  morningAt = 411

  cook = 0
  stockTime = 0
  guestPaid = false
  eaters = new Set<number>()
  goal = 35
  final = 34
  stopAt = 11
  get cargo() {
    return this.batch.at(-1)?.truck ?? 0
  }
  get cold() {
    return this.batch.reduce((t, a) => t + a.cold, 0)
  }
  get active() {
    return !!this.shop || this.phase !== 'ready'
  }
  get offroad() {
    return (
      this.truck?.delivery &&
      (this.phase === 'ready' || this.phase === 'crate' || this.phase === 'link' || this.phase === 'dock')
    )
  }
  get status() {
    return phases[this.phase]
  }
  connect(w: Simulation) {
    const previous = this.shop
    const l = (this.shop = w.lots.find(isCoffee)),
      c = (this.truck = w.cars[deliveryId])
    if (!c) return
    // Keep the greenhouse vehicle out of both regular freight and passenger
    // dispatch even while the cafe is closed or the player is building a city.
    if (!c.delivery) {
      this.prev = w.minutes
      c.delivery = true
      c.turn = -1
      c.speed = 0
      c.wait = 0
      c.name = '冷链配送车 117'
      this.place(c, false)
    }
    this.worker = l ? w.people.find((p) => p.age >= 18 && p.work === l) : undefined
    this.guest = l
      ? (w.people.find((p) => p.id === 269 && p.age >= 18 && p.home && !p.gate && p.work !== l) ??
        w.people.find(
          (p) => p.age >= 18 && p.home && !p.gate && p.work !== l && p.farm === undefined && dist(l, p.home) < 100,
        ))
      : undefined
    if (previous && previous !== l) {
      this.eaters.clear()
      const purchase = w.rooms.purchase
      if (purchase?.l === previous && l) purchase.l = l
      if (this.phase === 'unload') {
        this.phase = this.cargo && l ? 'drive' : 'return'
        this.elapsed = 0
      }
    }
    if (!l) {
      // A demolished cafe cannot receive a batch at its old coordinates.
      // Never spawn a new truck or teleport one still crossing the bridge.
      for (const row of this.batch) {
        row.loss += row.cold + row.truck
        row.truck = row.cold = 0
      }
      if (this.phase === 'crate') this.phase = 'ready'
      if (this.phase === 'drive') this.phase = 'return'
      if (c.delivery && this.phase === 'ready') this.place(c, false)
      return
    }
    if (previous === l) return
    const { nodes } = w.network
    const edges = nodes
      .flatMap((a) =>
        a.drives
          .map((id) => nodes[id])
          .filter(
            (b) =>
              !isSlip(a, b) &&
              !through(a, b) &&
              !between(a, b)?.raised &&
              !a.rotary &&
              !a.fillet &&
              !b.fillet &&
              !b.rotary &&
              ((a.custom && b.custom) || (dist(l, a.center) < 80 && dist(l, b.center) < 80)),
          )
          .map((b) => {
            const path = w.deliveryLane(a, b),
              d = nearest(l, path).d
            const pos = sampleAt(path, d)
            return {
              a,
              b,
              d,
              score:
                dist(pos, l) + (!a.custom && (d < margin(a) + 3 || d > path.span - margin(b) - 3) ? 80 : 0),
            }
          }),
      )
      .sort((a, b) => a.score - b.score)
    const edge = edges[0]
    if (edge) {
      this.goal = edge.a.id
      this.final = edge.b.id
      this.stopAt = clamp(
        edge.d,
        margin(edge.a) + 0.3,
        w.deliveryLane(edge.a, edge.b).span - margin(edge.b) - 0.65,
      )
    }
  }
  private breakfastTime(m: number) {
    return m >= this.morningAt && m < 578
  }
  schedule(p: Person, m: number, s: ReturnType<typeof routine>) {
    if (p.age < 18 || !this.shop || p !== this.guest || p.skip === this.shop || !this.breakfastTime(m)) return s
    return {
      ...s,
      time: this.morningAt,
      place: this.shop,
      previous: p.home,
      purpose: '去海风咖啡吃早餐',
      at: '窗边早餐',
      next: '09:38 · ' + (p.job || '回到日程'),
    }
  }
  place(c: Car, back: boolean) {
    const p = sampleAt(back ? inward : outward, this.distance)
    Object.assign(c, p, {
      y: p.x > 282 ? 0.157 : 0.119,
      slope: 0,
      turn: -1,
      dest: this.phase === 'ready' ? '生态温室' : back ? '澄光智造岛' : '海风咖啡',
      action: this.status,
    })
  }
  seek(w: Simulation) {
    this.prev = w.minutes
    this.eaters.clear()
    this.lastCall = -200
  }
  dispatch(w: Simulation) {
    if (!this.shop || this.phase !== 'ready' || w.driver === this.truck || this.cold >= 22) return false
    const total = w.supply.takeFresh(Math.min(12, 22 - this.cold))
    if (!total) return false
    this.batch.push({
      id: ++this.serial,
      day: this.day,
      pick: w.minutes,
      arrive: -1,
      total,
      truck: total,
      cold: 0,
      served: 0,
      loss: 0,
    })
    if (this.batch.length > 18) {
      const expired = this.batch.findIndex((a) => !a.truck && !a.cold)
      if (expired >= 0) this.batch.splice(expired, 1)
    }
    this.phase = 'crate'
    this.elapsed = 0
    this.distance = 0
    this.truck.dest = '海风咖啡'
    this.truck.action = this.status
    return true
  }
  sell(w: Simulation, p?: Person) {
    const item = this.batch.find((a) => a.cold > 0)
    if (!item) {
      this.shortage++
      if (p) p.bought = '现磨咖啡'
      return false
    }
    item.cold--
    item.served++
    this.sold++
    this.receipt = item.id
    this.lastPaid = p?.id ?? -2
    this.lastSale = w.minutes
    this.cook = 5.8
    if (p) {
      p.bought = '海风三明治'
      this.eaters.add(p.id)
    }
    // A return visit later in the day still consumes stock, but cannot fulfill breakfast.
    if (p && p === this.guest && this.breakfastTime(w.minutes)) this.guestPaid = true
    return true
  }
  order(w: Simulation) {
    if (!this.shop || !opened(this.shop, w.minutes)) return '海风咖啡 · 营业时间 07:00 – 20:15'
    if (w.rooms.purchase || this.cook > 0 || this.stockTime > 0) return '吧台正在备餐，请稍候'
    if (!this.sell(w)) return '鲜食尚未送达 · 现在可点咖啡'
    w.rooms.purchase = { l: this.shop, remain: 6, item: '海风三明治', batch: this.receipt }
    w.rooms.orders.set(this.shop.id, 6)
    return '正在备餐 · 鲜食批次 ' + this.receipt
  }
  tick(w: Simulation, dt: number) {
    const l = this.shop,
      c = this.truck
    if (!c?.delivery) return
    const m = w.minutes
    if (this.prev > 1400 && m < 20) {
      this.day++
      this.guestPaid = false
      this.lastCall = -200
      this.morningAt = 409 + ((this.day * 17) % 25)
      for (const row of this.batch)
        if (this.day - row.day > 1) {
          row.loss += row.cold
          row.cold = 0
        }
    }
    const target = dispatchTimes[this.mode]
    if (
      m > this.prev &&
      ((this.prev <= target && m >= target) || (this.prev <= 985 && m >= 985 && this.cold < 9))
    ) {
      if (!this.batch.some((a) => a.day === this.day && a.pick < 985 === m < 985)) this.dispatch(w)
    }
    this.prev = m
    this.stockTime = Math.max(0, this.stockTime - dt)
    this.cook = Math.max(0, this.cook - dt)
    if (!l) return
    const guest = this.guest
    if (
      guest &&
      guest.goal === l &&
      !guest.cab &&
      !guest.walkInstead &&
      !guest.at &&
      w.weather >= 2 &&
      w.weather <= 3 &&
      w.t - this.lastCall > 9
    ) {
      this.lastCall = w.t
      if (w.hail(guest)) this.pickup = this.day
    }
    const block = w.rooms.blocks.get(l.id)
    if (block)
      for (const p of block) {
        const v = p.visit
        if (!v || v.employee) continue
        if (v.leaving) this.eaters.delete(p.id)
        else if (v.phase === '等待取餐' && !v.path.length && !v.ordered && !this.eaters.has(p.id)) {
          if (this.cook > 0 || this.stockTime > 0 || w.rooms.purchase) {
            v.time = 0
            continue
          }
          v.ordered = true
          v.time = 0
          if (this.sell(w, p)) {
            v.duration = 6
            p.bought = '正在备餐'
          }
        }
        if (v.seat >= 0 && this.eaters.has(p.id)) p.bought = '海风三明治'
      }
  }
  after(w: Simulation) {
    const p = this.worker,
      v = p?.visit,
      l = this.shop
    if (!v || !p || !l || v.l !== l || v.leaving || v.waiting || v.phase === '开门亮灯') return
    // The counter choreography replaces the generic shop aisle path. Advancing
    // both kept resetting the employee before they could finish a single step.
    const scene = this.scene(w)
    const pose = cafePose(scene)
    v.path.length = 0
    v.still = true
    if (scene.stage !== 'idle') {
      v.phase =
        scene.stage === 'stock'
          ? '冷藏入库'
          : scene.stage === 'brew'
            ? '制作咖啡'
            : scene.stage === 'serve'
              ? '递出餐盘'
              : '制作三明治'
    }
    p.action = v.phase
    v.x = pose.x
    v.z = pose.z
    v.a = pose.a
    Object.assign(p, street(l, v.x, v.z), { y: 0.291, a: lotAngle(l) + v.a, speed: 0 })
  }
  scene(w: Simulation): CafeState {
    const seats: number[] = []
    for (const p of w.rooms.blocks.get(this.shop?.id ?? -1) ?? []) {
      if (p.visit && p.visit.seat >= 0 && p.visit.seated && this.eaters.has(p.id)) seats.push(p.visit.seat)
    }
    const pl = w.rooms.player
    if (pl && pl.l === this.shop && pl.seat >= 0 && w.rooms.pocket.last === '海风三明治') seats.push(pl.seat)
    const t = clamp(1 - this.cook / 5.8) * 5.99999
    const visit = this.worker?.visit
    return {
      lot: this.shop?.id,
      customer: this.lastPaid,
      sandwich: this.cook > 0,
      worker:
        visit && !visit.leaving && visit.l === this.shop && visit.phase !== '开门亮灯'
          ? this.worker?.id
          : undefined,
      seats,
      stock: this.cold,
      wet: [2, 3].includes(w.weather),
      t: w.t,
      stage: this.stockTime
        ? 'stock'
        : this.cook > 0
          ? steps[Math.floor(t)]
          : this.shop && w.rooms.orders.has(this.shop.id)
            ? 'brew'
            : 'idle',
      u: this.stockTime ? 1 - this.stockTime / 4 : this.cook > 0 ? t % 1 : (w.t % 3) / 3,
    }
  }

  drive(w: Simulation, c: Car, dt: number, route: (c: Car) => Node) {
    const { nodes } = w.network
    const back = this.phase === 'dock'
    this.elapsed += dt
    if (this.phase === 'ready') {
      c.speed = 0
      c.action = this.status
      return true
    }
    if (this.phase === 'crate') {
      if (this.elapsed >= 11) {
        this.elapsed = 0
        this.phase = 'link'
      }
      return true
    }
    if (back || this.phase === 'link') {
      const path = back ? inward : outward
      const near = path.span - this.distance
      const bridge = !back && near <= 13
      if (bridge && w.occupied.get(89) !== c.id) {
        if (w.junctionBusy(89) || w.cars.some((b) => b !== c && dist(b, nodes[89].center) < 10)) {
          c.speed = 0
          c.action = '路口让行'
          return true
        }
        w.occupied.set(89, c.id)
      }
      if (back && this.distance > 13 && w.occupied.get(89) === c.id) w.occupied.delete(89)
      if (back && near < 5) c.speed = 1.78
      else c.speed = Math.min(this.distance > 25 && this.distance < 98 ? 4.75 : 3.5, c.speed + 2.5 * dt)
      this.distance = Math.min(path.span, this.distance + c.speed * dt)
      this.place(c, back)
      if (this.distance >= path.span) {
        if (back) {
          this.phase = 'ready'
          this.distance = 0
          c.speed = 0
          this.place(c, false)
          return true
        }
        if (w.occupied.get(89) === c.id) w.occupied.delete(89)
        c.from = nodes[89]
        c.to = nodes[88]
        c.run = margin(c.from)
        this.phase = this.shop && this.cargo ? 'drive' : 'return'
        c.goal = nodes[this.phase === 'drive' ? this.goal : 88]
        c.next = route(c)
        c.dest = this.phase === 'drive' ? '海风咖啡' : '澄光智造岛'
        this.distance = 0
      }
      return true
    }
    if (this.phase === 'unload') {
      c.speed = 0
      c.action = '靠边卸货'
      c.dest = '海风咖啡'
      if (this.elapsed >= 7 && this.cargo) {
        const last = this.batch.at(-1)!
        last.cold += last.truck
        last.truck = 0
        last.arrive = w.minutes
        this.stockTime = 4
      }
      if (this.elapsed >= 12) {
        this.phase = 'return'
        c.dest = '澄光智造岛'
        c.goal = nodes[88]
        c.next = route(c)
        this.elapsed = 0
      }
      return true
    }
    if (c.turn < 0) {
      c.dest = this.phase === 'drive' ? '海风咖啡' : '澄光智造岛'
      if (
        this.phase === 'drive' &&
        c.from.id === this.goal &&
        c.to.id === this.final &&
        c.run >= this.stopAt
      ) {
        this.phase = 'unload'
        this.elapsed = 0
        c.speed = 0
        c.action = '靠边卸货'
        return true
      }
      if (
        this.phase === 'return' &&
        c.from.id === 88 &&
        c.to.id === 89 &&
        c.run >= w.deliveryLane(c.from, c.to).span - margin(c.to) - 0.65
      ) {
        if (w.junctionBusy(89)) {
          c.speed = 0
          c.action = '路口让行'
          return true
        }
        w.occupied.set(89, c.id)
        this.phase = 'dock'
        this.distance = 0
        this.elapsed = 0
        return true
      }
      const via = this.phase === 'drive' ? this.goal : 88,
        end = this.phase === 'drive' ? this.final : 89
      if (c.to.id === via) {
        if (c.from.id !== end || c.to.custom) {
          c.goal = nodes[end]
          c.next = c.goal
        } else {
          c.goal = nodes[nodes[via].drives.find((k) => k !== end)!]
          c.next = c.goal
        }
      } else if ((c.from.id !== via || c.to.id !== end) && c.goal.id !== via) {
        c.goal = nodes[via]
        c.next = route(c)
      }
    }
    return false
  }
  save(w?: Simulation) {
    const c = this.truck
    const { x, y, z, a, speed, run, turn, slope, from, to, goal, next } = c
    const order = w?.rooms.purchase
    const pending = order?.batch ? { batch: order.batch, remain: order.remain } : undefined
    return {
      batch: this.batch.map((a) => ({ ...a })),
      ...(pending ? { pending } : {}),
      ...(w && this.shop ? { counter: w.rooms.saveCounter(this.shop) } : {}),
      bridge: w?.occupied.get(89) === c.id,
      phase: this.phase,
      mode: this.mode,
      day: this.day,
      morningAt: this.morningAt,
      serial: this.serial,
      elapsed: this.elapsed,
      distance: this.distance,
      sold: this.sold,
      shortage: this.shortage,
      lastPaid: this.lastPaid,
      lastSale: this.lastSale,
      receipt: this.receipt,
      stockTime: this.stockTime,
      cook: this.cook,
      eaters: [...this.eaters],
      pickup: this.pickup,
      guestPaid: this.guestPaid,
      car: { x, y, z, a, speed, run, turn, slope, from: from.id, to: to.id, goal: goal.id, next: next.id },
    }
  }
  restore(w: Simulation, raw: unknown, previous?: Simulation) {
    const { nodes } = w.network
    const v = raw as ReturnType<Breakfast['save']>
    if (!v || !Array.isArray(v.batch) || !Object.hasOwn(phases, v.phase) || !v.car) return
    const c = this.truck
    let r = v.car
    if (previous) {
      if (previous.breakfast.offroad) {
        // On the greenhouse connector the stored street IDs are dormant.
        r = { ...r, from: 89, to: 88, next: nodes[88].drives[0], goal: 88 }
      } else {
        const leg = streetEdit(w, previous, true).leg(previous.breakfast.truck)
        r = {
          ...r,
          from: leg.from.id,
          to: leg.to.id,
          goal: leg.goal.id,
          next: leg.next.id,
          run: leg.run,
          speed: leg.speed,
          turn: leg.turn,
        }
      }
    }
    if (
      ![r.from, r.to, r.goal, r.next].every((i) => Number.isInteger(i) && nodes[i]) ||
      !nodes[r.from].drives.includes(r.to) ||
      !nodes[r.to].drives.includes(r.next) ||
      ![r.x, r.z, r.y, r.run, r.turn, r.slope, r.a, r.speed].every(
        (i) => Number.isFinite(i) && Math.abs(i) < 2000,
      )
    )
      return
    this.batch = v.batch
      .slice(-22)
      .filter(
        (b) =>
          b &&
          [b.id, b.day, b.total, b.truck, b.cold, b.served, b.loss].every(
            (i) => Number.isInteger(i) && numeric(i) === i,
          ) &&
          b.total === b.truck + b.cold + b.served + b.loss &&
          b.total <= 12 &&
          b.total > 0 &&
          b.pick >= 0 &&
          b.pick < 1440 &&
          Number.isFinite(b.pick) &&
          Number.isFinite(b.arrive) &&
          b.arrive >= -1 &&
          b.arrive < 1440,
      )
      .map(({ id, day, pick, arrive, total, truck, cold, served, loss }) => ({
        id,
        day,
        pick,
        arrive,
        total,
        truck,
        cold,
        served,
        loss,
      }))
    if (
      this.batch.some((row, i) => row.truck && i !== this.batch.length - 1) ||
      this.cold + this.cargo > 22
    ) {
      this.batch = []
      return
    }
    this.phase = v.phase
    this.mode = Math.floor(numeric(v.mode, 2))
    this.day = Math.max(1, Math.floor(numeric(v.day)))
    this.prev = w.minutes
    this.serial = numeric(v.serial)
    this.elapsed = numeric(v.elapsed)
    this.distance = numeric(v.distance)
    this.sold = numeric(v.sold)
    this.shortage = numeric(v.shortage)
    this.receipt = numeric(v.receipt)
    this.lastPaid = Number.isInteger(v.lastPaid) ? v.lastPaid : -1
    this.lastSale = numeric(v.lastSale)
    this.stockTime = numeric(v.stockTime, 4)
    this.cook = numeric(v.cook, 5.8)
    this.pickup = numeric(v.pickup + 1) - 1
    this.guestPaid = !!v.guestPaid
    const previousMorning = this.morningAt
    this.morningAt = clamp(
      numeric(v.morningAt, 433, this.day === 1 ? 411 : 409 + ((this.day * 17) % 25)),
      409,
      433,
    )
    if (previousMorning !== this.morningAt && this.guest && w.minutes >= 409 && w.minutes < 578)
      w.startDay(this.guest)
    if (this.shop) w.rooms.restoreCounter(w, this.shop, v.counter)
    const order = v.pending
    if (
      this.shop &&
      order &&
      numeric(order.remain, 6) > 0 &&
      this.batch.some((a) => a.id === order.batch && a.served > 0)
    ) {
      w.rooms.purchase = {
        l: this.shop,
        remain: numeric(order.remain, 6),
        item: '海风三明治',
        batch: order.batch,
      }
      w.rooms.orders.set(this.shop.id, w.rooms.purchase.remain)
    }
    if (Array.isArray(v.eaters))
      this.eaters = new Set(
        v.eaters.filter((id) => Number.isInteger(id) && w.profiles[id]?.visit?.l === this.shop),
      )
    if (!this.shop) {
      this.connect(w)
      if (this.phase === 'ready') return
    }
    const { x, y, z, a, speed, run, turn, slope } = r
    Object.assign(c, {
      x,
      y,
      z,
      a,
      speed,
      run,
      turn,
      slope,
      from: nodes[r.from],
      to: nodes[r.to],
      goal: nodes[r.goal],
      next: nodes[r.next],
      delivery: true,
      action: this.status,
      dest: this.phase === 'drive' || this.phase === 'link' ? '海风咖啡' : '澄光智造岛',
    })
    if (previous && !this.offroad) w.positionCar(c)
    if (c.turn >= 0) w.occupied.set(c.to.id, c.id)
    if (
      (this.phase === 'dock' && this.distance <= 13) ||
      (this.phase === 'link' && v.bridge === true && outward.span - this.distance <= 13)
    ) {
      if (!w.occupied.has(89)) w.occupied.set(89, c.id)
    }
    this.after(w)
  }
}
export const batchClock = (m: number) => (m < 0 ? '待到店' : clock(m))
