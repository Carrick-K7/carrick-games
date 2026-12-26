import { built, capacity, residentsAt, type Lot } from './city.ts'
import { near, nearest } from './curves.ts'
import { rail, stations } from './map.ts'
import { clamp, dist } from './math.ts'
import { stops } from './northLine.ts'
import type { Simulation } from './simulation.ts'

const transit = [...stops, ...stations.map((station) => rail(station.d))]

// Sale price per dwelling and seasonal rent per resident. Quotes never mutate the city.
export function homeQuote(w: Simulation, l: Lot, subsidy = 100) {
  const beds = capacity(l)
  const occupied = residentsAt.get(l) ?? Math.floor(beds * (l.growth?.fill ?? 1))
  const demand = built(l) && beds ? Math.round(100 * clamp(occupied / beds)) : 0
  let shops = 0,
    parks = 0,
    jobs = 0,
    road = 0,
    travel = 0
  for (const other of w.lots) {
    if (other === l || !built(other)) continue
    const weight = clamp(1 - dist(l, other) / 72) * (other.growth?.fill ?? 1)
    if (other.kind === 'shop' || other.kind === 'mall' || other.kind === 'market') shops += weight
    if (other.kind === 'park' || other.kind === 'garden') parks += weight
    if (other.kind === 'bikes') travel = Math.max(travel, weight * 0.7)
  }
  for (const job of w.jobs) jobs += clamp(1 - dist(l, job) / 110) * (job.growth?.fill ?? 1)
  for (const stop of transit) travel = Math.max(travel, clamp(1 - dist(l, stop) / 90))
  for (const edge of w.network.edges) {
    if (!near(l, edge, 36)) continue
    road = Math.max(road, clamp((36 - nearest(l, edge).gap) / 27))
    if (road === 1) break
  }
  const access = Math.round(20 * (clamp(shops / 2) + clamp(parks) + clamp(jobs / 5) + travel + road))
  const progress = clamp(l.growth?.progress ?? 1)
  const value = (access * 0.006 + demand * 0.002 + (l.kind === 'villa' ? 0.2 : 0.08)) * (0.35 + 0.65 * progress)
  const relief = (100 - clamp(subsidy, 0, 150)) / 100
  const price = Math.round(clamp(425000 + 995000 * value + 80000 * relief, 400000, 1500000))
  const rent = Math.round(clamp(900 + 1160 * value + 240 * relief, 800, 2300))
  return { price, rent, access, demand }
}
