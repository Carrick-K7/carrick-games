import { built, capacity, makeLot, type Lot, type Zone } from './city.ts'
import { edges, segmentDist, type Edge } from './map.ts'
import { clamp, dist } from './math.ts'
export const zoneTitles = { home: '居住区', business: '商业区', office: '办公区' }
export const zoning = { home: 'flats', business: 'shop', office: 'tower' } as const
export const floors = { home: [4.25, 5.35, 6.3], business: [5, 7, 10], office: [14, 22, 32] }
export function zoneLot(zone: Zone, x: number, z: number, id: number, turn = 0): Lot {
  return {
    ...makeLot(zoning[zone], x, z, id, turn, floors[zone][0]),
    growth: { zone, level: 1, age: 0, progress: 0, fill: 0 },
  }
}
export const status = (l: Lot) => {
  const g = l.growth
  return !g
    ? '已建成'
    : g.progress === 0
      ? '已规划'
      : g.progress < 1
        ? '施工 ' + Math.floor(g.progress * 100) + '%'
        : g.fill < 1
          ? (g.zone === 'home' ? '入住 ' : '入驻 ') + Math.floor(g.fill * 100) + '%'
          : g.level === 3
            ? '发展成熟'
            : '稳定运营'
}
export function potential(l: Lot, lots: Lot[], traffic: { x: number; z: number; speed: number }[],
  roads: readonly Edge[] = edges) {
  let green = 0,
    services = 0,
    jobs = 0,
    residents = 0,
    shop = 0
  for (const other of lots) {
    if (l.id === other.id || !built(other)) continue
    const r = dist(l, other),
      w = clamp(1 - r / 86)
    if (other.kind === 'park' || other.kind === 'garden') green += w
    if (['library', 'bikes', 'clinic', 'shell'].includes(other.kind)) services += w
    if (other.kind === 'shop' || other.kind === 'mall') shop += w
    residents += capacity(other) * (other.growth?.fill ?? 1)
    if (['tower', 'mall', 'shop', 'hotel', 'twin', 'spire'].includes(other.kind))
      jobs += other.h * (other.growth?.fill ?? 1)
  }
  const load = traffic.filter((c) => c.speed < 0.45 && dist(c, l) < 24).length
  const road = clamp(1.27 - Math.min(...roads.map((e) => segmentDist(l, e.a, e.b))) / 31 - load * 0.035)
  const demand =
    l.growth?.zone === 'home'
      ? clamp((jobs + 18) / (residents * 0.55 + 28))
      : l.growth?.zone === 'office'
        ? clamp((residents * 0.73 + 18) / (jobs + 30))
        : clamp(0.15 + residents / 520 - shop * 0.07)
  const service = clamp(services * 0.54 + shop * 0.1),
    park = clamp(green * 0.49)
  return {
    score: clamp(0.23 * road + 0.24 * park + 0.23 * service + 0.3 * demand),
    road,
    service,
    park,
    demand,
  }
}
// Growth only advances in simulation time. Skip unplanned land and leave player-built models intact.
export function develop(l: Lot, dt: number, score: number) {
  const g = l.growth
  if (!g || (g.level === 3 && g.fill === 1)) return 0
  const rate = 0.38 + score
  g.age += dt * rate
  if (g.progress < 1) {
    if (g.age < 3) return 0
    const was = g.progress
    g.progress = Math.min(1, g.progress + (dt * rate) / (18 + g.level * 4))
    return g.progress === 1 ? 2 : was === 0 || Math.floor(was * 6) !== Math.floor(g.progress * 6) ? 1 : 0
  }
  if (g.fill < 1) {
    const old = g.fill
    g.fill = Math.min(1, g.fill + (dt * rate) / 24)
    return g.fill === 1 || old === 0 ? 2 : 0
  }
  if (g.level < 3 && g.age >= 68 + g.level * 13 && score >= (g.level === 1 ? 0.32 : 0.52)) {
    const before = capacity(l)
    g.level++
    g.age = 0
    l.h = floors[g.zone][g.level - 1]
    g.fill = before ? before / capacity(l) : 0.62
    return 2
  }
  return 0
}
