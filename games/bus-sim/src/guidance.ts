/**
 * Continuous ground guidance line for the M288 release.
 *
 * 0.3.3 drew the guide as 48 short dashes inside a 78 m window ahead of the bus,
 * so the line moved with the bus and gaps opened at junctions and U-turns. The
 * shipped line is one static surface that follows the whole snapped route: every
 * segment gets its own full-width quad and every corner is closed by a joining
 * patch, with the strip's centre line being the route polyline by construction.
 * There is therefore no seam or gap anywhere between the start and the end.
 *
 * Both functions here are pure so a Node test can walk the frozen route data every
 * 10 m without a browser.
 */

export interface GuidancePoint { x: number; y: number }

export interface GuidanceRibbonOptions {
  /** Half width of the ribbon in metres. */
  halfWidth?: number
  /** Height of the ribbon above the road plane. */
  y?: number
  /** Longest miter spike, as a multiple of halfWidth, so sharp corners cannot explode. */
  maxMiterScale?: number
}

export interface GuidanceRibbon {
  positions: Float32Array
  indices: Uint32Array
  points: number
  segments: number
  joins: number
  triangles: number
  lengthMeters: number
  halfWidth: number
  y: number
}

// Kept above the raised stop platform and kerb tops (0.16-0.17 m) so the guide line
// stays visible where it crosses a platform lip, while still reading as a ground line.
export const GUIDANCE_Y = 0.19
export const GUIDANCE_HALF_WIDTH = 0.26
const EPSILON = 1e-6

/** Cumulative distance to every route point, in metres. */
export function routeMileage(points: readonly GuidancePoint[]): number[] {
  const mileage = [0]
  for (let index = 1; index < points.length; index++) {
    mileage.push(mileage[index - 1] + Math.hypot(points[index].x - points[index - 1].x, points[index].y - points[index - 1].y))
  }
  return mileage
}

/** Point on the route at a travelled distance, interpolating between route points. */
export function routePointAt(points: readonly GuidancePoint[], mileage: readonly number[], distance: number): GuidancePoint {
  const total = mileage[mileage.length - 1] ?? 0
  const clamped = Math.max(0, Math.min(total, distance))
  let low = 1, high = mileage.length - 1
  while (low < high) {
    const mid = (low + high) >> 1
    if (mileage[mid] < clamped) low = mid + 1
    else high = mid
  }
  const index = Math.max(1, low)
  const before = mileage[index - 1], span = mileage[index] - before || 1
  const a = points[index - 1], b = points[index]
  const t = (clamped - before) / span
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
}

/**
 * Build one continuous ribbon along the whole route.
 *
 * Each route segment gets its own full-width quad perpendicular to that segment,
 * so a long straight can never collapse into a sliver no matter how sharp the turns
 * at its ends are. Interior route points are joined by a small patch that connects
 * the incoming quad's end edge to the outgoing quad's start edge; the two patches
 * share those exact edges, so the surface has no hole and no seam. The 0.3.5 draft
 * used one mitered ring per route point instead, and a 106 m segment between two
 * near-U-turns degenerated into a ~1 m² sliver that a top-down pixel test can miss.
 */
export function buildGuidanceRibbon(points: readonly GuidancePoint[], options: GuidanceRibbonOptions = {}): GuidanceRibbon {
  const halfWidth = Math.max(0.05, options.halfWidth ?? GUIDANCE_HALF_WIDTH)
  const y = options.y ?? GUIDANCE_Y
  const count = points.length
  if (count < 2) throw new Error('A guidance ribbon needs at least two route points')

  const normals: { x: number; y: number }[] = []
  for (let index = 1; index < count; index++) {
    const dx = points[index].x - points[index - 1].x, dy = points[index].y - points[index - 1].y
    const length = Math.hypot(dx, dy)
    // Left-hand perpendicular of the segment in map coordinates; world z flips later.
    normals.push(length > EPSILON ? { x: -dy / length, y: dx / length } : { x: 0, y: 0 })
  }
  const usableNormal = (index: number): { x: number; y: number } => {
    if (normals[index] && (normals[index].x || normals[index].y)) return normals[index]
    for (let cursor = index - 1; cursor >= 0; cursor--) if (normals[cursor].x || normals[cursor].y) return normals[cursor]
    for (let cursor = index + 1; cursor < normals.length; cursor++) if (normals[cursor].x || normals[cursor].y) return normals[cursor]
    return { x: 0, y: 0 }
  }
  const positions: number[] = []
  const indices: number[] = []
  const vertex = (x: number, z: number) => {
    positions.push(x, y, z)
    return positions.length / 3 - 1
  }
  const quad = (aL: number, aR: number, bL: number, bR: number) => {
    indices.push(aL, bL, aR, bL, bR, aR)
  }

  let segments = 0, joins = 0
  for (let index = 0; index < count - 1; index++) {
    const normal = usableNormal(index)
    const a = points[index], b = points[index + 1]
    if (!(normal.x || normal.y)) continue
    const aLeft = vertex(a.x + normal.x * halfWidth, -(a.y + normal.y * halfWidth))
    const aRight = vertex(a.x - normal.x * halfWidth, -(a.y - normal.y * halfWidth))
    const bLeft = vertex(b.x + normal.x * halfWidth, -(b.y + normal.y * halfWidth))
    const bRight = vertex(b.x - normal.x * halfWidth, -(b.y - normal.y * halfWidth))
    quad(aLeft, aRight, bLeft, bRight)
    segments++
  }
  for (let index = 1; index < count - 1; index++) {
    const incoming = usableNormal(index - 1), outgoing = usableNormal(index)
    if (!(incoming.x || incoming.y) || !(outgoing.x || outgoing.y)) continue
    // Collinear joins do not need a patch; the quads already share the edge.
    if (Math.hypot(incoming.x - outgoing.x, incoming.y - outgoing.y) < 1e-3) continue
    const point = points[index]
    const inLeft = vertex(point.x + incoming.x * halfWidth, -(point.y + incoming.y * halfWidth))
    const inRight = vertex(point.x - incoming.x * halfWidth, -(point.y - incoming.y * halfWidth))
    const outLeft = vertex(point.x + outgoing.x * halfWidth, -(point.y + outgoing.y * halfWidth))
    const outRight = vertex(point.x - outgoing.x * halfWidth, -(point.y - outgoing.y * halfWidth))
    quad(inLeft, inRight, outLeft, outRight)
    joins++
  }
  if (!indices.length) throw new Error('A guidance ribbon needs at least one usable segment')
  const mileage = routeMileage(points)
  return {
    positions: new Float32Array(positions), indices: new Uint32Array(indices),
    points: count, segments, joins, triangles: indices.length / 3,
    lengthMeters: mileage[count - 1], halfWidth, y,
  }
}

