import type { ChunkDescriptor } from './chunks';
import type { SimRoute, SimStop } from './simulation';
import type { DrivingData } from './driving';

/**
 * 0.5.0 M2: one 2 km x 2 km network bundle. This is a transport unit, never a geometry
 * unit — the runtime still streams by 500 m chunk, and `packs/<chunk>.json` stays
 * byte-identical as the fallback. Chunk keys stay in `manifest.chunks`; a bundle only
 * declares which of them ship together.
 */
export interface ChunkBundleDescriptor {
  key: string;
  url: string;
  chunks: string[];
  bytes: number;
  sha256: string;
}

/** Runtime manifest of one line: the 500 m chunk set plus the route/driving packs. */
export interface BusManifest {
  schemaVersion: 1;
  project: 'Carrick Bus Sim';
  title: string;
  routeUrl: string;
  drivingUrl: string;
  drivingBytes: number;
  drivingSha256: string;
  chunkSize: 500;
  chunks: ChunkDescriptor[];
  /** Absent on packs built before 0.5.0; the runtime then takes the per-chunk path. */
  bundles?: ChunkBundleDescriptor[];
  attribution: string;
}

/** Chunks per bundle axis: 4 x 500 m = 2 km. Must match `BUNDLE_AXIS_CHUNKS` in build-packs. */
export const BUNDLE_AXIS_CHUNKS = 4;

/** One selectable (line, direction) combination in `packs/lines.json`. */
export interface BusLineInfo {
  /** Unique combination id, e.g. `m198-inbound`. */
  id: string;
  /** Base line id shared by both directions, e.g. `m198`. */
  lineId: string;
  name: string;
  title: string;
  /** Human line description, e.g. 皇庭广场公交首末站 → 山厦路口. */
  subtitle: string;
  /** Localized direction label shown in the HUD, e.g. 去程 / 回程. */
  direction: string;
  directionKey: 'outbound' | 'inbound';
  stops: number;
  sourceDistanceMeters: number;
  manifestUrl: string;
}

export interface BusLineRegistry {
  schemaVersion: 1;
  project: 'Carrick Bus Sim';
  defaultLine: string;
  lines: BusLineInfo[];
}

export interface BusRoute extends SimRoute {
  schemaVersion: 1;
  id: string;
  name: string;
  origin: { lng: number; lat: number };
  snappedDistanceMeters: number;
  centerPoints: { x: number; y: number }[];
  amapReference: { x: number; y: number }[];
  wayIds: string[];
  stops: RoadStop[];
  inferredConnectors?: { id: string; note: string; source: string; from: SimPoint; to: SimPoint; lengthM: number }[];
}
/** A stop keeps the Amap coordinate plus the lane anchor used to place its kerb platform. */
export interface RoadStop extends SimStop {
  /** Line displayed on the stop sign when several lines share one chunk set. */
  line?: string;
  /** All frozen Amap stop ids merged onto one shared platform. */
  ids?: string[];
  anchorX?: number;
  anchorY?: number;
  laneWidth?: number;
}
export interface RoadSegment {
  wayId?: string;
  a: SimPoint; b: SimPoint; width: number; highway: string; source: string;
  oneway?: boolean; lanes?: number; laneWidth?: number;
}
export interface BuildingBlock {
  id: string;
  polygon: SimPoint[];
  height: number;
  source: string;
  /** OSM `name`, copied verbatim by build-packs only when the way has one. */
  name?: string;
}
export interface ChunkData { key: string; roads: RoadSegment[]; buildings: BuildingBlock[]; stops: RoadStop[] }
interface SimPoint { x: number; y: number }
export type AssetResolver = (path: string) => string;

