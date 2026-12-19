import { clamp, clockRate, mod } from './math.ts'
import type { Simulation } from './simulation.ts'

// Material never appears by changing warehouse. store = central + on the road + district stocks.
// Batches use freight vehicles in the city and estimated shuttle times in an isolated balance run.
export const depots = ['杉谷西麓', '枫林台地', '晴川里', '风铃海岸']
const gate = ['campus', 'market', 'lab', 'marina']
export function freightNetwork(sites: { lot: { kind: string } }[]) {
  return ['depot', ...gate].every((kind) => sites.some((s) => s.lot.kind === kind))
}
const weight = [0.18, 0.23, 0.29, 0.3]
const hours = [2.4, 1.85, 1.66, 1.5]
export const priorities = ['均衡供应', '储能优先', '静谧夜班', '提前备货']
export const commodities = ['温室鲜食', '循环净水', '生活用品', '维修备件']
export const limits = [7800, 14000, 3400, 1700]
export const units = ['份', 'm³', '件', '件']
export const batteryMax = 24000
type Cargo = { id: number; car: number; site: number; loads: number[]; due: number; sent: number }
export type Reserve = {
  time: number
  productionTime: number
  rotor: number
  selfHours: number
  energy: number
  store: number[]
  capacity: number
  sun: boolean
  wind: boolean
  timer: number
  random: boolean
  rides: number
  cells: number[]
  output: number[]
  priority: number
  support: boolean
  recycled: number
  scrap: number
  repaired: number
  purified: number
  grey: number
  raw: number
  collected: number
  marine: number
  condition: number
  // physical consumption, requested amounts, deliveries by due time
  used: number[]
  need: number[]
  timely: number[]
  inflow: number[]
  credit: number
  cafe: number
  bins: number[][]
  debt: number[][]
  cargo: Cargo[]
  transitHours: number[][]
  serial: number
  arrived: number
  mileage: number
  late: number
  baseNeed: number
  baseServed: number
  generation: number
  spent: number
  spill: number
  chargingLoss: number
  outsideEnergy: number
}
const zero = () => [0, 0, 0, 0]
const valid = (n: unknown, def: number, max = 1e12) =>
  typeof n === 'number' && Number.isFinite(n) ? clamp(n, 0, max) : def
