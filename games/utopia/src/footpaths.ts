import type { WalkPoint } from './commute.ts'
import type { BlockGrid } from './street.ts'
import { dist, type Point } from './math.ts'

type Step = Point & { cost: number; score: number; parent?: Step }
const stride = 0.32

// The street graph supplies the itinerary, signals and station connections.
// Only repair obstructed stretches of pavement, using the actual scene solids.
export class Footpaths {
  private checked = new WeakSet<WalkPoint>()
  constructor(private layers: BlockGrid[]) {}

  blocked(p: Point, y: number) {
    // BlockGrid already pads each side by 0.15. Include shoulders and bags.
    for (const layer of this.layers) if (layer.hit(p, y, 0.105)) return true
    return false
  }

  clear(a: Point, b: Point, y: number) {
    for (const layer of this.layers) if (layer.intersects(a, b, y, 0.105)) return false
    return true
  }

  // A bounded local search keeps a closed or newly edited plot from stalling
  // the simulation. Retain the original street route if no bypass is found.
  private bypass(a: Point, b: Point, y: number) {
    const open: Step[] = [{ x: a.x, z: a.z, cost: 0, score: 0 }]
    const visited = new Set<number>([0])
    const length = dist(a, b)
    for (let count = 0; count < 320 && open.length; count++) {
      let best = 0
      for (let i = 1; i < open.length; i++) if (open[i].score < open[best].score) best = i
      const current = open.splice(best, 1)[0]
      if (current.parent && this.clear(current, b, y)) {
        // Shorten runs of grid steps without cutting back through a corner.
        const via: WalkPoint[] = []
        let end = current
        while (end.parent) {
          via.unshift({ x: end.x, z: end.z })
          let prev = end.parent
          while (prev.parent && this.clear(prev.parent, end, y)) prev = prev.parent
          end = prev
        }
        return via
      }
      for (let dx = -1; dx <= 1; dx++)
        for (let dz = -1; dz <= 1; dz++) {
          const x = current.x + dx * stride,
            z = current.z + dz * stride
          const key = Math.round((x - a.x) / stride) + 1024 * Math.round((z - a.z) / stride)
          if (visited.has(key)) continue
          const cost = current.cost + Math.hypot(dx, dz) * stride
          const remaining = Math.hypot(x - b.x, z - b.z)
          if (cost + remaining > length + 8 || !this.clear(current, { x, z }, y)) continue
          visited.add(key)
          open.push({ x, z, cost, score: cost + remaining * 1.25, parent: current })
        }
    }
  }

  prepare(p: Point & { y: number; route: WalkPoint[] }) {
    const route = p.route,
      first = route[0]
    if (!first || first.cross !== undefined || first.level !== undefined || this.checked.has(first)) return
    this.checked.add(first)
    if (this.clear(p, first, p.y)) return
    let i = 0
    while (this.blocked(route[i], p.y)) {
      const next = route[++i]
      if (!next || next.cross !== undefined || next.level !== undefined) return
    }
    const b = route[i]
    const via = this.clear(p, b, p.y) ? [] : this.bypass(p, b, p.y)
    if (!via) return
    for (const step of via) {
      step.umbrellaSide = b.umbrellaSide
      this.checked.add(step)
    }
    this.checked.add(b)
    route.splice(0, i, ...via)
  }
}
