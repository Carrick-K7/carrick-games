import { clamp, dist, type Point } from './math.ts'

// Coordinates are in metres. A street is stored once between consecutive junctions.
// The short-lived cell graph makes intersections independent of the order of edits.
export type RoadLink = { a: Point; b: Point }
export type PlanTool = 'road' | 'erase' | 'home' | 'business' | 'office' | 'park'
export const gate = { x: 360, z: -484 }
// Each charter adds a continuous strip of dry land, leaving the original
// junction coordinates and the bridge landing untouched.
export const eastWall = (stage: number) => stage >= 1 ? 620 : 540
export const northWall = (stage: number) => stage >= 2 ? -644 : -584
export function districtShore(stage: number) {
  const x = eastWall(stage), z = northWall(stage)
  return [
    [345, z], [x - 5, z], [x, z + 5], [x, -409],
    [x - 5, -404], [345, -404], [340, -409], [340, z + 5],
  ]
}
export const tideShore = districtShore(0)
export const reclaimed = (p: Point, stage: number) =>
  p.x >= 340 && p.x <= eastWall(stage) && p.z >= northWall(stage) && p.z <= -404
export const permitted = (p: Point, stage: number) =>
  p.x >= 360 && p.x <= eastWall(stage) - 20 && p.z >= northWall(stage) + 20 && p.z <= -424
export const inDistrict = (p: Point) => reclaimed(p, 2)
export const onGrid = (p: Point) =>
  !!p &&
  Number.isInteger(p.x) &&
  Number.isInteger(p.z) &&
  p.x >= 360 &&
  p.x <= 600 &&
  p.z >= -624 &&
  p.z <= -424 &&
  p.x % 10 === 0 &&
  (p.z - gate.z) % 10 === 0
export const snapPoint = (p: Point): Point => ({
  x: 10 * Math.round(p.x / 10),
  z: gate.z + 10 * Math.round((p.z - gate.z) / 10),
})
export function endPoint(a: Point, p: Point) {
  const b = snapPoint(p)
  return Math.abs(a.x - b.x) >= Math.abs(a.z - b.z) ? { x: b.x, z: a.z } : { x: a.x, z: b.z }
}
export function roadGap(p: Point, { a, b }: RoadLink) {
  return Math.hypot(p.x - clamp(p.x, a.x, b.x), p.z - clamp(p.z, a.z, b.z))
}
export function nearestRoad(p: Point, roads: readonly RoadLink[], radius = 5.5) {
  let best: RoadLink | undefined
  for (const e of roads) {
    const gap = roadGap(p, e)
    if (gap < radius) {
      best = e
      radius = gap
    }
  }
  return best
}
export const canStart = (p: Point, roads: readonly RoadLink[]) =>
  onGrid(p) && (!dist(gate, p) || !!nearestRoad(p, roads, 0.01))

const key = (p: Point) => ((p.x - 360) / 10) * 32 + (p.z + 624) / 10
const point = (k: number): Point => ({ x: 360 + 10 * (k >> 5), z: -624 + 10 * (k % 32) })
const badRoad = '请在新区网格内横向或纵向修路'
const noAccess = '这将切断通往西侧桥头的道路'
type Result = { roads: RoadLink[]; reason: string }
function invalid(reason: string): Result {
  return { roads: [], reason }
}
function mesh(links: readonly RoadLink[], importing = false): Result {
  if (!links.length) return { roads: [], reason: '' }
  const adj = new Map<number, Set<number>>()
  for (const e of links) {
    if (!e || !onGrid(e.a) || !onGrid(e.b) || (e.a.x === e.b.x) === (e.a.z === e.b.z)) return invalid(badRoad)
    const start = Math.min(key(e.a), key(e.b)),
      end = Math.max(key(e.a), key(e.b))
    const step = e.a.x === e.b.x ? 1 : 32
    for (let i = start; i < end; i += step) {
      if (!adj.has(i)) adj.set(i, new Set())
      if (!adj.has(i + step)) adj.set(i + step, new Set())
      if (importing && adj.get(i)!.has(i + step)) return invalid('道路重复')
      adj.get(i)!.add(i + step)
      adj.get(i + step)!.add(i)
    }
  }
  const reached = new Set([key(gate)])
  for (const i of reached) for (const j of adj.get(i) ?? []) reached.add(j)
  if (!adj.has(key(gate)) || reached.size !== adj.size) return invalid(noAccess)
  const junction = (i: number) => {
    const n = adj.get(i)!
    return (
      i === key(gate) || n.size !== 2 || !((n.has(i + 1) && n.has(i - 1)) || (n.has(i + 32) && n.has(i - 32)))
    )
  }
  const roads: RoadLink[] = []
  for (const i of [...adj.keys()].sort((a, b) => a - b)) {
    if (!junction(i)) continue
    for (const step of [1, 32]) {
      let j = i + step
      if (!adj.get(i)!.has(j)) continue
      while (!junction(j)) j += step
      if (j === i + step) return invalid('路口与端点之间至少留 20 米')
      roads.push({ a: point(i), b: point(j) })
    }
  }
  // Disjoint parallel carriageways need room for their two sidewalks.
  for (const [i, n] of adj)
    for (const step of [1, 32])
      if (adj.has(i + step) && !n.has(i + step)) return invalid('相邻街道至少相隔 20 米')
  return { roads, reason: '' }
}
export function parseRoads(raw: unknown): RoadLink[] {
  if (raw === undefined) return []
  if (!Array.isArray(raw) || raw.length > 256) throw Error('路网记录无效')
  const { roads, reason } = mesh(raw, true)
  if (reason) throw Error(reason)
  return roads
}

