/**
 * Road surface planning — the single source of truth for what asphalt the scene draws.
 *
 * `src/road-details.ts` emits meshes from these ops, and the offline data pipeline
 * (`build-packs.mjs`) uses the same ops to carve building footprints away from the
 * carriageway, so "the road is drawn here" and "no building stands here" cannot drift.
 * Plain JavaScript on purpose: the build scripts run it directly under Node, the
 * renderer imports it through Vite, and the audit measures the same geometry.
 *
 * Coordinates are local ENU metres, exactly as stored in the packs. Heights mirror
 * `src/surfaces.ts` (`ROAD_BASE_Y` + rank step) and are cross-checked by
 * `tests/road-surface.test.ts`.
 */
export const ROAD_BASE_Y = 0.004;
export const ROAD_RANK_STEP = 0.0015;
export const ROAD_MAX_RANK = 5;
export const ROAD_Y = ROAD_BASE_Y;

const HIGHWAY_RANK = {
  motorway: 5, motorway_link: 5, trunk: 4, trunk_link: 4,
  primary: 3, primary_link: 3, secondary: 3, secondary_link: 3,
  tertiary: 2, tertiary_link: 2, residential: 1, living_street: 1, unclassified: 1, service: 0,
};

export function roadRank(highway) {
  return HIGHWAY_RANK[highway] ?? 1;
}

/** Height of a carriageway surface for its highway class. */
export function roadSurfaceY(highway) {
  const rank = Math.max(0, Math.min(ROAD_MAX_RANK, roadRank(highway)));
  return ROAD_BASE_Y + rank * ROAD_RANK_STEP;
}

function hashString(value) {
  let hash = 0;
  for (const character of value) hash = (hash * 31 + character.charCodeAt(0)) | 0;
  return Math.abs(hash);
}

function nodeKey(point) {
  return `${Math.round(point.x * 100)}:${Math.round(point.y * 100)}`;
}

function addScaled(point, direction, scale) {
  return { x: point.x + direction.x * scale, y: point.y + direction.y * scale };
}

function distance(a, b) {
  return Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y));
}

function dot(a, b) {
  return a.x * b.x + a.y * b.y;
}

/** Andrew's monotone chain hull in 2D. Used to fill a junction without leaving wedges. */
export function convexHull2D(points) {
  const unique = points.filter((point, index) => points.findIndex(other => Math.abs(other.x - point.x) < 1e-6 && Math.abs(other.y - point.y) < 1e-6) === index);
  if (unique.length <= 2) return unique;
  const sorted = unique.slice().sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (origin, a, b) => (a.x - origin.x) * (b.y - origin.y) - (a.y - origin.y) * (b.x - origin.x);
  const lower = [];
  for (const point of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], point) <= 1e-9) lower.pop();
    lower.push(point);
  }
  const upper = [];
  for (let index = sorted.length - 1; index >= 0; index--) {
    const point = sorted[index];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], point) <= 1e-9) upper.pop();
    upper.push(point);
  }
  lower.pop(); upper.pop();
  return lower.concat(upper);
}

/**
 * Segment node model: which road ends meet where, how far each carriageway has to be
 * trimmed back so the junction fill can take over, and the convex hull that keeps a
 * shallow approach from leaving a grass wedge.
 */
