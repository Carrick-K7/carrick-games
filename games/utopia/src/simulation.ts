import { Era, type EraState } from './era.ts'
import { inDistrict, type RoadLink } from './planning.ts'
import { LifeBook } from './households.ts'
import { unitCount } from './units.ts'
import { emptyMobility, samePoint, type Mobility } from './mobility.ts'
import { cost, routing, shortest, speedFactor } from './roadRouting.ts'
export { shortest } from './roadRouting.ts'
import { Pets } from './pets.ts'
import type { Footpaths } from './footpaths.ts'
import { Social } from './social.ts'
import { Breakfast } from './breakfast.ts'
import { Drivers } from './driver.ts'
import { Distribution, type RoboCab } from './distribution.ts'
import { Supply, freightNetwork } from './supply.ts'
import { stationStep, type Landing } from './stationAccess.ts'
import { crossOnDeck } from './bridges.ts'
import { clockRate } from './math.ts'
import {
  makeTransfer,
  assignWork,
  skyway,
  transferTick,
  type WalkPoint,
  type Gate,
  type Transfer,
} from './commute.ts'
import { railFleet, runNorth, stops, entrance } from './northLine.ts'
import { isSite, sites, paths } from './quarters.ts'
import { AirportTrip } from './journey.ts'
import { Rooms, approach, type Visit } from './venues.ts'
import { room } from './interiors.ts'
import { design } from './designs.ts'
import { address, record, studentRole, type Profile, type Entry } from './routines.ts'
import { civic, residentsAt, capacity, makeLot } from './city.ts'
import { Coupe } from './coupe.ts'
import { Parking, garageAt, spaces, type Maneuver, type Garage, garages } from './parking.ts'
import { Rides } from './rides.ts'
import { islandRoutine, homesteads } from './islanders.ts'
import { bearing, margin, moon, offset, localPoint, eastWest, measured, cubic, sampleAt } from './curves.ts'

import { isSlip, through, arm, expressPoint, lead } from './express.ts'
import { fleet, fleetCount, fleetMix, carLength, citizens, islandStart } from './fleet.ts'
import { built } from './city.ts'
import { Services } from './services.ts'
import type { Rescue } from './civic.ts'
import { Economy } from './economy.ts'
import { potential, develop } from './growth.ts'
import {
  nodes,
  len,
  sample,
  between,
  createRoadNetwork,
  networkAt,
  type RoadNetwork,
  rail,
  phase,
  green,
  greenEnd,
  signalized,
  yieldsToMain,
  stations,
  length,
  type Node,
} from './map.ts'
import { mod, pi, TAU, cos, sin, dist, rand, pick, clamp, type Point } from './math.ts'
import { district, plans, type Lot } from './city.ts'
export type Actor = Point & {
  type: 'car' | 'person' | 'train'
  id: number
  name: string
  y: number
  a: number
  speed: number
  action: string
  dest: string
}
export type Car = Actor & {
  response?: Rescue
  onboard?: Person
  delivery?: boolean
  operator: string
  ev?: RoboCab
  parking?: Maneuver
  shuttle?: boolean
  slope: number
  from: Node
  to: Node
  goal: Node
  next: Node
  kind: number
  color: number
  run: number
  turn: number
  limit: number
  wait: number
}
export type Person = Actor & {
  cab?: Car
  walkInstead?: boolean
  visit?: Visit
  breakShop?: Lot
  breakAt?: number
  bought?: string
  loan?: boolean
  skip?: Lot
  log: Entry[]
  at?: Lot
  outing?: Lot
  meal?: Lot
  shelter?: Lot
  hidden?: boolean
  purpose?: string
  nextCheck?: number
  farm?: number
  back?: WalkPoint[]
  route: WalkPoint[]
  ride?: Transfer
  gate?: Gate
  ox: number
  oz: number
  age: number
  job: string
  hobby: string
  home?: Lot
  work?: Lot
  school?: Lot
  goal?: Lot
  clothes: number
  pace: number
  wait: number
  walk: number
  node: Node
}
export type Train = Actor & { north?: number; d: number; hold: number; station: number }
const palette = [
  0xfff3e4, 0x349699, 0xec6641, 0x467db3, 0xfbc445, 0xf7e7d4, 0x23384b, 0xde5240, 0x83b8c9, 0xefe7e6,
  0x679689, 0x9a6998,
]
const surnames = [...'陈周许方杨林梁何吴郑苏潘马唐沈蔡罗刘温宋黎江易方赵周钱顾邓孙李王秦钟夏白徐谢张']
const given =
  '知夏 林风 书宁 映秋 清和 一凡 星野 嘉木 泽言 海音 可心 念安 宇航 以晴 若川 子衿 语冰 阿乐 望舒 伊然 雨桐 予安 云杉 时雨 知南 晓宁 佳禾 心怡 青岚 景行 静宜 安然 玖玖 听澜 文远 晨曦 夏树'.split(
    ' ',
  )
const roles = '建筑师 插画师 教师 咖啡师 程序员 音乐人 店员 花艺师 摄影师 导游 编辑 园艺师'.split(' ')
const hobbies = '看海 游泳 探店 摄影 观鸟 骑行 读小说 弹吉他 画画 收集车票 听爵士乐'.split(' ')
const opposite = (n: Node) => nodes.find((v) => through(n, v))!
export const incoming = (c: Pick<Car, 'from' | 'to'>) => (isSlip(c.from, c.to) ? opposite(c.to) : c.from)
const direction = (a: Node, b: Node) => (isSlip(a, b) ? opposite(a) : b)
export function choices(c: Car, { nodes } = networkAt(c.to, c.next)) {
  const a = incoming(c),
    n = c.to
  const result: { left?: Node; right?: Node; straight?: Node; ramp?: Node } = {}
  for (const id of n.drives) {
    const next = nodes[id],
      b = direction(n, next)
    if (b.id === a.id) continue
    const sign = sin(bearing(n, a) + pi - bearing(n, b))
    if (isSlip(n, next)) result.ramp = next
    else if (sign > 0.1) result.right = next
    else if (sign < -0.1) result.left = next
    else result.straight = next
  }
  return result
}
const shuttleNodes = [
  [69, 44],
  [99, 44],
  [129, 44],
  [129, 14],
  [183, 14],
  [183, -16],
  [183, -46],
  [129, -46],
  [99, -46],
  [69, -46],
  [69, -16],
  [69, 14],
].map(([x, z]) => nodes.find((n) => n.x === x && n.z === z)!)
const stopLabel = (n: Node) => (n === shuttleNodes[5] ? '湾区空港 · 航站楼' : '白沙路 · 海滨换乘站')
type TripLeg = Pick<Car, 'from' | 'to' | 'goal' | 'shuttle'>
function route(c: TripLeg, { nodes, routes }: ReturnType<typeof routing>) {
  if (c.shuttle) {
    const i = shuttleNodes.indexOf(c.to)
    const next = shuttleNodes[(i + 1) % shuttleNodes.length]
    if (i >= 0 && next !== c.from) return next
  }
  const a = c.to
  let best = Infinity,
    p = nodes[a.drives[0]]
  for (const id of a.drives) {
    const n = nodes[id]
    if (direction(a, n) === incoming(c)) continue
    const d = routes[id][c.goal.id] + cost(a, n)
    if (d < best) {
      p = n
      best = d
    }
  }
  // At the end of a branch, or after a destination change on the wrong
  // side of a loop, allow a turn back instead of orbiting the block forever.
  if (a.custom && a !== c.goal && best > routes[a.id][c.goal.id] + 1e-6) return c.from
  return p
}
// Each lane has its own odometer. On the inside of a bend the same
// centreline interval gives less stopping space, especially for buses.
function lanePath(a: Node, b: Node) {
  const { lanes } = routing(networkAt(a, b))
  const key = a.id * 1024 + b.id
  let path = lanes.get(key)
  if (path) return path
  const e = between(a, b),
    reverse = e.a !== a
  const center = reverse ? e.line.slice().reverse() : e.line
  path = measured(center.map((p) => offset(p, p.a, 0, reverse ? -1.44 : 1.44)))
  path.line.forEach((p, i) => (p.y = center[i].y))
  lanes.set(key, path)
  return path
}
const laneSpan = (a: Node, b: Node) => (isSlip(a, b) || through(a, b) ? len(a, b) : lanePath(a, b).span)
export const onExpress = (c: Car) => through(c.from, c.to) || isSlip(c.from, c.to)
const newActor = (id: number, type: Actor['type'], name: string): Actor => ({
  type,
  id,
  name,
  x: 0,
  z: 0,
  y: 0,
  a: 0,
  speed: 0,
  action: '出发',
  dest: '',
})
function lane(a: Node, b: Node, d: number) {
  if (isSlip(a, b) || through(a, b)) return expressPoint(a, b, d)
  return sampleAt(lanePath(a, b), d)
}
const label = (n: Node) =>
  n.z < -224
    ? district(n.center) +
      ' · ' +
      ['白榆路', '枫溪街', '望山道', '铃兰街', '杉林大道', '桂花路', '山前街'][-n.z % 7]
    : district(n) +
      ' · ' +
      ['松涛路', '云杉街', '北湾大道', '鹭江路', '北路', '山前路', '林荫街', '海棠路', '滨海大道', '白沙路'][
        Math.round((n.z + 196) / 30)
      ]
