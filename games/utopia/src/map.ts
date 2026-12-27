import { valleyGrid } from './valley.ts'
import { airportShift } from './places.ts'
import {
  layout,
  fillet,
  moon,
  cape,
  eastWest,
  trace,
  flyover,
  near,
  nearest,
  sampleAt,
  type Junction,
  type Path,
} from './curves.ts'
import { pi, sin, cos, dist, mod, type Point } from './math.ts'
import { arm, isSlip, through, len as expressLen } from './express.ts'
import { gate, inDistrict, type RoadLink } from './planning.ts'
import {
  emptyMobility,
  hasDeck,
  isRapid,
  samePoint,
  streetSections,
  type Mobility,
  type Timing,
} from './mobility.ts'
// Sparse, long promontories and a rocky skerry. The channels between
// neighbourhoods remain open, including the full ferry and shipping fairways.
export const hills = [
  [-228, -215, 82, 15, 28],
  [244, -207, 68, 14, 23],
  [-169, -613, 171, 33, 36],
  [203, -622, 139, 23, 43],
  [-204, 24, 24, 11, 49],
]
export function headland(i: number, u: number, v: number) {
  const x = i === 4 ? v : u,
    z = i === 4 ? u : v
  const mid =
    0.23 * sin(4.7 * x + i * 1.95) + 0.18 * x + 0.085 * sin(11 * x + i) + 0.021 * cos(27 * x - 11 * z)
  const q = (z - mid) * 1.67
  const p = x + 0.087 * sin(q * 3.2 + i)
  // Underlying rock with a shelf, saddles, headwalls and eroded gullies.
  const t =
    1 -
    p * p * 1.41 -
    q * q +
    0.13 * sin(14 * x + 6 * z + 5 * i) +
    0.074 * cos(25 * z - 12 * x) +
    0.047 * cos(39 * x + 28 * z + i)
  const shelf = Math.min(t, (0.995 - Math.abs(x)) * 4, (0.995 - Math.abs(z)) * 4)
  const f =
    0.68 +
    0.22 * cos(x * 9 + i * 2.4) +
    0.1 * cos(x * 18 - 8 * z) +
    0.084 * sin(21 * z + 6 * x) +
    0.039 * cos(41 * z + 23 * x)
  return shelf > 0 ? Math.max(0.03, f) * hills[i][3] * shelf ** 1.32 - 0.87 : Math.max(-2, shelf * 6 - 0.87)
}
export const west = [
  [-152, -87],
  [-157, -148],
  [-137, -193],
  [-121, -209],
  [-63, -214],
  [-21, -210],
  [8, -205],
  [19, -176],
  [12, -148],
  [14, -118],
  [15, -88],
  [13, -63],
  [16, -49],
  [12, -21],
  [14, 8],
  [16, 30],
  [14, 46],
  [7, 54],
  [-39, 54],
  [-51, 51],
  [-85, 54],
  [-115, 53],
  [-130, 49],
  [-137, 23],
  [-135, -17],
  [-142, -58],
]
export const airIsland = [
  [170, -105],
  [181, -122],
  [210, -126],
  [242, -137],
  [413, -137],
  [428, -120],
  [428, 101],
  [409, 119],
  [247, 119],
  [225, 107],
  [191, 101],
  [170, 76],
].map(([x, z]) => [x + airportShift, z])
export const east = [
  [54, -83],
  [55, -109],
  [60, -146],
  [79, -190],
  [94, -215],
  [116, -216],
  [161, -192],
  [173, -171],
  [165, -130],
  [152, -105],
  [138, -88],
  [150, -54],
  [149, -10],
  [145, 44],
  [150, 67],
  [142, 82],
  [108, 85],
  [80, 81],
  [63, 80],
  [55, 64],
  [55, 45],
  [44, 42],
  [42, 39],
  [42, 19],
  [46, 17],
  [53, 14],
  [58, -18],
  [54, -37],
  [51, -49],
  [42, -51],
  [42, -73],
  [47, -76],
]
export const xs = [-120, -90, -60, -30, 0, 69, 99, 129],
  zs = [-76, -46, -16, 14, 44, 74, -106, -136, -166, -196]
