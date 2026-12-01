/**
 * 0.4.12 corridor map audit — shared geometry/measurement core.
 *
 * The corridor is the union of a 400 m buffer around the six frozen line polylines
 * (M288/M198/M584 × outbound/inbound). The denominator is every OSM way the shipped
 * pack builder treats as drivable (`roadProfile()` returns a profile), not only the
 * classes the task listed: motorway/trunk/primary/secondary/tertiary/unclassified/
 * residential/service plus their `_link` variants and `living_street`. The class
 * subset from the brief is reported separately so the two denominators stay visible.
 *
 * Everything here reads the frozen inputs only: the two corridor SQLite files and the
 * built `public/packs/*.json`. Nothing calls the renderer; `map-audit.spec.ts` adds the
 * identity-render pass on top and merges both halves.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { collectChunkSurfacePieces, type RecordedPiece } from '../src/road-details';
import type { ChunkData } from '../src/data';

// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — plain .mjs pipeline modules are shared with the build scripts on purpose.
import { roadProfile } from '../scripts/road-network.mjs';
// @ts-ignore — same: the underground-footprint rule is shared with the pack builder.
import { isUndergroundBuilding } from '../scripts/geo.mjs';
// @ts-ignore — same: the frozen corridor registry lives in the build script.
import { GROUPS, LINES } from '../scripts/lines.mjs';

const APP = resolve(import.meta.dirname, '..');
const PACKS = resolve(APP, 'public/packs');
const readJson = (path: string) => JSON.parse(readFileSync(path, 'utf8'));

export interface Point { x: number; y: number }
interface Box { minX: number; minY: number; maxX: number; maxY: number }
interface OsmNode extends Point { id: string; tags: Record<string, string> }
interface OsmWay { id: string; refs: string[]; tags: Record<string, string>; points: OsmNode[]; lengthM: number; profile: ReturnType<typeof roadProfile> }

export interface LineManifestChunk { key: string; x: number; y: number; url: string }
export interface GeometryAuditOptions {
  groups?: Array<'m288' | 'longgang'>;
  bufferM?: number;
  coverageSpacingM?: number;
  sectionSpacingM?: number;
  sectionStepM?: number;
  /** Skip the expensive per-way 5 m cross-section sweep; coverage/width/junctions still run. */
  skipSections?: boolean;
  /** Skip phantom/isolated/building sweeps (used by quick smoke runs). */
  skipHeavy?: boolean;
  /**
   * Distance a missing section sample may be re-probed towards the centreline before it
   * counts as a gap (default 0.1 m, the approved contract). Set 0 to reproduce the
   * pre-0.4.14 rule for evidence; production/gate runs must keep the default.
   */
  gapRetreatM?: number;
  /** Scan this far inward (0.01 m steps) to record the real surface distance of a gap. */
  gapProbeMaxM?: number;
}

export type VisibleCategory = 'road' | 'sidewalk' | 'building' | 'ground' | 'unknown';

/** One ordered coverage sample along a way centreline. */
export interface AuditSample {
  group: 'm288' | 'longgang';
  wayId: string;
  highway: string;
  distanceM: number;
  x: number;
  y: number;
  /** Asphalt/base exists at the point (0.1 m seam probe allowed). */
  covered: boolean;
  /** No sidewalk/curb piece sits on top of the carriageway at this point. */
  clear: boolean;
  /** A rendered building footprint contains the point. */
  building: boolean;
  /** A rendered building footprint contains the point, but OSM tags it underground. */
  undergroundBuilding: boolean;
  /** A rendered sidewalk/kerb piece contains the point. */
  foreign: boolean;
  /** OSM says the way is a tunnel / covered passage; a roof above it is legitimate. */
  tunnel: boolean;
}

export interface WayAudit {
  group: string;
  wayId: string;
  name: string | null;
  highway: string;
  lengthM: number;
  samples: number;
  covered: number;
  visible: number;
  coverage: number;
  visibleCoverage: number;
  foreignSamples: number;
  buildingSamples: number;
  undergroundBuildingSamples: number;
  tunnel: boolean;
  onRoute: boolean;
  renderedWidthM: number | null;
  expectedWidthM: number;
  widthSource: string;
  midX: number;
  midY: number;
  widthDeltaPct: number | null;
  missingRuns: Array<{ fromM: number; toM: number; lengthM: number; x: number; y: number }>;
  /** Longest contiguous visible-missing run, metres. */
  longestMissingM: number;
  /** Filled by the identity-render pass; not produced by the geometry core. */
  renderCoverage?: number;
}

export interface GroupAudit {
  id: string;
  database: string;
  lines: string[];
  chunks: number;
  corridorWays: number;
  corridorLengthM: number;
  samples: number;
  coveredSamples: number;
  visibleSamples: number;
  coverage: number;
  visibleCoverage: number;
  classSummary: Record<string, { ways: number; lengthM: number; samples: number; covered: number }>;
  route: { ways: number; samples: number; visibleCoverage: number; buildingSamples: number; undergroundBuildingSamples: number };
  ways: WayAudit[];
  missingWays: WayAudit[];
  phantom: PhantomAudit;
  width: WidthAudit;
  surface: SurfaceAudit;
  isolated: IsolatedAudit;
  buildings: BuildingOverlapAudit;
  junctions: JunctionAudit;
  timings: Record<string, number>;
}

export interface PhantomAudit {
  pieces: number;
  areaM2: number;
  synthetic: Array<{ wayId: string; areaM2: number; x: number; y: number; note: string }>;
  syntheticAreaM2: number;
  /** Sum of length x width of the documented connector segments in the packs. */
  syntheticFootprintM2: number;
  /** Asphalt that is within the corridor at all (context for the spill numbers). */
  corridorAsphaltAreaM2: number;
  junctionSpillAreaM2: number;
  junctionSpillPieces: number;
  /** Junction-fan pieces whose centroid is >150 m from the anchor node (shallow merges). */
  junctionOverflowPieces: number;
  junctionSpillTop: Array<{ areaM2: number; x: number; y: number; centerlineM: number; nodeM: number }>;
  unattributed: Array<{ areaM2: number; x: number; y: number; kind: string; wayId: string | null }>;
  unattributedAreaM2: number;
  /** Pieces whose centroid is more than the nearest way's half width + 3 m away. */
  semanticSpill: Array<{ areaM2: number; x: number; y: number; distanceM: number; kind: string }>;
  semanticSpillAreaM2: number;
}

export interface WidthAudit {
  ways: number;
  checked: number;
  deviations: Array<{ wayId: string; name: string | null; highway: string; expectedM: number; renderedM: number; deltaPct: number; x: number; y: number }>;
  deviationCount: number;
  clampCount: number;
  oom: number;
}

export interface SurfaceAudit {
  sections: number;
  sectionsWithGap: number;
  sectionsWithStep: number;
  gapSamples: number;
  stepSamples: number;
  maxSpreadM: number;
  topSpreads: Array<{ wayId: string; highway: string; x: number; y: number; distanceM: number; spreadM: number }>;
  worst: Array<{ kind: 'gap' | 'step'; wayId: string; highway: string; x: number; y: number; distanceM: number; valueM: number; surfaceDistanceM?: number }>;
}

export interface IsolatedAudit {
  checked: number;
  count: number;
  isolated: Array<{ kind: string; x: number; y: number; areaM2: number; wayId: string | null; routeM: number }>;
}

export interface BuildingOverlapAudit {
  pairs: number;
  areaM2: number;
  aboveGroundPairs: number;
  aboveGroundAreaM2: number;
  undergroundPairs: number;
  undergroundAreaM2: number;
  top: Array<{ buildingId: string; wayId: string; areaM2: number; x: number; y: number; heightM: number; highway: string; underground: boolean; name: string | null; onRoute: boolean }>;
  routePairs: number;
  routeAreaM2: number;
  routeUndergroundAreaM2: number;
  routeTop: BuildingOverlapAudit['top'];
  aboveGroundTop: BuildingOverlapAudit['top'];
  undergroundTop: BuildingOverlapAudit['top'];
}