/** One contiguous run of one matched OSM way on the driven lane, with its OSM name. */
export interface RoadNameSpan {
  wayId: string;
  /** OSM `name`; null when the way has no name (or only name:xx variants). */
  name: string | null;
  highway: string;
  /** Build-time label priority: 0 primary, 1 secondary/trunk, 2 tertiary, 9 local/service. */
  rank: number;
  startM: number;
  endM: number;
}
/** A named cross road at a real (shared-node) junction with the driven route. */
export interface CrossRoadSpan {
  wayId: string;
  /** OSM `name`, copied verbatim from the crossing way. */
  name: string;
  highway: string;
  /** Build-time class priority, same scale as RoadNameSpan. */
  rank: number;
  /** Mileage of the intersection with the driven lane, metres. */
  atM: number;
  /** Mileage of the label anchor projected back onto the driven lane, metres. */
  anchorM: number;
  /**
   * Direction from the intersection towards the anchor, degrees in local ENU
   * (0 = +x east, 90 = +y north). Always the side where the cross road continues
   * (right-hand side of travel when it continues both ways).
   */
  headingDeg: number;
  /**
   * Direction of the main-route leg the anchor was measured against, degrees in local
   * ENU. At a sharp corner the route has two legs; this records which one was used.
   */
  mainHeadingDeg: number;
  /** Local ENU point 6–8 m outside the junction corner on the anchor side. */
  anchor: { x: number; y: number };
  /** Local ENU intersection point on the main-route centreline. */
  intersection: { x: number; y: number };
  /** Main carriageway width used for the corner offset, metres. */
  mainWidthM: number;
  /** Distance from the main-carriageway edge to the anchor along the cross road, 6–8 m. */
  edgeGapM: number;
}
/** Derived, frozen road-name pack. The runtime never reads OSM. */
export interface BusRoadNames {
  schemaVersion: 1;
  id: string;
  generator: string;
  source: string;
  sampleSpacingM: number;
  totalM: number;
  spans: RoadNameSpan[];
  /**
   * Named cross roads at real junctions, sorted by `atM`. 0.4.25 added the field; an
   * older pack without it simply shows no cross-road label.
   */
  crossings?: CrossRoadSpan[];
}

/**
 * Derived, frozen longitudinal-profile pack. `raw` is the 3×3 DSM median per 10 m,
 * `smooth` its 5-point moving average, `slopePercent` the true smoothed-DEM grade and
 * `displayPercent` the bounded (|grade| ≤ 12%) display profile used by the HUD.
 */
export interface BusSlope {
  schemaVersion: 1;
  id: string;
  generator: string;
  source: {
    dataset: string;
    url: string;
    sha256: string;
    method: string;
    disclaimer: string;
  };
  spacingM: number;
  totalM: number;
  samples: number;
  raw: number[];
  smooth: number[];
  slopePercent: number[];
  displayPercent: number[];
}

export interface BusLineData {
  registry: BusLineRegistry;
  line: BusLineInfo;
  manifest: BusManifest;
  route: BusRoute;
  driving: DrivingData;
  roadNames: BusRoadNames;
  slope: BusSlope;
}

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`Invalid bus data: ${message}`);
}
function localUrl(path: string, assetUrl?: AssetResolver) {
  check(/^packs\/[a-zA-Z0-9_.-]+\.json$/.test(path) && !path.includes('..'), 'non-local pack URL');
  return assetUrl ? assetUrl(path) : new URL(path, new URL(import.meta.env.BASE_URL, window.location.origin));
}
export { localUrl as packUrl };

/**
 * Bundle membership is a hard contract, not a hint: every declared chunk must travel in
 * exactly one bundle, and each chunk's `bundle` field must name its 2 km group. A pack
 * that breaks this would silently serve wrong geometry, so validation refuses it.
 */