const owner = Symbol('road network')
export type Node = Junction & {
  next: number[]
  drives: number[]
  footbridge?: string
  timing?: Timing
  custom?: boolean
  [owner]?: RoadNetwork
}
export type Edge = Path & {
  a: Node
  b: Node
  bridge: boolean
  walkOnly: boolean
  rapid?: string
  raised?: boolean
  custom?: boolean
}
export type RoadNetwork = {
  nodes: Node[]
  edges: Edge[]
  byKey: Map<number, Edge>
  timings: Map<number, Timing>
  hub: (p: Point) => Node
  highway: (x: number, z: number) => number
  onBridge: (p: Point) => boolean
}
// Keep the walking network along the outer pavements. Only these two
// uninterrupted links have a fenced carriageway and a higher speed limit.
function rapidLink(a: Node, b: Node) {
  if (a.x === -60 && b.x === -60 && a.z === -76 && b.z === -46) return '青岚南接线'
  if (a.z === -46 && b.z === -46 && a.x === 0 && b.x === 69) return '北桥快速路'
}
function footbridge(n: Node) {
  if (n.x === -30 && n.z === -16) return '中环天桥'
  if (n.x === -60 && n.z === -76) return '青岚天桥'
  if (n.x === -60 && n.z === -46) return '林荫天桥'
  if (n.z === -46 && n.x === 0) return '北桥西天桥'
  if (n.z === -46 && n.x === 69) return '北桥东天桥'
}
export const nodes: Node[] = [],
  edges: Edge[] = []
for (let z of zs)
  for (let x of xs)
    if (
      !(
        (z === 74 && (x <= 0 || x === 129)) ||
        (z === -196 && x > 0) ||
        (z === -136 && x < 0 && x > -120) ||
        ((z === -166 || z === -106) && x === -60)
      )
    )
      nodes.push({ x, z, ...layout(x, z), id: nodes.length, next: [], drives: [] })
for (const z of [-46, -16, 14])
  nodes.push({ x: 183, z, ...layout(183, z), id: nodes.length, next: [], drives: [] })
const byKey = new Map<number, Edge>()
export const between = (a: Node, b: Node) => ((a[owner] ?? b[owner])?.byKey ?? byKey).get(a.id * 1024 + b.id)!
export const len = (a: Node, b: Node) => between(a, b)?.span ?? expressLen(a, b)
export function sample(a: Node, b: Node, d: number, side = 0) {
  const e = between(a, b)
  return sampleAt(e, d, side, e.a !== a)
}
const connections: { a: Node; b: Node; bridge: boolean }[] = []
const promenades = new Set([
  '-90,14,S',
  '-30,-76,S',
  '-120,-46,E',
  '99,-46,S',
  '99,-16,E',
  '69,-106,E',
  '129,-136,S',
])
for (const a of nodes)
  for (const b of nodes) {
    const bridge =
      moon(a, b) ||
      (a.x === 0 && b.x === 69 && a.z === b.z && (a.z === -46 || a.z === 14 || a.z === -136)) ||
      (a.x === 129 && b.x === 183 && a.z === b.z && (a.z === -46 || a.z === 14))
    if (
      (through(a, b) && (b.x > a.x || b.z > a.z)) ||
      (b.x === a.x && b.z === a.z + 30) ||
      (b.z === a.z && b.x === a.x + 30) ||
      bridge ||
      cape(a, b)
    ) {
      a.next.push(b.id)
      b.next.push(a.id)
      connections.push({ a, b, bridge })
    }
  }
const valley = valleyGrid()
for (const coord of valley.coords) nodes.push({ ...coord, id: nodes.length, next: [], drives: [] })
for (const [x, z, X, Z, bridge] of valley.paths) {
  const a = nodes.find((n) => n.x === x && n.z === z)!,
    b = nodes.find((n) => n.x === X && n.z === Z)!
  a.next.push(b.id)
  b.next.push(a.id)
  connections.push({ a, b, bridge: !!bridge })
}
for (const n of nodes) {
  if (n.rotary || n.next.length !== 2 || n.x === 183) continue
  const [a, b] = n.next.map((i) => nodes[i])
  if (eastWest(n, a) !== eastWest(n, b)) n.fillet = fillet(n, a, b)
}
for (const { a, b, bridge } of connections) {
  const walkOnly = promenades.has([a.x, a.z, b.x === a.x ? 'S' : 'E'].join(','))
  const e = { a, b, ...trace(a, b, bridge), bridge, walkOnly, rapid: rapidLink(a, b) }
  edges.push(e)
  byKey.set(a.id * 1024 + b.id, e)
  byKey.set(b.id * 1024 + a.id, e)
}
// Only traffic takes the expressway. Sidewalks use the parallel neighbourhood streets.
for (const a of nodes) {
  a.drives = a.next.filter((id) => !between(a, nodes[id]).walkOnly)
  a.footbridge = footbridge(a)
  if (arm(a) >= 0) a.drives.push(nodes.find((b) => isSlip(a, b))!.id)
}
export const hub = (p: Point) => nodes.reduce((a, b) => (dist(a.center, p) < dist(b.center, p) ? a : b))
export function segmentDist(p: Point, a: Node, b: Node) {
  const e = between(a, b)
  if (!near(p, e, 45))
    return Math.hypot(Math.max(e.minX - p.x, 0, p.x - e.maxX), Math.max(e.minZ - p.z, 0, p.z - e.maxZ))
  return nearest(p, e).gap
}
const bridges = edges.filter((e) => e.bridge)
export const onBridge = (p: Point, crossings = bridges) =>
  crossings.some((e) => near(p, e, 4.4) && nearest(p, e).gap < 4.4)