export function planNetwork(roads) {
  const metas = roads.map((road, index) => {
    const a = { x: road.a.x, y: road.a.y }, b = { x: road.b.x, y: road.b.y };
    const length = Math.max(0.01, Math.hypot(b.x - a.x, b.y - a.y));
    return {
      index, a, b, length, dir: { x: (b.x - a.x) / length, y: (b.y - a.y) / length },
      width: Math.max(3, road.width), highway: road.highway,
      oneway: road.oneway ?? false, lanes: Math.max(1, road.lanes ?? 2), laneWidth: road.laneWidth ?? 3.5,
      wayId: road.wayId,
    };
  });
  const ends = new Map();
  const endA = [], endB = [];
  for (const meta of metas) {
    const a = { road: meta, atStart: true, node: meta.a, dir: { x: meta.dir.x, y: meta.dir.y }, halfWidth: meta.width / 2, trim: 0 };
    const b = { road: meta, atStart: false, node: meta.b, dir: { x: -meta.dir.x, y: -meta.dir.y }, halfWidth: meta.width / 2, trim: 0 };
    endA[meta.index] = a; endB[meta.index] = b;
    for (const end of [a, b]) {
      const key = nodeKey(end.node);
      const list = ends.get(key);
      if (list) list.push(end); else ends.set(key, [end]);
    }
  }
  const junctions = new Map();
  for (const [key, list] of ends) {
    if (list.length < 2) continue;
    const straight = list.length === 2 && dot(list[0].dir, list[1].dir) < -0.995 && Math.abs(list[0].halfWidth - list[1].halfWidth) < 0.4;
    if (straight) continue;
    for (const end of list) {
      let trim = 1;
      for (const other of list) {
        if (other === end) continue;
        const sine = Math.abs(end.dir.x * other.dir.y - end.dir.y * other.dir.x);
        trim = Math.max(trim, other.halfWidth / Math.max(0.35, sine));
      }
      end.trim = Math.min(trim + 0.3, end.road.length * 0.45);
    }
    const corners = [];
    for (const end of list) {
      const normal = { x: -end.dir.y, y: end.dir.x };
      const base = addScaled(end.node, end.dir, end.trim);
      corners.push(addScaled(base, normal, end.halfWidth), addScaled(base, normal, -end.halfWidth));
    }
    corners.sort((a, b) => Math.atan2(a.y - list[0].node.y, a.x - list[0].node.x) - Math.atan2(b.y - list[0].node.y, b.x - list[0].node.x));
    const hull = convexHull2D(corners);
    const center = hull.length >= 3
      ? { x: hull.reduce((sum, point) => sum + point.x, 0) / hull.length, y: hull.reduce((sum, point) => sum + point.y, 0) / hull.length }
      : { x: list[0].node.x, y: list[0].node.y };
    if (corners.length >= 3) junctions.set(key, { key, node: list[0].node, boundary: corners, hull, center });
  }
  return { metas, ends, endA, endB, junctions };
}

function ring(center, radius, count) {
  const points = [];
  for (let index = 0; index < count; index++) {
    const angle = index / count * Math.PI * 2;
    points.push({ x: center.x + Math.cos(angle) * radius, y: center.y + Math.sin(angle) * radius });
  }
  return points;
}

/**
 * Ordered draw plan for one chunk's roads. Every op is one flat piece:
 *   { kind: 'asphalt' | 'base', shape: 'poly', points } or { shape: 'fan', center, boundary }.
 * 'asphalt' is the visible carriageway (what the map audit calls road surface);
 * 'base' is the asphalt-coloured fill just underneath (junction stubs, safety disks, hull).
 */