export function validateBundles(manifest: BusManifest): void {
  if (manifest.bundles === undefined) {
    for (const chunk of manifest.chunks) check(chunk.bundle === undefined, `chunk ${chunk.key} names a bundle the manifest does not declare`);
    return;
  }
  const bundles = manifest.bundles;
  check(Array.isArray(bundles) && bundles.length > 0, 'bundle list');
  check(bundles.length <= manifest.chunks.length, 'bundle list must not exceed the chunk set');
  const chunks = new Map(manifest.chunks.map(chunk => [chunk.key, chunk]));
  const owner = new Map<string, string>();
  const bundleKeys = new Set<string>();
  for (const bundle of bundles) {
    check(typeof bundle.key === 'string' && /^-?\d+,-?\d+$/.test(bundle.key), `bundle key ${bundle.key}`);
    check(/^packs\/[a-zA-Z0-9_.-]+\.json$/.test(bundle.url), `bundle ${bundle.key} URL`);
    check(Array.isArray(bundle.chunks) && bundle.chunks.length > 0, `bundle ${bundle.key} chunk list`);
    check(bundle.chunks.length <= BUNDLE_AXIS_CHUNKS * BUNDLE_AXIS_CHUNKS, `bundle ${bundle.key} carries too many chunks`);
    check(Number.isInteger(bundle.bytes) && bundle.bytes > 0, `bundle ${bundle.key} byte count`);
    check(/^[a-f0-9]{64}$/.test(bundle.sha256), `bundle ${bundle.key} sha256`);
    for (const key of bundle.chunks) {
      check(chunks.has(key), `bundle ${bundle.key} lists unknown chunk ${key}`);
      check(!owner.has(key), `chunk ${key} belongs to two bundles`);
      const chunk = chunks.get(key)!;
      check(`${Math.floor(chunk.x / BUNDLE_AXIS_CHUNKS)},${Math.floor(chunk.y / BUNDLE_AXIS_CHUNKS)}` === bundle.key, `bundle ${bundle.key} carries out-of-group chunk ${key}`);
      owner.set(key, bundle.key);
    }
    check(!bundleKeys.has(bundle.key), `bundle ${bundle.key} is declared twice`);
    bundleKeys.add(bundle.key);
  }
  for (const chunk of manifest.chunks) {
    check(owner.has(chunk.key), `chunk ${chunk.key} is not in any bundle`);
    check(chunk.bundle === owner.get(chunk.key), `chunk ${chunk.key} bundle field`);
  }
}
/**
 * Production packs live under immutable, content-addressed version paths, so the browser
 * may reuse them without revalidation. Only the local dev server keeps `no-cache`.
 */
export function packFetchInit(signal: AbortSignal, dev: boolean = import.meta.env.DEV): RequestInit {
  return dev ? { signal, cache: 'no-cache' } : { signal };
}

async function fetchJson(path: string, signal?: AbortSignal, assetUrl?: AssetResolver) {
  const response = await fetch(localUrl(path, assetUrl), packFetchInit(signal!));
  if (!response.ok) throw new Error(`Pack ${path} returned HTTP ${response.status}`);
  return response.json();
}

const LINE_ID = /^[a-z0-9-]{2,16}$/;

function validateRegistry(value: unknown): BusLineRegistry {
  const registry = value as BusLineRegistry;
  check(registry && registry.schemaVersion === 1 && registry.project === 'Carrick Bus Sim', 'line registry project or schema');
  check(Array.isArray(registry.lines) && registry.lines.length >= 1, 'line registry is empty');
  const seen = new Set<string>();
  for (const line of registry.lines) {
    check(typeof line.id === 'string' && LINE_ID.test(line.id) && !seen.has(line.id), 'line id');
    seen.add(line.id);
    check(typeof line.lineId === 'string' && LINE_ID.test(line.lineId), `line ${line.id} base line id`);
    check(line.directionKey === 'outbound' || line.directionKey === 'inbound', `line ${line.id} direction key`);
    check(typeof line.name === 'string' && line.name.length > 0, `line ${line.id} name`);
    check(typeof line.title === 'string' && line.title.startsWith('Carrick Bus Sim'), `line ${line.id} title`);
    check(typeof line.subtitle === 'string' && line.subtitle.length > 0, `line ${line.id} subtitle`);
    check(typeof line.direction === 'string' && line.direction.length > 0, `line ${line.id} direction`);
    check(Number.isInteger(line.stops) && line.stops >= 2, `line ${line.id} stop count`);
    check(Number.isFinite(line.sourceDistanceMeters) && line.sourceDistanceMeters > 0, `line ${line.id} source distance`);
    check(/^packs\/[a-zA-Z0-9_.-]+\.json$/.test(line.manifestUrl), `line ${line.id} manifest URL`);
  }
  check(seen.has(registry.defaultLine), 'default line is not registered');
  return registry;
}

