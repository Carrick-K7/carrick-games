import type { ChunkDescriptor } from './chunks';
import type { SimRoute, SimStop } from './simulation';
import type { DrivingData } from './driving';

export interface BusManifest {
  schemaVersion: 1;
  project: 'Carrick Bus Sim';
  title: 'Carrick Bus Sim · 深圳 M288';
  routeUrl: string;
  drivingUrl: string;
  drivingBytes: number;
  drivingSha256: string;
  chunkSize: 500;
  chunks: ChunkDescriptor[];
  attribution: string;
}
export interface BusRoute extends SimRoute {
  schemaVersion: 1;
  id: 'm288';
  name: 'M288';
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

export async function loadBusData(signal?: AbortSignal, assetUrl?: AssetResolver): Promise<{ manifest: BusManifest; route: BusRoute; driving: DrivingData }> {
  const manifest = await fetchJson('packs/manifest.json', signal, assetUrl) as BusManifest;
  check(manifest.schemaVersion === 1 && manifest.project === 'Carrick Bus Sim', 'project or schema');
  check(manifest.title === 'Carrick Bus Sim · 深圳 M288', 'page title');
  check(manifest.chunkSize === 500 && Array.isArray(manifest.chunks), '500m chunk manifest');
  const route = await fetchJson(manifest.routeUrl, signal, assetUrl) as BusRoute;
  check(typeof manifest.drivingUrl === 'string' && /^packs\/[a-zA-Z0-9_.-]+\.json$/.test(manifest.drivingUrl), 'driving pack URL');
  const driving = await fetchJson(manifest.drivingUrl, signal, assetUrl) as DrivingData;
  check(driving.schemaVersion === 1 && driving.routeId === 'm288', 'driving identity');
  check(Array.isArray(driving.speedLimits) && driving.speedLimits.length > 0, 'speed limits');
  check(Array.isArray(driving.signals) && driving.signals.length > 0, 'traffic signals');
  check(Array.isArray(driving.landmarks) && driving.landmarks.length > 0, 'landmarks');
  check(driving.signalTiming.cycleSeconds === 60 && driving.signalTiming.source.length > 0, 'signal timing basis');
  check(route.id === 'm288' && route.schemaVersion === 1, 'route identity');
  check(route.stops.length === 31, '31 outbound stops');
  check(Math.abs(route.sourceDistanceMeters - 15668) < 0.01, 'source distance');
  check(route.points.length >= 2 && route.points.every(point => Number.isFinite(point.x) && Number.isFinite(point.y)), 'finite route points');
  route.stops.forEach((stop, index) => check(stop.sequence === index + 1, `stop order ${index + 1}`));
  return { manifest, route, driving };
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
