import { localPoint, measured, nearest, offset, type Path } from './curves.ts'
import { arcLen, deckY, IX, lead, ramp, through } from './express.ts'
import type { RoadNetwork } from './map.ts'
import { clamp, dist, type Point } from './math.ts'
import { garages } from './parking.ts'

type Lane = { path: Path; half: number; viaduct?: boolean; from?: number; to?: number; name: string }
const cell = (n: number) => Math.floor(n / 12)
export function insideGarage(p: Point, y: number, pad = 0) {
  if (y > 0.6) return
  for (const g of garages) {
    if (Math.abs(g.p.x - p.x) > 21 || Math.abs(g.p.z - p.z) > 21) continue
    const q = localPoint(p, g.p, g.p.a),
      x = Math.abs(q.x),
      L = g.finish - g.mid
    if (q.z < 2.8 - pad || q.z > 11.72 + pad || x > L + pad) continue
    if (q.z < 5.23 - pad && Math.abs(x - L + 1.32) > 1.41 + pad) continue
    if (q.z >= 5.23 - pad && x > L - 0.23 + pad) continue
    if (q.z > 9.5 + pad && x > g.count * 0.92 + pad) continue
    return { g, q }
  }
}

// Clearance checks follow the same ribbons used to build the city. Two levels
// may share horizontal coordinates, but a wheel may only continue on its deck.
export class DriveSurface {
  private grid = new Map<number, Lane[]>()
  private circles: Point[]
  constructor(network: RoadNetwork) {
    this.circles = network.nodes.filter((n) => n.rotary).map((n) => n.center)
    const add = (lane: Lane) => {
      const { path: p, half: r } = lane
      for (let x = cell(p.minX - r); x <= cell(p.maxX + r); x++)
        for (let z = cell(p.minZ - r); z <= cell(p.maxZ + r); z++) {
          const key = x * 4096 + z
          if (!this.grid.has(key)) this.grid.set(key, [])
          this.grid.get(key)!.push(lane)
        }
    }
    for (const e of network.edges) {
      if (e.walkOnly) continue
      const viaduct = through(e.a, e.b) && e.a.z === e.b.z
      add({
        path: e,
        half: e.bridge || viaduct ? 2.86 : 2.96,
        viaduct,
        from: e.a.fillet ? 5.74 : 0,
        to: e.b.fillet ? 5.74 : 0,
        name: e.raised
          ? '高架桥'
          : e.rapid ||
            (through(e.a, e.b) ? '立交主线' : e.bridge ? '跨河桥' : e.custom ? '自建街道' : '市区道路'),
      })
    }
    for (const n of network.nodes) if (n.fillet) add({ path: n.fillet, half: 2.95, name: '街角弯道' })
    for (let i = 0; i < 4; i++) {
      const points = Array.from({ length: 51 }, (_, j) => ramp(i, lead + (arcLen * j) / 50))
      const path = measured(points)
      path.line.forEach((p, j) => (p.y = points[j].y))
      add({ path, from: 1e-6, to: 1e-6, half: 1.32, name: '立交匝道' })
    }
  }
  ground(p: Point, y: number, tolerance = 0.35) {
    const lot = insideGarage(p, y)
    if (lot) return { y: 0.108 + 0.105 * clamp((lot.q.z - 1.44) / 2), name: lot.g.name + '停车场' }
    for (const c of this.circles) {
      const d = dist(p, c)
      if (d < 2.89) return
      if (d < 6.37) return { y: 0.108, name: '环岛' }
    }
    let score = Infinity,
      ground
    const ways = this.grid.get(cell(p.x) * 4096 + cell(p.z))
    if (!ways) return
    for (const l of ways) {
      const e = l.path
      if (p.x < e.minX - l.half || p.x > e.maxX + l.half || p.z < e.minZ - l.half || p.z > e.maxZ + l.half)
        continue
      const q = nearest(p, e)
      if (q.gap > l.half || q.d < (l.from ?? 0) || e.span - q.d < (l.to ?? 0)) continue
      const h = 0.108 + (l.viaduct ? deckY(p.x - IX) : q.y)
      if (Math.abs(h - y) > tolerance) continue
      const cost = q.gap + Math.abs(h - y)
      if (cost < score) {
        score = cost
        ground = { y: h, name: l.name }
      }
    }
    return ground
  }
  footprint(p: Point & { a: number; y: number }) {
    const m = this.ground(p, p.y)
    if (!m) return
    const tip = (u: number) => this.ground(offset(p, p.a, u, 0), m.y, 0.64)
    const front = tip(0.8),
      rear = tip(-0.8)
    if (!front || !rear) return
    for (const u of [-0.84, 0, 0.84]) {
      for (const v of [-0.46, 0.46]) if (!this.ground(offset(p, p.a, u, v), m.y, 0.7)) return
    }
    return { ...m, slope: Math.atan2(front.y - rear.y, 1.6) }
  }
}