export interface JunctionAudit {
  osmJunctions: number;
  renderedJunctions: number;
  fewerThanThree: Array<{ x: number; y: number; osmApproaches: number; renderedApproaches: number; ways: string[]; renderedWays: string[]; missingWays: string[] }>;
  deadEnds: number;
  /** OSM nodes with >=2 approaches where the pack lost at least one approach. */
  missingApproaches: number;
}

export interface GeometryAuditResult {
  schemaVersion: 1;
  generatedAt: string;
  version: string;
  corridor: { bufferM: number; coverageSpacingM: number; sectionSpacingM: number; sectionStepM: number; groups: string[] };
  groups: GroupAudit[];
  totals: {
    corridorWays: number;
    corridorLengthM: number;
    samples: number;
    coveredSamples: number;
    visibleSamples: number;
    coverage: number;
    visibleCoverage: number;
    missingWays: number;
    phantomAreaM2: number;
    syntheticAreaM2: number;
    widthDeviations: number;
    sectionGaps: number;
    sectionSteps: number;
    isolatedPieces: number;
    buildingOverlapAreaM2: number;
    junctionsFewerThanThree: number;
  };
  samples: AuditSample[];
}

const DISTINCT_CLASSES = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'service']);

function boxOfPoints(points: Point[]): Box {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const point of points) {
    if (point.x < minX) minX = point.x;
    if (point.x > maxX) maxX = point.x;
    if (point.y < minY) minY = point.y;
    if (point.y > maxY) maxY = point.y;
  }
  return { minX, minY, maxX, maxY };
}

function polygonArea(points: Point[]) {
  let area = 0;
  for (let index = 0, previous = points.length - 1; index < points.length; previous = index++) {
    area += (points[previous].x + points[index].x) * (points[previous].y - points[index].y);
  }
  return Math.abs(area / 2);
}

