/**
 * Small, dependency-free polygon subtraction for the offline data pipeline.
 *
 * The corridor has 532 building footprints standing on OSM service roads (podiums whose
 * driveway runs underneath in real life). The map audit counts any rendered footprint
 * over drawn asphalt, so the pack builder removes exactly the carriageway area from the
 * footprint. Convex subjects are handled directly; a concave subject is split into
 * triangles first (ear clipping), which keeps every difference exact.
 *
 * Only used at build time — nothing here ships to the browser.
 */

const EPS = 1e-9;

function nearlyEqual(a, b, tolerance = 1e-9) {
  return Math.abs(a.x - b.x) <= tolerance && Math.abs(a.y - b.y) <= tolerance;
}

/** Shoelace area: positive for a counter-clockwise ring (y up). */
export function signedArea(points) {
  let total = 0;
  for (let index = 0, previous = points.length - 1; index < points.length; previous = index++) {
    total += points[previous].x * points[index].y - points[index].x * points[previous].y;
  }
  return total / 2;
}

export function polygonArea(points) {
  return Math.abs(signedArea(points));
}

/** Drop the repeated closing vertex and consecutive duplicates; keep the polygon open. */
export function cleanRing(points) {
  const ring = [];
  for (const point of points) {
    if (!ring.length || !nearlyEqual(ring[ring.length - 1], point)) ring.push({ x: point.x, y: point.y });
  }
  while (ring.length > 1 && nearlyEqual(ring[0], ring[ring.length - 1])) ring.pop();
  return ring;
}

/** Counter-clockwise copy of a ring. */
export function toCounterClockwise(points) {
  const ring = cleanRing(points);
  return signedArea(ring) < 0 ? ring.slice().reverse() : ring;
}

export function isConvex(points) {
  const ring = cleanRing(points);
  if (ring.length < 3) return false;
  let sign = 0;
  for (let index = 0; index < ring.length; index++) {
    const a = ring[index], b = ring[(index + 1) % ring.length], c = ring[(index + 2) % ring.length];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) <= EPS) continue;
    if (sign === 0) sign = Math.sign(cross);
    else if (Math.sign(cross) !== sign) return false;
  }
  return sign !== 0;
}

export function polygonCentroid(points) {
  const ring = cleanRing(points);
  let area = 0, x = 0, y = 0;
  for (let index = 0, previous = ring.length - 1; index < ring.length; previous = index++) {
    const cross = ring[previous].x * ring[index].y - ring[index].x * ring[previous].y;
    area += cross;
    x += (ring[previous].x + ring[index].x) * cross;
    y += (ring[previous].y + ring[index].y) * cross;
  }
  if (Math.abs(area) < EPS) {
    const sum = ring.reduce((acc, point) => ({ x: acc.x + point.x, y: acc.y + point.y }), { x: 0, y: 0 });
    return { x: sum.x / Math.max(1, ring.length), y: sum.y / Math.max(1, ring.length) };
  }
  return { x: x / (3 * area), y: y / (3 * area) };
}

/** Ear clipping for a simple counter-clockwise ring; returns triangles as 3-point rings. */
export function earClip(points) {
  const ring = toCounterClockwise(points);
  if (ring.length < 3) return [];
  if (ring.length === 3) return [ring];
  const remaining = ring.map((point, index) => index);
  const triangles = [];
  let guard = 0;
  while (remaining.length > 3 && guard++ < remaining.length * remaining.length + 16) {
    let clipped = false;
    for (let cursor = 0; cursor < remaining.length; cursor++) {
      const previous = remaining[(cursor + remaining.length - 1) % remaining.length];
      const current = remaining[cursor];
      const next = remaining[(cursor + 1) % remaining.length];
      const a = ring[previous], b = ring[current], c = ring[next];
      const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
      if (cross <= EPS) continue;
      let blocked = false;
      for (const index of remaining) {
        if (index === previous || index === current || index === next) continue;
        if (pointInTriangle(ring[index], a, b, c)) { blocked = true; break; }
      }
      if (blocked) continue;
      triangles.push([a, b, c]);
      remaining.splice(cursor, 1);
      clipped = true;
      break;
    }
    if (!clipped) break;
  }
  if (remaining.length === 3) triangles.push([ring[remaining[0]], ring[remaining[1]], ring[remaining[2]]]);
  return triangles;
}

function pointInTriangle(point, a, b, c) {
  const d1 = (point.x - b.x) * (a.y - b.y) - (a.x - b.x) * (point.y - b.y);
  const d2 = (point.x - c.x) * (b.y - c.y) - (b.x - c.x) * (point.y - c.y);
  const d3 = (point.x - a.x) * (c.y - a.y) - (c.x - a.x) * (point.y - a.y);
  const negative = d1 < -1e-12 || d2 < -1e-12 || d3 < -1e-12;
  const positive = d1 > 1e-12 || d2 > 1e-12 || d3 > 1e-12;
  return !(negative && positive);
}

