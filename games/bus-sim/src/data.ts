import type { ChunkDescriptor } from './chunks';
import type { SimRoute, SimStop } from './simulation';
import type { DrivingData } from './driving';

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
  attribution: string;
}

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
export interface BuildingBlock { id: string; polygon: SimPoint[]; height: number; source: string }
export interface ChunkData { key: string; roads: RoadSegment[]; buildings: BuildingBlock[]; stops: RoadStop[] }
interface SimPoint { x: number; y: number }
export type AssetResolver = (path: string) => string;

export interface BusLineData {
  registry: BusLineRegistry;
  line: BusLineInfo;
  manifest: BusManifest;
  route: BusRoute;
  driving: DrivingData;
}

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`Invalid bus data: ${message}`);
}
function localUrl(path: string, assetUrl?: AssetResolver) {
  check(/^packs\/[a-zA-Z0-9_.-]+\.json$/.test(path) && !path.includes('..'), 'non-local pack URL');
  return assetUrl ? assetUrl(path) : new URL(path, new URL(import.meta.env.BASE_URL, window.location.origin));
}
async function fetchJson(path: string, signal?: AbortSignal, assetUrl?: AssetResolver) {
  const response = await fetch(localUrl(path, assetUrl), { signal, cache: 'no-cache' });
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
  const route = await fetchJson(manifest.routeUrl, signal, assetUrl) as BusRoute;
  check(typeof manifest.drivingUrl === 'string' && /^packs\/[a-zA-Z0-9_.-]+\.json$/.test(manifest.drivingUrl), `line ${line.id} driving pack URL`);
  const driving = await fetchJson(manifest.drivingUrl, signal, assetUrl) as DrivingData;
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
  return { registry, line, manifest, route, driving };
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
}

/** Chunk fetch split into network and parse time so the loading report can show where time goes. */
export async function loadChunkTimed(chunk: ChunkDescriptor, signal: AbortSignal, assetUrl?: AssetResolver): Promise<TimedChunk> {
  const started = performance.now();
  const response = await fetch(localUrl(chunk.url, assetUrl), { signal, cache: 'no-cache' });
  if (!response.ok) throw new Error(`Pack ${chunk.url} returned HTTP ${response.status}`);
  const buffer = await response.arrayBuffer();
  const networkMs = performance.now() - started;
  const parseStarted = performance.now();
  const data = JSON.parse(new TextDecoder().decode(buffer)) as ChunkData;
  return { data, networkMs, parseMs: performance.now() - parseStarted, bytes: buffer.byteLength };
}