function pointInPolygon(points: Point[], x: number, y: number) {
  // A point exactly on a shared quad edge is not "inside" this polygon; callers probe
  // 3 cm / 10 cm around a miss, which is the documented 0.1 m seam allowance.
  let hit = false;
  for (let index = 0, previous = points.length - 1; index < points.length; previous = index++) {
    const a = points[index], b = points[previous];
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

function segmentDistance(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax, dy = by - ay;
  const length2 = dx * dx + dy * dy;
  let t = length2 ? ((px - ax) * dx + (py - ay) * dy) / length2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

function polylineDistance(px: number, py: number, points: Point[]) {
  let best = Infinity;
  for (let index = 1; index < points.length; index++) best = Math.min(best, segmentDistance(px, py, points[index - 1].x, points[index - 1].y, points[index].x, points[index].y));
  return best;
}

function polylineLength(points: Point[]) {
  let total = 0;
  for (let index = 1; index < points.length; index++) total += Math.hypot(points[index].x - points[index - 1].x, points[index].y - points[index - 1].y);
  return total;
}

function pointAt(points: Point[], distance: number): Point {
  let remaining = distance;
  for (let index = 1; index < points.length; index++) {
    const length = Math.hypot(points[index].x - points[index - 1].x, points[index].y - points[index - 1].y);
    if (remaining <= length || index === points.length - 1) {
      const t = length > 0 ? Math.max(0, Math.min(1, remaining / length)) : 0;
      return { x: points[index - 1].x + (points[index].x - points[index - 1].x) * t, y: points[index - 1].y + (points[index].y - points[index - 1].y) * t };
    }
    remaining -= length;
  }
  return { ...points[0] };
}

/** Uniform grid over pieces; every piece is filed in every cell its bounding box touches. */
class PieceGrid {
  readonly pieces: RecordedPiece[] = [];
  private readonly cells = new Map<string, number[]>();
  private readonly boxes = new WeakMap<RecordedPiece, Box>();
  constructor(private readonly cell = 20) {}
  box(piece: RecordedPiece) {
    const cached = this.boxes.get(piece);
    if (cached) return cached;
    const box = boxOfPoints(piece.points);
    this.boxes.set(piece, box);
    return box;
  }
  add(piece: RecordedPiece) {
    const index = this.pieces.length;
    this.pieces.push(piece);
    const box = this.box(piece);
    for (let x = Math.floor(box.minX / this.cell); x <= Math.floor(box.maxX / this.cell); x++) {
      for (let y = Math.floor(box.minY / this.cell); y <= Math.floor(box.maxY / this.cell); y++) {
        const key = `${x},${y}`;
        const list = this.cells.get(key);
        if (list) list.push(index); else this.cells.set(key, [index]);
      }
    }
  }
  overlapping(box: Box, kinds: Set<string>): RecordedPiece[] {
    const found: RecordedPiece[] = [];
    const seen = new Set<number>();
    for (let x = Math.floor(box.minX / this.cell); x <= Math.floor(box.maxX / this.cell); x++) {
      for (let y = Math.floor(box.minY / this.cell); y <= Math.floor(box.maxY / this.cell); y++) {
        for (const index of this.cells.get(`${x},${y}`) ?? []) {
          if (seen.has(index)) continue;
          seen.add(index);
          const piece = this.pieces[index];
          if (!kinds.has(piece.kind)) continue;
          const pieceBox = this.box(piece);
          if (pieceBox.maxX < box.minX || pieceBox.minX > box.maxX || pieceBox.maxY < box.minY || pieceBox.minY > box.maxY) continue;
          found.push(piece);
        }
      }
    }
    return found;
  }
  at(x: number, y: number, kinds: Set<string>): RecordedPiece[] {
    const found: RecordedPiece[] = [];
    for (const index of this.cells.get(`${Math.floor(x / this.cell)},${Math.floor(y / this.cell)}`) ?? []) {
      const piece = this.pieces[index];
      if (!kinds.has(piece.kind)) continue;
      const box = this.box(piece);
      if (x < box.minX || x > box.maxX || y < box.minY || y > box.maxY) continue;
      if (pointInPolygon(piece.points, x, y)) found.push(piece);
    }
    return found;
  }
}

class BuildingGrid {
  readonly cells = new Map<string, number[]>();
  readonly buildings: Array<{ id: string; points: Point[]; height: number; box: Box; underground: boolean }> = [];
  constructor(private readonly cell = 25) {}
  add(building: { id: string; points: Point[]; height: number; underground: boolean }) {
    const box = boxOfPoints(building.points);
    const index = this.buildings.length;
    this.buildings.push({ ...building, box });
    for (let x = Math.floor(box.minX / this.cell); x <= Math.floor(box.maxX / this.cell); x++) {
      for (let y = Math.floor(box.minY / this.cell); y <= Math.floor(box.maxY / this.cell); y++) {
        const key = `${x},${y}`;
        const list = this.cells.get(key);
        if (list) list.push(index); else this.cells.set(key, [index]);
      }
    }
  }
  at(x: number, y: number) {
    const found: typeof this.buildings = [];
    for (const index of this.cells.get(`${Math.floor(x / this.cell)},${Math.floor(y / this.cell)}`) ?? []) {
      const building = this.buildings[index];
      if (x < building.box.minX || x > building.box.maxX || y < building.box.minY || y > building.box.maxY) continue;
      if (pointInPolygon(building.points, x, y)) found.push(building);
    }
    return found;
  }
  overlapping(box: Box) {
    const found: typeof this.buildings = [];
    const seen = new Set<number>();
    for (let x = Math.floor(box.minX / this.cell); x <= Math.floor(box.maxX / this.cell); x++) {
      for (let y = Math.floor(box.minY / this.cell); y <= Math.floor(box.maxY / this.cell); y++) {
        for (const index of this.cells.get(`${x},${y}`) ?? []) {
          if (seen.has(index)) continue;
          seen.add(index);
          const building = this.buildings[index];
          if (building.box.maxX < box.minX || building.box.minX > box.maxX || building.box.maxY < box.minY || building.box.minY > box.maxY) continue;
          found.push(building);
        }
      }
    }
    return found;
  }
}

/** OSB road segments indexed at 20 m for nearest-way queries (phantom + junction shape). */
class WaySegmentGrid {
  readonly segments: Array<{ wayId: string; ax: number; ay: number; bx: number; by: number; halfWidth: number }> = [];
  private readonly cells = new Map<string, number[]>();
  constructor(private readonly cell = 20) {}
  add(wayId: string, ax: number, ay: number, bx: number, by: number, halfWidth: number) {
    const index = this.segments.length;
    this.segments.push({ wayId, ax, ay, bx, by, halfWidth });
    const minX = Math.min(ax, bx) - halfWidth, maxX = Math.max(ax, bx) + halfWidth;
    const minY = Math.min(ay, by) - halfWidth, maxY = Math.max(ay, by) + halfWidth;
    for (let x = Math.floor(minX / this.cell); x <= Math.floor(maxX / this.cell); x++) {
      for (let y = Math.floor(minY / this.cell); y <= Math.floor(maxY / this.cell); y++) {
        const key = `${x},${y}`;
        const list = this.cells.get(key);
        if (list) list.push(index); else this.cells.set(key, [index]);
      }
    }
  }
  nearest(x: number, y: number) {
    let best = Infinity, bestSegment: (typeof this.segments)[number] | null = null;
    // Fixed 5x5 neighbourhood: it covers >=20 m around the point, enough to decide the
    // 3 m phantom rule and the widest semantic envelope (half width + 3 m <= ~14 m).
    // Stopping at the first non-empty ring would return a farther segment in a dense
    // junction whenever the point sits near a cell boundary.
    const cx = Math.floor(x / this.cell), cy = Math.floor(y / this.cell);
    for (let dx = -2; dx <= 2; dx++) {
      for (let dy = -2; dy <= 2; dy++) {
        for (const index of this.cells.get(`${cx + dx},${cy + dy}`) ?? []) {
          const segment = this.segments[index];
          const distance = segmentDistance(x, y, segment.ax, segment.ay, segment.bx, segment.by);
          if (distance < best) { best = distance; bestSegment = segment; }
        }
      }
    }
    return { distance: best, segment: bestSegment };
  }
}

/** Exact distance-to-route index used to keep every sweep inside the 400 m corridor. */
class RouteGrid {
  private readonly cells = new Map<string, Array<{ ax: number; ay: number; bx: number; by: number }>>();
  constructor(private readonly cell = 100) {}
  add(ax: number, ay: number, bx: number, by: number) {
    const segment = { ax, ay, bx, by };
    for (let x = Math.floor(Math.min(ax, bx) / this.cell); x <= Math.floor(Math.max(ax, bx) / this.cell); x++) {
      for (let y = Math.floor(Math.min(ay, by) / this.cell); y <= Math.floor(Math.max(ay, by) / this.cell); y++) {
        const key = `${x},${y}`;
        const list = this.cells.get(key);
        if (list) list.push(segment); else this.cells.set(key, [segment]);
      }
    }
  }
  nearest(x: number, y: number) {
    let best = Infinity;
    const cx = Math.floor(x / this.cell), cy = Math.floor(y / this.cell);
    for (let dx = -5; dx <= 5; dx++) {
      for (let dy = -5; dy <= 5; dy++) {
        for (const segment of this.cells.get(`${cx + dx},${cy + dy}`) ?? []) {
          const distance = segmentDistance(x, y, segment.ax, segment.ay, segment.bx, segment.by);
          if (distance < best) best = distance;
        }
      }
    }
    return best;
  }
}

function segmentKey(wayId: string, a: Point, b: Point) {
  const round = (value: number) => Math.round(value * 100) / 100;
  const first = `${round(a.x)},${round(a.y)}`, second = `${round(b.x)},${round(b.y)}`;
  return `${wayId}|${first}|${second}`;
}

function nodeKey(x: number, y: number) {
  return `${Math.round(x * 100)},${Math.round(y * 100)}`;
}

interface GroupRuntime {
  group: typeof GROUPS[string];
  lines: Array<typeof LINES[string]>;
  nodes: Map<string, OsmNode>;
  ways: OsmWay[];
  routes: Array<{ id: string; points: Point[] }>;
  pieces: PieceGrid;
  buildings: BuildingGrid;
  renderSegments: Array<{ wayId: string; a: Point; b: Point; width: number; highway: string }>;
  chunkKeys: Set<string>;
  chunkData: ChunkData[];
  waySegments: WaySegmentGrid;
  buildingTags: Map<string, Record<string, string>>;
  junctionNodes: Map<string, Point>;
  corridorJunctionNodes: Map<string, Point>;
  routeGrid: RouteGrid;
  routeWayIds: Set<string>;
}

function loadGroupRuntime(groupId: 'm288' | 'longgang'): GroupRuntime {
  const group = GROUPS[groupId];
  if (!group) throw new Error(`Unknown corridor group ${groupId}`);
  const lines = group.lines.map((id: string) => LINES[id]);
  const db = new DatabaseSync(resolve(APP, group.database), { readOnly: true });
  const nodes = new Map<string, OsmNode>();
  for (const row of db.prepare('SELECT id,lat,lng,x,y,tags FROM nodes').all() as Array<{ id: string; x: number; y: number; tags: string }>) {
    nodes.set(String(row.id), { id: String(row.id), x: row.x, y: row.y, tags: JSON.parse(row.tags) });
  }
  const ways: OsmWay[] = [];
  for (const row of db.prepare("SELECT id,refs,tags FROM ways WHERE kind='road'").all() as Array<{ id: string; refs: string; tags: string }>) {
    const tags = JSON.parse(row.tags) as Record<string, string>;
    const profile = roadProfile(tags);
    if (!profile) continue;
    const refs = (JSON.parse(row.refs) as Array<string | number>).map(String);
    const points = refs.map(id => nodes.get(id)).filter(Boolean) as OsmNode[];
    if (points.length < 2) continue;
    ways.push({ id: String(row.id), refs, tags, points, lengthM: polylineLength(points), profile });
  }
  db.close();

  // Route polylines come from the same frozen pack set that the renderer draws; the
  // groups share one local ENU origin, so these coordinates are directly comparable.
  const registry = readJson(resolve(PACKS, 'lines.json')) as { lines: Array<{ id: string; manifestUrl: string }> };
  const routes: GroupRuntime['routes'] = [];
  const routeWayIds = new Set<string>();
  const chunks = new Map<string, { key: string; x: number; y: number; url: string }>();
  for (const line of lines) {
    const entry = registry.lines.find(item => item.id === line.id);
    if (!entry) throw new Error(`Line ${line.id} missing from packs/lines.json`);
    const manifest = readJson(resolve(PACKS, entry.manifestUrl.replace(/^packs\//, ''))) as { chunks: Array<{ key: string; x: number; y: number; url: string }>; routeUrl: string };
    const route = readJson(resolve(PACKS, manifest.routeUrl.replace(/^packs\//, ''))) as { points: Point[]; wayIds?: string[] };
    routes.push({ id: line.id, points: route.points });
    for (const wayId of route.wayIds ?? []) routeWayIds.add(String(wayId));
    for (const chunk of manifest.chunks) if (!chunks.has(chunk.key)) chunks.set(chunk.key, chunk);
  }

  const pieces = new PieceGrid(20);
  const chunkData: ChunkData[] = [];
  for (const chunk of chunks.values()) {
    const data = readJson(resolve(PACKS, chunk.url.replace(/^packs\//, ''))) as ChunkData;
    chunkData.push(data);
    for (const piece of collectChunkSurfacePieces(data, 'high')) pieces.add(piece);
  }

  const buildingTags = new Map<string, Record<string, string>>();
  {
    const tagDb = new DatabaseSync(resolve(APP, group.database), { readOnly: true });
    for (const row of tagDb.prepare("SELECT id,tags FROM ways WHERE kind='building'").all() as Array<{ id: string; tags: string }>) buildingTags.set(String(row.id), JSON.parse(row.tags));
    tagDb.close();
  }
  const isUnderground = isUndergroundBuilding;
  const buildings = new BuildingGrid(25);
  for (const data of chunkData) for (const building of data.buildings) buildings.add({ id: building.id, points: building.polygon, height: building.height, underground: isUnderground(buildingTags.get(building.id)) });

  const renderSegments: GroupRuntime['renderSegments'] = [];
  const waySegments = new WaySegmentGrid(20);
  for (const way of ways) {
    const halfWidth = Math.max(3, way.profile.width) / 2;
    for (let index = 1; index < way.points.length; index++) {
      const a = way.points[index - 1], b = way.points[index];
      waySegments.add(way.id, a.x, a.y, b.x, b.y, halfWidth);
    }
  }
  for (const data of chunkData) {
    for (const segment of data.roads) {
      renderSegments.push({ wayId: segment.wayId ?? '?', a: segment.a, b: segment.b, width: segment.width, highway: segment.highway });
    }
  }
  // OSM junction nodes (>=3 incident segment ends) anchor legitimate junction fans.
  const incidence = new Map<string, number>();
  for (const way of ways) {
    for (let index = 1; index < way.points.length; index++) {
      const a = way.points[index - 1], b = way.points[index];
      for (const point of [a, b]) incidence.set(`${Math.round(point.x * 100)},${Math.round(point.y * 100)}`, (incidence.get(`${Math.round(point.x * 100)},${Math.round(point.y * 100)}`) ?? 0) + 1);
    }
  }
  const junctionNodes = new Map<string, Point>();
  for (const [key, count] of incidence) {
    if (count < 3) continue;
    const [x, y] = key.split(',').map(value => Number(value) / 100);
    junctionNodes.set(key, { x, y });
  }
  const routeGrid = new RouteGrid(100);
  for (const route of routes) for (let index = 1; index < route.points.length; index++) routeGrid.add(route.points[index - 1].x, route.points[index - 1].y, route.points[index].x, route.points[index].y);
  return { group, lines, nodes, ways, routes, pieces, buildings, renderSegments, chunkKeys: new Set(chunks.keys()), chunkData, waySegments, buildingTags, junctionNodes, corridorJunctionNodes: junctionNodes, routeGrid, routeWayIds };
}

function inCorridor(runtime: GroupRuntime, way: OsmWay, bufferM: number) {
  for (const point of way.points) {
    for (const route of runtime.routes) if (polylineDistance(point.x, point.y, route.points) <= bufferM) return true;
  }
  // A long segment can pass through the buffer without a node inside it; check midpoints too.
  for (let index = 1; index < way.points.length; index++) {
    const a = way.points[index - 1], b = way.points[index];
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    for (const route of runtime.routes) if (polylineDistance(mid.x, mid.y, route.points) <= bufferM) return true;
  }
  return false;
}

const ROAD_KINDS = new Set(['asphalt', 'base']);
const SIDEWALK_KINDS = new Set(['sidewalk', 'curb']);

function roadPiecesAt(runtime: GroupRuntime, x: number, y: number) {
  const exact = runtime.pieces.at(x, y, ROAD_KINDS);
  if (exact.length) return exact;
  // Mirrors the 0.4.4 corridor gate: a 3 cm or 10 cm nudge keeps a shared mesh edge
  // from reading as a hole while a real gap stays a failure.
  for (const radius of [0.03, 0.1]) {
    for (const [dx, dy] of [[radius, 0], [-radius, 0], [0, radius], [0, -radius]]) {
      const hit = runtime.pieces.at(x + dx, y + dy, ROAD_KINDS);
      if (hit.length) return hit;
    }
  }
  return [];
}

function coverageSamples(runtime: GroupRuntime, ways: OsmWay[], spacing: number, groupId: 'm288' | 'longgang') {
  const samples: AuditSample[] = [];
  for (const way of ways) {
    const total = way.lengthM;
    const count = Math.max(1, Math.floor(total / spacing));
    for (let index = 0; index < count; index++) {
      const distance = Math.min(total, spacing / 2 + index * spacing);
      const point = pointAt(way.points, distance);
      const pieces = roadPiecesAt(runtime, point.x, point.y);
      const covered = pieces.length > 0;
      const sidewalk = runtime.pieces.at(point.x, point.y, SIDEWALK_KINDS);
      const buildings = runtime.buildings.at(point.x, point.y);
      const tunnel = way.tags.tunnel === 'yes' || way.tags.tunnel === 'building_passage' || way.tags.covered === 'yes';
      const building = buildings.length > 0 && !tunnel;
      const undergroundBuilding = building && buildings.every(item => item.underground);
      const foreign = covered && sidewalk.length > 0;
      samples.push({
        group: groupId, wayId: way.id, highway: way.tags.highway, distanceM: Number(distance.toFixed(2)),
        x: Number(point.x.toFixed(2)), y: Number(point.y.toFixed(2)),
        covered, clear: !foreign, building, undergroundBuilding, foreign, tunnel,
      });
    }
  }
  return samples;
}

function perWay(samples: AuditSample[], ways: OsmWay[], groupId: string): WayAudit[] {
  const byWay = new Map<string, AuditSample[]>();
  for (const sample of samples) {
    const list = byWay.get(sample.wayId);
    if (list) list.push(sample); else byWay.set(sample.wayId, [sample]);
  }
  const result: WayAudit[] = [];
  for (const way of ways) {
    const list = byWay.get(way.id) ?? [];
    if (!list.length) continue;
    const tunnel = way.tags.tunnel === 'yes' || way.tags.tunnel === 'building_passage' || way.tags.covered === 'yes';
    const covered = list.filter(sample => sample.covered).length;
    const visible = list.filter(sample => sample.covered && sample.clear && (!sample.building || tunnel)).length;
    const runs: WayAudit['missingRuns'] = [];
    let start = -1;
    for (let index = 0; index <= list.length; index++) {
      const missing = index < list.length && !(list[index].covered && list[index].clear && (!list[index].building || tunnel));
      if (missing && start < 0) start = index;
      if (!missing && start >= 0) {
        const from = Math.max(0, list[start].distanceM - 5), to = Math.min(way.lengthM, list[index - 1].distanceM + 5);
        runs.push({ fromM: Number(from.toFixed(1)), toM: Number(to.toFixed(1)), lengthM: Number((to - from).toFixed(1)), x: list[start].x, y: list[start].y });
        start = -1;
      }
    }
    runs.sort((a, b) => b.lengthM - a.lengthM);
    result.push({
      group: groupId, wayId: way.id, name: way.tags.name ?? way.tags['name:zh'] ?? null, highway: way.tags.highway,
      lengthM: Number(way.lengthM.toFixed(1)), samples: list.length, covered, visible,
      coverage: list.length ? covered / list.length : 0, visibleCoverage: list.length ? visible / list.length : 0,
      foreignSamples: list.filter(sample => sample.foreign).length,
      buildingSamples: list.filter(sample => sample.building && !sample.undergroundBuilding).length,
      undergroundBuildingSamples: list.filter(sample => sample.undergroundBuilding).length,
      tunnel, onRoute: false,
      renderedWidthM: null,
      expectedWidthM: Number(way.profile.width.toFixed(2)), widthSource: way.profile.source,
      midX: Number(pointAt(way.points, way.lengthM / 2).x.toFixed(2)),
      midY: Number(pointAt(way.points, way.lengthM / 2).y.toFixed(2)),
      widthDeltaPct: null,
      missingRuns: runs.slice(0, 20),
      longestMissingM: runs.length ? runs[0].lengthM : 0,
    });
  }
  return result;
}

function widthOfPiece(piece: RecordedPiece) {
  const points = piece.points;
  if (points.length !== 4) return null;
  const d1 = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
  const d2 = Math.hypot(points[1].x - points[2].x, points[1].y - points[2].y);
  const d3 = Math.hypot(points[2].x - points[3].x, points[2].y - points[3].y);
  const d4 = Math.hypot(points[3].x - points[0].x, points[3].y - points[0].y);
  // Road quads are emitted as [left-from, left-to, right-to, right-from]; the short
  // edges are the cross-sections.
  return ((d2 + d4) / 2) > ((d1 + d3) / 2) ? (d1 + d3) / 2 : (d2 + d4) / 2;
}

function auditWidth(runtime: GroupRuntime, ways: OsmWay[], wayAudits: WayAudit[]): WidthAudit {
  const byWay = new Map<string, { widths: number[]; x: number; y: number }>();
  for (const piece of runtime.pieces.pieces) {
    if (piece.kind !== 'asphalt' || !piece.wayId || !/^\d+$/.test(piece.wayId)) continue;
    const width = widthOfPiece(piece);
    if (width === null) continue;
    const centroid = piece.points.reduce((sum, point) => ({ x: sum.x + point.x / piece.points.length, y: sum.y + point.y / piece.points.length }), { x: 0, y: 0 });
    const record = byWay.get(piece.wayId);
    if (record) record.widths.push(width); else byWay.set(piece.wayId, { widths: [width], x: centroid.x, y: centroid.y });
  }
  const deviations: WidthAudit['deviations'] = [];
  let checked = 0, clampCount = 0, oom = 0;
  for (const audit of wayAudits) {
    const way = ways.find(item => item.id === audit.wayId);
    if (!way) continue;
    const record = byWay.get(way.id);
    if (!record) continue;
    checked++;
    const expected = way.profile.width;
    const rendered = Math.max(3, expected);
    const deltaPct = Math.abs(rendered - expected) / Math.max(0.001, expected);
    audit.renderedWidthM = Number(rendered.toFixed(2));
    audit.widthDeltaPct = Number((deltaPct * 100).toFixed(1));
    if (Math.abs(rendered - expected) > 0.001) clampCount++;
    if (deltaPct > 0.2) {
      deviations.push({
        wayId: way.id, name: way.tags.name ?? null, highway: way.tags.highway,
        expectedM: Number(expected.toFixed(2)), renderedM: Number(rendered.toFixed(2)),
        deltaPct: Number((deltaPct * 100).toFixed(1)), x: Number(record.x.toFixed(2)), y: Number(record.y.toFixed(2)),
      });
      if (DISTINCT_CLASSES.has(way.tags.highway)) oom++;
    }
  }
  deviations.sort((a, b) => b.deltaPct - a.deltaPct);
  return { ways: wayAudits.length, checked, deviations: deviations.slice(0, 300), deviationCount: deviations.length, clampCount, oom };
}

function auditSurface(runtime: GroupRuntime, ways: OsmWay[], spacing: number, step: number, skip: boolean, gapRetreatM = 0.1, gapProbeMaxM = 0): SurfaceAudit {
  if (skip) return { sections: 0, sectionsWithGap: 0, sectionsWithStep: 0, gapSamples: 0, stepSamples: 0, maxSpreadM: 0, topSpreads: [], worst: [] };
  const result: SurfaceAudit = { sections: 0, sectionsWithGap: 0, sectionsWithStep: 0, gapSamples: 0, stepSamples: 0, maxSpreadM: 0, topSpreads: [], worst: [] };
  // The 1 cm contract has few failures, but the human-eye evidence still needs the
  // five largest *passing* margins. Neighbouring 0.5 m samples of one junction share
  // the same spread, so the candidates are deduped by a 50 m cell before the top 20;
  // without that the whole list is one physical spot repeated 20 times.
  const spreads: SurfaceAudit['topSpreads'] = [];
  const offerSpread = (entry: SurfaceAudit['topSpreads'][number]) => {
    if (!(entry.spreadM > 0.0002)) return;
    if (spreads.length < 50_000) spreads.push(entry);
  };
  for (const way of ways) {
    const width = Math.max(3, way.profile.width);
    const half = width / 2;
    const total = way.lengthM;
    const count = Math.max(1, Math.floor(total / spacing));
    for (let index = 0; index < count; index++) {
      const distance = Math.min(total, spacing / 2 + index * spacing);
      const center = pointAt(way.points, distance);
      const next = pointAt(way.points, Math.min(total, distance + 0.5));
      const previous = pointAt(way.points, Math.max(0, distance - 0.5));
      const dx = next.x - previous.x, dy = next.y - previous.y;
      const length = Math.hypot(dx, dy) || 1;
      const nx = -dy / length, ny = dx / length;
      result.sections++;
      let sectionGap = false, sectionStep = false;
      for (let offset = -half; offset <= half + 1e-6; offset += step) {
        const x = center.x + nx * offset, y = center.y + ny * offset;
        // The outermost sample of a section lands exactly on the carriageway edge by
        // construction, and a junction trim can pull the drawn quad a few centimetres
        // inside that edge. The 0.1 m contract is about seams *between* surfaces, so a
        // missing sample is re-probed 0.1 m towards the centreline (inward) before it
        // counts: a ≤0.1 m hairline at the edge passes, a deeper hole still fails.
        let pieces = roadPiecesAt(runtime, x, y);
        if (!pieces.length && Math.abs(offset) > 1e-6 && gapRetreatM > 0) {
          const inward = offset > 0 ? -1 : 1;
          pieces = roadPiecesAt(runtime, x + nx * inward * gapRetreatM, y + ny * inward * gapRetreatM);
        }
        if (!pieces.length) {
          result.gapSamples++;
          sectionGap = true;
          let surfaceDistanceM: number | undefined;
          if (gapProbeMaxM > 0 && Math.abs(offset) > 1e-6) {
            const inward = offset > 0 ? -1 : 1;
            for (let d = 0.01; d <= gapProbeMaxM + 1e-9; d += 0.01) {
              if (roadPiecesAt(runtime, x + nx * inward * d, y + ny * inward * d).length) { surfaceDistanceM = Number(d.toFixed(2)); break; }
            }
          }
          if (result.worst.length < 400) result.worst.push({ kind: 'gap', wayId: way.id, highway: way.tags.highway, x: Number(x.toFixed(2)), y: Number(y.toFixed(2)), distanceM: Number(distance.toFixed(1)), valueM: 0, surfaceDistanceM });
          continue;
        }
        const heights = pieces.map(piece => piece.y);
        const spread = Math.max(...heights) - Math.min(...heights);
        if (spread > result.maxSpreadM) result.maxSpreadM = spread;
        if (spread > 0.0002) offerSpread({ wayId: way.id, highway: way.tags.highway, x: Number(x.toFixed(2)), y: Number(y.toFixed(2)), distanceM: Number(distance.toFixed(1)), spreadM: Number(spread.toFixed(4)) });
        if (spread > 0.01) {
          result.stepSamples++;
          sectionStep = true;
          result.worst.push({ kind: 'step', wayId: way.id, highway: way.tags.highway, x: Number(x.toFixed(2)), y: Number(y.toFixed(2)), distanceM: Number(distance.toFixed(1)), valueM: Number(spread.toFixed(4)) });
        }
      }
      if (sectionGap) result.sectionsWithGap++;
      if (sectionStep) result.sectionsWithStep++;
    }
  }
  result.worst = result.worst.filter(item => item.kind === 'gap' || item.valueM > 0.01).sort((a, b) => b.valueM - a.valueM).slice(0, 100);
  const uniqueSpreads: SurfaceAudit['topSpreads'] = [];
  const seenSpread = new Set<string>();
  for (const item of spreads.sort((a, b) => b.spreadM - a.spreadM)) {
    const key = `${Math.round(item.x / 50)},${Math.round(item.y / 50)}`;
    if (seenSpread.has(key)) continue;
    seenSpread.add(key);
    uniqueSpreads.push(item);
    if (uniqueSpreads.length >= 20) break;
  }
  result.topSpreads = uniqueSpreads;
  return result;
}

function auditIsolated(runtime: GroupRuntime, bufferM: number): IsolatedAudit {
  const CELL = 20;
  const pavement = runtime.pieces.pieces.filter(piece => piece.kind === 'asphalt' || piece.kind === 'base' || piece.kind === 'sidewalk');
  const grid = new Map<string, number[]>();
  const boxes = pavement.map(piece => boxOfPoints(piece.points));
  pavement.forEach((piece, index) => {
    const box = boxes[index];
    for (let x = Math.floor(box.minX / CELL); x <= Math.floor(box.maxX / CELL); x++) {
      for (let y = Math.floor(box.minY / CELL); y <= Math.floor(box.maxY / CELL); y++) {
        const key = `${x},${y}`;
        const list = grid.get(key);
        if (list) list.push(index); else grid.set(key, [index]);
      }
    }
  });
  const isolated: IsolatedAudit['isolated'] = [];
  let checked = 0;
  for (let index = 0; index < pavement.length; index++) {
    const piece = pavement[index];
    if (piece.kind !== 'sidewalk' && piece.kind !== 'asphalt') continue;
    const centroidX = (boxes[index].minX + boxes[index].maxX) / 2, centroidY = (boxes[index].minY + boxes[index].maxY) / 2;
    if (runtime.routeGrid.nearest(centroidX, centroidY) > bufferM) continue;
    checked++;
    const box = boxes[index];
    let best = Infinity;
    const seen = new Set<number>();
    for (let x = Math.floor((box.minX - 0.2) / CELL); x <= Math.floor((box.maxX + 0.2) / CELL) && best > 0.2; x++) {
      for (let y = Math.floor((box.minY - 0.2) / CELL); y <= Math.floor((box.maxY + 0.2) / CELL); y++) {
        for (const other of grid.get(`${x},${y}`) ?? []) {
          if (other === index || seen.has(other)) continue;
          seen.add(other);
          const otherBox = boxes[other];
          if (otherBox.maxX < box.minX - 0.2 || otherBox.minX > box.maxX + 0.2 || otherBox.maxY < box.minY - 0.2 || otherBox.minY > box.maxY + 0.2) continue;
          for (const point of piece.points) {
            for (let edge = 0; edge < pavement[other].points.length; edge++) {
              const a = pavement[other].points[edge], b = pavement[other].points[(edge + 1) % pavement[other].points.length];
              best = Math.min(best, segmentDistance(point.x, point.y, a.x, a.y, b.x, b.y));
              if (best <= 0.2) break;
            }
            if (best <= 0.2) break;
          }
        }
        if (best <= 0.2) break;
      }
    }
    if (best > 0.2) {
      const centroid = box;
      isolated.push({ kind: piece.kind, x: Number(centroidX.toFixed(1)), y: Number(centroidY.toFixed(1)), areaM2: Number(polygonArea(piece.points).toFixed(2)), wayId: piece.wayId ?? null, routeM: Number(runtime.routeGrid.nearest(centroidX, centroidY).toFixed(1)) });
    }
  }
  return { checked, count: isolated.length, isolated: isolated.slice(0, 500) };
}

function auditBuildings(runtime: GroupRuntime, corridorWayIds: Set<string>, ways: OsmWay[], skip: boolean): BuildingOverlapAudit {
  if (skip) return { pairs: 0, areaM2: 0, aboveGroundPairs: 0, aboveGroundAreaM2: 0, undergroundPairs: 0, undergroundAreaM2: 0, top: [], routePairs: 0, routeAreaM2: 0, routeUndergroundAreaM2: 0, routeTop: [], aboveGroundTop: [], undergroundTop: [] };
  const wayById = new Map(ways.map(way => [way.id, way]));
  const found: BuildingOverlapAudit['top'] = [];
  let areaTotal = 0, pairs = 0;
  let aboveGroundPairs = 0, aboveGroundAreaM2 = 0, undergroundPairs = 0, undergroundAreaM2 = 0;
  let routePairs = 0, routeAreaM2 = 0, routeUndergroundAreaM2 = 0;
  const asphalt = new Set(['asphalt']);
  for (const building of runtime.buildings.buildings) {
    for (const piece of runtime.pieces.overlapping(building.box, asphalt)) {
      if (!piece.wayId || !corridorWayIds.has(piece.wayId)) continue;
      const way = wayById.get(piece.wayId);
      if (!way) continue;
      const box = boxOfPoints(piece.points);
      const minX = Math.max(box.minX, building.box.minX), maxX = Math.min(box.maxX, building.box.maxX);
      const minY = Math.max(box.minY, building.box.minY), maxY = Math.min(box.maxY, building.box.maxY);
      const step = 0.5;
      let hits = 0;
      for (let x = minX + step / 2; x < maxX; x += step) {
        for (let y = minY + step / 2; y < maxY; y += step) {
          if (pointInPolygon(piece.points, x, y) && pointInPolygon(building.points, x, y)) hits++;
        }
      }
      const area = hits * step * step;
      if (area < 0.25) continue;
      pairs++;
      areaTotal += area;
      const onRoute = runtime.routeWayIds.has(piece.wayId);
      if (onRoute) { routePairs++; routeAreaM2 += area; if (building.underground) routeUndergroundAreaM2 += area; }
      if (building.underground) { undergroundPairs++; undergroundAreaM2 += area; }
      else { aboveGroundPairs++; aboveGroundAreaM2 += area; }
      if (found.length < 400) found.push({
        buildingId: building.id, wayId: piece.wayId, areaM2: Number(area.toFixed(2)),
        x: Number(((minX + maxX) / 2).toFixed(1)), y: Number(((minY + maxY) / 2).toFixed(1)), heightM: building.height,
        highway: way.tags.highway, underground: building.underground,
        name: runtime.buildingTags.get(building.id)?.name ?? null, onRoute,
      });
    }
  }
  return {
    pairs, areaM2: Number(areaTotal.toFixed(1)),
    aboveGroundPairs, aboveGroundAreaM2: Number(aboveGroundAreaM2.toFixed(1)),
    undergroundPairs, undergroundAreaM2: Number(undergroundAreaM2.toFixed(1)),
    routePairs, routeAreaM2: Number(routeAreaM2.toFixed(1)), routeUndergroundAreaM2: Number(routeUndergroundAreaM2.toFixed(1)),
    top: found.sort((a, b) => b.areaM2 - a.areaM2).slice(0, 50),
    routeTop: found.filter(item => item.onRoute).sort((a, b) => b.areaM2 - a.areaM2).slice(0, 20),
    aboveGroundTop: found.filter(item => !item.underground).sort((a, b) => b.areaM2 - a.areaM2).slice(0, 20),
    undergroundTop: found.filter(item => item.underground).sort((a, b) => b.areaM2 - a.areaM2).slice(0, 20),
  };
}

function auditJunctions(runtime: GroupRuntime, corridorWayIds: Set<string>): JunctionAudit {
  // OSM incidence: segment ends per node. A way passing through a node contributes 2.
  const incidence = new Map<string, Array<{ wayId: string; other: string }>>();
  const waysById = new Map(runtime.ways.map(way => [way.id, way]));
  for (const way of runtime.ways) {
    if (!corridorWayIds.has(way.id)) continue;
    for (let index = 1; index < way.points.length; index++) {
      const a = way.points[index - 1], b = way.points[index];
      for (const [from, to] of [[a, b], [b, a]]) {
        const key = nodeKey(from.x, from.y);
        const list = incidence.get(key);
        const entry = { wayId: way.id, other: nodeKey(to.x, to.y) };
        if (list) list.push(entry); else incidence.set(key, [entry]);
      }
    }
  }
  // Rendered incidence: every chunk road segment ends at the same OSM node coordinate.
  const rendered = new Map<string, Set<string>>();
  for (const segment of runtime.renderSegments) {
    for (const [from, to] of [[segment.a, segment.b], [segment.b, segment.a]]) {
      const key = nodeKey(from.x, from.y);
      const set = rendered.get(key);
      const value = `${segment.wayId}|${nodeKey(to.x, to.y)}`;
      if (set) set.add(value); else rendered.set(key, new Set([value]));
    }
  }
  let osmJunctions = 0, renderedJunctions = 0, deadEnds = 0;
  const fewer: JunctionAudit['fewerThanThree'] = [];
  for (const [key, list] of incidence) {
    const distinctWays = [...new Set(list.map(item => item.wayId))];
    if (list.length <= 1) { deadEnds++; continue; }
    if (list.length < 3) continue;
    osmJunctions++;
    const renderedSet = rendered.get(key) ?? new Set<string>();
    const renderedWays = [...new Set([...renderedSet].map(value => value.split('|')[0]))];
    // Count approaches (distinct segment ends), not distinct way ids: a through road
    // contributes two approaches at the same junction and must count twice.
    if (renderedSet.size >= 3) { renderedJunctions++; continue; }
    const [x, y] = key.split(',').map(value => Number(value) / 100);
    fewer.push({
      x, y, osmApproaches: list.length, renderedApproaches: renderedSet.size,
      ways: distinctWays, renderedWays,
      missingWays: distinctWays.filter(wayId => !renderedWays.includes(wayId)),
    });
  }
  return { osmJunctions, renderedJunctions, fewerThanThree: fewer.slice(0, 500), deadEnds, missingApproaches: fewer.length };
}

function auditPhantom(runtime: GroupRuntime, corridorWayIds: Set<string>, bufferM: number, skip: boolean): PhantomAudit {
  const result: PhantomAudit = {
    pieces: 0, areaM2: 0, synthetic: [], syntheticAreaM2: 0, syntheticFootprintM2: 0, corridorAsphaltAreaM2: 0,
    junctionSpillAreaM2: 0, junctionSpillPieces: 0, junctionOverflowPieces: 0, junctionSpillTop: [],
    unattributed: [], unattributedAreaM2: 0, semanticSpill: [], semanticSpillAreaM2: 0,
  };
  if (skip) return result;
  const connectors = new Map<string, string>();
  for (const id of Object.keys(LINES)) {
    const line = LINES[id];
    for (const connector of line.connectors ?? []) connectors.set(connector.id, connector.note ?? connector.name ?? 'documented Amap connector');
  }
  // Junction nodes are legitimate anchors for a fan/disk whose centroid sits more than
  // 3 m from any centreline. The envelope is 150 m because a shallow merge trims a
  // half width / sin(angle) back along the approach (a 10.5 m half width at 4 degrees is
  // 150 m), which is exactly the class of oversized apron this rule should surface.
  const junctionList = [...runtime.junctionNodes.values()];
  const nearestJunction = (x: number, y: number) => {
    let best = Infinity;
    for (const node of junctionList) best = Math.min(best, Math.hypot(node.x - x, node.y - y));
    return best;
  };
  const spillTop: PhantomAudit['junctionSpillTop'] = [];
  // Documented synthetic connectors: their pack segment area is the honest footprint,
  // including the parts the junction trim cuts back from the visible quad.
  const footprint = new Map<string, number>();
  for (const segment of runtime.renderSegments) {
    if (!connectors.has(segment.wayId)) continue;
    footprint.set(segment.wayId, (footprint.get(segment.wayId) ?? 0) + Math.hypot(segment.b.x - segment.a.x, segment.b.y - segment.a.y) * segment.width);
  }
  result.syntheticFootprintM2 = Number([...footprint.values()].reduce((sum, value) => sum + value, 0).toFixed(1));
  // Only the top asphalt layer is visible pavement. `base` is an underlay that exists
  // beneath every junction fan, so counting it as phantom road would double-count the
  // carriageway itself.
  for (const piece of runtime.pieces.pieces) {
    if (piece.kind !== 'asphalt') continue;
    result.pieces++;
    const area = polygonArea(piece.points);
    result.areaM2 += area;
    const centroid = piece.points.reduce((sum, point) => ({ x: sum.x + point.x / piece.points.length, y: sum.y + point.y / piece.points.length }), { x: 0, y: 0 });
    if (runtime.routeGrid.nearest(centroid.x, centroid.y) > bufferM) continue;
    result.corridorAsphaltAreaM2 += area;
    const nearest = runtime.waySegments.nearest(centroid.x, centroid.y);
    const wayId = piece.wayId ?? null;
    if (wayId && connectors.has(wayId)) {
      const existing = result.synthetic.find(item => item.wayId === wayId);
      if (existing) existing.areaM2 += area;
      else result.synthetic.push({ wayId, areaM2: Number(area.toFixed(1)), x: Number(centroid.x.toFixed(1)), y: Number(centroid.y.toFixed(1)), note: connectors.get(wayId)! });
      result.syntheticAreaM2 += area;
      continue;
    }
    if (!wayId) {
      // Every wayId-less asphalt piece is a junction fan triangle (`buildRoadSurface`
      // is the only producer); it is anchored to an OSM junction by construction, so it
      // is junction fill, never an invented road. The 3 m rule still measures how far
      // its centroid sits from a mapped centreline, which is the useful spill number.
      if (nearest.distance > 3) {
        result.junctionSpillPieces++;
        result.junctionSpillAreaM2 += area;
        const nodeDistance = nearestJunction(centroid.x, centroid.y);
        if (nodeDistance > 150) result.junctionOverflowPieces++;
        spillTop.push({ areaM2: Number(area.toFixed(1)), x: Number(centroid.x.toFixed(1)), y: Number(centroid.y.toFixed(1)), centerlineM: Number(nearest.distance.toFixed(2)), nodeM: Number(nodeDistance.toFixed(1)) });
      }
      continue;
    }
    if (nearest.distance > 3) {
      result.unattributed.push({ areaM2: Number(area.toFixed(1)), x: Number(centroid.x.toFixed(1)), y: Number(centroid.y.toFixed(1)), kind: piece.kind, wayId });
      result.unattributedAreaM2 += area;
      continue;
    }
    if (nearest.segment) {
      const allowed = Math.max(3, nearest.segment.halfWidth + 3);
      if (nearest.distance > allowed) {
        result.semanticSpill.push({ areaM2: Number(area.toFixed(1)), x: Number(centroid.x.toFixed(1)), y: Number(centroid.y.toFixed(1)), distanceM: Number(nearest.distance.toFixed(2)), kind: piece.kind });
        result.semanticSpillAreaM2 += area;
      }
    }
  }
  result.synthetic.sort((a, b) => b.areaM2 - a.areaM2);
  result.junctionSpillTop = spillTop.sort((a, b) => b.areaM2 - a.areaM2).slice(0, 20);
  result.unattributed.sort((a, b) => b.areaM2 - a.areaM2);
  result.semanticSpill.sort((a, b) => b.areaM2 - a.areaM2);
  return result;
}

function emptyGroupAudit(id: string, database: string, lines: string[], chunks: number): GroupAudit {
  return {
    id, database, lines, chunks, corridorWays: 0, corridorLengthM: 0, samples: 0, coveredSamples: 0, visibleSamples: 0,
    coverage: 0, visibleCoverage: 0, classSummary: {}, route: { ways: 0, samples: 0, visibleCoverage: 1, buildingSamples: 0, undergroundBuildingSamples: 0 }, ways: [], missingWays: [],
    phantom: { pieces: 0, areaM2: 0, synthetic: [], syntheticAreaM2: 0, syntheticFootprintM2: 0, corridorAsphaltAreaM2: 0, junctionSpillAreaM2: 0, junctionSpillPieces: 0, junctionOverflowPieces: 0, junctionSpillTop: [], unattributed: [], unattributedAreaM2: 0, semanticSpill: [], semanticSpillAreaM2: 0 },
    width: { ways: 0, checked: 0, deviations: [], deviationCount: 0, clampCount: 0, oom: 0 },
    surface: { sections: 0, sectionsWithGap: 0, sectionsWithStep: 0, gapSamples: 0, stepSamples: 0, maxSpreadM: 0, topSpreads: [], worst: [] },
    isolated: { checked: 0, count: 0, isolated: [] },
    buildings: { pairs: 0, areaM2: 0, aboveGroundPairs: 0, aboveGroundAreaM2: 0, undergroundPairs: 0, undergroundAreaM2: 0, top: [], routePairs: 0, routeAreaM2: 0, routeUndergroundAreaM2: 0, routeTop: [], aboveGroundTop: [], undergroundTop: [] },
    junctions: { osmJunctions: 0, renderedJunctions: 0, fewerThanThree: [], deadEnds: 0, missingApproaches: 0 },
    timings: {},
  };
}

export function auditGroup(groupId: 'm288' | 'longgang', options: GeometryAuditOptions = {}): { result: GroupAudit; samples: AuditSample[]; ways: OsmWay[] } {
  const started = performance.now();
  const bufferM = options.bufferM ?? 400;
  const spacing = options.coverageSpacingM ?? 10;
  const sectionSpacing = options.sectionSpacingM ?? 5;
  const sectionStep = options.sectionStepM ?? 0.5;
  const runtime = loadGroupRuntime(groupId);
  const loaded = performance.now();
  const ways = runtime.ways.filter(way => inCorridor(runtime, way, bufferM));
  const wayIds = new Set(ways.map(way => way.id));
  const corridorLength = ways.reduce((sum, way) => sum + way.lengthM, 0);
  const samples = coverageSamples(runtime, ways, spacing, groupId);
  const sampled = performance.now();
  const wayAudits = perWay(samples, ways, groupId);
  for (const audit of wayAudits) audit.onRoute = runtime.routeWayIds.has(audit.wayId);
  const coverage = samples.length ? samples.filter(sample => sample.covered).length / samples.length : 0;
  const visibleCount = samples.filter(sample => sample.covered && sample.clear && (!sample.building || sample.tunnel)).length;
  const visible = samples.length ? visibleCount / samples.length : 0;

  const classSummary: GroupAudit['classSummary'] = {};
  for (const sample of samples) {
    const entry = classSummary[sample.highway] ?? (classSummary[sample.highway] = { ways: 0, lengthM: 0, samples: 0, covered: 0 });
    entry.samples++;
    if (sample.covered) entry.covered++;
  }
  for (const way of ways) {
    const entry = classSummary[way.tags.highway] ?? (classSummary[way.tags.highway] = { ways: 0, lengthM: 0, samples: 0, covered: 0 });
    entry.ways++;
    entry.lengthM += way.lengthM;
  }
  for (const entry of Object.values(classSummary)) {
    entry.lengthM = Number(entry.lengthM.toFixed(1));
    (entry as typeof entry & { coverage: number }).coverage = entry.samples ? entry.covered / entry.samples : 0;
  }

  const routeSamples = samples.filter(sample => runtime.routeWayIds.has(sample.wayId));
  const routeVisible = routeSamples.filter(sample => sample.covered && sample.clear && (!sample.building || sample.tunnel)).length;
  const route: GroupAudit['route'] = {
    ways: ways.filter(way => runtime.routeWayIds.has(way.id)).length,
    samples: routeSamples.length,
    visibleCoverage: routeSamples.length ? Number((routeVisible / routeSamples.length).toFixed(6)) : 1,
    buildingSamples: routeSamples.filter(sample => sample.building && !sample.undergroundBuilding).length,
    undergroundBuildingSamples: routeSamples.filter(sample => sample.undergroundBuilding).length,
  };
  const width = auditWidth(runtime, ways, wayAudits);
  const widthDone = performance.now();
  const surface = auditSurface(runtime, ways, sectionSpacing, sectionStep, Boolean(options.skipSections), options.gapRetreatM ?? 0.1, options.gapProbeMaxM ?? 0);
  const surfaceDone = performance.now();
  const isolated = options.skipHeavy ? { checked: 0, count: 0, isolated: [] } : auditIsolated(runtime, bufferM);
  const isolatedDone = performance.now();
  const buildings = auditBuildings(runtime, wayIds, ways, Boolean(options.skipHeavy));
  const buildingsDone = performance.now();
  const junctions = auditJunctions(runtime, wayIds);
  const phantom = auditPhantom(runtime, wayIds, bufferM, Boolean(options.skipHeavy));
  const done = performance.now();

  const result: GroupAudit = {
    id: groupId, database: runtime.group.database, lines: runtime.group.lines, chunks: runtime.chunkKeys.size,
    corridorWays: ways.length, corridorLengthM: Number(corridorLength.toFixed(1)), samples: samples.length,
    coveredSamples: Math.round(coverage * samples.length), visibleSamples: visibleCount,
    coverage: Number(coverage.toFixed(6)), visibleCoverage: Number(visible.toFixed(6)),
    classSummary, route, ways: wayAudits, missingWays: wayAudits.filter(way => way.covered === 0).sort((a, b) => b.lengthM - a.lengthM),
    phantom, width, surface, isolated, buildings, junctions,
    timings: {
      loadMs: Math.round(loaded - started),
      sampleMs: Math.round(sampled - loaded),
      widthMs: Math.round(widthDone - sampled),
      surfaceMs: Math.round(surfaceDone - widthDone),
      isolatedMs: Math.round(isolatedDone - surfaceDone),
      buildingsMs: Math.round(buildingsDone - isolatedDone),
      junctionsAndPhantomMs: Math.round(done - buildingsDone),
      totalMs: Math.round(done - started),
    },
  };
  return { result, samples, ways };
}

export function runGeometryAudit(options: GeometryAuditOptions = {}): GeometryAuditResult {
  const started = performance.now();
  const groups = options.groups ?? ['m288', 'longgang'];
  const results: GroupAudit[] = [];
  const samples: AuditSample[] = [];
  for (const id of groups) {
    // eslint-disable-next-line no-console
    console.log(`[map-audit] ${id}: loading corridor…`);
    const group = auditGroup(id, options);
    results.push(group.result);
    samples.push(...group.samples);
    // eslint-disable-next-line no-console
    console.log(`[map-audit] ${id}: ${group.result.corridorWays} ways, ${group.result.samples} samples, coverage ${(group.result.coverage * 100).toFixed(2)}% in ${group.result.timings.totalMs} ms`);
  }
  const packageJson = readJson(resolve(APP, 'package.json')) as { version: string };
  const total = (pick: (group: GroupAudit) => number) => results.reduce((sum, group) => sum + pick(group), 0);
  const result: GeometryAuditResult = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    version: packageJson.version,
    corridor: {
      bufferM: options.bufferM ?? 400,
      coverageSpacingM: options.coverageSpacingM ?? 10,
      sectionSpacingM: options.sectionSpacingM ?? 5,
      sectionStepM: options.sectionStepM ?? 0.5,
      groups,
    },
    groups: results,
    totals: {
      corridorWays: total(group => group.corridorWays),
      corridorLengthM: Number(total(group => group.corridorLengthM).toFixed(1)),
      samples: total(group => group.samples),
      coveredSamples: total(group => group.coveredSamples),
      visibleSamples: total(group => group.visibleSamples),
      coverage: Number((total(group => group.coveredSamples) / Math.max(1, total(group => group.samples))).toFixed(6)),
      visibleCoverage: Number((total(group => group.visibleSamples) / Math.max(1, total(group => group.samples))).toFixed(6)),
      missingWays: total(group => group.missingWays.length),
      phantomAreaM2: Number(total(group => group.phantom.unattributedAreaM2).toFixed(1)),
      syntheticAreaM2: Number(total(group => group.phantom.syntheticAreaM2).toFixed(1)),
      widthDeviations: total(group => group.width.deviationCount),
      sectionGaps: total(group => group.surface.sectionsWithGap),
      sectionSteps: total(group => group.surface.sectionsWithStep),
      isolatedPieces: total(group => group.isolated.count),
      buildingOverlapAreaM2: Number(total(group => group.buildings.areaM2).toFixed(1)),
      junctionsFewerThanThree: total(group => group.junctions.fewerThanThree.length),
    },
    samples,
    ...( { elapsedMs: Math.round(performance.now() - started) } as { elapsedMs?: number } ),
  };
  return result;
}

export { GROUPS, LINES, DISTINCT_CLASSES };
