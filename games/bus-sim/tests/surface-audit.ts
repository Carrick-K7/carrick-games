import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { collectChunkSurfacePieces, type RecordedPiece } from '../src/road-details';
import type { ChunkData, RoadRoute } from '../src/data';

const PACKS = resolve(import.meta.dirname, '../public/packs');

interface ManifestChunk { key: string; x: number; y: number; url: string }
interface Manifest { chunks: ManifestChunk[]; routeUrl: string }
interface RoutePoint { x: number; y: number }
interface LineEntry { id: string; name: string; direction: string; manifestUrl: string }

export interface SurfaceFailure {
  kind: 'gap' | 'step' | 'foreign';
  line: string;
  distanceMeters: number;
  x: number;
  y: number;
  value: number;
  wayIds: string[];
}

export interface SurfaceAuditResult {
  line: string;
  name: string;
  direction: string;
  samples: number;
  sections: number;
  gaps: number;
  steps: number;
  foreign: number;
  failures: SurfaceFailure[];
  elapsedMs: number;
}

const chunkCache = new Map<string, ChunkData>();
const pieceCache = new Map<string, RecordedPiece[]>();
const haloCache = new Map<string, RecordedPiece[]>();

function loadJson(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8'));
}

export function lineEntries(): LineEntry[] {
  const registry = loadJson(resolve(PACKS, 'lines.json')) as { lines: LineEntry[] };
  return registry.lines;
}