export function planSurface(network) {
  const ops = [];
  for (const meta of network.metas) {
    const start = network.endA[meta.index], end = network.endB[meta.index];
    const from = addScaled(meta.a, meta.dir, start.trim);
    const to = addScaled(meta.b, meta.dir, -end.trim);
    if (distance(from, to) < 0.05) continue;
    const half = meta.width / 2;
    const normal = { x: -meta.dir.y * half, y: meta.dir.x * half };
    ops.push({
      kind: 'asphalt', shape: 'poly', wayId: meta.wayId, y: roadSurfaceY(meta.highway),
      points: [
        { x: from.x + normal.x, y: from.y + normal.y },
        { x: to.x + normal.x, y: to.y + normal.y },
        { x: to.x - normal.x, y: to.y - normal.y },
        { x: from.x - normal.x, y: from.y - normal.y },
      ],
    });
  }
  // A gentle bend inside one way is not classified as a junction (both dirs are nearly
  // opposite), so its two quads meet with a small grass wedge on the outer side. Cap every
  // genuine bend node with a small asphalt disk just below the road rank.
  for (const [key, list] of network.ends) {
    if (list.length !== 2 || network.junctions.has(key)) continue;
    if (dot(list[0].dir, list[1].dir) < -0.9995) continue;
    const radius = Math.max(list[0].halfWidth, list[1].halfWidth) + 0.6;
    const node = list[0].node;
    ops.push({ kind: 'base', shape: 'fan', center: node, boundary: ring(node, radius, 12), y: ROAD_Y - 0.0007 });
  }
  for (const junction of network.junctions.values()) {
    // The trimmed stub-to-node strip is part of the junction surface but is not covered by
    // the carriageway quads (they end at the trim). Fill each approach's strip with asphalt
    // just under the road rank.
    for (const end of network.ends.get(junction.key) ?? []) {
      const normal = { x: -end.dir.y, y: end.dir.x };
      const stub = addScaled(end.node, end.dir, end.trim);
      ops.push({
        kind: 'base', shape: 'poly', wayId: end.road.wayId, y: ROAD_Y - 0.0009,
        points: [
          addScaled(stub, normal, end.halfWidth),
          addScaled(end.node, normal, end.halfWidth),
          addScaled(end.node, normal, -end.halfWidth),
          addScaled(stub, normal, -end.halfWidth),
        ],
      });
    }
    // Exact fan over the trimmed stub corners: this is the visible junction surface.
    const y = ROAD_Y + 0.0002 + (hashString(junction.key) % 5) * 0.0004;
    ops.push({ kind: 'asphalt', shape: 'fan', center: junction.node, boundary: junction.boundary, y });
    // Safety disk just under every rank: the fan is a chord polygon and the trimmed stubs can
    // leave a grass hole between the chords and the real carriageway edge.
    const ends = network.ends.get(junction.key) ?? [];
    const diskRadius = Math.max(...ends.map(end => end.halfWidth), 3) + 0.6;
    ops.push({ kind: 'base', shape: 'fan', center: junction.node, boundary: ring(junction.node, diskRadius, 16), y: ROAD_Y - 0.0008 });
    // Convex-hull underlay, below every carriageway rank: where the exact fan leaves a wedge,
    // this asphalt base fills it instead of grass.
    if (junction.hull.length >= 3) ops.push({ kind: 'base', shape: 'fan', center: junction.center, boundary: junction.hull, y: ROAD_Y - 0.0006 });
  }
  return ops;
}

/**
 * Polygons of the visible carriageway for one chunk's roads, in local ENU metres.
 * A fan is returned as its star polygon (`[center, ...boundary]`), not as triangles:
 * the offline clip needs a region, and the audit's point-in-polygon agrees with it.
 */
export function asphaltPolygons(roads) {
  const ops = planSurface(planNetwork(roads));
  const polygons = [];
  for (const op of ops) {
    if (op.kind !== 'asphalt') continue;
    if (op.shape === 'poly') polygons.push({ wayId: op.wayId, y: op.y, points: op.points });
    else polygons.push({ wayId: undefined, y: op.y, points: [op.center, ...op.boundary] });
  }
  return polygons;
}

/** Bounding box of a polygon list, shared by the offline index and the clip. */
export function polygonBox(points) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const point of points) {
    if (point.x < minX) minX = point.x;
    if (point.x > maxX) maxX = point.x;
    if (point.y < minY) minY = point.y;
    if (point.y > maxY) maxY = point.y;
  }
  return { minX, minY, maxX, maxY };
}

export function pointInPolygon(points, x, y) {
  let hit = false;
  for (let index = 0, previous = points.length - 1; index < points.length; previous = index++) {
    const a = points[index], b = points[previous];
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

export function polygonArea(points) {
  let area = 0;
  for (let index = 0, previous = points.length - 1; index < points.length; previous = index++) {
    area += (points[previous].x + points[index].x) * (points[previous].y - points[index].y);
  }
  return Math.abs(area) / 2;
}
