import { built, civic, type Lot } from './city.ts'
import { dist } from './math.ts'
import { routing } from './roadRouting.ts'
import type { Simulation } from './simulation.ts'
export const services = ['health', 'fire', 'police', 'school'] as const
export type Service = (typeof services)[number]
export type Rescue = Exclude<Service, 'school'>
export const rescueKinds: Rescue[] = ['health', 'fire', 'police']
export const department = { health: '医疗', fire: '消防', police: '治安', school: '教育' }
export const vehicleName = { health: '救护车', fire: '消防车', police: '巡逻警车' }
export const reports = { health: '居民急病', fire: '建筑起火', police: '失窃报警' }
export const operations = { health: '现场救护', fire: '扑灭火情', police: '现场勘查' }
export const responsePhases = ['待派车', '赶往现场', '现场处置', '返回站点'] as const
export type Call = {
  no: number
  kind: Rescue
  lot: number
  resident: number
  station: number
  car: number
  age: number
  stage: 0 | 1 | 2 | 3
  remaining: number
  exercise: boolean
}
export type IncidentLog = {
  no: number
  kind: Rescue
  lot: number
  elapsed: number
  ok: boolean
  expense: number
  exercise: boolean
}
export type CivicState = {
  calls: Call[]
  history: IncidentLog[]
  next: number
  timer: number
  automatic: boolean
  total: number
  lost: number
  costs: number
}
export const newServices = (): CivicState => ({
  calls: [],
  history: [],
  next: 1,
  timer: 120,
  automatic: true,
  total: 0,
  lost: 0,
  costs: 0,
})
function valid(value: unknown): asserts value {
  if (!value) throw Error('公共服务记录异常，未导入')
}
function number(v: number, min = 0, max = 1e12) {
  valid(Number.isSafeInteger(v) && v >= min && v <= max)
  return v
}
function time(v: number) {
  valid(Number.isFinite(v) && v >= 0 && v <= 10000)
  return v
}
export function parseCivic(raw: unknown): CivicState | undefined {
  if (raw === undefined) return
  const s = raw as CivicState
  valid(s && typeof s === 'object' && typeof s.automatic === 'boolean')
  valid(Array.isArray(s.calls) && s.calls.length <= 6 && Array.isArray(s.history) && s.history.length <= 20)
  const vehicles = new Set<number>(),
    ids = new Set<number>()
  const next = number(s.next, 1)
  const base = (v: Call | IncidentLog) => {
    valid(v && rescueKinds.includes(v.kind) && typeof v.exercise === 'boolean')
    const no = number(v.no, 1, next - 1)
    valid(!ids.has(no))
    ids.add(no)
    return { no, kind: v.kind, lot: number(v.lot), exercise: v.exercise }
  }
  const calls = s.calls.map((c) => {
    const common = base(c)
    number(c.stage, 0, 3)
    number(c.car, -1, 195)
    valid(c.stage === 0 ? c.car === -1 : c.car >= 0 && !vehicles.has(c.car))
    if (c.car >= 0) vehicles.add(c.car)
    return {
      ...common,
      stage: c.stage,
      car: c.car,
      age: time(c.age),
      station: number(c.station, -1),
      resident: number(c.resident, -1),
      remaining: time(c.remaining),
    }
  })
  const history = s.history.map((c) => {
    const common = base(c)
    valid(typeof c.ok === 'boolean')
    return { ...common, ok: c.ok, elapsed: number(c.elapsed, 0, 10000), expense: number(c.expense) }
  })
  return {
    calls,
    history,
    next,
    timer: time(s.timer),
    automatic: s.automatic,
    total: number(s.total),
    lost: number(s.lost),
    costs: number(s.costs),
  }
}
export function serves(l: Lot, kind: Service) {
  if (!built(l)) return false
  if (kind === 'school') return l.kind === 'campus' || l.kind === 'school'
  if (kind === 'health') return l.kind === 'clinic' || l.kind === 'hospital'
  return l.kind === kind
}
export function radius(w: Simulation, l: Lot, kind: Service) {
  const quality = w.money.funded('services')
  const size = civic(l.kind) ? (kind === 'health' ? 240 : 205) : l.kind === 'campus' ? 170 : 95
  return Math.round(size * (0.5 + quality / 200))
}
export function reach(w: Simulation, origin: Lot, station: Lot, school = false) {
  const net = w.network,
    a = w.gateOf(origin),
    b = w.gateOf(station)
  const paths = routing(net)
  const route = (school ? paths.routeDist : paths.routes)[b.id][a.id]
  return a === b ? dist(origin, station) : route + dist(origin, a.center) + dist(station, b.center)
}
export function nearestStation(w: Simulation, l: Lot, stations: Lot[], kind: Service) {
  let best: Lot | undefined,
    score = Infinity,
    distance = Infinity
  for (const s of stations) {
    const d = reach(w, l, s, kind === 'school')
    const cost = d / radius(w, s, kind)
    if (cost < score) {
      score = cost
      best = s
      distance = d
    }
  }
  return { best, covered: score <= 1, distance }
}
export function serviceCoverage(w: Simulation, kind: Service) {
  const stations = w.lots.filter((l) => serves(l, kind))
  const served = new Set<number>()
  const needs = new Map<Lot, number>()
  let gap: Lot | undefined
  let population = 0,
    covered = 0
  for (const h of w.homes) if (nearestStation(w, h, stations, kind).covered) served.add(h.id)
  for (const p of w.people)
    if (p.home && p.farm === undefined) {
      population++
      if (served.has(p.home.id)) covered++
      else {
        const count = 1 + (needs.get(p.home) ?? 0)
        needs.set(p.home, count)
        if (!gap || count > needs.get(gap)!) gap = p.home
      }
    }
  return {
    population,
    covered,
    stations,
    gap,
    ratio: population ? Math.round((100 * covered) / population) : 0,
  }
}