/** The line named in `?line=` or a `/bus/<id>` preview path wins; otherwise the registry default. */
/** The direction entry of one base line, if the registry has it. */
export function lineDirection(registry: BusLineRegistry, lineId: string, directionKey: 'outbound' | 'inbound'): BusLineInfo | undefined {
  return registry.lines.find(line => line.lineId === lineId && line.directionKey === directionKey);
}

export function preferredLineId(registry: BusLineRegistry, requested?: string): string {
  const known = new Set(registry.lines.map(line => line.id));
  if (requested && known.has(requested)) return requested;
  if (typeof window !== 'undefined') {
    const fromQuery = new URLSearchParams(window.location.search).get('line');
    if (fromQuery && known.has(fromQuery)) return fromQuery;
    const fromPath = window.location.pathname.match(/\/bus\/([a-z0-9-]+)\/?$/);
    if (fromPath && known.has(fromPath[1])) return fromPath[1];
  }
  return registry.defaultLine;
}

export async function loadBusData(requestedLine?: string, signal?: AbortSignal, assetUrl?: AssetResolver): Promise<BusLineData> {
  const registry = validateRegistry(await fetchJson('packs/lines.json', signal, assetUrl));
  const line = registry.lines.find(item => item.id === preferredLineId(registry, requestedLine))!;
  const manifest = await fetchJson(line.manifestUrl, signal, assetUrl) as BusManifest;
  check(manifest && manifest.schemaVersion === 1 && manifest.project === 'Carrick Bus Sim', `line ${line.id} manifest project or schema`);
  check(manifest.title === line.title, `line ${line.id} manifest title`);
  check(manifest.chunkSize === 500 && Array.isArray(manifest.chunks), `line ${line.id} 500m chunk manifest`);
  check(manifest.chunks.length > 0, `line ${line.id} has no chunks`);
  for (const chunk of manifest.chunks) {
    check(/^packs\/[a-zA-Z0-9_.-]+\.json$/.test(chunk.url), `line ${line.id} chunk URL`);
    check(typeof chunk.key === 'string' && Number.isFinite(chunk.x) && Number.isFinite(chunk.y), `line ${line.id} chunk key`);
  }
  validateBundles(manifest);
  const route = await fetchJson(manifest.routeUrl, signal, assetUrl) as BusRoute;
  check(typeof manifest.drivingUrl === 'string' && /^packs\/[a-zA-Z0-9_.-]+\.json$/.test(manifest.drivingUrl), `line ${line.id} driving pack URL`);
  const [driving, roadNames, slope] = await Promise.all([
    fetchJson(manifest.drivingUrl, signal, assetUrl) as Promise<DrivingData>,
    fetchJson(`packs/${line.id}-road-names.json`, signal, assetUrl) as Promise<BusRoadNames>,
    fetchJson(`packs/${line.id}-slope.json`, signal, assetUrl) as Promise<BusSlope>,
  ]);
  check(route.schemaVersion === 1 && route.id === line.id, `line ${line.id} route identity`);
  check(route.stops.length === line.stops, `line ${line.id} stop count`);
  check(Math.abs(route.sourceDistanceMeters - line.sourceDistanceMeters) <= 1, `line ${line.id} source distance`);
  check(route.points.length >= 2 && route.points.every(point => Number.isFinite(point.x) && Number.isFinite(point.y)), 'finite route points');
  route.stops.forEach((stop, index) => check(stop.sequence === index + 1, `stop order ${index + 1}`));
  check(route.stops.every((stop, index) => index === 0 || stop.routeDistance >= route.stops[index - 1].routeDistance), 'stop mileage order');
  check(driving.schemaVersion === 1 && driving.routeId === line.id, 'driving identity');
  check(Array.isArray(driving.speedLimits) && driving.speedLimits.length > 0, 'speed limits');
  check(Array.isArray(driving.signals) && driving.signals.length > 0, 'traffic signals');
  check(Array.isArray(driving.landmarks) && driving.landmarks.length > 0, 'landmarks');
  check(driving.signalTiming.cycleSeconds === 60 && driving.signalTiming.source.length > 0, 'signal timing basis');
  let routeLength = 0;
  for (let index = 1; index < route.points.length; index++) {
    routeLength += Math.hypot(route.points[index].x - route.points[index - 1].x, route.points[index].y - route.points[index - 1].y);
  }
  check(roadNames && roadNames.schemaVersion === 1 && roadNames.id === line.id, `line ${line.id} road names identity`);
  check(typeof roadNames.source === 'string' && roadNames.source.length > 0, `line ${line.id} road names source`);
  check(roadNames.sampleSpacingM === 10, `line ${line.id} road name sample spacing`);
  check(Number.isFinite(roadNames.totalM) && Math.abs(roadNames.totalM - routeLength) <= 1, `line ${line.id} road names total differs from route`);
  check(Array.isArray(roadNames.spans) && roadNames.spans.length > 0, `line ${line.id} road name spans`);
  roadNames.spans.forEach((span, index) => {
    check(typeof span.wayId === 'string' && span.wayId.length > 0, `line ${line.id} road span ${index} wayId`);
    check(span.name === null || (typeof span.name === 'string' && span.name.trim().length > 0), `line ${line.id} road span ${index} name`);
    check(typeof span.highway === 'string' && span.highway.length > 0, `line ${line.id} road span ${index} highway`);
    check(Number.isInteger(span.rank) && span.rank >= 0 && span.rank <= 9, `line ${line.id} road span ${index} rank`);
    check(Number.isFinite(span.startM) && Number.isFinite(span.endM) && span.startM >= 0 && span.endM > span.startM, `line ${line.id} road span ${index} mileage`);
    if (index === 0) check(span.startM <= 0.02, `line ${line.id} first road span starts at ${span.startM}`);
    else check(Math.abs(span.startM - roadNames.spans[index - 1].endM) <= 0.02, `line ${line.id} road span ${index} gap`);
  });
  check(Math.abs(roadNames.spans[roadNames.spans.length - 1].endM - roadNames.totalM) <= 0.02, `line ${line.id} road names do not end at the route end`);
  const crossings = roadNames.crossings ?? [];
  check(Array.isArray(crossings), `line ${line.id} cross roads`);
  crossings.forEach((cross, index) => {
    check(typeof cross.wayId === 'string' && cross.wayId.length > 0, `line ${line.id} cross ${index} wayId`);
    check(typeof cross.name === 'string' && cross.name.trim().length > 0, `line ${line.id} cross ${index} name`);
    check(typeof cross.highway === 'string' && cross.highway.length > 0, `line ${line.id} cross ${index} highway`);
    check(Number.isInteger(cross.rank) && cross.rank >= 0 && cross.rank <= 9, `line ${line.id} cross ${index} rank`);
    check(Number.isFinite(cross.atM) && cross.atM >= 0 && cross.atM <= roadNames.totalM + 1, `line ${line.id} cross ${index} atM`);
    check(Number.isFinite(cross.anchorM) && cross.anchorM >= 0 && cross.anchorM <= roadNames.totalM + 1, `line ${line.id} cross ${index} anchorM`);
    check(Number.isFinite(cross.headingDeg), `line ${line.id} cross ${index} heading`);
    check(Number.isFinite(cross.mainHeadingDeg), `line ${line.id} cross ${index} main heading`);
    check(Boolean(cross.anchor) && Number.isFinite(cross.anchor.x) && Number.isFinite(cross.anchor.y), `line ${line.id} cross ${index} anchor`);
    check(Boolean(cross.intersection) && Number.isFinite(cross.intersection.x) && Number.isFinite(cross.intersection.y), `line ${line.id} cross ${index} intersection`);
    check(Number.isFinite(cross.mainWidthM) && cross.mainWidthM >= 2 && cross.mainWidthM <= 100, `line ${line.id} cross ${index} main width`);
    check(Number.isFinite(cross.edgeGapM) && cross.edgeGapM >= 6 && cross.edgeGapM <= 8, `line ${line.id} cross ${index} edge gap`);
    if (index) check(cross.atM >= crossings[index - 1].atM, `line ${line.id} cross ${index} mileage order`);
  });
  check(slope && slope.schemaVersion === 1 && slope.id === line.id, `line ${line.id} slope identity`);
  check(slope.spacingM === 10, `line ${line.id} slope spacing`);
  check(Number.isFinite(slope.totalM) && Math.abs(slope.totalM - routeLength) <= 1, `line ${line.id} slope total differs from route`);
  check(Number.isInteger(slope.samples) && slope.samples === Math.floor(slope.totalM / 10) + 1, `line ${line.id} slope sample count`);
  for (const key of ['raw', 'smooth', 'slopePercent', 'displayPercent'] as const) {
    check(Array.isArray(slope[key]) && slope[key].length === slope.samples, `line ${line.id} slope ${key} length`);
    check(slope[key].every(value => Number.isFinite(value)), `line ${line.id} slope ${key} finite`);
  }
  check(slope.raw.every(value => Math.abs(value) < 10000), `line ${line.id} slope raw elevation range`);
  check(slope.displayPercent.every(value => Math.abs(value) <= 12.01), `line ${line.id} display slope bound`);
  check(slope.source?.dataset === 'Copernicus DEM 30m (DSM)', `line ${line.id} slope source`);
  check(typeof slope.source.disclaimer === 'string' && slope.source.disclaimer.includes('非实测纵断面'), `line ${line.id} slope disclaimer`);
  return { registry, line, manifest, route, driving, roadNames, slope };
}

