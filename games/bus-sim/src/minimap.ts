/**
 * 0.8.8 minimap geometry.
 *
 * The captain rejected the 0.8.5 schematic S-curve: the minimap must show the frozen
 * line's real shape. This module owns the whole transform so it can be checked
 * without a browser:
 *
 *   world metres (the same polyline the simulation drives) -> 192 x 84 map space.
 *
 * Two rules keep it honest:
 * - one uniform scale on both axes, so the shape is never stretched;
 * - the only other change is a rigid rotation that puts the terminal axis horizontal.
 *   The panel is landscape (192x84) while the lines run 8-14 km north-south; north-up
 *   would draw a 28 px wide sliver. Rotating start->end to the left-to-right axis keeps
 *   every bend, and the bus always travels left to right next to the 已行/剩余 labels.
 *
 * Mileage stays in world metres: `pointAt` takes the simulation's `distance` directly,
 * so the bus dot and the stop dots land where the bus really is, not at a resampled
 * fraction of the panel.
 */
export interface MapPoint { x: number; y: number }

export interface RouteProjection {
  /** Decimated route in map space, 0.4 px tolerance; first point is the terminal origin. */
  readonly points: MapPoint[];
  /** Cumulative world metres at each projected vertex. */
  readonly distances: number[];
  /** Full frozen polyline length in world metres. */
  readonly length: number;
  /** World metres per map pixel (uniform). */
  readonly scale: number;
  readonly width: number;
  readonly height: number;
  /** Vertices in the frozen route before decimation. */
  readonly sourceCount: number;
}

export const MINIMAP_WIDTH = 192;
export const MINIMAP_HEIGHT = 84;
export const MINIMAP_PADDING = 8;
/** Douglas-Peucker tolerance in map pixels; the minimap is 2 px, so 0.4 px is invisible. */
export const MINIMAP_TOLERANCE = 0.4;

export interface ProjectOptions {
  width?: number;
  height?: number;
  padding?: number;
  /** Decimation tolerance in map pixels; 0 keeps every vertex (unit tests). */
  tolerance?: number;
}

/** Frozen polylines are trusted, but a NaN vertex would silently blank the SVG. */
function isFinitePoint(point: MapPoint): boolean {
  return Number.isFinite(point.x) && Number.isFinite(point.y);
}

/** Douglas-Peucker on projected pixels; returns the indices to keep. */
function decimate(points: MapPoint[], tolerance: number): number[] {
  if (points.length <= 2) return points.map((_, index) => index);
  const keep = new Uint8Array(points.length);
  keep[0] = 1; keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [first, last] = stack.pop()!;
    const a = points[first];
    const b = points[last];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const denominator = dx * dx + dy * dy;
    let best = -1;
    let bestDistance = tolerance;
    for (let index = first + 1; index < last; index += 1) {
      const point = points[index];
      const offset = denominator <= 1e-12 ? 0
        : Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / denominator));
      const distance = Math.hypot(point.x - (a.x + dx * offset), point.y - (a.y + dy * offset));
      if (distance > bestDistance) { bestDistance = distance; best = index; }
    }
    if (best >= 0) { keep[best] = 1; stack.push([first, best], [best, last]); }
  }
  const indices: number[] = [];
  for (let index = 0; index < points.length; index += 1) if (keep[index]) indices.push(index);
  return indices;
}

/**
 * Projects a frozen route polyline into the minimap. Returns null for a route that
 * cannot be drawn (fewer than two distinct finite points).
 */