// The four local ports stay orthogonal even where their streets curve away.
// Parameterising complete turns by distance keeps speed steady around the island.
function turnPath(c: Car) {
  const { turns } = routing(networkAt(c.to))
  const n = c.to,
    key = (c.from.id * 1024 + n.id) * 1024 + c.next.id
  const saved = turns.get(key)
  if (saved) return saved
  const m = margin(n)
  const p = lane(c.from, n, laneSpan(c.from, n) - m),
    s = lane(n, c.next, m)
  const points: Point[] = [p]
  const bend = (q: Point, r: Point, end: Point) => {
    const start = points.at(-1)!
    for (let i = 1; i <= 18; i++) points.push(cubic(start, q, r, end, i / 18))
  }
  if (n.custom && c.from === c.next) {
    const near = offset(p, p.a, m - 1.44, 0)
    const far = offset(s, s.a, 1.44 - m, 0)
    points.push(near)
    bend(offset(near, p.a, 1.92, 0), offset(far, s.a, -1.92, 0), far)
    points.push(s)
  } else if (n.fillet) {
    const f = n.fillet
    for (let j = 1; j <= 36; j++) points.push(sampleAt(f, (f.span * j) / 36, 1.44, n.next[0] !== c.from.id))
  } else if (n.rotary) {
    const a = -bearing(n, c.from),
      b = -bearing(n, c.next)
    const alpha = a - 0.57,
      sweep = mod(a - b, TAU) - 1.14
    const ring = (t: number) => offset(n.center, -t, 4.62, 0)
    const along = (t: number, d: number) => offset(ring(t), pi / 2 - t, d, 0)
    bend(offset(p, p.a, 2.45, 0), along(alpha, -1.52), ring(alpha))
    const count = Math.ceil(sweep * 16)
    for (let i = 1; i <= count; i++) points.push(ring(alpha - (sweep * i) / count))
    bend(along(alpha - sweep, 1.52), offset(s, s.a, -2.45, 0), s)
  } else {
    const reach = dist(p, s) * 0.39
    bend(offset(p, p.a, reach, 0), offset(s, s.a, -reach, 0), s)
  }
  const curve = measured(points)
  turns.set(key, curve)
  return curve
}
function placeCar(c: Car) {
  const curve = c.turn >= 0 ? turnPath(c) : null
  const pos = curve ? sampleAt(curve, c.turn * curve.span) : lane(c.from, c.to, c.run)
  c.x = pos.x
  c.z = pos.z
  c.y = 0.108 + pos.y
  c.a = pos.a
  c.slope = curve
    ? 0
    : Math.atan2(lane(c.from, c.to, c.run + 0.78).y - lane(c.from, c.to, c.run - 0.78).y, 1.56)
}
export class Simulation {
  readonly era = new Era()
  readonly life = new LifeBook()
  readonly money = new Economy()
  readonly services = new Services()
  readonly network: RoadNetwork
  private readonly paths: ReturnType<typeof routing>
  readonly route = (c: TripLeg) => route(c, this.paths)
  private gates = new WeakMap<Lot, { x: number; z: number; node: Node }>()
  gateOf(l: Lot) {
    const old = this.gates.get(l)
    if (old && old.x === l.x && old.z === l.z) return old.node
    const node = this.network.hub(l)
    this.gates.set(l, { x: l.x, z: l.z, node })
    return node
  }
  t = 0
  breakfast = new Breakfast()
  social = new Social()
  pets = new Pets()
  supply = new Supply()
  fleet = new Distribution()
  drivers = new Drivers()
  positionCar(c: Car) {
    placeCar(c)
  }
  // Stop distances must use the vehicle's lane, including inside bends.
  deliveryLane(from: Node, to: Node) {
    return lanePath(from, to)
  }
  // A nearby cab may be facing the wrong way. Follow its actual turn rules
  // through pickup and drop-off without moving it or changing the passenger.
  hasDirectCabRoute(c: Pick<Car, 'from' | 'to'>, pickup: Node, drop: Node) {
    const leg = { from: c.from, to: c.to, goal: pickup }
    for (const goal of [pickup, drop]) {
      leg.goal = goal
      while (leg.to !== goal) {
        const next = this.route(leg)
        if (this.paths.routes[next.id][goal.id] >= this.paths.routes[leg.to.id][goal.id]) return false
        leg.from = leg.to
        leg.to = next
      }
    }
    return true
  }
  // Local buses may serve the next curb on request. Only offer an alighting
  // point already on this leg of the line, with a shorter walk from there.
  busExit(c: Car, terminus: Node, destination: Lot) {
    const leg = { from: c.from, to: c.to, goal: terminus }
    let best = Math.min(45, dist(c.to.center, destination) * 0.6)
    let exit: Node | undefined
    for (let i = 0; i < 10 && leg.to !== terminus; i++) {
      const next = this.route(leg)
      if (this.paths.routes[next.id][terminus.id] >= this.paths.routes[leg.to.id][terminus.id]) break
      const d = dist(next.center, destination)
      if (d < best && !next.rotary && !next.fillet && !isSlip(leg.to, next) && !through(leg.to, next)) {
        best = d
        exit = next
      }
      leg.from = leg.to
      leg.to = next
    }
    return exit && this.hasDirectCabRoute(c, c.to, exit) ? exit : undefined
  }
  // Travel time in city hours. Count the actual directed lanes, turns and
  // expected waits for each approach, including the reassigned crossing time.
  private freightHours(c: Car, goal: Node) {
    const leg = { from: c.from, to: c.to, goal }
    let elapsed = 1.6
    for (let i = 0; i < this.network.nodes.length && leg.to !== goal; i++) {
      const at = leg.to
      const next = this.route(leg)
      if (signalized(at, this.network)) {
        const ew = greenEnd(at, true, this.network)
        const stop = 26 - (eastWest(at, leg.from) ? ew : greenEnd(at, false, this.network) - ew - 1)
        elapsed += (stop * stop) / (2 * 26)
      } else if (at.drives.length > 2) elapsed += yieldsToMain(at, leg.from) ? 3 : 1
      elapsed += laneSpan(at, next) / (c.limit * speedFactor(at, next))
      leg.from = at
      leg.to = next
    }
    return leg.to === goal ? (elapsed * clockRate) / 60 : undefined
  }
  hail(p?: Person) {
    return this.fleet.hail(this, this.route, p)
  }
  // If the east garage is empty, bring a real vehicle back to the correct
  // side of its entrance. A car already turning cannot change its next lane.
  requestTransfer(g: Garage) {
    let best: Car | undefined,
      cost = Infinity
    for (const c of this.cars) {
      if (
        this.reserved(c) ||
        c === this.driver ||
        c.parking ||
        c.turn >= 0 ||
        c.kind === 1 ||
        carLength(c.kind) > 2.41
      )
        continue
      const approaching = c.from === g.from && c.to === g.to && c.run <= g.start
      if (!approaching && !this.hasDirectCabRoute(c, g.from, g.to)) continue
      const d = approaching
        ? g.start - c.run
        : dist(c, c.to.center) + this.paths.routes[c.to.id][g.from.id] + g.start
      if (d < cost) {
        best = c
        cost = d
      }
    }
    if (!best) return
    best.goal = best.from === g.from && best.to === g.to && best.run <= g.start ? g.to : g.from
    best.next = this.route(best)
    best.dest = g.name + '停车场 · 接旅客'
    return best
  }
  rides = new Rides()
  rooms = new Rooms()
  trip = new AirportTrip()
  readonly coupe = new Coupe()
  parking = new Parking()
  minutes = 980
  speed = 1
  locked = false
  weather = 0
  r = rand(14203)
  cars: Car[] = []
  people: Person[] = []
  profiles: Person[] = []
  trains: Train[] = []
  occupied = new Map<number, number>()
  lots: Lot[] = []
  homes: Lot[] = []
  jobs: Lot[] = []
  freight: { lot: Lot; gate: Node }[] = []
  roadFreight = false
  deliveries = 0
  setTime(minute: number) {
    this.fleet.cancel(this)
    this.drivers.cancel(this)
    this.minutes = mod(minute, 1440)
    this.breakfast.seek(this)
    this.social.seek(this)
    for (const dog of this.pets.dogs.values()) dog.seek(this.minutes)
    this.rooms.reset()
    for (const p of this.people) if (p.farm === undefined && p !== this.trip.owner) this.startDay(p)
    this.spread(0)
    // Seeking while paused recreates visits before any motion tick.
    // Align an active barista with the order still visible on the counter.
    if (this.breakfast.scene(this).stage !== 'idle') this.breakfast.after(this)
  }
  leisure: Lot[] = []
  driver: Car | null = null
  throttle = 0
  steering: 'left' | 'right' | 'straight' | 'ramp' | null = null
  cruise = false
  // Keep daily routines running while the city's long-term state is held.
  stable = false
  growth = true
  get growing() {
    return this.growth && !this.stable
  }
  growthTick = 0
  revision = 0
  private lanes = new Map<number, Car[]>()
  private crossing = new Set<number>()
  private wave: Float64Array
  private leadCar: Int32Array
  private arrivalScore: Float64Array
  private approachAge = new Float64Array(fleetCount)
  private blocked = new Float64Array(fleetCount)
  walker: Point | null = null
  footpaths?: Footpaths
  // Updating a signal preserves vehicles, queues, pedestrian positions and the
  // running cycle. Never write to nodes shared with another city's base map.
  retime(mobility: Mobility) {
    const { timings, nodes } = this.network
    timings.clear()
    for (const n of nodes) {
      const setting = mobility.signals.find((s) => samePoint(s, n.center))
      if (setting) timings.set(n.id, setting.mode)
      if (n.custom) n.timing = setting?.mode
    }
    this.mobility = mobility
  }
  constructor(
    lots: Lot[],
    minute = 980,
    weather = 0,
    profiles: Profile[] = [],
    calendar?: unknown,
    readonly roads: readonly RoadLink[] = [],
    public mobility: Mobility = emptyMobility(),
    lifeData?: unknown,
    eraData?: EraState,
  ) {
    this.network = createRoadNetwork(roads, mobility)
    this.rooms.onService = (l,item) => {
      if (!this.coupe.stamps.includes(item)) this.coupe.stamps.push(item)
      const stamp = ' · 集章 ' + this.coupe.stamps.length + '/4'
      if (l.kind === 'school')
        return '公开课 · 全校 ' + this.people.filter(p => p.school === l).length + ' 人' + stamp
      if (l.kind === 'fire') {
        const call = this.services.state.calls.find(c=>c.kind==='fire' && c.exercise) ??
          this.services.open(this, 'fire')
        return (call ? '消防演练 #' + call.no + ' · U 查看' : '队伍繁忙 · 完成安全培训') + stamp
      }
      if (l.kind === 'hospital')
        return '登记完成 · 出勤救护车 ' + this.services.state.calls.filter(c=>c.kind==='health' && c.car>=0).length + ' 辆' + stamp
      const near = this.people.filter(p=>p.home).sort((a,b)=>dist(a.home!,l)-dist(b.home!,l))[0]
      return (near ? '物品已归还给' + near.name : '物品已登记') + stamp
    }
    this.paths = routing(this.network)
    const { nodes, edges } = this.network
    this.wave = new Float64Array(nodes.length).fill(-100)
    this.leadCar = new Int32Array(nodes.length).fill(-1)
    this.arrivalScore = new Float64Array(nodes.length)
    this.minutes = minute
    this.weather = weather
    const r = this.r
    const slots = edges
      .filter((e) => !e.walkOnly)
      .flatMap((e) => [
        [e.a, e.b],
        [e.b, e.a],
      ])
      .map((pair) => ({ pair, priority: r() }))
      .sort((a, b) => a.priority - b.priority)
    // Spread the first four drivers across the new ramps, with no competing spawn on the approach.
    const slips = nodes
      .filter((n) => arm(n) >= 0)
      .map((n) => ({ pair: [n, nodes.find((b) => isSlip(n, b))!], priority: 0 }))
    slots.unshift(...slips)
    for (const [id, start] of [
      [8, 3],
      [36, 9],
    ]) {
      const idx = slots.findIndex(
        ({ pair }) => pair[0] === shuttleNodes[start] && pair[1] === shuttleNodes[start + 1],
      )
      ;[slots[id], slots[idx]] = [slots[idx], slots[id]]
    }
    for (const id of [6, 7]) {
      const index = slots.findIndex(({ pair: [a, b] }) => (id === 6 ? moon(a, b) : moon(b, a)))
      ;[slots[id], slots[index]] = [slots[index], slots[id]]
    }
    for (let i = 0; i < fleetCount; i++) {
      const [from, to] = slots[i].pair,
        kind = fleetMix[i % fleetMix.length],
        goal = pick(nodes, r)
      const c: Car = {
        ...newActor(i, 'car', fleet[kind][0] + ' ' + (i + 101)),
        kind,
        operator: '',
        from,
        to,
        goal,
        next: goal,
        slope: 0,
        run: isSlip(from, to)
          ? lead + 18
          : through(from, to)
            ? 60
            : margin(from) + 1.85 + (laneSpan(from, to) - margin(from) - margin(to) - 3.7) * r(),
        turn: -1,
        limit: carLength(kind) > 3 ? 3.65 : r() * 1.5 + 3.72,
        color:
          kind === 1
            ? 0xffb619
            : kind === 2
              ? 0x00acab
              : kind === 11
                ? 0xd24f39
                : kind === 9
                  ? 0x34a69a
                  : pick(palette, r),
        wait: 0,
      }
      if (i === 8 || i === 36) {
        c.shuttle = true
        c.name = '空港快线 A1 · ' + (i === 8 ? '01' : '02')
        c.color = 0x26609c
        c.goal = shuttleNodes[i === 8 ? 5 : 1]
      }
      c.next = this.route(c)
      c.dest = c.shuttle ? stopLabel(c.goal) : label(goal)
      c.speed = c.limit
      c.action = '行驶中'
      placeCar(c)
      this.cars.push(c)
    }
    // Initial occupancy uses the very same cars and spaces as later visits.
    const residents = this.cars
      .filter((c) => c.id >= 43 && carLength(c.kind) <= 2.41 && c.kind !== 1)
      .reverse()
    for (const [i, s] of spaces.entries())
      if ((s.slot + 1) % 3 !== 0) {
        const c = residents.pop()!
        this.parking.reserve(c, s, 12 + ((i * 31) % 109))
        c.next = this.route(c)
      }
    this.rides.idle(this.t)
    const names = new Set<string>()
    for (let i = 0; i < citizens; i++) {
      const n = nodes[0]
      const id = i >= islandStart ? i + homesteads.length : i
      const personality = rand(114223 + Math.imul(i, 73856093))
      let name = pick(surnames, personality) + pick(given, personality)
      while (names.has(name) || name === '林夏') name = pick(surnames, personality) + pick(given, personality)
      names.add(name)
      const p: Person = {
        log: [],
        ox: 0,
        oz: 0,
        ...newActor(id, 'person', name),
        age: 18 + Math.floor(personality() * 50),
        job: pick(roles, personality),
        hobby: pick(hobbies, personality),
        node: n,
        route: [],
        pace: 0.82 + r() * 0.38,
        walk: r() * 4,
        clothes: pick(palette, personality),
        wait: 0,
      }
      this.profiles[id] = p
    }
    for (const [farm, plot] of homesteads.entries()) {
      const id = islandStart + farm,
        donor = this.profiles[83 + farm]
      const p: Person = {
        ...donor,
        ...newActor(
          id,
          'person',
          ['温小满', '林夏', '许清河', '叶初霁', '何雨田', '周白露', '方静禾', '陈麦冬'][farm],
        ),
        farm,
        job: plot.seed + '种植户',
        hobby: ['赶海', '观鸟', '烘焙', '钓鱼'][farm % 4],
        home: makeLot('villa', plot.x, plot.s * 10, 8000001 + farm),
        work: makeLot('park', plot.x, plot.s * 26, 8100001 + farm),
        log: profiles[id]?.log.slice() ?? [],
        goal: undefined,
        back: undefined,
        route: [],
        wait: 0,
      }
      islandRoutine(p, this.minutes, this.t, 0, this.weather)
      record(p, this.minutes, p.dest.endsWith('田') ? -2 : -1, 1)
      this.profiles[id] = p
    }
    for (let i = 0; i < 3; i++) {
      const d = [142, 397, 779][i],
        p = rail(d)
      this.trains.push({
        ...newActor(i, 'train', '晴屿轻轨 0' + (i + 1) + ' 号'),
        d,
        hold: 0,
        station: (i + 1) % stations.length,
        x: p.x,
        z: p.z,
        y: 5.36,
        a: p.a,
        dest: stations[(i + 1) % stations.length].name,
        speed: 8.3,
        action: '环线运行',
      })
    }
    for (let i = 0; i < railFleet; i++) {
      const t: Train = {
        ...newActor(3 + i, 'train', '北河线 N' + (i + 1)),
        station: 0,
        d: 0,
        hold: 0,
        north: 1,
      }
      runNorth(t, this.t)
      this.trains.push(t)
    }
    this.lots = lots
    this.rooms.checkout = (p, l) => (this.stable ? 0 : this.money.buy(p, l))
    this.era.restore(eraData)
    this.life.restore(this, lifeData, profiles)
    this.money.quarter = this.life.quarter
    this.connect(lots, profiles, calendar)
    this.fleet.register(this)
    this.drivers.init(this, this.route)
    this.supply.step(this, 0)
    this.spread(0)
    this.spread(0)
  }
  // New profiles never consume the traffic or the original city's random
  // sequence. Their stable append-only ID also anchors journals and saves.
  newResident(name: string, age: number, home?: Lot): Person {
    const id = this.profiles.length
    const personal = rand(17723 + Math.imul(id, 73856093))
    const occupation = pick(roles, personal)
    const p: Person = {
      ...newActor(id, 'person', name),
      log: [],
      home,
      age,
      job: age < 18 ? studentRole(age) : occupation,
      hobby: pick(hobbies, personal),
      node: home ? this.gateOf(home) : this.network.nodes[0],
      route: [],
      pace: 0.82 + personal() * 0.38,
      walk: personal() * 4,
      clothes: pick(palette, personal),
      wait: 0,
      ox: 0,
      oz: 0,
      hidden: true,
    }
    this.profiles.push(p)
    return p
  }
  private leaveAddress(p: Person) {
    if (p === this.trip.owner) this.trip.release(this)
    if (p.cab) {
      const moving = new Set([p])
      this.fleet.cancel(this, moving)
      this.drivers.cancel(this, moving)
    }
    this.rooms.drop(p)
    this.breakfast.eaters.delete(p.id)
    p.at = p.goal = p.skip = p.breakShop = undefined
    p.breakAt = p.nextCheck = undefined
    p.ride = p.gate = undefined
    p.cab = undefined
    p.back = []
    p.route = []
    p.speed = p.wait = p.ox = p.oz = 0
    p.dest = ''
    p.purpose = undefined
    p.hidden = true
  }
  passFarm(from: Person, to: Person) {
    Object.assign(to,{farm:from.farm,job:from.job,home:from.home,work:from.work})
    from.home=from.work=from.farm=undefined
    from.at=from.goal=undefined
    from.hidden=true
    islandRoutine(to,this.minutes,this.t,0,this.weather)
  }
  retireAddress(p: Person, away: boolean) {
    this.leaveAddress(p)
    p.home = p.work = p.school = p.outing = p.meal = p.shelter = undefined
    p.action = away ? '已迁出' : '已离世'
    p.log = []
  }
  resettle(ids: number[]) {
    const moving = new Set(ids.map((id) => this.profiles[id]).filter((p) => p && p.farm === undefined))
    if (!moving.size) return
    // Leave unrelated bookings, deliveries and terminal reservations running.
    for (const p of moving) this.leaveAddress(p)
    this.connect(this.lots)
  }
  private housing(mainland: Person[], profiles?: Profile[]) {
    const homes = new Map(this.homes.map((l) => [l.id, l]))
    const original = (p: Person) => homes.get(profiles?.[p.id]?.home ?? p.home?.id ?? -1)
    const room = (l: Lot) => Math.floor(capacity(l) * (l.growth?.fill ?? 1)) - (residentsAt.get(l) ?? 0)
    const assigned = new Map<Person, Lot>()
    const held = new Set<Person>()
    const waiting: Person[][] = []
    const doors = new Map<number, number>()
    const familyDoors = new Set<number>()
    const door = (p: Person, l: Lot) => l.id * 4 + p.id % unitCount(l)
    const place = (p: Person, l: Lot) => {
      const old = assigned.get(p)
      if (old) {
        residentsAt.set(old, residentsAt.get(old)! - 1)
        const previous = door(p, old)
        doors.set(previous, doors.get(previous)! - 1)
      }
      assigned.set(p, l)
      residentsAt.set(l, (residentsAt.get(l) ?? 0) + 1)
      const key = door(p, l)
      doors.set(key, (doors.get(key) ?? 0) + 1)
    }
    const fits = (p: Person, l: Lot) => room(l) > 0 &&
      (!familyDoors.has(door(p, l)) || (doors.get(door(p, l)) ?? 0) < 4)
    const reserve = (family: Person[], l?: Lot) => {
      if (!l || room(l) < family.length) return false
      const key = door(family[0], l)
      if ((doors.get(key) ?? 0) + family.length > 4 || family.some((p) => door(p, l) !== key)) return false
      familyDoors.add(key)
      for (const p of family) place(p, l)
      return true
    }
    // Reserve one doorway for each household. When a building is lost, wait
    // together for sufficient space instead of sending children to other homes.
    for (const p of mainland) {
      if (held.has(p) || !this.life.protected(p.id)) continue
      const family = this.life.household(this, p.id)
        .map((id) => this.profiles[id])
        .filter((v) => v && v.farm === undefined && !held.has(v))
      if (family.length < 2) continue
      for (const v of family) held.add(v)
      if (!reserve(family, original(p))) waiting.push(family)
    }
    for (const p of mainland) {
      if (held.has(p)) continue
      const current = original(p)
      if (current && fits(p, current)) place(p, current)
    }
    for (const family of waiting) {
      const ref = family[0].home
      const options = ref ? this.homes.slice().sort((a, b) => dist(a, ref) - dist(b, ref)) : this.homes
      options.some((l) => reserve(family, l))
    }
    return { assigned, held, room, fits, place }
  }
  connect(lots: Lot[], profiles?: Profile[], calendar?: unknown) {
    const { routeDist } = this.paths
    if (this.lots !== lots) {
      this.fleet.cancel(this)
      this.drivers.cancel(this)
    }
    const previousJobs = this.jobs
    const present = new Set(lots)
    if (this.trip.owner && !present.has(this.trip.owner.home!)) {
      this.trip.release(this)
    }
    this.freight = lots
      .filter((l) => isSite(l.kind) && l.kind !== 'lake')
      .map((l) => ({ lot: l, gate: this.gateOf(l) }))
    this.roadFreight = freightNetwork(this.freight)
    this.supply.reconcile(this)
    this.lots = lots
    const open = (l: Lot) => built(l) && (l.growth?.fill ?? 1) > 0
    this.homes = lots.filter((l) => open(l) && plans[l.kind][3] > 0)
    this.jobs = lots.filter(
      (l) =>
        open(l) &&
        (civic(l.kind) || isSite(l.kind) ||
          ['library', 'clinic', 'tower', 'shop', 'mall', 'spire', 'hotel', 'twin'].includes(l.kind)),
    )
    this.leisure = lots.filter(
      (l) =>
        built(l) &&
        [
          'library',
          'park',
          'garden',
          'shop',
          'shell',
          'wheel',
          'mall',
          'market',
          'lake',
          'marina',
          'campus',
        ].includes(l.kind),
    )
    for (const l of lots) residentsAt.set(l, 0)
    const changes = new Set<Person>()
    const hubs = new Map(lots.map((l) => [l, this.gateOf(l)]))
    const jobs = new Map(this.jobs.map((l) => [l.id, l]))
    const initial = this.people.length === 0
    const mainland = this.profiles.filter((p) => p.farm === undefined && !this.life.exits.has(p.id))
    const { assigned, held, room, fits, place } = this.housing(mainland, profiles)
    // Keep existing households together across edits. Assign only the vacant
    // places, round-robin by household size, never beyond a building's capacity.
    for (const p of mainland) {
      const saved = profiles?.[p.id]
      p.loan = saved?.loan ?? p.loan
      p.bought = saved?.bought ?? p.bought
      if (p.visit && !present.has(p.visit.l)) this.rooms.drop(p)
      if (p.breakShop && (!present.has(p.breakShop) || (p.work && dist(p.breakShop, p.work) > 53))) {
        p.breakShop = undefined
        p.breakAt = undefined
      }
      if (saved) p.log = saved.log.slice()
      const old = p.home
      const next = assigned.get(p)
      p.home = next
      if (old && old.id !== next?.id) this.leaveAddress(p)
      if (
        !old ||
        !next ||
        next.x !== old.x ||
        next.z !== old.z ||
        next.turn !== old.turn ||
        next !== old ||
        !p.goal ||
        !present.has(p.goal)
      )
        changes.add(p)
    }
    // The established city can have enough housing for every profile. Give a
    // newly built waterfront home its first tenant without emptying another
    // house or moving the same resident again on reload. Zoned lots fill later.
    for (const l of this.homes) {
      if (l.growth || !hubs.get(l)?.custom || residentsAt.get(l) || room(l) < 1) continue
      const newcomer = this.newcomer(l, mainland)
      if (!newcomer) continue
      place(newcomer, l)
      newcomer.home = l
      changes.add(newcomer)
      record(newcomer, this.minutes, l.id, 2)
    }
    // Members of a household share a shortlist, as do colleagues at lunch.
    // Keep only the first few lots, in the original lot order for equal costs.
    // Rebuild these lists when construction changes the available destinations.
    const nearby = (pool: Lot[], count: number) => {
      const cache = new Map<Lot, Lot[]>()
      const ends = pool.map((l) => hubs.get(l)!.id)
      return (ref: Lot, seed: number) => {
        let list = cache.get(ref)
        if (!list) {
          const row = routeDist[hubs.get(ref)!.id]
          const scores: number[] = []
          list = []
          let cutoff = Infinity
          for (let i = 0; i < pool.length; i++) {
            const walk = row[ends[i]]
            if (walk >= cutoff) continue
            const d = walk + dist(ref, pool[i]) * 0.63
            if (d >= cutoff) continue
            let k = scores.length
            while (k && scores[k - 1] > d) k--
            scores.splice(k, 0, d)
            list.splice(k, 0, pool[i])
            if (scores.length > count) {
              scores.pop()
              list.pop()
            }
            cutoff = Math.min(scores[0] + 33, scores[count - 1] ?? Infinity)
          }
          while (scores.length && scores.at(-1)! >= scores[0] + 33) {
            scores.pop()
            list.pop()
          }
          cache.set(ref, list)
        }
        return list[seed % list.length]
      }
    }
    const indoor = this.leisure.filter((l) => ['library', 'shop', 'mall', 'shell'].includes(l.kind))
    const outside = this.leisure.filter((l) =>
      ['park', 'garden', 'wheel', 'lake', 'market', 'campus', 'marina'].includes(l.kind),
    )
    const workplace = nearby(
      this.jobs.filter((l) => !isSite(l.kind)),
      5,
    )
    const localSchool = nearby(this.jobs.filter((l) => l.kind === 'school'), 1)
    const school = nearby(this.jobs.filter((l) => l.kind === 'library' || l.kind === 'campus'), 1)
    const gallery = nearby(indoor.filter((l) => l.kind === 'shell'), 1)
    const study = (home: Lot) => {
      const close = (l?: Lot) => l && dist(l, home) <= 140 &&
        routeDist[hubs.get(home)!.id][hubs.get(l)!.id] <= 175 ? l : undefined
      return close(localSchool(home, 0)) ?? close(school(home, 0)) ?? close(gallery(home, 0))
    }
    const shelter = nearby(indoor, 4)
    const lunch = nearby(
      indoor.filter((l) => l.kind === 'shop' || l.kind === 'mall'),
      2,
    )
    const outdoors = nearby(outside, 3)
    const leisure = nearby(this.leisure, 4)
    const destination = nearby(
      outside.filter((l) => isSite(l.kind)),
      2,
    )
    const roles = { hospital: '急诊医生', school: '教师', police: '社区民警', fire: '消防员' }
    let cursor = 0
    for (const p of mainland) {
      if (!p.home) {
        let best = Infinity,
          at = -1
        for (let j = 0; j < this.homes.length && !held.has(p); j++) {
          const k = (cursor + j) % this.homes.length,
            l = this.homes[k]
          const size = residentsAt.get(l) ?? 0
          if (fits(p, l) && size < best) {
            best = size
            at = k
            if (!size) break
          }
        }
        if (at < 0) {
          p.route = []
          p.at = undefined
          p.goal = undefined
          p.school = undefined
          p.hidden = true
          p.speed = 0
          p.action = '等待迁入'
          continue
        }
        p.home = this.homes[at]
        cursor = (at + 1) % this.homes.length
        place(p, p.home)
      }
      if (p.age < 18) {
        const next = p.age >= 6 ? study(p.home) : undefined
        if (next !== p.school || p.job !== studentRole(p.age)) changes.add(p)
        p.school = next
        p.work = p.home
        p.job = studentRole(p.age)
        p.gate = undefined
        p.breakShop = p.outing = p.meal = p.shelter = undefined
        p.breakAt = undefined
        continue
      }
      p.school = undefined
      const job = profiles?.[p.id]?.job ?? p.work?.id
      p.work = jobs.get(job ?? -1) ?? workplace(p.home, p.id * 31 + 3) ?? p.home
      if (p.work.kind === 'shop')
        p.job = [
          '咖啡师',
          '烘焙师',
          '花艺师',
          '书店店员',
          '果铺店员',
          '面点师',
          '茶艺师',
          '唱片店员',
          '甜品师',
        ][design(p.work)]
      else if (civic(p.work.kind)) p.job = roles[p.work.kind]
      else if (p.work.kind === 'library') p.job = '图书管理员'
      else if (p.work.kind === 'clinic') p.job = '社区医生'
      else if (p.work.kind === 'hotel') p.job = '酒店前台'
      else if (p.work.kind === 'mall') p.job = '店员'
      else p.job = ['建筑师', '插画师', '程序员', '摄影师', '编辑', '设计师'][p.id % 6]
      p.shelter = shelter(p.home, p.id * 7 + 1)
      p.meal = lunch(p.work, p.id * 17)
      if (p.meal && dist(p.meal, p.work) > 38) p.meal = undefined
      p.outing = ['观鸟', '看海', '摄影', '画画', '骑行'].includes(p.hobby)
        ? (outdoors(p.home, p.id * 5) ?? p.shelter)
        : (p.shelter ?? leisure(p.home, p.id))
      if (
        p.outing &&
        (dist(p.home, p.outing) > 82 || routeDist[hubs.get(p.home)!.id][hubs.get(p.outing)!.id] > 115)
      )
        p.outing = undefined
      if (!p.gate && p.id % 3 === 1) {
        const special = destination(p.home, p.id * 7)
        if (
          special &&
          special !== p.work &&
          dist(special, p.home) < 108 &&
          routeDist[hubs.get(p.home)!.id][hubs.get(special)!.id] < 126
        )
          p.outing = special
      }
    }
    const adults = mainland.filter((p) => p.age >= 18)
    for (const cafe of this.jobs.filter((l) => l.kind === 'shop' && design(l) === 0)) {
      if (adults.some((p) => p.home && p.work === cafe)) continue
      const local = adults.filter(
        (p) => p.home && !p.cab && p !== this.trip.owner && dist(p.home, cafe) < 71 && p.job !== '咖啡师',
      )
      const barista = local.sort((a, b) => dist(a.home!, cafe) - dist(b.home!, cafe))[0]
      if (barista) {
        barista.work = cafe
        barista.job = '咖啡师'
        changes.add(barista)
      }
    }
    // A small shop needs one person on the counter. Fill an uncovered shift from
    // a local office, keeping existing assignments (including restored ones) first.
    for (const l of this.jobs.filter((l) => l.kind === 'shop' && design(l) !== 0).sort((a, b) => b.z - a.z)) {
      if (adults.some((p) => p.home && p.work === l)) continue
      const p = adults
        .filter(
          (p) =>
            p.home &&
            p.work &&
            ['mall', 'hotel', 'tower', 'twin', 'spire'].includes(p.work.kind) &&
            dist(p.home, l) < 71 &&
            !p.breakShop &&
            !p.cab &&
            p !== this.trip.owner,
        )
        .sort((a, b) => dist(a.home!, l) - dist(b.home!, l))[0]
      if (!p) continue
      p.job = [
        '咖啡师',
        '烘焙师',
        '花艺师',
        '书店店员',
        '果铺店员',
        '面点师',
        '茶艺师',
        '唱片店员',
        '甜品师',
      ][design(l)]
      p.work = l
      changes.add(p)
    }
    // Give the seafront shops real colleagues and a staggered lunch trade.
    const cafe = this.jobs.find((l) => l.kind === 'shop' && !design(l))
    if (cafe) {
      const offices = this.jobs
        .filter((l) => ['tower', 'hotel', 'mall'].includes(l.kind) && dist(l, cafe) < 40)
        .sort((a, b) => dist(a, cafe) - dist(b, cafe))
      const permanent = new Set(
        this.jobs.filter((l) => l.kind === 'shop').map((l) => adults.find((p) => p.work === l && p.home)),
      )
      const regulars = adults
        .filter(
          (p) =>
            p.home &&
            p.work !== cafe &&
            !p.cab &&
            p !== this.trip.owner &&
            !permanent.has(p) &&
            dist(p.home, cafe) < 109 &&
            p.job !== '咖啡师' &&
            ((initial && !profiles?.[p.id]?.job) || (!!p.work && dist(p.work, cafe) < 53)),
        )
        .sort((a, b) => a.id - b.id)
        .slice(0, 11)
      regulars.forEach((p, i) => {
        if (!p.breakShop || p.breakShop !== cafe) {
          p.breakShop = cafe
          p.breakAt = 966 + (1 + i - regulars.length) * 39
          if (initial && offices.length && !profiles?.[p.id]?.job) {
            p.work = offices[i % offices.length]
            p.job = p.work.kind === 'hotel' ? '酒店前台' : '设计师'
          }
          changes.add(p)
        }
      })
    }
    const added = this.jobs.some((l) => !previousJobs.some((a) => a.id === l.id) && isSite(l.kind))
    const hires = assignWork(
      adults,
      this.jobs,
      routeDist,
      (p) =>
        p !== this.trip.owner &&
        !p.cab &&
        (initial ? !profiles?.[p.id]?.job : added && !p.ride && !isSite(p.work!.kind) && !p.gate),
      this.network,
      hubs,
    )
    // Offer new service posts to local office workers after essential shops and island shifts are staffed.
    for (const site of this.jobs) {
      if (!civic(site.kind) || adults.some((p) => p.home && p.work === site)) continue
      const staff = adults.filter((p) =>
        p.home && p.work && ['mall', 'hotel', 'tower', 'twin', 'spire'].includes(p.work.kind) &&
        !p.cab && !p.ride && !p.gate && !p.breakShop && p !== this.trip.owner &&
        routeDist[hubs.get(p.home)!.id][hubs.get(site)!.id] < 150,
      ).sort((a, b) => dist(a.home!, site) - dist(b.home!, site))[0]
      if (!staff) continue
      staff.work = site
      staff.job = roles[site.kind]
      staff.meal = undefined
      changes.add(staff)
    }
    this.people = this.profiles.filter((p) => p.home)
    this.breakfast.connect(this)
    this.pets.link(this)
    if (!this.social.restore(this, calendar)) this.social.rebuild(this)
    // Build each itinerary once, after jobs, households and appointments are linked.
    for (const p of mainland) if (p.home && (changes.has(p) || hires.has(p))) this.startDay(p)
    this.drivers.assign(this)
    this.life.ready(this)
    this.money.connect(this)
    this.services.connect(this)
  }
  schedule(p: Person) {
    return this.breakfast.schedule(p, this.minutes, this.social.plan(this, p))
  }
  startDay(p: Person) {
    if (this.trip.owner === p || p.cab) return
    p.walkInstead = false
    this.rooms.drop(p)
    p.ride = undefined
    p.skip = undefined
    const s = this.schedule(p)
    const settled = !!p.gate && this.minutes - s.time > 225
    const start = settled ? s.place! : s.previous!
    const { nodes, hub } = this.network
    p.node = hub(start)
    const a = p.node,
      u = a.fillet || a.rotary ? 6.83 : 3.93
    const q = localPoint(start, a.center, a.yaw)
    Object.assign(
      p,
      a.fillet
        ? offset(a.center, bearing(a, nodes[a.next[0]]), 6.83, 3.93)
        : offset(a.center, a.yaw, q.x < 0 ? -u : u, q.z < 0 ? -3.92 : 3.92),
    )
    p.y = 0.24
    p.at = undefined
    p.goal = undefined
    p.back = []
    p.route = []
    p.wait = 0
    p.nextCheck = 0
    p.ox = p.oz = 0
    const saved = p.log
    p.log = []
    p.at = start !== s.place ? start : undefined
    this.plan(p, settled || start === s.place)
    // Midnight births and loaded children already live inside. Keep the
    // reverse approach for a real departure once the school day starts.
    if (p.age < 18 && s.stage === 'home' && p.route.length) {
      const end = p.route.at(-1)!
      p.x = end.x
      p.z = end.z
      p.route = []
      this.arrive(p)
    }
    // Advance along the real path, keeping parked residents out of the street.
    let elapsed = (this.minutes - s.time) / clockRate
    // Seeking the clock reconstructs the ride against the actual headway.
    // Advance a small timetable copy only during the platform/rail part.
    const stepPath = () => {
      while (p.route.length && elapsed > 0) {
        this.footpaths?.prepare(p)
        const b = p.route[0]
        const d = Math.hypot(p.x - b.x, p.z - b.z, b.level !== undefined ? b.level - p.y : 0)
        if (b.level !== undefined) {
          const tick = Math.min(0.082, elapsed)
          if (stationStep(p, b as Landing, tick, this.t - elapsed + tick) === 1) {
            p.route.shift()
            if (!p.route.length) this.arrive(p)
          }
          elapsed -= tick
        } else {
          this.walk(p, elapsed, true)
          elapsed -= d / Math.max(0.1, p.speed)
        }
      }
    }
    stepPath()
    const ride = (p as Person).ride
    if (ride?.phase === 'wait' && elapsed > 0) {
      const copies = this.trains.slice(3).map((t) => ({ ...t }))
      while (elapsed > 0 && !p.route.length) {
        for (const tr of copies) runNorth(tr, this.t - elapsed)
        transferTick(p, copies, this.minutes)
        elapsed -= 0.5
      }
      if (ride.train) ride.train = this.trains[ride.train.id]
      if (p.route.length) stepPath()
      else transferTick(p, this.trains, this.minutes)
    }
    if (!p.route.length && !p.at && p.goal && !p.ride) this.arrive(p)
    this.rooms.warm(p, elapsed, this.minutes)
    p.log = saved
    if (ride && p.ride) {
      const r = (p as Person).ride!
      record(
        p,
        this.minutes,
        -20 - (r.phase === 'ride' || r.phase === 'exit' ? r.to.station : r.from.station),
        r.phase === 'ride' || r.phase === 'access' ? 0 : 1,
      )
    } else if (s.place) record(p, this.minutes, s.place.id, p.at ? 1 : 0)
  }
  private newcomer(l: Lot, pool: Person[]) {
    const end = this.gateOf(l)
    const { routeDist } = this.paths
    let best: Person | undefined,
      score = Infinity
    for (const p of pool) {
      if (
        !p.home ||
        p.age < 18 ||
        this.life.protected(p.id) ||
        inDistrict(p.home) ||
        (residentsAt.get(p.home) ?? 0) < 2 ||
        p.gate ||
        p.cab ||
        p.ride ||
        p.breakShop ||
        p.farm !== undefined ||
        p === this.trip.owner ||
        p === this.breakfast.guest ||
        p.job === '咖啡师' ||
        (p.work && isSite(p.work.kind))
      )
        continue
      const origin = this.gateOf(p.work ?? p.home)
      const d = routeDist[end.id][origin.id] + dist(l, p.work ?? p.home) * 0.35
      if (d < score) {
        score = d
        best = p
      }
    }
    return best
  }
  settle(l: Lot, previous: number) {
    const { routeDist } = this.paths
    const g = l.growth!
    let moved = false
    const units = unitCount(l)
    const protectedUnits = new Set<number>()
    const size = new Array<number>(units).fill(0)
    if (g.zone === 'home')
      for (const p of this.people) {
        if (p.home !== l) continue
        size[p.id % units]++
        if (this.life.protected(p.id)) protectedUnits.add(p.id % units)
      }
    const count = (f: number) =>
      Math.floor(f * (g.zone === 'home' ? Math.min(capacity(l), g.level * 2) : g.level * 2))
    for (let i = count(previous); i < count(g.fill); i++) {
      const candidates = this.people.filter(
        (p) =>
          p.farm === undefined &&
          p.age >= 18 &&
          (g.zone !== 'home' || (!this.life.protected(p.id) &&
            (!protectedUnits.has(p.id % units) || size[p.id % units] < 4))) &&
          !p.gate &&
          !p.ride &&
          !p.cab &&
          !isSite(p.work!.kind) &&
          p.home !== l &&
          (!inDistrict(l) || (p.work !== l && (g.zone !== 'home' || (residentsAt.get(p.home!) ?? 0) > 1))) &&
          p !== this.trip.owner,
      )
      const end = this.gateOf(l)
      const local = candidates.filter(
        (a) => dist(a.home!, l) < 70 && routeDist[end.id][this.gateOf(a.home!).id] < 96,
      )
      const p =
        local[(l.seed * 79 + i * 139) % local.length] ??
        (end.custom ? this.newcomer(l, candidates) : undefined)
      if (!p) continue
      if (g.zone === 'home') {
        if ((residentsAt.get(l) ?? 0) >= Math.floor(capacity(l) * g.fill)) continue
        residentsAt.set(p.home!, Math.max(0, (residentsAt.get(p.home!) ?? 1) - 1))
        p.home = l
        moved = true
        size[p.id % units]++
        residentsAt.set(l, (residentsAt.get(l) ?? 0) + 1)
        record(p, this.minutes, l.id, 2)
      } else {
        // A change of workplace can invalidate a short lunch walk.
        if (p.breakShop && dist(l, p.breakShop) > 53) {
          p.breakShop = undefined
          p.breakAt = undefined
        }
        p.work = l
      }
    }
    if (moved) {
      this.pets.link(this)
      this.social.rebuild(this, true)
      this.drivers.assign(this)
    }
  }
  arrive(p: Person) {
    p.walkInstead = false
    if (p.ride?.phase === 'access') {
      p.ride.phase = 'wait'
      p.action = '站台候车'
      p.speed = 0
      p.dest = stops[p.ride.to.station].name
      record(p, this.minutes, -20 - p.ride.from.station, 1)
      return
    }
    if (p.ride?.phase === 'exit') {
      p.ride = undefined
      this.plan(p, true, p.goal)
      return
    }
    p.at = p.goal!
    const s = this.schedule(p)
    p.speed = 0
    p.action = s.place === p.at ? s.at : '已抵达'
    p.hidden =
      !['wheel', 'garden', 'park', 'lake', 'market', 'marina', 'campus'].includes(p.at.kind) ||
      (p.at.kind === 'campus' && (p.work === p.at || p.school === p.at))
    p.nextCheck = this.t + 1.3 + (p.id % 9) * 0.21
    record(p, this.minutes, p.at.id, 1)
    this.rooms.enter(p, this.minutes)
  }
  // Each departure represents a change of scheduled destination.
  plan(p: Person, finalLeg = false, override?: Lot) {
    if (!p.home) return
    const s = this.schedule(p),
      place = override ?? s.place!
    p.nextCheck = this.t + 2.1
    if (p.visit) {
      if (p.at === place) return
      this.rooms.leave(p)
      return
    }
    if (p.skip && place !== p.home) p.skip = undefined
    if (p.at === place) {
      // The schedule can change while walking to the exit. If the trip
      // was cancelled at the doorstep, enter again before resuming indoors.
      if (!p.hidden && room(place)) {
        p.goal = place
        this.arrive(p)
      } else p.action = s.at
      return
    }
    if (
      p.gate &&
      !finalLeg &&
      ((p.at === p.home && place === p.work) || (p.at === p.work && place === p.home))
    ) {
      p.ride = makeTransfer(p.gate, place === p.work)
    }
    p.hidden = false
    p.at = undefined
    p.goal = place
    const { nodes, hub } = this.network
    const end = p.ride ? nodes[p.ride.from.id] : hub(place)
    p.dest = address(place)
    p.purpose = p.action = s.purpose
    record(p, this.minutes, place.id, 0)
    let n = p.node
    p.route = []
    const u = 3.79 + (p.id % 4) * 0.117
    let here: Point = { x: p.x, z: p.z }
    const push = (pt: Point, cross?: number, umbrellaSide?: number) => {
      if (
        dist(pt, here) > 0.02 &&
        (cross === undefined || !crossOnDeck(cross, here, pt, p.route, this.network))
      )
        p.route.push({ x: pt.x, z: pt.z, cross, umbrellaSide })
      here = pt
    }
    for (const pt of p.back ?? []) push(pt, undefined, pt.umbrellaSide)
    p.back = []
    const local = () => localPoint(here, n.center, n.yaw)
    const sign = (v: number) => (v < 0 ? -1 : 1)
    const corner = (axis: 'x' | 'z', direction: number) => {
      const q = local(),
        t = n.rotary || n.fillet ? 6.83 : u
      const X = axis === 'x',
        a = sign(X ? q.x : q.z),
        b = sign(X ? q.z : q.x)
      const point = (v: number, w: number) => offset(n.center, n.yaw, X ? v : w, X ? w : v)
      // On a rotary, walk around the outside of the curved curb before crossing.
      if (n.rotary && Math.abs(X ? q.x : q.z) > 5.8) push(point(a * 5.35, b * 5.35))
      push(point(a * u, b * t))
      if (a !== direction) {
        // An elevated highway has no sidewalk. Its mouth is nevertheless
        // level with the intersection and has to be crossed like any lane.
        const other = (n.custom ? n.drives : n.next).find((i) => {
          const t = bearing(n, nodes[i]) - n.yaw
          return (X ? -sin(t) : cos(t)) * b > 0.9
        })
        push(
          point(direction * u, b * t),
          other !== undefined && !between(n, nodes[other]).walkOnly ? n.id : undefined,
        )
      }
      if (n.rotary) push(point(direction * 5.35, b * 5.35))
      push(point(direction * t, b * u))
    }
    const departure = (b: Node, target?: Point) => {
      const a = bearing(n, b) - n.yaw
      const X = eastWest(n, b)
      if (n.fillet) {
        const port = bearing(n, b)
        const reverse = n.next[0] === b.id
        if (localPoint(here, n.center, port).x < 5.5) {
          const last = nodes[n.next[reverse ? 1 : 0]]
          const side = -sign(localPoint(here, n.center, bearing(n, last)).z) * u
          for (let i = 0; i <= 9; i++) {
            const d = 1.82 + ((n.fillet.span - 3.64) * i) / 9
            push(sampleAt(n.fillet, d, side, reverse), undefined, sign(side))
          }
        }
        if (
          target &&
          sign(localPoint(target, n.center, port).z) !== sign(localPoint(here, n.center, port).z)
        ) {
          push(offset(n.center, port, 6.83, sign(localPoint(target, n.center, port).z) * u), n.id)
        }
      } else corner(X ? 'x' : 'z', sign(X ? cos(a) : -sin(a)))
      const q = local()
      return sign(q.x * sin(a) + q.z * cos(a)) * u
    }
    for (let i = 0; i < nodes.length && n !== end; i++) {
      const b = shortest(n, end, -1, this.network),
        side = departure(b)
      const finish = len(n, b) - (b.rotary || b.fillet ? 6.83 : u)
      for (let d = (n.rotary || n.fillet ? 6.83 : u) + 1.95; d < finish; d += 1.95)
        push(sample(n, b, d, side), undefined, sign(side))
      push(sample(n, b, finish, side), undefined, sign(side))
      n = b
    }
    if (p.ride) {
      const g = p.ride.from,
        e = entrance(g.station, g.id)
      const dq = localPoint(e, n.center, n.yaw)
      if (!n.fillet) {
        if (sign(dq.x) !== sign(local().x)) corner('x', sign(dq.x))
        if (sign(dq.z) !== sign(local().z)) corner('z', sign(dq.z))
      }
      p.route.push(...skyway(g, g.station === 4 ? -1 : 1, p.id))
      p.node = end
      p.purpose = p.action = '步行进站'
      p.dest = stops[g.station].name
      return
    }
    if (place) {
      const q = localPoint(place, n.center, n.yaw)
      if (!n.fillet && sign(q.x) !== sign(local().x)) corner('x', sign(q.x))
      if (!n.fillet && sign(q.z) !== sign(local().z)) corner('z', sign(q.z))
      const b = n.next
        .map((i) => nodes[i])
        .filter((b) => !through(n, b))
        .sort((a, b) => {
          const along = (v: Node) => localPoint(place, n.center, bearing(n, v)).x
          return along(b) - along(a)
        })[0]
      const d = localPoint(place, n.center, bearing(n, b)).x
      if (d > 7) {
        const side = departure(b, place)
        const endD = Math.min(len(n, b) - margin(b), d)
        // On the way home the same pavement is on the opposite hand.
        const hand = sign(side)
        p.back.push({ ...here, umbrellaSide: -hand })
        for (let i = (n.rotary || n.fillet ? 6.83 : u) + 2; i < endD; i += 2) {
          push(sample(n, b, i, side), undefined, hand)
          p.back.push({ ...here, umbrellaSide: -hand })
        }
        push(sample(n, b, endD, side), undefined, hand)
        p.back.reverse()
      }
    }
    if (isSite(place.kind)) {
      const k = place.kind,
        a = sites[k].axis
      for (const [x, z] of paths(k, p.id, place === p.work || place === p.school)) {
        p.back.unshift(here)
        push(offset(place, a, x, z))
      }
    }
    if (room(place)) {
      const tail = approach(place, p.id, here)
      p.back.unshift(...[here, ...tail.slice(0, -1)].reverse())
      for (const q of tail) push(q)
    }
    p.node = end
    if (!p.route.length) this.arrive(p)
  }
  walk(p: Person, dt: number, spawn = false) {
    if (p.ride && transferTick(p, this.trains, this.minutes)) return
    if (p.visit && !spawn) {
      if (!p.visit.leaving && (p.nextCheck ?? 0) <= this.t) this.plan(p)
      this.rooms.advance(p, dt, this.minutes)
      return
    }
    if (p.wait > 0) {
      p.wait -= dt
      p.speed = 0
      return
    }
    if (!spawn) this.footpaths?.prepare(p)
    const b = p.route[0]
    if (!b) {
      if (!spawn && (p.nextCheck ?? 0) <= this.t) this.plan(p)
      return
    }
    if (b.level !== undefined) {
      if (stationStep(p, b as Landing, dt, this.t) === 1) {
        p.route.shift()
        if (!p.route.length) this.arrive(p)
        else if (b.bridge && !p.route[0].bridge) p.action = p.purpose ?? '前往目的地'
      }
      return
    }
    if (b.cross !== undefined && !b.started) {
      const n = this.network.nodes[b.cross],
        f = phase(n, this.t)
      // Local crossings run on demand. Allow people waiting together to cross
      // as a group. Leave a gap for a waiting car before the next group.
      const age = this.t - this.wave[n.id]
      const controlled = signalized(n, this.network)
      const canStart = controlled
        ? f >= 17 && f <= 19
        : age < 1.45 || this.leadCar[n.id] < 0 || (age > 10.8 && !this.crossing.has(n.id))
      if (!spawn && (!canStart || this.occupied.has(b.cross))) {
        p.speed = 0
        p.action = '等候过街'
        return
      }
      if (!controlled && age >= 1.45) this.wave[n.id] = this.t
      b.started = true
      p.action = '通过斑马线'
    } else if (!b.started && (p.action === '等候过街' || p.action === '通过斑马线'))
      p.action = p.purpose ?? '前往目的地'
    if (b.started && b.cross !== undefined) this.crossing.add(b.cross)
    const d = dist(p, b),
      v = b.started ? 1.32 : p.pace * (p.gate ? 1.65 : 1) * (this.weather >= 2 && this.weather < 4 ? 1.21 : 1)
    p.a = Math.atan2(p.z - b.z, b.x - p.x)
    const step = Math.min(d, dt * v)
    const t = d > 0 ? step / d : 1
    if (!spawn && this.coupe.blocksWalker(p,b,t)) {
      p.speed=0
      p.action='等待车辆通过'
      return
    }
    if(p.action==='等待车辆通过') p.action=p.purpose ?? '前往目的地'
    p.x += (b.x - p.x) * t
    p.z += (b.z - p.z) * t
    p.walk += step * 6.9
    p.speed = v
    p.y = 0.24 + this.network.highway(p.x, p.z)
    if (step >= d) {
      p.route.shift()
      if (!p.route.length) {
        this.arrive(p)
      }
    }
  }
  reserved(c: Car) {
    return !!(
      c.delivery ||
      c.response ||
      c.ev ||
      c === this.trip.car ||
      this.drivers.book[c.id]?.order ||
      this.supply.state.cargo.some((row) => row.car === c.id)
    )
  }
  mount(c: Car | null) {
    if (c && this.reserved(c)) return
    this.driver = c
    this.steering = null
    this.throttle = 0
    this.cruise = false
    if (c) c.wait = 0
  }
  steer(dir: 'left' | 'right' | 'straight' | 'ramp') {
    const c = this.driver
    if (!c) return false
    // The exit diverges halfway down the approach, so a turn can still be chosen here.
    if (
      onExpress(c) &&
      c.turn < 0 &&
      c.run < lead - 1 &&
      (dir === 'right' || dir === 'straight' || dir === 'ramp')
    ) {
      c.to = this.network.nodes.find((b) => (dir === 'straight' ? through(c.from, b) : isSlip(c.from, b)))!
      this.steering = null
      c.next = this.route(c)
      return true
    }
    if (c.turn >= 0) return false
    const pick = choices(c, this.network)[dir]
    if (!pick) return false
    this.steering = dir
    c.next = pick
    return true
  }
  private indexTraffic() {
    for (const arr of this.lanes.values()) arr.length = 0
    const add = (key: number, c: Car) => {
      let group = this.lanes.get(key)
      if (!group) this.lanes.set(key, (group = []))
      group.push(c)
    }
    for (const c of this.cars) {
      if (c.delivery && this.breakfast.offroad) continue
      if (
        c.parking &&
        (c.parking.phase === 'park' ||
          c.parking.phase === 'back' ||
          (c.parking.phase === 'exit' && c.run !== c.parking.space.garage.finish))
      )
        continue
      const path = onExpress(c)
      add(c.from.id * 1024 + (path ? 999 : c.to.id), c)
      if (path) add(-c.to.id - 1, c)
    }
  }
  junctionBusy(id: number) {
    return this.occupied.has(id) || this.crossing.has(id)
  }
  private hasExit(c: Car) {
    return this.canExitTo(c, c.next)
  }
  private canExitTo(c: Car, next: Node) {
    const out = this.lanes.get(c.to.id * 1024 + (through(c.to, next) || isSlip(c.to, next) ? 999 : next.id))
    return !out?.some(
      (a) => a.from === c.to && a.run < margin(c.to) + 0.54 + 0.5 * (carLength(a.kind) + carLength(c.kind)),
    )
  }
  // When every exit in a block is backed up, a through vehicle can release
  // the queue by taking a legal, open side street. Never change a booked turn.
  private detour(c: Car) {
    let best = Infinity
    for (const id of c.to.drives) {
      const n = this.network.nodes[id]
      if (direction(c.to, n) === incoming(c) || !this.canExitTo(c, n)) continue
      const score = this.paths.routes[id][c.goal.id] + cost(c.to, n)
      if (score < best) {
        best = score
        c.next = n
      }
    }
  }
  // Give priority to an approaching main-road vehicle. A queue on a side street
  // accumulates priority, so even busy main roads eventually admit it.
  private chooseApproaches(dt: number) {
    this.leadCar.fill(-1)
    this.arrivalScore.fill(Infinity)
    for (const c of this.cars) {
      const n = c.to
      if (c.parking || (c.delivery && this.breakfast.offroad)) continue
      if (
        c.turn >= 0 ||
        signalized(n, this.network) ||
        c.wait > 0 ||
        (this.driver === c && !this.cruise && this.throttle <= 0 && c.speed < 0.1)
      ) {
        this.approachAge[c.id] = 0
        continue
      }
      const left = laneSpan(c.from, n) - margin(n) - c.run
      if (left > 3.2 || !this.hasExit(c)) continue
      // A vehicle waiting behind a stopped leader can never book its junction.
      if (
        this.lanes
          .get(c.from.id * 1024 + n.id)
          ?.some((other) => other !== c && other.from === c.from && other.run > c.run)
      )
        continue
      this.approachAge[c.id] += dt
      const score = left * 0.32 + (yieldsToMain(n, c.from) ? 0.84 : 0) - this.approachAge[c.id]
      if (score < this.arrivalScore[n.id]) {
        this.arrivalScore[n.id] = score
        this.leadCar[n.id] = c.id
      }
    }
  }
  private headway(c: Car) {
    const path = onExpress(c),
      L = laneSpan(c.from, c.to)
    let gap = 100
    const adjust = (a: Car, d: number) => {
      if (d > 0 || (d === 0 && a.id < c.id))
        gap = Math.min(gap, d - (carLength(c.kind) + carLength(a.kind)) * 0.5 - 0.54)
    }
    const same = this.lanes.get(c.from.id * 1024 + (path ? 999 : c.to.id))
    if (same)
      for (const a of same) {
        if (a === c || a.from !== c.from) continue
        if (a.to === c.to || (path && Math.min(a.run, c.run) < lead + 12)) {
          const delta = a.run - c.run
          adjust(a, delta > 0 && delta < 8 ? Math.min(delta, Math.max(0.0001, dist(a, c))) : delta)
        }
      }
    if (path && L - c.run < lead + 18) {
      const cars = this.lanes.get(-c.to.id - 1)
      if (cars)
        for (const a of cars) {
          if (a.to !== c.to || a.from === c.from) continue
          const delta = L - c.run - (laneSpan(a.from, a.to) - a.run)
          adjust(a, delta)
        }
    }
    return gap
  }
  drive(c: Car, dt: number) {
    const { nodes, northNodes, townNodes } = this.paths
    if (c.delivery && this.breakfast.drive(this, c, dt, this.route)) return
    const trip = this.trip.car === c
    if (c.parking) {
      if (
        this.parking.tick(
          c,
          dt,
          this.cars,
          this.minutes,
          trip && this.trip.phase === 'drive' ? c : this.driver,
        )
      ) {
        c.goal = trip ? this.trip.first : pick(nodes, this.r)
        c.next = this.route(c)
        c.dest = label(c.goal)
        c.action = '驶回街道'
      }
      this.coupe.wake(this)
      return
    }
    const L = laneSpan(c.from, c.to),
      last = L - margin(c.to),
      manual = c === this.driver,
      limit = c.limit * speedFactor(c.from, c.to) * (c.response && this.services.current(c) ? 1.23 : 1)
    if (c.turn >= 0) {
      const reverse = c.to.custom && c.next === c.from
      c.action = reverse ? '路口掉头' : c.to.rotary ? '环岛通行' : '通过路口'
      c.speed = Math.min(reverse ? 2.35 : c.to.rotary ? 4.66 : c.limit, c.speed + dt * 2.8)
      c.turn += (dt * c.speed) / turnPath(c).span
      if (c.turn >= 1) {
        this.occupied.delete(c.to.id)
        c.from = c.to
        c.to = c.next
        c.turn = -1
        c.run = margin(c.from)
        c.next = this.route(c)
        const key = c.from.id * 1024 + (onExpress(c) ? 999 : c.to.id)
        const blockers = this.lanes.get(key)
        if (blockers) blockers.push(c)
        else this.lanes.set(key, [c])
        if (manual) this.steering = null
      }
    } else {
      let gap = this.headway(c)
      // Resolve arrival before entering the turn. A fast frame can otherwise
      // move past the stop check, particularly on an unobstructed A1 approach.
      if (!c.delivery && c.to === c.goal && last - c.run < 0.01) {
        if (c.response && this.services.arrive(this, c)) return
        c.wait = manual ? 0 : 0.32 + this.r() * 0.48
        const assigned = !trip && !c.ev && this.drivers.arrive(this, c)
        if (assigned) c.wait = Math.max(c.wait, 1.4)
        else if (trip) c.goal = this.trip.goal(c)
        else if (c.ev) this.fleet.arrive(this, c)
        else if (c.shuttle) {
          if (!manual) c.wait = 4.6
          c.goal = shuttleNodes[c.to === shuttleNodes[5] ? 1 : 5]
        } else if (!manual && (c.kind === 3 || c.kind === 10) && this.freight.length > 1) {
          const port = this.freight.find((d) => d.lot.kind === 'depot')
          const choices = this.freight.filter((d) => d.gate !== c.to && d !== port)
          const arrival = this.freight.find((d) => d.gate === c.to)
          if (arrival) {
            this.deliveries++
            this.supply.unload(c.id, arrival.lot.kind)
          }
          const target =
            port && port.gate !== c.to
              ? port
              : (this.supply.dispatch(c.id, choices, (d) => this.freightHours(c, d.gate)) ??
                pick(choices, this.r))
          c.goal = target.gate
          c.wait = 0.98 + this.r() * 1.2
        } else {
          const g = garages.find((p) => p.from === c.to && p.to !== c.from && !this.parking.active.has(p))
          if (
            g &&
            !manual &&
            c.kind !== 1 &&
            carLength(c.kind) <= 2.41 &&
            spaces.some((s) => s.garage === g && !this.parking.taken.has(s))
          ) {
            c.goal = g.to
          } else
            do {
              const local = this.r() < 0.74
              const free =
                carLength(c.kind) <= 2.41 && c.kind !== 1 && this.r() < 0.42
                  ? garages.filter(
                      (g) =>
                        (!local || g.from.z < -224 === c.to.z < -224) &&
                        spaces.some((s) => s.garage === g && !this.parking.taken.has(s)),
                    )
                  : []
              c.goal = free.length
                ? pick(free, this.r).from
                : pick(local ? (c.to.z < -224 ? northNodes : townNodes) : nodes, this.r)
            } while (c.goal === c.to)
        }
        if (!manual || !this.steering) c.next = this.route(c)
        const drop = (c.kind === 3 || c.kind === 10) && this.freight.find((d) => d.gate === c.goal)
        c.dest =
          assigned || c.ev?.order || c.ev?.toPlug
            ? c.dest
            : drop
              ? plans[drop.lot.kind][0] + ' · 配送'
              : c.shuttle
                ? stopLabel(c.goal)
                : label(c.goal)
      }
      if (
        !manual &&
        !trip &&
        !c.shuttle &&
        !c.delivery &&
        !c.ev?.toPlug &&
        c.to !== c.goal &&
        last - c.run < 1 &&
        c.speed < 0.1 &&
        !this.hasExit(c)
      ) {
        if ((this.blocked[c.id] += dt) > 9) {
          this.detour(c)
          this.blocked[c.id] = 0
        }
      } else this.blocked[c.id] = 0
      const before = incoming(c)
      const lead = this.leadCar[c.to.id]
      const permitted = green(c.to, this.t, eastWest(c.to, before), this.network)
      let free =
        permitted &&
        !this.junctionBusy(c.to.id) &&
        (lead < 0 || lead === c.id) &&
        (last - c.run >= 8 || this.hasExit(c))
      const road = between(c.from, c.to)
      if (this.walker && !((through(c.from, c.to) || road?.raised) && c.y > 2)) {
        const dx = this.walker.x - c.x,
          dz = this.walker.z - c.z
        const ahead = dx * Math.cos(c.a) - dz * Math.sin(c.a)
        if (ahead > 0 && Math.abs(dz * Math.cos(c.a) + dx * Math.sin(c.a)) < 1.04)
          gap = Math.min(gap, ahead - carLength(c.kind) / 2 - 0.6)
      }
      c.wait = Math.max(0, c.wait - dt)
      if (c.wait > 0) free = false
      const target =
        manual && !this.cruise
          ? this.throttle > 0
            ? limit * 1.26
            : Math.max(0, c.speed - dt * (this.throttle < 0 ? 7.6 : 1.05))
          : limit
      // Leave the zebra crossing clear even for a double-decker bus.
      const room = Math.max(0, last - c.run - (free ? 0 : Math.max(0, carLength(c.kind) * 0.5 - 1.23)))
      const aim = Math.min(
        target,
        Math.max(0, gap * 1.45),
        free ? 12 : Math.sqrt(room * 7),
        last - c.run < 6 ? 5.1 : 12,
      )
      c.speed = clamp(aim, c.speed - dt * (manual ? 7.6 : 4.4), c.speed + dt * (manual ? 3.72 : 2.32))
      const oldRun = c.run
      c.run += Math.max(0, Math.min(c.speed * dt, room, gap))
      if (
        !manual &&
        !this.drivers.book[c.id]?.order &&
        !onExpress(c) &&
        carLength(c.kind) <= 2.41 &&
        c.kind !== 1
      ) {
        const g = garageAt(road)
        if (
          g &&
          ((trip && g === this.trip.destination?.garage) || c.ev?.toPlug === g) &&
          c.from === g.from &&
          this.parking.active.has(g) &&
          oldRun <= g.start &&
          c.run >= g.start
        ) {
          c.run = g.start - 0.001
          c.speed = 0
        }
        if (g && c.from === g.from && oldRun <= g.start && c.run >= g.start && !this.parking.active.has(g)) {
          const spot =
            c.ev && c.ev.toPlug !== g
              ? undefined
              : trip
                ? g === this.trip.destination?.garage
                  ? this.trip.destination
                  : undefined
                : spaces.find((s) => s.garage === g && !this.parking.taken.has(s))
          if (spot) {
            this.parking.reserve(c, spot, 0)
            return
          }
        }
      }
      if (c.to !== c.goal && last - c.run < 0.01 && free && gap > 0.1 && (!manual || c.speed > 0.05)) {
        c.run = last
        c.turn = 0
        this.occupied.set(c.to.id, c.id)
      } else if (room < 0.01 || gap < 0.02) c.speed = 0
      c.action =
        c.speed > 0.26
          ? isSlip(c.from, c.to)
            ? '通过匝道'
            : through(c.from, c.to)
              ? '快速路行驶'
              : road?.raised
                ? '高架行驶'
                : (road?.rapid ?? '行驶中')
          : c.wait > 0
            ? '到站停靠'
            : gap < 1
              ? '排队等候'
              : !permitted
                ? '等红灯'
                : this.crossing.has(c.to.id)
                  ? '礼让行人'
                  : !free
                    ? '路口让行'
                    : '停车'
    }
    placeCar(c)
  }
  grow(dt: number) {
    if (!this.growing) return
    this.growthTick += dt
    if (this.growthTick < 0.5) return
    let rebuild = 0
    for (const l of this.lots)
      if (l.growth && (l.growth.level < 3 || l.growth.fill < 1)) {
        const score = potential(l, this.lots, this.cars, this.network.edges).score
        const prev = l.growth.fill
        const before = Math.floor(capacity(l) * prev)
        rebuild = Math.max(rebuild, develop(l, this.growthTick * this.money.pace(l), score))
        // A partially occupied house can gain a usable room before it reaches
        // 100%. Admit a waiting profile now, exactly as a later reload would.
        if (this.people.length < this.profiles.length && Math.floor(capacity(l) * l.growth.fill) > before)
          rebuild = 2
        else if (l.growth.fill > prev) this.settle(l, prev)
      }
    if (rebuild === 2) this.connect(this.lots)
    if (rebuild) this.revision++
    this.growthTick = 0
  }
  // Resolve local pedestrian spacing separately from route progress.
  private spacingTime = 0
  spread(dt: number) {
    const nearby = new Map<number, Person[]>()
    const stride = 1024
    for (const a of this.people) {
      if (a.hidden) continue
      const x = Math.floor(a.x),
        z = Math.floor(a.z),
        id = x + stride * z
      a.ox *= Math.exp(-dt * 3.8)
      a.oz *= Math.exp(-dt * 3.8)
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++) {
          const group = nearby.get(id + i + j * stride)
          if (!group) continue
          for (const b of group) {
            if (Math.abs(a.y - b.y) > 0.8) continue
            let dx = a.x + a.ox - b.x - b.ox,
              dz = a.z + a.oz - b.z - b.oz
            if (Math.abs(dx) > 0.66 || Math.abs(dz) > 0.66) continue
            if (Math.abs(dx) + Math.abs(dz) < 0.001) {
              dx = 0.01 * Math.cos(a.id)
              dz = 0.01 * Math.sin(a.id)
            }
            const d = Math.hypot(dx, dz),
              f = (Math.max(0, 0.63 - d) * 0.5) / d
            a.ox = clamp(a.ox + dx * f, -0.64, 0.64)
            b.ox = clamp(b.ox - dx * f, -0.64, 0.64)
            a.oz = clamp(a.oz + dz * f, -0.64, 0.64)
            b.oz = clamp(b.oz - dz * f, -0.64, 0.64)
          }
        }
      if (!nearby.has(id)) nearby.set(id, [])
      nearby.get(id)!.push(a)
    }
    for (const p of this.people)
      if (p.route[0]?.bridge) {
        p.ox = clamp(p.ox, -0.31, 0.31)
        p.oz = clamp(p.oz, -0.31, 0.31)
      }
    // Crowd separation must not push a clear walker into a fence or trunk.
    if (this.footpaths)
      for (const p of this.people) {
        if (p.hidden || (!p.ox && !p.oz)) continue
        if (this.footpaths.blocked({ x: p.x + p.ox, z: p.z + p.oz }, p.y)) p.ox = p.oz = 0
      }
  }
  step(delta: number) {
    let remaining = delta * this.speed
    while (remaining > 0.00001) {
      const dt = Math.min(remaining, 0.085)
      remaining -= dt
      this.t += dt
      this.rides.idle(this.t)
      const before = this.minutes
      if (!this.locked) this.minutes = mod(this.minutes + dt * clockRate, 1440)
      this.supply.step(this, dt, this.roadFreight)
      this.breakfast.tick(this, dt)
      const day = this.social.day
      this.social.tick(this)
      if (this.minutes < before && this.social.day !== day) this.life.midnight(this)
      for (const dog of this.pets.dogs.values()) dog.tick(dt, this.minutes)
      this.services.tick(this, dt)
      this.drivers.dispatch(this, dt, this.route)
      this.fleet.tick(this, dt, this.route)
      this.grow(dt * this.supply.service)
      this.rooms.shopTick(dt)
      this.indexTraffic()
      this.chooseApproaches(dt)
      this.crossing.clear()
      for (const tr of this.trains) if (tr.north) runNorth(tr, this.t)
      for (const p of this.people) {
        if (p === this.trip.owner || p.cab) continue
        if (p.farm !== undefined) {
          islandRoutine(p, this.minutes, this.t, dt, this.weather)
          const field = p.dest.endsWith('田')
          record(p, this.minutes, field ? -2 : -1, field ? (!p.at ? 0 : 1) : p.action === '回家' ? 0 : 1)
        } else this.walk(p, dt)
      }
      this.coupe.tick(this,dt)
      for (const c of this.cars) {
        if (this.coupe.blocks(c,dt)) {
          c.speed=0
          c.action='礼让自驾车辆'
        } else this.drive(c, dt)
        this.drivers.sync(this, c)
        const order = c.ev?.order
        if (order?.aboard) {
          const p = order.p
          p.x = c.x
          p.z = c.z
          p.y = c.y + 0.51
          p.a = c.a
          p.speed = c.speed
        }
      }
      for (const tr of this.trains) {
        if (tr.north) continue
        const target = stations[tr.station],
          gap = mod(target.d - tr.d, length)
        if (tr.hold > 0) {
          tr.hold -= dt
          tr.action = '到站停靠'
          tr.speed = 0
          if (tr.hold <= 0) {
            tr.station = (tr.station + 1) % stations.length
            tr.dest = stations[tr.station].name
          }
        } else {
          tr.speed = Math.min(8.3, tr.speed + 1.66 * dt, Math.sqrt(gap * 4.52))
          tr.d = mod(tr.d + Math.min(tr.speed * dt, gap), length)
          if (gap < 0.025) {
            tr.hold = 7
            tr.speed = 0
          }
          tr.action = gap < 16 ? '正在进站' : '环线运行'
        }
        const a = rail(tr.d)
        tr.x = a.x
        tr.z = a.z
        tr.a = a.a
      }
      if (this.trip.owner) this.trip.tick(this, dt)
      this.breakfast.after(this)
    }
    this.spacingTime += delta * this.speed
    if (this.spacingTime >= 0.03125) {
      this.spread(this.spacingTime)
      this.spacingTime = 0
    }
  }
}
