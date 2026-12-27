import { citizens, islandStart } from './fleet.ts'
import { homesteads } from './islanders.ts'
import type { LifeState } from './households.ts'

// Never recycle an ID. Journals, family links, favorites and old journeys refer
// to people by their original number, even after a household has disappeared.
export const archiveLimit = 8192
export const entrantsFor = (id: number) => (id * 59 + 43) % islandStart
export type Departure = { id: number; at: number; away: boolean; heir: number; estate: number }

export function checkRegister(data: LifeState) {
  const arrived = new Map<number, number>(),
    exits = new Map<number, Departure>()
  const n = data.rows.length
  const valid = (x: number, max: number, min = 0) => Number.isSafeInteger(x) && x >= min && x <= max
  const verify = (yes: boolean) => {
    if (!yes) throw Error('家庭档案的迁移和继承记录无效')
  }
  const stream = data.arrived === undefined ? [] : data.arrived
  const out = data.exits === undefined ? [] : data.exits
  verify(Array.isArray(stream) && stream.length <= n && Array.isArray(out) && out.length <= n)
  for (const row of stream) {
    verify(Array.isArray(row) && row.length === 2)
    const [id, at] = row
    verify(valid(id, n - 1, citizens + homesteads.length) && valid(at, data.quarter, 1) && !arrived.has(id))
    arrived.set(id, at)
  }
  for (const e of out) {
    verify(!!e && typeof e === 'object')
    const { id, at, away, heir, estate } = e
    verify(
      valid(id, n - 1) &&
        !exits.has(id) &&
        valid(at, data.quarter, 1) &&
        typeof away === 'boolean' &&
        valid(heir, n - 1, -1) &&
        heir !== id &&
        valid(estate, 9e12),
    )
    const r = data.rows[id]
    verify(
      Array.isArray(r) &&
        at >= (arrived.get(id) ?? 0) &&
        at - r[0] >= (away ? 72 : 288) &&
        (r[1] < 0 || r[2] <= at) &&
        (!away || (heir === -1 && estate === 0)),
    )
    exits.set(id, { id, at, away, heir, estate })
  }
  for (const { id, at, heir } of exits.values()) {
    if (heir < 0) continue
    const h = data.rows[heir]
    verify(
      Array.isArray(h) &&
        h[0] <= at &&
        (arrived.get(heir) ?? 0) <= at &&
        (exits.get(heir)?.at ?? at) >= at &&
        (h[1] === id || h[8] === id || h[9] === id),
    )
  }
  const farmers = data.farmOwners === undefined ? homesteads.map((_, i) => i + islandStart) : data.farmOwners
  verify(
    Array.isArray(farmers) && farmers.length === homesteads.length && new Set(farmers).size === farmers.length,
  )
  farmers.forEach((id, i) => {
    const original = i + islandStart
    verify(
      !exits.has(id) &&
        (id === original || (exits.has(original) && arrived.has(id) && data.rows[id]?.[1] === -1)),
    )
  })
  return { arrived, exits }
}