export function projectRoute(points: MapPoint[], options: ProjectOptions = {}): RouteProjection | null {
  const width = options.width ?? MINIMAP_WIDTH;
  const height = options.height ?? MINIMAP_HEIGHT;
  const padding = options.padding ?? MINIMAP_PADDING;
  const tolerance = options.tolerance ?? MINIMAP_TOLERANCE;
  if (!Array.isArray(points) || points.length < 2) return null;
  if (!points.every(isFinitePoint)) return null;

  const first = points[0];
  const last = points[points.length - 1];
  // Rigid rotation: the terminal axis becomes horizontal, origin at the left edge.
  // A closed loop (start == end) keeps north-up; no line we ship is one.
  const span = Math.hypot(last.x - first.x, last.y - first.y);
  const angle = span > 1e-6 ? -Math.atan2(last.y - first.y, last.x - first.x) : 0;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const rotated = points.map(point => ({
    x: point.x * cos - point.y * sin,
    y: point.x * sin + point.y * cos,
  }));

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const point of rotated) {
    minX = Math.min(minX, point.x); maxX = Math.max(maxX, point.x);
    minY = Math.min(minY, point.y); maxY = Math.max(maxY, point.y);
  }
  const extentX = maxX - minX;
  const extentY = maxY - minY;
  if (extentX < 1e-6 && extentY < 1e-6) return null;

  const usableWidth = Math.max(1, width - padding * 2);
  const usableHeight = Math.max(1, height - padding * 2);
  const scale = Math.min(usableWidth / Math.max(1e-6, extentX), usableHeight / Math.max(1e-6, extentY));
  const offsetX = (width - extentX * scale) / 2;
  const offsetY = (height - extentY * scale) / 2;

  const projected: MapPoint[] = [];
  const cumulative: number[] = [];
  let length = 0;
  for (let index = 0; index < rotated.length; index += 1) {
    const point = rotated[index];
    projected.push({
      x: offsetX + (point.x - minX) * scale,
      // Map y grows downwards; local y grows north, so north stays up before rotation.
      y: height - offsetY - (point.y - minY) * scale,
    });
    if (index > 0) length += Math.hypot(rotated[index].x - rotated[index - 1].x, rotated[index].y - rotated[index - 1].y);
    cumulative.push(length);
  }

  const kept = decimate(projected, Math.max(0, tolerance));
  return {
    points: kept.map(index => projected[index]),
    distances: kept.map(index => cumulative[index]),
    length,
    scale,
    width,
    height,
    sourceCount: points.length,
  };
}

/** The point at `distance` world metres along the projected route. */
export function pointAt(projection: RouteProjection, distance: number): MapPoint {
  const distances = projection.distances;
  const target = Math.max(0, Math.min(projection.length, distance));
  if (distances.length < 2) return projection.points[0] ?? { x: 0, y: 0 };
  let low = 0;
  let high = distances.length - 1;
  while (low + 1 < high) {
    const middle = (low + high) >> 1;
    if (distances[middle] <= target) low = middle; else high = middle;
  }
  const span = distances[low + 1] - distances[low];
  const t = span > 0 ? Math.max(0, Math.min(1, (target - distances[low]) / span)) : 0;
  const a = projection.points[low];
  const b = projection.points[low + 1];
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/** The sub-polyline between two mileages, including the exact endpoints. */
export function pathPoints(projection: RouteProjection, from: number, to: number): MapPoint[] {
  const start = Math.max(0, Math.min(projection.length, from));
  const end = Math.max(start, Math.min(projection.length, to));
  const points: MapPoint[] = [pointAt(projection, start)];
  for (let index = 1; index < projection.points.length - 1; index += 1) {
    const distance = projection.distances[index];
    if (distance > start && distance < end) points.push(projection.points[index]);
  }
  points.push(pointAt(projection, end));
  return points;
}

/** SVG `points` attribute for a sub-polyline; one decimal is enough at 192 px. */
export function pathAttribute(projection: RouteProjection, from: number, to: number): string {
  return pathPoints(projection, from, to)
    .map(point => `${point.x.toFixed(1)},${point.y.toFixed(1)}`)
    .join(' ');
}

/** Distance from a map point to the polyline; used by the unit tests to prove "on the line". */
export function distanceToRoute(projection: RouteProjection, point: MapPoint): number {
  let best = Infinity;
  for (let index = 1; index < projection.points.length; index += 1) {
    const a = projection.points[index - 1];
    const b = projection.points[index];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const denominator = dx * dx + dy * dy;
    const t = denominator <= 1e-12 ? 0 : Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / denominator));
    best = Math.min(best, Math.hypot(point.x - (a.x + dx * t), point.y - (a.y + dy * t)));
  }
  return best;
}

/** Map-space distance from a point to the route origin measured along the polyline. */
export function routeProgress(projection: RouteProjection, point: MapPoint): number {
  let best = Infinity;
  let progress = 0;
  let travelled = 0;
  for (let index = 1; index < projection.points.length; index += 1) {
    const a = projection.points[index - 1];
    const b = projection.points[index];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const segment = Math.hypot(dx, dy);
    const denominator = dx * dx + dy * dy;
    const t = denominator <= 1e-12 ? 0 : Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / denominator));
    const offset = Math.hypot(point.x - (a.x + dx * t), point.y - (a.y + dy * t));
    if (offset < best) { best = offset; progress = travelled + segment * t; }
    travelled += segment;
  }
  return progress;
}
