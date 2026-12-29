import { elevation } from './facadeSurface.ts'
import { isCoffee } from './designs.ts'
import { cafeFinish } from './cafeSurface.ts'
import type { InstancedBufferAttribute } from 'three'
import { type Lot, civic } from './city.ts'
import { room } from './interiors.ts'
import type { Kit } from './kit.ts'
import { dwelling, unitCount } from './units.ts'
import type { Simulation } from './simulation.ts'

type Pane = { target: InstancedBufferAttribute; index: number; style: number }
type Circuit = { lot: Lot; unit: number; state?: boolean; panes: Pane[] }

// Keep window seeds and meshes unchanged. An offset in the style component
// encodes a powered (100) or dark (200) room. Untagged office suites keep
// their own schedules, as do the upper floors above street-level businesses.
export class WindowLights {
  circuits: Circuit[] = []
  private last = -1
  private source?: Simulation
  private revision = -1
  draw(k: Kit, l: Lot, build: (k: Kit, l: Lot) => void) {
    if (!room(l)) return build(k, l)
    const start = this.circuits.length, n = unitCount(l)
    for (let unit = 0; unit < n; unit++) this.circuits.push({ lot: l, unit, panes: [] })
    const bar = isCoffee(l)
    k.control = ([style, flag, , mask], x, y) => {
      if (dwelling(l) && [1, 2, 54, 55].includes(style)) {
        // This is the local centre of the wall or sash, before lot rotation.
        return start + (n === 1 ? 0 : Math.floor(n * (x / 7.66 + .5)))
      }
      if (style === 10 && flag === 1) return start
      if (bar && ((style === 5 && mask === -1) || (style === 9 && flag === 1) ||
          (style === 10 && flag === 2) || (style === cafeFinish.display && flag === 1))) return start
      if (civic(l.kind) && style === elevation.flat && y < 2.38) return start
    }
    try {
      build(k, l)
    } finally {
      k.control = undefined
    }
  }
  bind(k: Kit) {
    for (const b of k.buckets.values()) {
      if (!b.controls || !b.full) continue
      const target = b.full.getAttribute('fx') as InstancedBufferAttribute
      for (const [index, key] of b.controls)
        this.circuits[key].panes.push({ target, index, style: b.fx[index * 4] })
    }
  }
  update(w: Simulation) {
    const rooms = w.rooms
    // Manual switches and loading a town are immediate, including during pause.
    // Batch changes from residents, opening hours and shifts on the city clock.
    if (w === this.source && this.revision === rooms.lightRevision && Math.floor(w.minutes) === this.last) return
    this.source = w
    this.revision = rooms.lightRevision
    this.last = Math.floor(w.minutes)
    for (const c of this.circuits) {
      if (!c.panes.length) continue
      const on = rooms.light(c.lot, c.unit, w.minutes)
      if (c.state === on) continue
      for (const { target, index, style } of c.panes) {
        target.setX(index, style + (on ? 100 : 200))
        target.needsUpdate = true
      }
      c.state = on
    }
  }
}