export type Frontage = Point & { turn: number }
export function facesStreet(p: Point, roads: readonly RoadLink[]) {
  return roads.some(({ a, b }) => {
    const vertical = a.x === b.x
    const across = vertical ? p.x - a.x : p.z - a.z
    const along = vertical ? p.z - a.z : p.x - a.x
    return Math.abs(across) === 10.5 && along > 0 && along < dist(a, b) && along % 10 === 5
  })
}
export function clearOfStreets(p: Point, roads: readonly RoadLink[], half = 4.4) {
  // Expand the axis-aligned footprint first, including the dead-end turning apron.
  if (p.x <= gate.x && Math.abs(p.z - gate.z) < half + 5.3) return false
  return roads.every(
    ({ a, b }) =>
      Math.hypot(
        Math.max(0, a.x - p.x - half, p.x - b.x - half),
        Math.max(0, a.z - p.z - half, p.z - b.z - half),
      ) >= 5.3,
  )
}
export function frontages(roads: readonly RoadLink[], occupied: readonly Point[], raised: readonly RoadLink[] = []) {
  const pads: Frontage[] = []
  const lots = occupied.filter(inDistrict)
  for (const e of roads) {
    const { a, b } = e,
      horizontal = a.z === b.z
    for (let along = 5; along < dist(a, b); along += 10)
      for (const side of [-1, 1]) {
        const p = {
          x: a.x + (horizontal ? along : 10.5 * side),
          z: a.z + (horizontal ? 10.5 * side : along),
          turn: horizontal ? (side > 0 ? 2 : 0) : side > 0 ? 3 : 1,
        }
        // Both streets can claim the same corner. Offer one unambiguous parcel.
        const conflicts = (l: Point) => Math.max(Math.abs(p.x - l.x), Math.abs(p.z - l.z)) < 8.9
        if (clearOfStreets(p, roads) && clearOfStreets(p, raised) && !lots.some(conflicts) && !pads.some(conflicts)) pads.push(p)
      }
  }
  return pads
}
export function closestPad(p: Point, pads: readonly Frontage[], limit = 8.8) {
  let match: Frontage | undefined
  for (const pad of pads) {
    const d = dist(p, pad)
    if (d < limit) {
      match = pad
      limit = d
    }
  }
  return match
}
function protectedLots(result: Result, lots: readonly Point[]) {
  if (result.reason) return result
  for (const lot of lots) {
    if (!inDistrict(lot)) continue
    if (!clearOfStreets(lot, result.roads)) return invalid('道路会占用地块，请先移走或拆除建筑')
    if (!facesStreet(lot, result.roads)) return invalid('拆除后有地块无法临街，请先移走或拆除建筑')
  }
  return result
}
export function layStreet(roads: readonly RoadLink[], lots: readonly Point[], a: Point, b: Point, stage = 0) {
  if (!canStart(a, roads)) return invalid('请从西侧桥头或已有道路起笔')
  if (!onGrid(b) || !permitted(a, stage) || !permitted(b, stage) || (a.x !== b.x && a.z !== b.z)) return invalid(badRoad)
  if (dist(a, b) < 20) return invalid('每次至少铺设 20 米，点起点取消')
  const next = mesh([...roads, { a, b }])
  if (!next.reason && JSON.stringify(next.roads) === JSON.stringify(roads)) return invalid('这里已经有道路')
  return protectedLots(next, lots)
}
export function eraseStreet(roads: readonly RoadLink[], lots: readonly Point[], target: RoadLink) {
  if (!roads.includes(target)) return invalid('请选择要拆除的街段')
  return protectedLots(mesh(roads.filter((e) => e !== target)), lots)
}

export function sampleStreets() {
  return parseRoads([
    { a: gate, b: { x: 480, z: -484 } },
    { a: { x: 420, z: -544 }, b: { x: 420, z: -444 } },
  ])
}
