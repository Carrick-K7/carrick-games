import { blocksBridge, check, makeLot, type Lot } from './city.ts'
import { zoneLot } from './growth.ts'
import type { Point } from './math.ts'
import { mobilityReason } from './mobility.ts'
import { frontages, gate, layStreet, type RoadLink } from './planning.ts'
import type { Simulation } from './simulation.ts'
import { fixedLights } from './trafficFlow.ts'

export function annex(w: Simulation, stage: number): { roads: RoadLink[]; lots: Lot[]; count: number } {
  const original = { roads: [...w.roads], lots: w.lots, count: 0 }
  if ((stage !== 1 && stage !== 2) || (!w.roads.length && w.lots.some(blocksBridge))) return original
  const east = stage === 1
  let roads = original.roads
  const extend = (a: Point, b: Point) => {
    const next = layStreet(roads, w.lots, a, b, stage)
    if (next.reason || next.roads.length > 256 || mobilityReason(next.roads, w.mobility, w.lots, fixedLights))
      return false
    roads = next.roads
    return true
  }
  // Try existing street ends first, then legal junctions along each block.
  const starts: Point[] = [gate]
  for (const { a, b } of roads) {
    for (let x = a.x; x <= b.x; x += 10) for (let z = a.z; z <= b.z; z += 10) starts.push({ x, z })
  }
  starts.sort((a, b) => (east ? b.x - a.x : a.z - b.z))
  const entry = starts.find((p) => extend(p, east ? { x: 580, z: p.z } : { x: p.x, z: -604 }))
  if (!entry) return original
  if (east) {
    for (const z of [-554, -434]) extend({ x: 580, z: entry.z }, { x: 580, z })
  } else {
    for (const x of [370, 590]) extend({ x: entry.x, z: -604 }, { x, z: -604 })
  }
  const lots = [...w.lots]
  const pads = frontages(roads, lots, w.mobility.raised).filter((p) => (east ? p.x > 540 : p.z < -584))
  const kinds = ['flats', 'shop', 'park', 'home', 'tower', 'villa', 'business', 'flats', 'office'] as const
  let id = Math.max(0, ...lots.map((l) => l.id)) + 1
  const count = Math.min(18, pads.length, 1800 - lots.length)
  for (let i = 0; i < count && id <= 1e7; i++) {
    const { x, z, turn } = pads[Math.floor((i * pads.length) / count)]
    const kind = kinds[i % kinds.length]
    const lot =
      kind === 'home' || kind === 'business' || kind === 'office'
        ? zoneLot(kind, x, z, id, turn)
        : makeLot(kind, x, z, id, turn)
    if (!check(lot, lots, roads, false, w.mobility.raised)) {
      lots.push(lot)
      id++
    }
  }
  return { roads, lots, count: lots.length - w.lots.length }
}
