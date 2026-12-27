import { type Lot, district } from './city.ts'
import { nodes, type RoadNetwork, type Node } from './map.ts'
import { skyway, type Gate, type Landing } from './stationAccess.ts'
export { skyway, type Gate } from './stationAccess.ts'
import { departureGates, stops } from './northLine.ts'
import { dist, type Point } from './math.ts'
import { record } from './routines.ts'
import { isSite } from './quarters.ts'
import type { Person, Train } from './simulation.ts'

export const office = (l: Lot) => ['tower', 'spire', 'twin'].includes(l.kind) && district(l) === '晴屿中环'
export const commuter = (p: Person) => !!(p.age >= 18 && p.home && p.home.z < -224 && p.work && office(p.work))
export type Transfer = { from: Gate; to: Gate; phase: 'access' | 'wait' | 'ride' | 'exit'; train?: Train }
export type WalkPoint = Point & Partial<Landing> & {
  cross?: number
  started?: boolean
  // Relative to travel, the hand on the side away from the kerb.
  umbrellaSide?: number
}
const downtown = { station: 4, id: 20 }

export function makeTransfer(g: Gate, inbound: boolean): Transfer {
  return { from: inbound ? g : downtown, to: inbound ? downtown : g, phase: 'access' }
}
export function transferTick(p: Person, trains: Train[], minute: number) {
  const r = p.ride
  if (!r || r.phase === 'access' || r.phase === 'exit') return false
  if (r.phase === 'wait') {
    const dir = r.from.station < r.to.station ? 1 : -1
    const tr = trains.find((t) => t.north === dir && t.station === r.from.station && t.hold > 0.32)
    if (!tr) return true
    r.phase = 'ride'
    r.train = tr
    p.hidden = true
    p.action = '乘北河线'
    p.dest = stops[r.to.station].name
    record(p, minute, -20 - r.to.station, 0)
  }
  const t = r.train!
  p.x = t.x
  p.z = t.z
  p.y = t.y + 0.48
  p.a = t.a
  p.speed = t.speed
  if (t.station === r.to.station && t.hold > 0) {
    r.phase = 'exit'
    p.hidden = false
    p.speed = 0
    p.node = nodes[r.to.id]
    p.action = p.purpose = '出站换步行'
    record(p, minute, -20 - r.to.station, 1)
    p.route = skyway(r.to, t.north!, p.id, true)
    // Emerge from the door on the correct platform, not the centre of a through train.
    const door = p.route[0]
    p.x = door.x
    p.z = door.z
    p.y = door.level!
    p.route.shift()
  }
  return true
}

export function assignWork(
  people: Person[],
  jobs: Lot[],
  paths: number[][],
  eligible: (p: Person) => boolean,
  { nodes }: RoadNetwork,
  hubs: Map<Lot, Node>,
) {
  const changes = new Set<Person>()
  const pool = people.filter((p) => p.home && p.age >= 18)
  const kept = new Set(
    jobs
      .filter((l) => ['shop', 'clinic', 'library'].includes(l.kind))
      .map((l) => pool.find((p) => p.work === l)),
  )
  const ranked = pool.filter((p) => eligible(p) && !kept.has(p) && !p.breakShop && p.job !== '咖啡师')
  const cost = (p: Person, id: number) =>
    paths[hubs.get(p.home!)!.id][id] + dist(p.home!, nodes[id].center) * 0.35
  const available = new Set(ranked)
  const booked = new Map<Lot, number>()
  for (const p of pool) if (p.work && !available.has(p)) booked.set(p.work, (booked.get(p.work) ?? 0) + 1)
  const set = (p: Person, l: Lot) => {
    if (p.work !== l) changes.add(p)
    p.work = l
    p.meal = undefined
    p.breakAt = undefined
    p.breakShop = undefined
    booked.set(l, (booked.get(l) ?? 0) + 1)
  }
  // Reserve teachers, engineers and port workers before the downtown hiring pass.
  for (const l of jobs.filter((l) => isSite(l.kind))) {
    const quota = (
      { campus: 22, market: 9, lab: 24, marina: 8, depot: 5, lake: 3 } as Record<string, number>
    )[l.kind]
    const end = hubs.get(l)!.id
    const candidates = ranked.filter((p) => !changes.has(p) && dist(p.home!, l) < 125 && cost(p, end) < 155)
    const scores = new Map(
      candidates.map((p) => [
        p,
        cost(p, end) + ((p.id * 53) % 30) + (l.kind === 'campus' && p.age < 27 ? -46 : 0),
      ]),
    )
    candidates.sort((a, b) => scores.get(a)! - scores.get(b)!)
    for (const p of candidates.slice(0, Math.max(0, quota - (booked.get(l) ?? 0)))) set(p, l)
  }
  // Size matters: a landmark tower has more desks than a low-rise office.
  const offices = jobs.filter(office)
  const candidates = ranked.filter((p) => p.home!.z < -224 && !changes.has(p) && !isSite(p.work!.kind))
  const entries = candidates
    .map((p) => ({ p, score: Math.min(...departureGates.map((g) => cost(p, g.id))) + ((p.id * 41) % 28) }))
    .sort((a, b) => a.score - b.score)
  const seats = (l: Lot) => Math.max(1, Math.floor(l.h * 0.29 * (l.growth?.fill ?? 1)))
  for (const { p, score } of entries) {
    if (score > 168) break
    const l = offices
      .filter((l) => (booked.get(l) ?? 0) < seats(l))
      .sort((a, b) => (booked.get(a) ?? 0) / seats(a) - (booked.get(b) ?? 0) / seats(b))[0]
    if (!l) break
    set(p, l)
  }
  for (const p of pool) {
    const k = p.work!.kind
    if (isSite(k)) {
      p.job =
        k === 'campus'
          ? p.age <= 26
            ? '大学生'
            : p.id % 4 === 0
              ? '讲师'
              : '教务员'
          : k === 'market'
            ? '市集摊主'
            : k === 'lab'
              ? p.id % 3
                ? '研发工程师'
                : '产品设计师'
              : k === 'lake'
                ? '湖区园丁'
                : k === 'depot'
                  ? '物流调度员'
                  : '帆船教练'
      p.meal = undefined
    }
    if (commuter(p)) {
      p.gate = departureGates.reduce((a, b) => (cost(p, a.id) < cost(p, b.id) ? a : b))
      p.job = ['金融分析师', '城市规划师', '建筑设计师', '软件工程师', '品牌设计师'][p.id % 5]
      p.meal = undefined
    } else p.gate = undefined
  }
  return changes
}