const vec = (a: unknown) => limits.map((_, i) => valid(Array.isArray(a) ? a[i] : 0, 0))
export function parseSupply(raw?: Partial<Reserve>): Reserve {
  const arr = (a: unknown, i: number, d: number, max = 1e12) => valid(Array.isArray(a) ? a[i] : null, d, max)
  const store = limits.map((l, i) => arr(raw?.store, i, l * 0.65, l))
  const spare = store.slice()
  function allocate(a: unknown, k = 0) {
    return limits.map((_, i) => {
      const q = i === 1 ? 0 : arr(a, i, store[i] * k, spare[i])
      spare[i] = Math.max(0, spare[i] - q)
      return q
    })
  }
  const cargo = Array.isArray(raw?.cargo)
    ? raw.cargo.slice(0, 12).flatMap((c) => {
        if (!c || !Array.isArray(c.loads)) return []
        return [
          {
            id: Math.floor(valid(c.id, 0)),
            car: c.car === -1 ? -1 : Math.floor(valid(c.car, 0, 5000)),
            site: Math.floor(valid(c.site, 0, 3)),
            loads: allocate(c.loads),
            due: valid(c.due, 0),
            sent: valid(c.sent, 0),
          },
        ]
      })
    : []
  return {
    time: valid(raw?.time, 0),
    productionTime: valid(raw?.productionTime, 0),
    rotor: valid(raw?.rotor, 0),
    selfHours: valid(raw?.selfHours, 0),
    energy: valid(raw?.energy, 16800, batteryMax),
    store,
    capacity: valid(raw?.capacity, 1, 1),
    sun: raw?.sun !== false,
    wind: raw?.wind !== false,
    timer: valid(raw?.timer, 54, 240),
    random: raw?.random !== false,
    rides: Math.floor(valid(raw?.rides, 0)),
    cells: Array.from({ length: 12 }, (_, i) =>
      arr(raw?.cells, i, i < 4 ? 26 + i * 11 : 83 - (i % 4) * 7, 100),
    ),
    output: vec(raw?.output),
    priority: Math.floor(valid(raw?.priority, 0, 3)),
    support: raw?.support === true,
    recycled: valid(raw?.recycled, 0),
    scrap: valid(raw?.scrap, 22, 160),
    repaired: valid(raw?.repaired, 0),
    purified: valid(raw?.purified, 0),
    grey: valid(raw?.grey, 30, 200),
    raw: valid(raw?.raw, 156, 360),
    collected: valid(raw?.collected, 0),
    marine: valid(raw?.marine, 0),
    condition: valid(raw?.condition, 1, 1),
    used: vec(raw?.used),
    need: vec(raw?.need),
    timely: vec(raw?.timely),
    inflow: vec(raw?.inflow),
    credit: valid(raw?.credit, 0),
    cafe: valid(raw?.cafe, 0),
    bins: weight.map((k, j) => allocate(raw?.bins?.[j], k * 0.19)),
    debt: weight.map((_, j) => vec(raw?.debt?.[j])),
    cargo,
    serial: Math.floor(valid(raw?.serial, 0)),
    arrived: Math.floor(valid(raw?.arrived, 0)),
    transitHours: depots.map((_, j) => {
      const history = raw?.transitHours?.[j]
      return Array.isArray(history)
        ? history.slice(-7).filter((t) => typeof t === 'number' && t > 0 && t < 48)
        : []
    }),
    mileage: valid(raw?.mileage, 0),
    late: valid(raw?.late, 0),
    baseNeed: valid(raw?.baseNeed, 0),
    baseServed: valid(raw?.baseServed, 0),
    generation: valid(raw?.generation, 0),
    spent: valid(raw?.spent, 0),
    spill: valid(raw?.spill, 0),
    chargingLoss: valid(raw?.chargingLoss, 0),
    outsideEnergy: valid(raw?.outsideEnergy, 0),
  }
}
// A shift contains 65 s to walk to the spa, 110 s on the inductive seat and 65 s back.
// Slots have exactly one assigned occupant per shift. Robots sharing a seat never overlap.
export function duty(id: number, t: number) {
  const phase = mod(t + Math.floor(id / 8) * 240 - (id % 8) * 3 + 93, 720)
  const returning = phase >= 175 && phase < 240
  const pose = phase >= 240 ? 'work' : phase >= 65 && phase < 175 ? 'rest' : 'walk'
  const progress = returning ? (240 - phase) / 65 : clamp(phase / 65)
  const battery =
    phase >= 175
      ? 100 - ((phase - 175) / 610) * 78
      : phase < 65
        ? 22 + ((65 - phase) / 610) * 78
        : 22 + ((phase - 65) / 110) * 78
  return {
    pose,
    progress,
    battery,
    returning,
    task:
      pose === 'work'
        ? ['精密装配', '视觉质检', '封装入库'][Math.floor(id / 8)]
        : pose === 'rest'
          ? '云端休憩 · 补能'
          : returning
            ? '前往工位'
            : '前往休息室',
  } as const
}

// The audit uses the same physical inputs and dispatch logic, omitting scene, DOM and traffic rendering.
export type GridWorld = Pick<Simulation, 't' | 'minutes' | 'weather'> & {
  people: { length: number }
  lots: { length: number }
  cars: ArrayLike<{ ev?: { soc: number }; parking?: { phase: string } }>
}
const transported = [0, 2, 3]
const forecast = [
  [1, 1, 1, 2],
  [0, 2, 2, 3],
  [4, 4, 3],
  [2, 4, 4],
  [0, 0, 1],
]
const windBySky = [0, 180, 330, 710, 100],
  sunBySky = [1, 0.61, 0.37, 0.14, 0.62]
