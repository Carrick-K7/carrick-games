import { built, capacity, district, type Lot } from './city.ts'
import { isSite } from './quarters.ts'
import type { Person, Simulation } from './simulation.ts'
import { unitCount } from './units.ts'

// One season's disposable wages and access to work influence both directions.
function outlook(w: Simulation) {
  const m = w.money
  let workers = 0,
    employed = 0,
    net = 0,
    behind = 0
  for (const p of w.people) {
    if (p.age < 18 || p.age >= 65 || p.job === '大学生' || p.farm !== undefined) continue
    workers++
    if (p.work && p.work !== p.home) employed++
    const a = m.account(p.id)
    net += a.gross - a.tax - a.rent
    if (a.arrears > 0) behind++
  }
  const n = Math.max(1, workers)
  const market = w.era.industries.levels.reduce((sum, v) => sum + v, 0) / 3
  const pay = m.last ? Math.min(1, net / n / 3000) - 1 : 0
  return (
    (market - 100) / 15 +
    (m.funded('services') - 100) / 50 +
    (10 - m.policy.income) / 10 +
    2 * pay -
    (6 * behind) / n -
    (4 * (workers - employed)) / n
  )
}

export function arrivals(w: Simulation, slots: number): Lot[] {
  if (slots <= 0 || !w.jobs.some((l) => built(l) && (l.growth?.fill ?? 1) > 0)) return []
  const homes = w.homes.filter(built).map((l) => {
    const room = Math.floor(capacity(l) * (l.growth?.fill ?? 1))
    const extension = ['东岬港', '星湾里'].includes(district(l))
    return { l, room, extension, doors: new Array<number>(unitCount(l)).fill(0) }
  })
  const lookup = new Map(homes.map((h) => [h.l, h]))
  for (const p of w.profiles) {
    if (p.farm !== undefined || !p.home) continue
    const h = p.home && lookup.get(p.home)
    if (!h) return []
    h.room--
    h.doors[p.id % h.doors.length]++
  }
  const spare = homes.reduce((sum, h) => sum + h.room, 0)
  const target = 560 + 20 * w.era.stage
  const demand = Math.round(2 + (target - w.people.length) / 15 + outlook(w))
  const count = Math.min(6, slots, spare - 4, demand)
  const result: Lot[] = []
  for (let i = 0; i < count; i++) {
    const id = w.profiles.length + i
    let best: (typeof homes)[number] | undefined
    let score = -Infinity
    for (const h of homes) {
      const used = h.doors[id % h.doors.length]
      if (h.room <= 0 || used >= 4) continue
      const value = (h.extension ? 10 : 0) + h.room - 2 * used
      if (value > score) {
        best = h
        score = value
      }
    }
    if (!best) break
    best.room--
    best.doors[id % best.doors.length]++
    result.push(best.l)
  }
  return result
}

export function emigrant(w: Simulation): Person | undefined {
  const bad = outlook(w) < -2
  return w.people.find(
    (p) =>
      p.farm === undefined &&
      p.age >= 21 &&
      p.age < 60 &&
      !w.life.protected(p.id) &&
      !p.ride &&
      !p.cab &&
      !p.gate &&
      !p.loan &&
      p.job !== '大学生' &&
      p.job !== '咖啡师' &&
      (!p.work || !isSite(p.work.kind)) &&
      (bad || !p.home || w.money.account(p.id).arrears > 0),
  )
}