/**
 * Current OSM way at a route mileage. This is the single lookup shared by the HUD,
 * the road labels and the audit: no caller may carry a previous name across a span.
 */
export function roadNameAt(roadNames: BusRoadNames, distance: number): RoadNameSpan | null {
  const spans = roadNames.spans;
  if (!spans.length) return null;
  const target = Math.max(0, Math.min(spans[spans.length - 1].endM, distance));
  let low = 0, high = spans.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (spans[middle].startM <= target) low = middle; else high = middle - 1;
  }
  return spans[low];
}

export function loadChunk(chunk: ChunkDescriptor, signal: AbortSignal, assetUrl?: AssetResolver): Promise<ChunkData> {
  return fetchJson(chunk.url, signal, assetUrl);
}

export interface TimedChunk {
  data: ChunkData
  /** Time spent acquiring the bytes over the network (ms). */
  networkMs: number
  /** Time spent decoding + JSON.parse (ms). */
  parseMs: number
  bytes: number
  /** 0.5.0 M2: true when this call paid for a whole bundle (bundle transport only). */
  first?: boolean
}

/** Chunk fetch split into network and parse time so the loading report can show where time goes. */
export async function loadChunkTimed(chunk: ChunkDescriptor, signal: AbortSignal, assetUrl?: AssetResolver): Promise<TimedChunk> {
  const started = performance.now();
  const response = await fetch(localUrl(chunk.url, assetUrl), packFetchInit(signal));
  if (!response.ok) throw new Error(`Pack ${chunk.url} returned HTTP ${response.status}`);
  const buffer = await response.arrayBuffer();
  const networkMs = performance.now() - started;
  const parseStarted = performance.now();
  const data = JSON.parse(new TextDecoder().decode(buffer)) as ChunkData;
  return { data, networkMs, parseMs: performance.now() - parseStarted, bytes: buffer.byteLength };
}
