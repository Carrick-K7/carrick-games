import { dist, type Point } from './math.ts'
import {
  clearOfStreets,
  gate,
  inDistrict,
  nearestRoad,
  onGrid,
  parseRoads,
  roadGap,
  type RoadLink,
} from './planning.ts'

export type Timing = 'balanced' | 'east' | 'north'
export type Signal = Point & { mode: Timing }
export type Mobility = { bridges: Point[]; rapid: RoadLink[]; raised: RoadLink[]; signals: Signal[] }
export const emptyMobility = (): Mobility => ({ bridges: [], rapid: [], raised: [], signals: [] })
export const configured = (m: Mobility) =>
  !!(m.bridges.length || m.rapid.length || m.raised.length || m.signals.length)
export const samePoint = (a: Point, b: Point) => a.x === b.x && a.z === b.z
const hasEnd = (p: Point, e: RoadLink) => samePoint(p, e.a) || samePoint(p, e.b)
export const sameLink = (a: RoadLink, b: RoadLink) => hasEnd(a.a, b) && hasEnd(a.b, b)
export const isRapid = (m: Mobility, link: RoadLink) =>
  m.rapid.some((e) => !roadGap(link.a, e) && !roadGap(link.b, e))
export const hasDeck = (m: Mobility, p: Point) =>
  m.bridges.some((b) => samePoint(b, p)) || m.rapid.some((e) => hasEnd(p, e))
export const sortedLink = (a: Point, b: Point): RoadLink => (a.x > b.x || a.z > b.z ? { a: b, b: a } : { a, b })
const plain = ({ x, z }: Point) => ({ x, z })
const vertical = (e: RoadLink) => e.a.x === e.b.x

// Surface streets remain editable as blocks. Overpass landings and ramps add
// graph vertices without duplicating or permanently cutting the underlying road.
export function streetSections(roads: readonly RoadLink[], m: Mobility): RoadLink[] {
  const anchors = [...m.bridges, ...m.rapid.flatMap((e) => [e.a, e.b]), ...m.raised.flatMap((e) => [e.a, e.b])]
  if (!anchors.length) return [...roads]
  const result: RoadLink[] = []
  for (const e of roads) {
    const cuts = anchors.filter((p) => !roadGap(p, e) && !hasEnd(p, e)).sort((a, b) => a.x - b.x || a.z - b.z)
    let a = e.a
    for (const b of cuts) {
      if (samePoint(a, b)) continue
      result.push({ a, b })
      a = b
    }
    result.push({ a, b: e.b })
  }
  return result
}

function overlap(a: RoadLink, b: RoadLink) {
  return Math.hypot(Math.max(0, a.a.x - b.b.x, b.a.x - a.b.x), Math.max(0, a.a.z - b.b.z, b.a.z - a.b.z))
}
function sameAxis(a: RoadLink, b: RoadLink) {
  return vertical(a) === vertical(b) && (vertical(a) ? a.a.x === b.a.x : a.a.z === b.a.z)
}
function commonLength(a: RoadLink, b: RoadLink) {
  const key = vertical(a) ? 'z' : 'x'
  return Math.max(0, Math.min(a.b[key], b.b[key]) - Math.max(a.a[key], b.a[key]))
}
export function elevatedReason(link: RoadLink, ground: readonly RoadLink[], raised: readonly RoadLink[]) {
  const { a, b } = link
  if (!onGrid(a) || !onGrid(b) || (a.x !== b.x && a.z !== b.z) || dist(a, b) < 80)
    return '高架需沿直线跨越街道，长度至少 80 米'
  if (!nearestRoad(a, ground, 0.01) || !nearestRoad(b, ground, 0.01)) return '高架两端都需接入已有街道'
  if (raised.some((e) => e !== link && overlap(link, e) < 20)) return '请与其他高架保持至少 20 米间隔'
  let crossings = 0
  for (const e of ground) {
    if (sameAxis(link, e) && commonLength(link, e) > 0) return '高架不能沿地面街道重叠铺设'
    const gap = overlap(link, e)
    if (gap > 0 && gap < 20) return '高架两侧请留出 20 米净空'
    if (gap || hasEnd(a, e) || hasEnd(b, e)) continue
    const p = vertical(link) ? { x: a.x, z: e.a.z } : { x: e.a.x, z: a.z }
    if (Math.min(dist(a, p), dist(b, p)) < 30) return '跨越道路前后需各留 30 米坡道'
    if (Math.min(dist(e.a, p), dist(e.b, p)) < 20) return '跨越点离下方路口需至少 20 米'
    crossings++
  }
  return crossings ? '' : '请选择两条平行街道，跨过中间的地面路'
}
export function mobilityReason(
  roads: readonly RoadLink[],
  m: Mobility,
  lots: readonly Point[],
  fixedLights: readonly Point[],
) {
  const ground = streetSections(roads, m)
  if (ground.some((e) => dist(e.a, e.b) < 20)) return '天桥、路口与坡道入口之间需相隔 20 米'
  for (const p of m.bridges) if (!nearestRoad(p, ground, 0.01)) return '请先拆除这段路上的天桥'
  for (const e of m.rapid) {
    const covered = ground.reduce((d, r) => d + (sameAxis(e, r) ? commonLength(e, r) : 0), 0)
    if (covered !== dist(e.a, e.b)) return '请先把快速路恢复为普通街道'
  }
  for (const e of m.raised) {
    const reason = elevatedReason(e, ground, m.raised)
    if (reason) return reason
    if (lots.some((l) => inDistrict(l) && !clearOfStreets(l, [e]))) return '高架会占用已划地块，请先移走建筑'
  }
  for (const s of m.signals) {
    if (fixedLights.some((n) => samePoint(s, n))) continue
    const arms = [...ground, ...m.raised].filter((e) => hasEnd(s, e)).length + Number(samePoint(s, gate))
    if (arms < 3) return '只能为三岔或十字路口设灯，请先恢复自动配时'
  }
  return ''
}

