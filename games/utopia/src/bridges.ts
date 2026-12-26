import { edges, nodes, type Node, type Edge, type RoadNetwork } from './map.ts'
import { dist, type Point } from './math.ts'
import { localPoint, near, nearest, offset } from './curves.ts'
import { halfCycle, pavement, type Landing, type Shaft } from './stationAccess.ts'
import type { WalkPoint } from './commute.ts'

// Four lifts and one open ring serve all four directions. Opposite corners
// share a clock so that the next car arrives as a pedestrian reaches it.
export const corner = 4.99,
  deck = 3.96,
  width = 1.42,
  pad = 1.24
function crossing(n: Node) {
  const lifts: Shaft[] = []
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      const l = {
        ...offset(n.center, n.yaw, x * corner, z * corner),
        base: pavement,
        top: deck,
        offset: n.id * 0.73,
      }
      if (x !== z) l.offset += halfCycle(l)
      lifts.push(l)
    }
  return { n, lifts, name: n.footbridge! }
}
export const bridges = nodes.filter((n) => n.footbridge).map(crossing)
export type Bridge = (typeof bridges)[number]
type Facilities = { bridges: Bridge[]; roads: Edge[]; ramps: Edge[] }
const city: Facilities = { bridges, roads: edges.filter((e) => e.rapid), ramps: [] }
const byNetwork = new WeakMap<RoadNetwork, Facilities>()

// Keep shaft identity stable throughout a trip, including two linked
// crossings. A new edit creates a new network and retires the old one.
function facilities(network?: RoadNetwork) {
  if (!network || network.nodes === nodes) return city
  let result = byNetwork.get(network)
  if (!result) {
    result = {
      bridges: bridges.concat(network.nodes.filter((n) => n.custom && n.footbridge).map(crossing)),
      roads: network.edges.filter((e) => e.rapid && !e.raised),
      ramps: network.edges.filter((e) => e.raised),
    }
    byNetwork.set(network, result)
  }
  return result
}

export function bridgesFor(network?: RoadNetwork): readonly Bridge[] {
  return facilities(network).bridges
}

// A mid-block bridge has only two road arms. Its other two sides are
// continuous pavements, as is the closed side of a T junction.
export function roadArm(n: Node, dx: number, dz: number, network?: RoadNetwork) {
  if (!network || !n.custom) return true
  return n.drives.some((id) => {
    const other = network.nodes[id]
    return (other.x - n.x) * dx + (other.z - n.z) * dz > 0.1
  })
}

export function protectedRoad(p: Point, network?: RoadNetwork) {
  const { roads, ramps, bridges } = facilities(network)
  for (const e of roads) if (near(p, e, 3.18) && nearest(p, e).gap < 3.18) return true
  for (const e of ramps) {
    if (!near(p, e, 3.42)) continue
    // Keep the zebra at each end open. A pedestrian may pass underneath
    // once the deck and girders leave sufficient headroom above the ground.
    const { gap, d, y } = nearest(p, e)
    if (gap < 3.42 && d > 5.24 && d < e.span - 5.24 && y < 1.87) return true
  }
  for (const { n } of bridges) {
    const x = Math.abs(p.x - n.center.x),
      z = Math.abs(p.z - n.center.z)
    if (Math.max(x, z) >= 5.3 || Math.min(x, z) >= 3.12) continue
    if (Math.max(x, z) < 3.12) return true
    if (roadArm(n, x > z ? p.x - n.center.x : 0, z > x ? p.z - n.center.z : 0, network)) return true
  }
  return false
}

const index = (b: Bridge, p: Point) => {
  const q = localPoint(p, b.n.center, b.n.yaw)
  return (q.x > 0 ? 2 : 0) + (q.z > 0 ? 1 : 0)
}

export function bridgeRoute(b: Bridge, from: Point, to: Point, route: WalkPoint[]) {
  const a = b.lifts[index(b, from)],
    end = b.lifts[index(b, to)]
  const add = (p: Point, level: number, shaft?: Shaft) =>
    route.push({ x: p.x, z: p.z, level, shaft, bridge: b.name })
  // A diagonal trip uses two sides of the ring without going down and up again.
  if (route.at(-1)?.bridge === b.name && route.at(-2)?.shaft === a) {
    route.splice(-2)
    // Turn on the permanent landing, never through an empty lift shaft.
    const prev = route.at(-1)!
    const k = (width + pad) / 2
    const turn = offset(
      b.n.center,
      b.n.yaw,
      Math.sign(a.x - b.n.center.x) * (corner - k),
      Math.sign(a.z - b.n.center.z) * (corner - k),
    )
    const horizontal = Math.abs(prev.x - a.x) > Math.abs(prev.z - a.z)
    add(turn, deck)
    add(horizontal ? { x: a.x, z: turn.z } : { x: turn.x, z: a.z }, deck)
  } else add(a, deck, a)
  const k = (width + pad) / 2 / dist(a, end)
  add({ x: end.x + (a.x - end.x) * k, z: end.z + (a.z - end.z) * k }, deck)
  add(end, pavement, end)
  add(to, pavement)
}

export function crossOnDeck(id: number, from: Point, to: Point, route: WalkPoint[], network?: RoadNetwork) {
  const b = bridgesFor(network).find((v) => v.n.id === id)
  if (!b) return false
  bridgeRoute(b, from, to, route)
  return true
}

export function nearestBridge(p: Point, network?: RoadNetwork) {
  // The entrances face the road corner, not the rear uprights.
  return bridgesFor(network).find((b) => {
    const q = localPoint(p, b.n.center, b.n.yaw)
    return Math.abs(q.x) < corner && Math.abs(q.z) < corner && dist(b.lifts[index(b, p)], p) < 1.95
  })
}

export function insideShaft(p: Point, network?: RoadNetwork) {
  for (const { n } of bridgesFor(network)) {
    const x = Math.abs(p.x - n.center.x),
      z = Math.abs(p.z - n.center.z)
    if (Math.abs(x - corner) < 0.81 && Math.abs(z - corner) < 0.81) return true
  }
  return false
}

export function crossOnFoot(b: Bridge, p: Point, yaw: number) {
  const i = index(b, p)
  const foot = (index: number) =>
    offset(b.n.center, b.n.yaw, index & 2 ? 3.94 : -3.94, index & 1 ? 3.94 : -3.94)
  const from = foot(i),
    to = foot(i ^ (Math.abs(Math.sin(yaw - b.n.yaw)) > 0.707 ? 2 : 1))
  const route: Landing[] = []
  bridgeRoute(b, from, to, route)
  return { from, route }
}