function sideOfLine(a, b, point) {
  return (b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x);
}

/** Clip a convex ring by the left half-plane of a→b (`keepInside`) or its complement. */
function clipHalfPlane(convex, a, b, keepInside) {
  const output = [];
  for (let index = 0; index < convex.length; index++) {
    const current = convex[index], next = convex[(index + 1) % convex.length];
    const currentSide = sideOfLine(a, b, current), nextSide = sideOfLine(a, b, next);
    const currentIn = keepInside ? currentSide >= -EPS : currentSide <= EPS;
    const nextIn = keepInside ? nextSide >= -EPS : nextSide <= EPS;
    if (currentIn) output.push(current);
    if (currentIn !== nextIn) {
      const delta = currentSide - nextSide;
      if (Math.abs(delta) > EPS) {
        const t = currentSide / delta;
        output.push({ x: current.x + (next.x - current.x) * t, y: current.y + (next.y - current.y) * t });
      }
    }
  }
  return cleanRing(output);
}

/** `subject \ clip` for two convex rings; returns 0..n disjoint convex rings. */
export function subtractConvex(subject, clip) {
  const base = toCounterClockwise(subject);
  const cutter = toCounterClockwise(clip);
  if (base.length < 3 || cutter.length < 3) return base.length >= 3 ? [base] : [];
  const outside = [];
  let remaining = [base];
  for (let index = 0; index < cutter.length && remaining.length; index++) {
    const a = cutter[index], b = cutter[(index + 1) % cutter.length];
    const next = [];
    for (const piece of remaining) {
      const kept = clipHalfPlane(piece, a, b, true);
      const removed = clipHalfPlane(piece, a, b, false);
      if (kept.length >= 3) next.push(kept);
      if (removed.length >= 3) outside.push(removed);
    }
    remaining = next;
  }
  return outside;
}

function bboxOf(points) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const point of points) {
    if (point.x < minX) minX = point.x;
    if (point.x > maxX) maxX = point.x;
    if (point.y < minY) minY = point.y;
    if (point.y > maxY) maxY = point.y;
  }
  return { minX, minY, maxX, maxY };
}

function boxesOverlap(a, b) {
  return a.minX <= b.maxX && b.minX <= a.maxX && a.minY <= b.maxY && b.minY <= a.maxY;
}

/**
 * Convex pieces of a ring: the ring itself when convex, otherwise its ear-clipped triangles.
 * A junction fan is star-shaped, not convex; subtracting it as one ring would only subtract
 * the intersection of its edge half-planes (the kernel), leaving the fan's wedges behind.
 */
export function convexParts(points) {
  const ring = toCounterClockwise(points);
  if (ring.length < 3) return [];
  return isConvex(ring) ? [ring] : earClip(ring);
}

/**
 * Subtract every overlapping clip ring from a subject ring (convex or concave).
 * `minAreaM2` drops numerically degenerate slivers; a dropped sliver is at most a
 * fraction of a square millimetre, far below the audit's 0.25 m² pair floor.
 */
export function subtractPolygons(subject, clips, { minAreaM2 = 0.01 } = {}) {
  const ring = toCounterClockwise(subject);
  if (ring.length < 3) return [];
  const subjectBox = bboxOf(ring);
  const relevant = [];
  for (const clip of clips) {
    const cutter = toCounterClockwise(clip);
    if (cutter.length < 3) continue;
    if (!boxesOverlap(subjectBox, bboxOf(cutter))) continue;
    for (const piece of convexParts(cutter)) relevant.push(piece);
  }
  if (!relevant.length) return [ring];
  const pieces = isConvex(ring) ? [ring] : earClip(ring);
  const result = [];
  for (const piece of pieces) {
    let current = [piece];
    for (const cutter of relevant) {
      const next = [];
      for (const candidate of current) {
        if (!boxesOverlap(bboxOf(candidate), bboxOf(cutter))) { next.push(candidate); continue; }
        next.push(...subtractConvex(candidate, cutter));
      }
      current = next;
      if (!current.length) break;
    }
    for (const candidate of current) {
      if (candidate.length >= 3 && polygonArea(candidate) >= minAreaM2) result.push(candidate);
    }
  }
  return result;
}

export function pointInPolygon(points, x, y) {
  let hit = false;
  for (let index = 0, previous = points.length - 1; index < points.length; previous = index++) {
    const a = points[index], b = points[previous];
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}