export function toggleRapid(m: Mobility, roads: readonly RoadLink[], selected: RoadLink) {
  const rapid = streetSections(roads, m).filter((e) => (sameLink(e, selected) ? !isRapid(m, e) : isRapid(m, e)))
  return { ...m, rapid }
}

// Only accept coordinates, never node ids or traffic state from another city's graph.
export function parseMobility(
  raw: unknown,
  roads: readonly RoadLink[],
  lots: readonly Point[],
  fixedLights: readonly Point[],
): Mobility {
  if (raw === undefined) return emptyMobility()
  if (!raw || typeof raw !== 'object') throw Error('交通规划无效')
  const data = raw as Mobility
  for (const list of [data.bridges, data.rapid, data.raised, data.signals])
    if (!Array.isArray(list) || list.length > 256) throw Error('交通规划无效')
  const uniquePoints = (list: Point[]) => {
    if (
      list.some(
        (p, i) =>
          !p || !Number.isFinite(p.x) || !Number.isFinite(p.z) || list.slice(0, i).some((v) => samePoint(v, p)),
      )
    )
      throw Error('交通节点无效或重复')
  }
  uniquePoints(data.bridges)
  uniquePoints(data.signals)
  if (
    data.bridges.some((p) => !onGrid(p)) ||
    data.signals.some((p) => !['balanced', 'east', 'north'].includes(p.mode))
  )
    throw Error('天桥或配时无效')
  const links = (list: RoadLink[]) =>
    list.map((e, i) => {
      if (
        !e ||
        !onGrid(e.a) ||
        !onGrid(e.b) ||
        (e.a.x === e.b.x) === (e.a.z === e.b.z) ||
        e.a.x > e.b.x ||
        e.a.z > e.b.z ||
        dist(e.a, e.b) < 20 ||
        list.slice(0, i).some((r) => sameAxis(e, r) && commonLength(e, r) > 0)
      )
        throw Error('交通路段无效或重复')
      return { a: plain(e.a), b: plain(e.b) }
    })
  const m = {
    bridges: data.bridges.map(plain),
    rapid: links(data.rapid),
    raised: links(data.raised),
    signals: data.signals.map((s) => ({ ...plain(s), mode: s.mode })),
  }
  const reason = mobilityReason(roads, m, lots, fixedLights)
  if (reason) throw Error(reason)
  return normalizeRapid(roads, m)
}

export function normalizeRapid(roads: readonly RoadLink[], m: Mobility) {
  if (!m.rapid.length) return m
  return { ...m, rapid: streetSections(roads, m).filter((e) => isRapid(m, e)) }
}
export function trafficSample() {
  const roads = parseRoads([
    { a: gate, b: { x: 520, z: -484 } },
    { a: { x: 420, z: -544 }, b: { x: 420, z: -424 } },
    ...[-544, -424].map((z) => ({ a: { x: 380, z }, b: { x: 520, z } })),
  ])
  const mobility: Mobility = {
    bridges: [{ x: 420, z: -544 }],
    rapid: [{ a: { x: 420, z: -484 }, b: { x: 520, z: -484 } }],
    raised: [{ a: { x: 480, z: -544 }, b: { x: 480, z: -424 } }],
    signals: [
      { x: 420, z: -484, mode: 'east' },
      { x: 420, z: -424, mode: 'balanced' },
    ],
  }
  return { roads, mobility }
}