export class Supply {
  state = parseSupply()
  kw = 0
  load = 0
  wind = 0
  pv = 0
  service = 1
  rate = 1
  charging = 0
  input = 0
  need = zero()
  make = zero()
  history: number[][] = []
  workerCount = 0
  resting = 0
  sample = 0
  recycling = 0
  scheduled = 1
  // Equivalent temporary population for a stress scenario. No subtraction from the resident census.
  guests = 0
  private flow = zero()
  private dispatchTimer = 0
  private roadTime = 1
  private charge = 1
  private headroom(c: number) {
    const s = this.state
    let v = s.store[c]
    for (const d of s.bins) v -= d[c]
    for (const batch of s.cargo) v -= batch.loads[c]
    return Math.max(0, v)
  }
  central() {
    return limits.map((_, i) => this.headroom(i))
  }
  snack() {
    // Pet food is consumed immediately and does not replace a resident's meal.
    if (this.headroom(0) < 1) return false
    this.state.store[0]--
    this.state.used[0]++
    return true
  }
  takeFresh(amount: number) {
    if (!Number.isFinite(amount) || amount <= 0) return 0
    const s = this.state
    const q = Math.floor(Math.min(this.headroom(0), amount))
    // A cafe allocation is removed from the warehouse now, then offsets ordinary meals exactly once.
    s.store[0] -= q
    s.cafe += q
    s.used[0] += q
    s.credit += q
    return q
  }
  get backlog() {
    return limits.map((_, i) => this.state.debt.reduce((a, b) => a + b[i], 0))
  }
  get stockHours() {
    return this.state.bins.map((v, j) =>
      Math.min(...transported.map((i) => v[i] / Math.max(0.001, this.need[i] * weight[j]))),
    )
  }
  private manifest(site: number, car: number, eta?: number) {
    const s = this.state
    if (s.cargo.some((c) => c.site === site) || !this.service) return false
    const loads = zero()
    for (const i of transported) {
      const target = this.need[i] * weight[site] * (s.priority === 3 ? 32 : 24) + s.debt[site][i]
      loads[i] = Math.min(this.headroom(i), Math.max(0, Math.ceil(target - s.bins[site][i])))
    }
    if (loads[0] + loads[2] + loads[3] < 0.01) return false
    // At first use lane lengths and signals. Real routes accumulate queues and
    // occasional diversions, so use the recent median after enough arrivals.
    const samples = s.transitHours[site]
    let duration = eta ?? hours[site] * this.roadTime
    if (car >= 0 && samples.length >= 3) {
      const sorted = [...samples].sort((a, b) => a - b)
      const n = sorted.length
      const median = (sorted[Math.floor((n - 1) / 2)] + sorted[Math.floor(n / 2)]) / 2
      duration = eta === undefined ? median : clamp(median, eta * 0.8, eta * 1.35)
    }
    s.cargo.push({ id: ++s.serial, car, site, loads, sent: s.mileage, due: s.mileage + duration })
    return true
  }
  dispatch<T extends { lot: { kind: string } }>(
    car: number,
    choices: T[],
    estimate?: (dest: T) => number | undefined,
  ) {
    if (this.state.cargo.some((c) => c.car === car)) return
    const stock = this.stockHours
    for (const site of [0, 1, 2, 3].sort((a, b) => stock[a] - stock[b])) {
      const dest = choices.find((d) => d.lot.kind === gate[site])
      if (
        dest &&
        stock[site] < (this.state.priority === 3 ? 22 : 15) &&
        this.manifest(site, car, estimate?.(dest))
      )
        return dest
    }
  }
  unload(car: number, kind: string) {
    const s = this.state,
      i = s.cargo.findIndex((q) => q.car === car && gate[q.site] === kind)
    if (i >= 0) this.deliver(i)
  }
  reconcile(w: Simulation) {
    // The total already includes the goods inside each vehicle. If a saved
    // assignment no longer exists, release only its reservation at the depot.
    const assigned = new Set<number>()
    this.state.cargo = this.state.cargo.filter((a) => {
      if (a.car < 0) return !w.roadFreight
      const c = w.cars[a.car]
      if (
        !c ||
        c.delivery ||
        ![3, 10].includes(c.kind) ||
        assigned.has(c.id) ||
        !w.freight.some((d) => d.gate === c.goal && d.lot.kind === gate[a.site])
      )
        return false
      assigned.add(c.id)
      c.dest = depots[a.site] + ' · 配送'
      return true
    })
  }
  private deliver(i: number) {
    const s = this.state,
      c = s.cargo[i]
    if (c.car >= 0 && s.mileage > c.sent) {
      const samples = s.transitHours[c.site]
      samples.push(s.mileage - c.sent)
      if (samples.length > 7) samples.shift()
    }
    for (const k of transported) s.bins[c.site][k] += c.loads[k]
    if (s.mileage > c.due + 0.1) s.late++
    s.arrived++
    s.cargo.splice(i, 1)
  }
  private logistics(hr: number, roadFreight: boolean) {
    const s = this.state
    s.mileage += hr
    // With all four district depots the city has physical deliveries only.
    // No deadline can move that cargo to its destination without the truck.
    if (roadFreight) return
    for (let i = s.cargo.length - 1; i >= 0; i--) {
      const c = s.cargo[i]
      if (c.car < 0 && s.mileage >= c.due) this.deliver(i)
      else if (c.car >= 0 && s.mileage > c.due + 3) {
        // A diverted truck or a traffic reset returns the same batch to the shuttle service.
        c.car = -1
        c.due = s.mileage + hours[c.site] * this.roadTime
      }
    }
    this.dispatchTimer -= hr
    if (this.dispatchTimer <= 0) {
      this.dispatchTimer = 0.1
      // Leave time for dock collection. If no truck calls in time, hire a local shuttle.
      const stock = this.stockHours
      for (const site of [0, 1, 2, 3].sort((a, b) => stock[a] - stock[b])) {
        if (stock[site] < (s.priority === 3 ? 12 : 7) && this.manifest(site, -1)) break
      }
    }
  }
  setWeather(w: Simulation, id: number) {
    this.state.random = id < 0
    this.state.timer = 38 + Math.random() * 38
    if (id >= 0 && id <= 4) w.weather = id
  }
  get secure() {
    return (
      this.service > 0.999 &&
      this.state.store.every((v, i) => v > this.need[i] * 3) &&
      this.backlog.every((v) => v < 1e-6)
    )
  }
  chargeRate(soc: number) {
    return this.service * (soc < 32 ? 1 : this.charge)
  }
  step(w: GridWorld, dt: number, roadFreight = false) {
    const s = this.state
    if (s.random && (s.timer -= dt) <= 0) {
      const a = forecast[w.weather]
      w.weather = a[Math.floor(Math.random() * a.length)]
      s.timer = (w.weather === 3 ? 27 : 52) + Math.random() * 65
    }
    const sun = Math.max(0, Math.sin((Math.PI * (w.minutes - 350)) / 755))
    const hr = (dt * clockRate) / 60
    this.wind = s.wind ? 1440 + 260 * Math.sin(w.t * 0.013) + windBySky[w.weather] : 0
    this.pv = s.sun ? sun * 2900 * sunBySky[w.weather] : 0
    this.kw = this.pv + this.wind
    const night = w.minutes < 360 || w.minutes >= 1290,
      peak = (w.minutes >= 420 && w.minutes < 540) || (w.minutes >= 1020 && w.minutes < 1180)
    this.roadTime =
      (peak ? 1.35 : 1) * (w.weather === 3 ? 1.36 : w.weather === 2 ? 1.15 : 1) * (1 + this.guests / 900)
    this.charge = s.energy < 5000 ? 0.32 : s.priority === 1 && s.energy < 14600 ? 0.38 : peak ? 0.58 : 1
    let charge = 0,
      count = 0,
      rest = 0,
      work = 0
    for (let j = 0; j < w.cars.length; j++) {
      const c = w.cars[j]
      if (c?.ev && c.parking?.phase === 'park' && c.ev.soc < 98) {
        charge += c.ev.soc < 32 ? 1 : this.charge
        count++
      }
    }
    for (let i = 0; i < 24; i++) {
      const job = duty(i, s.time).pose
      if (job === 'rest') rest++
      if (job === 'work') work++
    }
    this.resting = rest
    this.workerCount = work
    this.charging = count
    const n = w.people.length + this.guests
    const base = 174 + w.lots.length * (0.67 + 0.22 * (1 - sun)) + 0.64 * n + rest * 4 + charge * 48
    const reserve = s.energy / batteryMax
    const lowStock = s.store.some((v, i) => v < limits[i] * 0.42)
    const ceiling = lowStock
      ? 1
      : s.priority === 2 && night
        ? 0.29
        : s.priority === 1 && reserve < 0.83 && this.kw < base + 962
          ? 0.58
          : night
            ? 0.78
            : 1
    this.scheduled = s.capacity * ceiling * (0.55 + 0.45 * s.condition)
    const available = this.kw + (s.energy > 0 ? Math.min(2800, s.energy / Math.max(1e-9, hr)) : 0)
    const outside = s.support ? Math.max(0, base - available) : 0
    s.outsideEnergy += outside * hr
    this.load = base + this.scheduled * 962
    this.service = clamp((available + outside) / base)
    this.rate = Math.min(this.scheduled, Math.max(0, (available - base) / 962))
    s.rotor += (dt * this.wind) / 1440
    s.productionTime += dt * this.rate
    s.time += dt * this.service
    const spent = base * this.service + this.rate * 962
    const net = this.kw + outside - spent
    this.input = net >= 0 ? Math.min(net * 0.938, 2800, (batteryMax - s.energy) / Math.max(hr, 1e-9)) : net
    s.energy = clamp(s.energy + this.input * hr, 0, batteryMax)
    s.spent += spent * hr
    s.baseNeed += base * hr
    s.baseServed += base * this.service * hr
    s.generation += this.kw * hr
    if (net > 0) {
      const draw = this.input / 0.938
      s.spill += Math.max(0, net - draw) * hr
      s.chargingLoss += (draw - this.input) * hr
    }
    this.material(n, w.cars.length, hr, outside, roadFreight)
    this.sample -= dt
    if (this.sample <= 0) {
      this.sample = 5
      this.history.push([w.minutes, this.kw, this.load, s.energy, ...s.store])
      if (this.history.length > 72) this.history.shift()
    }
  }
  private material(n: number, cars: number, hr: number, outside: number, roadFreight: boolean) {
    const s = this.state,
      f = this.rate * (0.83 + (0.17 * this.workerCount) / 16)
    const horizon = hr || 1e-7
    // Load includes municipal desalination, sorting, irrigation and local fibre/mineral processing.
    const water = s.store[1] > 0 ? 1 : 0.3
    this.need[0] = (n * 3) / 24
    this.need[1] = (n * 0.17) / 24 + f * 6
    this.need[2] = (n * 0.42) / 24
    this.need[3] = cars * 0.008 + 24 * 0.058 + 0.55 * this.rate
    const room = (i: number) => Math.max(0, (limits[i] - s.store[i]) / horizon)
    const reclaimed = Math.min(f * 8, (s.grey * 0.85) / horizon, room(1))
    const marine = Math.min(f * 14, room(1) - reclaimed)
    this.make[1] = marine + reclaimed
    this.make[0] = Math.min(room(0), 103 * f * water)
    // Make a spare part first in case a line and a household draw on the last kilogram.
    this.recycling = Math.min(f * 14, (s.scrap * 0.88) / horizon, (360 - s.raw) / horizon)
    const collected = Math.min(6.3 * f, Math.max(0, (360 - s.raw) / horizon - this.recycling))
    const feed = s.raw / horizon + this.recycling + collected
    this.make[3] = Math.min(5.8 * f, room(3), feed / 0.84)
    this.make[2] = Math.min(17 * f * water, room(2), Math.max(0, (feed - this.make[3] * 0.84) / 0.66))
    if (hr <= 0) return
    this.logistics(hr, roadFreight)
    s.raw = clamp(
      s.raw + hr * (this.recycling + collected - this.make[3] * 0.84 - this.make[2] * 0.66),
      0,
      360,
    )
    s.purified += reclaimed * hr
    s.marine += marine * hr
    s.recycled += this.recycling * hr
    s.collected += collected * hr
    let all = this.service >= 0.999999 && outside === 0
    for (let i = 0; i < 4; i++) {
      const q = this.make[i] * hr
      if (s.support && s.store[i] < this.need[i] * 3) {
        const imported = Math.min(0.14 * limits[i] * hr, limits[i] - s.store[i] - q)
        if (imported > 0) {
          s.store[i] += imported
          s.inflow[i] += imported
          all = false
        }
      }
      s.output[i] += q
      s.store[i] += q
      const request = this.need[i] * hr
      s.need[i] += request
      const credit = i === 0 ? Math.min(s.credit, request) : 0
      s.credit -= credit
      let late = 0,
        used = 0
      for (let j = 0; j < 4; j++) {
        const due = (request - credit) * weight[j]
        const bin = s.bins[j]
        const avail = i === 1 ? s.store[1] - used : Math.min(s.store[i] - used, bin[i])
        const now = Math.max(0, Math.min(due, avail))
        const pay = Math.min(s.debt[j][i], Math.max(0, avail - now), due * 2 + 0.01 * hr)
        s.debt[j][i] += due - now - pay
        if (i !== 1) bin[i] = Math.max(0, bin[i] - now - pay)
        late += due - now
        used += now + pay
        if (s.debt[j][i] > 1e-6) all = false
      }
      s.timely[i] += request - late
      s.store[i] = clamp(s.store[i] - used, 0, limits[i])
      s.used[i] += used
      this.flow[i] = used
      if (i === 3)
        s.condition = clamp(s.condition + hr * (request && late > 0 ? (-0.16 * late) / request : 0.12))
    }
    s.repaired += this.flow[3]
    s.grey = clamp(s.grey + this.flow[1] * 0.71 - (reclaimed * hr) / 0.85, 0, 200)
    s.scrap = clamp(
      s.scrap + this.flow[2] * 0.66 * 0.85 + this.flow[3] * 0.84 * 0.94 - (this.recycling * hr) / 0.88,
      0,
      160,
    )
    s.selfHours = all && s.store.every((v) => v > 0) ? s.selfHours + hr : 0
  }
}