export function loadManifest(entry: LineEntry): Manifest {
  return loadJson(resolve(PACKS, entry.manifestUrl.replace(/^packs\//, ''))) as Manifest;
}

export function loadRoute(entry: LineEntry): RoadRoute {
  const manifest = loadManifest(entry);
  return loadJson(resolve(PACKS, manifest.routeUrl.replace(/^packs\//, ''))) as RoadRoute;
}

function chunkKey(x: number, y: number) {
  return `${Math.floor(x / 500)},${Math.floor(y / 500)}`;
}

function chunkPieces(manifest: Manifest, key: string): RecordedPiece[] {
  const namespace = `${manifest.routeUrl}|${key}`;
  const cached = pieceCache.get(namespace);
  if (cached) return cached;
  const entry = manifest.chunks.find(chunk => chunk.key === key);
  if (!entry) { pieceCache.set(namespace, []); return []; }
  const data = loadJson(resolve(PACKS, entry.url.replace(/^packs\//, ''))) as ChunkData;
  chunkCache.set(namespace, data);
  const pieces = collectChunkSurfacePieces(data, 'low');
  pieceCache.set(namespace, pieces);
  return pieces;
}

/**
 * Pieces that can cover a point inside this chunk: its own chunk plus the eight neighbours,
 * filtered by bounding box to the chunk rectangle grown by 6 m. Chunk builders leave a road
 * piece in one chunk even when its clipped quad pokes a few metres across the border, so a
 * plain "containing chunk only" lookup reports false gaps along every 500 m seam.
 */
function haloPieces(manifest: Manifest, key: string): RecordedPiece[] {
  const namespace = `${manifest.routeUrl}|${key}`;
  const cached = haloCache.get(namespace);
  if (cached) return cached;
  const [gx, gy] = key.split(',').map(Number);
  const minX = gx * 500 - 6, maxX = gx * 500 + 506;
  const minY = gy * 500 - 6, maxY = gy * 500 + 506;
  const halo: RecordedPiece[] = [];
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
    for (const piece of chunkPieces(manifest, `${gx + dx},${gy + dy}`)) {
      const box = bounds(piece);
      if (box.maxX < minX || box.minX > maxX || box.maxY < minY || box.minY > maxY) continue;
      halo.push(piece);
    }
  }
  haloCache.set(namespace, halo);
  return halo;
}

interface Bounds { minX: number; minY: number; maxX: number; maxY: number }
const boundsCache = new WeakMap<RecordedPiece, Bounds>();

function bounds(piece: RecordedPiece): Bounds {
  const cached = boundsCache.get(piece);
  if (cached) return cached;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const point of piece.points) {
    if (point.x < minX) minX = point.x;
    if (point.x > maxX) maxX = point.x;
    if (point.y < minY) minY = point.y;
    if (point.y > maxY) maxY = point.y;
  }
  const result = { minX, minY, maxX, maxY };
  boundsCache.set(piece, result);
  return result;
}

function inside(piece: RecordedPiece, x: number, y: number): boolean {
  const box = bounds(piece);
  if (x < box.minX || x > box.maxX || y < box.minY || y > box.maxY) return false;
  const points = piece.points;
  let hit = false;
  for (let index = 0, previous = points.length - 1; index < points.length; previous = index++) {
    const a = points[index], b = points[previous];
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

function pieceAt(manifest: Manifest, x: number, y: number, kinds: Set<string>): RecordedPiece[] {
  const found: RecordedPiece[] = [];
  for (const piece of haloPieces(manifest, chunkKey(x, y))) {
    if (kinds.has(piece.kind) && inside(piece, x, y)) found.push(piece);
  }
  return found;
}

export interface AuditOptions {
  spacingM?: number;
  laneHalfWidthM?: number;
  offsetStepM?: number;
}

/** Walk the frozen route every `spacingM` and inspect the lane cross-section. */
export async function auditLine(entry: LineEntry, options: AuditOptions = {}): Promise<SurfaceAuditResult> {
  const started = performance.now();
  const spacing = options.spacingM ?? 5;
  const halfWidth = options.laneHalfWidthM ?? 1.6;
  const step = options.offsetStepM ?? 0.4;
  const manifest = loadManifest(entry);
  const route = loadRoute(entry);
  const points = route.points as RoutePoint[];
  const cumulative: number[] = [0];
  for (let index = 1; index < points.length; index++) {
    cumulative.push(cumulative[index - 1] + Math.hypot(points[index].x - points[index - 1].x, points[index].y - points[index - 1].y));
  }
  const total = cumulative[cumulative.length - 1];
  const failures: SurfaceFailure[] = [];
  let sections = 0, gaps = 0, steps = 0, foreign = 0;
  const kinds = new Set(['asphalt', 'base']);
  const offsets: number[] = [];
  for (let offset = -halfWidth; offset <= halfWidth + 1e-6; offset += step) offsets.push(offset);

  let cursor = 1;
  for (let distance = 0; distance <= total; distance += spacing) {
    // Yield regularly: the audit is CPU-bound and a 60 s synchronous block trips the vitest
    // worker RPC watchdog on the main process.
    if (sections % 100 === 99) await new Promise(resolve => setTimeout(resolve, 0));
    while (cursor < cumulative.length - 1 && cumulative[cursor] < distance) cursor++;
    const index = Math.min(Math.max(1, cursor), points.length - 1);
    const from = points[index - 1], to = points[index];
    const segmentLength = Math.max(1e-6, cumulative[index] - cumulative[index - 1]);
    const t = Math.min(1, Math.max(0, (distance - cumulative[index - 1]) / segmentLength));
    const center = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
    const dx = to.x - from.x, dy = to.y - from.y;
    const length = Math.hypot(dx, dy) || 1;
    const nx = -dy / length, ny = dx / length;
    sections++;
    let sectionBad = false;
    for (const offset of offsets) {
      const x = center.x + nx * offset, y = center.y + ny * offset;
      let covers = pieceAt(manifest, x, y, kinds);
      // Seam points sit exactly on a shared quad edge; a 3 cm nudge is inside the 0.1 m gap
      // tolerance and keeps an exact-boundary sample from reading as a hole.
      if (!covers.length) {
        // The contract allows seams up to 0.1 m wide; only an uncovered patch wider than that
        // is a failure. Probe the four axes at 3 cm and 10 cm before calling it a gap.
        for (const radius of [0.03, 0.1]) {
          for (const [nx2, ny2] of [[radius, 0], [-radius, 0], [0, radius], [0, -radius]]) {
            covers = pieceAt(manifest, x + nx2, y + ny2, kinds);
            if (covers.length) break;
          }
          if (covers.length) break;
        }
      }
      if (!covers.length) {
        gaps++; sectionBad = true;
        failures.push({ kind: 'gap', line: entry.id, distanceMeters: Number(distance.toFixed(1)), x: Number(x.toFixed(2)), y: Number(y.toFixed(2)), value: 0, wayIds: [] });
        continue;
      }
      const heights = covers.map(piece => piece.y);
      const spread = Math.max(...heights) - Math.min(...heights);
      if (spread > 0.01) {
        steps++; sectionBad = true;
        failures.push({ kind: 'step', line: entry.id, distanceMeters: Number(distance.toFixed(1)), x: Number(x.toFixed(2)), y: Number(y.toFixed(2)), value: Number(spread.toFixed(4)), wayIds: [...new Set(covers.map(piece => piece.wayId ?? '?'))] });
      }
      const blockers = pieceAt(manifest, x, y, new Set(['sidewalk', 'curb']));
      if (blockers.length) {
        foreign++; sectionBad = true;
        failures.push({ kind: 'foreign', line: entry.id, distanceMeters: Number(distance.toFixed(1)), x: Number(x.toFixed(2)), y: Number(y.toFixed(2)), value: Number(offset.toFixed(2)), wayIds: [...new Set(blockers.map(piece => piece.wayId ?? '?'))] });
      }
    }
    if (!sectionBad) continue;
  }
  return {
    line: entry.id,
    name: entry.name,
    direction: entry.direction,
    samples: Math.ceil(total / spacing),
    sections,
    gaps,
    steps,
    foreign,
    failures: failures.slice(0, 200),
    elapsedMs: Math.round(performance.now() - started),
  };
}

export async function auditAllLines(options: AuditOptions = {}): Promise<SurfaceAuditResult[]> {
  const results: SurfaceAuditResult[] = [];
  for (const entry of lineEntries()) results.push(await auditLine(entry, options));
  return results;
}