export function highway(x: number, z: number, crossings = bridges) {
  const p = { x, z }
  for (const e of crossings) {
    if (!near(p, e, 5.4)) continue
    const q = nearest(p, e)
    if (q.gap < 5.4) return q.y
  }
  return 0
}
const baseNetwork: RoadNetwork = { nodes, edges, byKey, timings: new Map(), hub, highway, onBridge }
export const networkAt = (a: Node, b: Node = a) => a[owner] ?? b[owner] ?? baseNetwork
function junction(x: number, z: number, id: number): Node {
  return { x, z, id, center: { x, z }, yaw: 0, rotary: false, next: [], drives: [], custom: true }
}
const approach = nodes.find((n) => n.x === 279 && n.z === -484)!
const entry = junction(gate.x, gate.z, nodes.length)
export const tideBridge: Edge = {
  a: approach,
  b: entry,
  ...trace(approach, entry, true),
  bridge: true,
  walkOnly: false,
  custom: true,
}
// The only existing junction whose adjacency changes is the west bridgehead.
// Keep every other node and garage edge by identity for the airport and bus lines.
export function createRoadNetwork(
  roads: readonly RoadLink[] = [],
  mobility: Mobility = emptyMobility(),
): RoadNetwork {
  const timings = new Map<number, Timing>()
  for (const point of mobility.signals) {
    const n = nodes.find((n) => samePoint(n.center, point))
    if (n) timings.set(n.id, point.mode)
  }
  // Lights belong to this city. Geometry and distance tables may still be shared.
  if (!roads.length) return { ...baseNetwork, timings }
  const surface = streetSections(roads, mobility)
  const crossings = [...bridges, tideBridge]
  const graph: RoadNetwork = {
    nodes: nodes.slice(),
    edges: [],
    timings,
    byKey: new Map(),
    hub: (p) => {
      if (!inDistrict(p)) return graph.nodes[hub(p).id]
      // On a long block the closest junction may be on another street. Approach
      // from the nearer end of the actual frontage, never across a back garden.
      let best = Infinity,
        gate = graph.nodes[entry.id]
      for (const e of graph.edges) {
        if (!e.custom || e.bridge || e.raised) continue
        const gap = Math.hypot(
          Math.max(e.minX - p.x, 0, p.x - e.maxX),
          Math.max(e.minZ - p.z, 0, p.z - e.maxZ),
        )
        if (gap < best) {
          best = gap
          gate = dist(e.a.center, p) < dist(e.b.center, p) ? e.a : e.b
        }
      }
      return gate
    },
    highway: (x, z) => highway(x, z, crossings),
    onBridge: (p) => onBridge(p, crossings),
  }
  const west = { ...approach, next: approach.next.slice(), drives: approach.drives.slice(), [owner]: graph }
  graph.nodes[west.id] = west
  const register = (e: Edge) => {
    graph.edges.push(e)
    graph.byKey.set(e.a.id * 1024 + e.b.id, e)
    graph.byKey.set(e.b.id * 1024 + e.a.id, e)
  }
  for (const e of edges)
    register(e.a === approach ? { ...e, a: west } : e.b === approach ? { ...e, b: west } : e)
  const points = new Map<string, Node>()
  const addDeck = (n: Node) => {
    n.footbridge = '潮汐 ' + (n.id + 1) + ' 号天桥'
  }
  const at = ({ x, z }: Point) => {
    const key = x + ',' + z
    let n = points.get(key)
    if (!n) {
      n = junction(x, z, graph.nodes.length)
      n[owner] = graph
      if (hasDeck(mobility, n.center)) addDeck(n)
      const light = mobility.signals.find((s) => samePoint(s, n!.center))
      if (light) {
        n.timing = light.mode
        timings.set(n.id, light.mode)
      }
      graph.nodes.push(n)
      points.set(key, n)
    }
    return n
  }
  const link = (a: Node, b: Node, kind: 'street' | 'bridge' | 'raised' = 'street') => {
    const bridge = kind === 'bridge'
    const raised = kind === 'raised'
    if (!raised) {
      a.next.push(b.id)
      b.next.push(a.id)
    }
    a.drives.push(b.id)
    b.drives.push(a.id)
    const path = bridge ? tideBridge : raised ? flyover(a, b) : trace(a, b, false)
    const edge: Edge = { ...path, a, b, bridge, walkOnly: false, custom: true }
    if (raised) edge.raised = true
    if (kind === 'street' && isRapid(mobility, edge)) {
      edge.rapid = '潮汐快速路'
      addDeck(a)
      addDeck(b)
    }
    register(edge)
  }
  link(west, at(entry), 'bridge')
  // Give the same topology the same save IDs, even if drawn in reverse order.
  const order = (a: Point, b: Point) => a.x - b.x || a.z - b.z
  for (const p of surface.flatMap((l) => [l.a, l.b]).sort(order)) at(p)
  for (const l of surface) link(at(l.a), at(l.b))
  for (const l of mobility.raised) link(at(l.a), at(l.b), 'raised')
  return graph
}
// Keep one common classification for the street furniture and the traffic rules.
// The river bridges, four expressway arms and five arterial crossings retain lights.
const controlled = new Set(
  nodes
    .filter(
      (n) =>
        arm(n) >= 0 ||
        (n.x === -60 && (n.z === -46 || n.z === 14)) ||
        (n.x === 99 && (n.z === -76 || n.z === 44)) ||
        (n.x === -30 && n.z === -16),
    )
    .map((n) => n.id),
)
for (const e of edges)
  if (e.bridge && e.a.x === 0) {
    controlled.add(e.a.id)
    controlled.add(e.b.id)
  }
