import { margin, nearest, type Path } from './curves.ts'
import { isSlip, through } from './express.ts'
import { carLength } from './fleet.ts'
import { between, len, networkAt, type Node, type RoadNetwork } from './map.ts'
import { clamp, dist } from './math.ts'
import type { Car, Simulation } from './simulation.ts'

export function speedFactor(a: Node, b: Node) {
  if (isSlip(a, b)) return 1.21
  if (through(a, b)) return 1.95
  const e = between(a, b)
  return e?.raised ? 1.7 : e?.rapid ? 1.45 : 1
}

// Time cost includes an intersection, with a discount for the faster links.
export function cost(a: Node, b: Node) {
  const e = between(a, b)
  return len(a, b) * (through(a, b) ? 0.68 : e?.raised ? 0.72 : isSlip(a, b) || e?.rapid ? 0.81 : 1) + 5
}
function distances(nodes: Node[], driving: boolean) {
  const table = nodes.map((a) => {
    const row = new Array<number>(nodes.length).fill(Infinity)
    row[a.id] = 0
    for (const id of driving ? a.drives : a.next) {
      const b = nodes[id]
      if (driving) row[id] = cost(a, b)
      else if (!through(a, b)) row[id] = len(a, b)
    }
    return row
  })
  for (let k = 0; k < table.length; k++) {
    const via = table[k]
    for (const row of table) {
      const d = row[k]
      if (d === Infinity) continue
      for (let j = 0; j < row.length; j++) row[j] = Math.min(row[j], d + via[j])
    }
  }
  return table
}
function build({ nodes }: RoadNetwork) {
  return {
    nodes,
    routes: distances(nodes, true),
    routeDist: distances(nodes, false),
    northNodes: nodes.filter((n) => n.z < -224),
    townNodes: nodes.filter((n) => n.z >= -224),
    lanes: new Map<number, Path>(),
    turns: new Map<number, Path>(),
  }
}
// A preview only needs geometry. Allocate distances and lane curves on first
// simulation use, and release them with the instance on each street edit.
const tables = new WeakMap<RoadNetwork['nodes'], ReturnType<typeof build>>()
export function routing(network: RoadNetwork) {
  let result = tables.get(network.nodes)
  if (!result) {
    result = build(network)
    tables.set(network.nodes, result)
  }
  return result
}
export function shortest(a: Node, b: Node, skip = -1, network = networkAt(a, b)) {
  const { nodes, routeDist } = routing(network)
  let n = nodes[a.next[0]],
    v = Infinity
  for (const id of a.next) {
    if (through(a, nodes[id])) continue
    const d = routeDist[id][b.id] + len(a, nodes[id]) + (skip === id ? 105 : 0)
    if (d < v) {
      v = d
      n = nodes[id]
    }
  }
  return n
}

// A dense junction ID is only valid inside one topology. On a live edit, match
// coordinates first. A split, joined or removed lane needs a new odometer too.
export function streetEdit(w: Simulation, previous: Simulation, delivery = false) {
  const { nodes, edges, hub } = w.network
  const mapped = previous.network.nodes.map((n) =>
    n.custom ? (nodes.find((b) => b.x === n.x && b.z === n.z) ?? hub(n.center)) : nodes[n.id],
  )
  const id = (i: number) => mapped[i]?.id ?? -1
  const kept = (n: Node) => !n.custom || dist(mapped[n.id], n) < 0.01
  const intact = (c: Car) => kept(c.from) && kept(c.to) && mapped[c.from.id].drives.includes(id(c.to.id))
  const space = new Map<number, { d: number; size: number }[]>()
  const key = (a: Node, b: Node) => a.id * 1024 + b.id
  const reserve = (a: Node, b: Node, d: number, c: Car) => {
    const k = key(a, b)
    let taken = space.get(k)
    if (!taken) space.set(k, (taken = []))
    taken.push({ d, size: carLength(c.kind) / 2 + 0.32 })
  }
  // The cold-chain truck is restored after every other vehicle.
  if (delivery) {
    for (const c of w.cars) if (!c.parking && !c.delivery) reserve(c.from, c.to, c.run, c)
  } else {
    for (const c of previous.cars)
      if (!c.parking && intact(c)) reserve(mapped[c.from.id], mapped[c.to.id], c.run, c)
  }
  function relocate(c: Car) {
    let best = Infinity,
      from!: Node,
      to!: Node,
      run = 0
    const half = carLength(c.kind) / 2 + 0.32
    const tryLane = (a: Node, b: Node) => {
      const path = w.deliveryLane(a, b)
      const room = space.get(key(a, b)) ?? []
      const q = nearest(c, path)
      const lo = margin(a) + half,
        hi = path.span - margin(b) - half
      if (hi < lo) return
      // If the nearest space is taken, test both ends of each occupied span.
      const options = [clamp(q.d, lo, hi)]
      for (const { d, size } of room) options.push(d - size - half, d + size + half)
      for (const d of options) {
        if (d < lo || d > hi || room.some((r) => Math.abs(r.d - d) < r.size + half - 1e-6)) continue
        const score = Math.hypot(q.gap, d - q.d)
        if (score < best) {
          best = score
          from = a
          to = b
          run = d
        }
      }
    }
    for (const e of edges) {
      if (e.walkOnly || e.raised || through(e.a, e.b)) continue
      if (e.maxX + best < c.x || e.minX - best > c.x || e.maxZ + best < c.z || e.minZ - best > c.z) continue
      tryLane(e.a, e.b)
      tryLane(e.b, e.a)
    }
    reserve(from, to, run, c)
    return { from, to, run }
  }
  function leg(c: Car) {
    const goal = mapped[c.goal.id]
    const same = intact(c)
    const pos = same ? { from: mapped[c.from.id], to: mapped[c.to.id], run: c.run } : relocate(c)
    const next = mapped[c.next.id]
    const keepTurn = same && kept(c.next) && pos.to.drives.includes(next.id)
    return {
      ...pos,
      goal,
      next: keepTurn ? next : w.route({ ...pos, goal }),
      turn: keepTurn ? c.turn : -1,
      speed: same ? c.speed : 0,
    }
  }
  return { id, leg }
}