export interface GuidanceCoverage {
  spacing: number
  total: number
  checked: number
  covered: number
  /** Sample distances that are not covered by any ribbon triangle, in metres. */
  misses: number[]
}

function cross(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
}

// The ribbon is stored as Float32Array, so a sample that sits exactly on a quad edge
// can round a few micrometres to the outside. 1e-3 m² of cross-product area is still
// far below a visible gap (the strip is 0.52 m wide), so the gate keeps its meaning.
const EDGE_EPSILON = 1e-3

function pointInTriangle(px: number, py: number, ax: number, ay: number, bx: number, by: number, cx: number, cy: number): boolean {
  const d1 = cross(ax, ay, bx, by, px, py)
  const d2 = cross(bx, by, cx, cy, px, py)
  const d3 = cross(cx, cy, ax, ay, px, py)
  const negative = d1 < -EDGE_EPSILON || d2 < -EDGE_EPSILON || d3 < -EDGE_EPSILON
  const positive = d1 > EDGE_EPSILON || d2 > EDGE_EPSILON || d3 > EDGE_EPSILON
  return !(negative && positive)
}

/**
 * Walk the route centre line every `spacing` metres and check that the routed point
 * lies on a triangle of the built ribbon. This is the "每 10 m 采样可见率 100%"
 * data-side gate: it uses the same route points and the same strip the game renders.
 */
export function guidanceCoverage(points: readonly GuidancePoint[], options: GuidanceRibbonOptions & { spacing?: number } = {}): GuidanceCoverage {
  const spacing = Math.max(1, options.spacing ?? 10)
  const ribbon = buildGuidanceRibbon(points, options)
  const mileage = routeMileage(points)
  const total = mileage[mileage.length - 1]
  const positions = ribbon.positions
  const misses: number[] = []
  let checked = 0, covered = 0
  const distances: number[] = []
  for (let distance = 0; distance <= total + 1e-9; distance += spacing) distances.push(Number(distance.toFixed(3)))
  // Same boundary rule as the browser audit: the exact end point sits on the strip's
  // closing edge, so the last data-side sample is 0.5 m before it.
  const last = Math.max(0, total - 0.5)
  if (distances[distances.length - 1] < last - 1e-6) distances.push(Number(last.toFixed(3)))
  const vertex = (index: number) => ({
    x: positions[index * 3 + 0],
    y: positions[index * 3 + 2] === 0 ? 0 : -positions[index * 3 + 2],
  })
  for (const distance of distances) {
    checked++
    const point = routePointAt(points, mileage, distance)
    let index = 1
    while (index < mileage.length - 1 && mileage[index] < distance) index++
    const segment = index - 1
    const aLeft = vertex(segment * 4), aRight = vertex(segment * 4 + 1)
    const bLeft = vertex(segment * 4 + 2), bRight = vertex(segment * 4 + 3)
    const inside = pointInTriangle(point.x, point.y, aLeft.x, aLeft.y, bLeft.x, bLeft.y, aRight.x, aRight.y)
      || pointInTriangle(point.x, point.y, bLeft.x, bLeft.y, bRight.x, bRight.y, aRight.x, aRight.y)
    if (inside) covered++
    else misses.push(Number(distance.toFixed(1)))
  }
  return { spacing, total: Number(total.toFixed(1)), checked, covered, misses }
}

/** Smallest segment-quad area, exposed so a regression to miter slivers fails loudly. */
export function guidanceSegmentAreas(points: readonly GuidancePoint[], options: GuidanceRibbonOptions = {}) {
  const ribbon = buildGuidanceRibbon(points, options)
  const positions = ribbon.positions
  const areas: number[] = []
  for (let segment = 0; segment < ribbon.segments; segment++) {
    const vertex = (index: number) => ({ x: positions[index * 3 + 0], z: positions[index * 3 + 2] })
    const aLeft = vertex(segment * 4), aRight = vertex(segment * 4 + 1)
    const bLeft = vertex(segment * 4 + 2), bRight = vertex(segment * 4 + 3)
    const area = Math.abs((bLeft.x - aLeft.x) * (aRight.z - aLeft.z) - (bLeft.z - aLeft.z) * (aRight.x - aLeft.x)) / 2
      + Math.abs((bRight.x - bLeft.x) * (aRight.z - bLeft.z) - (bRight.z - bLeft.z) * (aRight.x - bLeft.x)) / 2
    areas.push(area)
  }
  return areas
}