export function signalized(n: Node): boolean
export function signalized(n: Node, network?: RoadNetwork): boolean
export function signalized(n: Node, network?: RoadNetwork) {
  return controlled.has(n.id) || !!n.timing || !!network?.timings?.has(n.id)
}
// A T-junction gives the continuous road priority. On a four-way crossing,
// the waterside avenues and the two central boulevards take precedence.
const mainEW = nodes.map((n) => {
  if (n.drives.length === 3) return n.drives.filter((i) => eastWest(n, nodes[i])).length === 2
  return n.z === -136 || n.z === -46 || n.z === 14 || ![-60, -30, 99].includes(n.x)
})
export function yieldsToMain(n: Node, from: Node, network?: RoadNetwork) {
  if (n.rotary || n.drives.length <= 2 || signalized(n, network)) return false
  const horizontal = n.custom
    ? n.drives.length === 4 || n.drives.filter((id) => eastWest(n, networkAt(n).nodes[id])).length === 2
    : mainEW[n.id]
  return eastWest(n, from) !== horizontal
}
export const phase = (n: Node, t: number) => mod(t + n.id * 2.1, 26)
// Where all four crossings are elevated, reassign the pedestrian interval
// to the two vehicle phases. Keep an all-red clearance on both transitions.
export function greenEnd(n: Node, horizontal: boolean, network?: RoadNetwork) {
  const mode = network?.timings.get(n.id) ?? n.timing
  if (mode && horizontal) {
    const balanced = n.footbridge ? 12 : 8
    const bias = n.footbridge ? 4 : 3
    return balanced + (mode === 'east' ? bias : mode === 'north' ? -bias : 0)
  }
  if (!n.footbridge) return horizontal ? 8 : 17
  return horizontal ? (n.z === -46 && n.x >= 0 ? 14 : 10) : 25
}
export function green(n: Node, t: number, horizontal: boolean, network?: RoadNetwork) {
  if (!signalized(n, network)) return true
  const f = phase(n, t)
  const split = greenEnd(n, true, network)
  return horizontal ? f < split : f >= split + 1 && f < greenEnd(n, false, network)
}
// Rounded elevated loop. Arc length is the common parameter of rails and carriage bogies.
const rx = 19,
  ww = 358,
  hh = 109,
  arc = rx * pi * 0.5
export const length = 2 * (ww + hh) + 4 * arc
export function rail(d: number) {
  let l = mod(d, length)
  for (let i = 0; i < 4; i++) {
    const a = -pi * 0.5 * i
    const x = [-113, 264, 245, -132][i],
      z = [60, 41, -87, -68][i],
      side = i % 2 ? hh : ww
    if (l <= side) return { x: x + cos(a) * l, z: z + sin(a) * l, a: -a }
    l -= side
    if (l <= arc) {
      const u = l / rx
      return {
        x: x + cos(a) * (side + rx * sin(u)) + sin(a) * rx * (1 - cos(u)),
        z: z + sin(a) * (side + rx * sin(u)) - cos(a) * rx * (1 - cos(u)),
        a: u - a,
      }
    }
    l -= arc
  }
  return { x: -113, z: 60, a: 0 }
}
export const stations = [
  { d: 38, name: '晴屿中央站' },
  { d: 197, name: '珊瑚湾站' },
  { d: ww + arc + 57, name: '湾区空港站' },
]
export const inside = (p: Point, poly: number[][]) => {
  let hit = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [x, y] = poly[i],
      [X, Y] = poly[j]
    if (y > p.z != Y > p.z && p.x < ((X - x) * (p.z - y)) / (Y - y) + x) hit = !hit
  }
  return hit
}
