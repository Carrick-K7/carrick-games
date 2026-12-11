import * as THREE from 'three';
import { markingSpec, crosswalkPitchM, type MarkingSpec } from './markings';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { BuildingBlock, ChunkData, RoadSegment } from './data';
import { QUALITY, type QualityLevel, type QualitySettings } from './quality';
import { makeLabel } from './labels';
import { createFacadeAtlasFor, createFacadeSparse, FACADE_VARIANTS, type FacadeKind } from './facades';
import { PAINT_Y, ROAD_BASE_Y } from './surfaces';
// @ts-ignore — plain build-pipeline module shared with scripts/build-packs.mjs on purpose.
import { planNetwork as planRoadNetwork, planSurface as planRoadSurface, roadSurfaceY as planRoadSurfaceY } from '../scripts/road-surface.mjs';
import { planStreetFurniture } from './street-furniture';
import { stopApronSpec, stopBodySpec, stopIsTerminal } from './stop-body';
import { recordExtrasDetail } from './long-tasks';
import { SURFACE_NOISE_TILE_M, mulberry32, surfaceNoiseFor, surfaceNoiseRange, type Look } from './atmosphere';

type MaterialKind = 'asphalt' | 'asphalt-base' | 'sidewalk' | 'curb' | 'white' | 'yellow' | 'building-a' | 'building-b' | 'building-c' | 'roof' | 'shelter' | 'glass' | 'metal' | 'tree' | 'leaf' | 'lamp' | 'lamp-head';
const COLORS: Record<MaterialKind, number> = {
  asphalt: 0x3d484d, 'asphalt-base': 0x3d484d, sidewalk: 0xb9b8ae, curb: 0xd5d1c3, white: 0xf1f3e8, yellow: 0xe3b63c,
  'building-a': 0xb8ad9b, 'building-b': 0xc9beaa, 'building-c': 0x9ba5a4, roof: 0x8f918c, shelter: 0x295369, glass: 0x8cc6d4, metal: 0x394e58,
  tree: 0x5b4631, leaf: 0x436f3b, lamp: 0x2e3d43, 'lamp-head': 0xf4e2a1,
};
export const ROAD_Y = ROAD_BASE_Y;
export const MARK_Y = PAINT_Y;
// Debug-only A/B knob for the marking-width diagnostic. Production keeps 1.
let markingWidthScale = 1;
export function setMarkingWidthScale(scale: number) { markingWidthScale = Math.max(0.1, Math.min(8, Number.isFinite(scale) ? scale : 1)); }
export function getMarkingWidthScale() { return markingWidthScale; }
const CURB_TOP = 0.17;
const WALK_TOP = 0.16;
const UP = new THREE.Vector3(0, 1, 0);
// Slip lanes are carriageways, not footpaths: giving a 3.5 m right-turn lane a 1.6 m kerb and
// sidewalk on both sides was what put light "slabs" on top of the main road at 岗厦.
const SIDEWALK_HIGHWAYS = new Set(['primary', 'secondary', 'tertiary', 'residential', 'living_street', 'unclassified']);
// 0.7.2: service ways inside the terminal apron stay bare asphalt today, so the bay mouth
// reads as a black slab meeting the grass (captain's 0.7.0 note). Within 200 m of the
// 皇庭广场 terminal they get the same kerb + narrow pavement as a street, plus the two
// 6 m carriageway edge lines. Outside that radius service ways are untouched.
export const TERMINAL_SERVICE_RADIUS_M = 200;
export interface TerminalServiceZone { x: number; y: number; radiusM?: number }
// A link road is the same asphalt plane as its parent class; the old -1 rank dropped it 1.5 mm
// per class below the mainline and read as a sunken, separate fragment at every merge.
const HIGHWAY_RANK: Record<string, number> = {
  motorway: 5, motorway_link: 5, trunk: 4, trunk_link: 4,
  primary: 3, primary_link: 3, secondary: 3, secondary_link: 3,
  tertiary: 2, tertiary_link: 2, residential: 1, living_street: 1, unclassified: 1, service: 0,
};

/** Height of a carriageway surface. Paint must stay above every rank. */
export function roadSurfaceY(highway: string) {
  return planRoadSurfaceY(highway);
}

const buildingTextureCache = new Map<number, THREE.CanvasTexture>();
function buildingTexture(size: number) {
  const cached = buildingTextureCache.get(size);
  if (cached) return cached;
  const canvas = document.createElement('canvas'); canvas.width = size; canvas.height = size;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#d7cfc1'; context.fillRect(0, 0, size, size);
  const cell = size / 4;
  for (let row = 0; row < 4; row++) for (let column = 0; column < 4; column++) {
    const x = 10 + column * cell, y = 9 + row * cell;
    context.fillStyle = row % 2 ? '#51636a' : '#3d5660';
    context.fillRect(x, y, cell - 12, cell - 14);
    context.fillStyle = '#b7c9c9'; context.fillRect(x + 2, y + 2, Math.max(3, cell * 0.18), 1);
  }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  // 0.9.x P0: wall UVs are emitted in tile units (one tile = 4 bays × 4 storeys), so the
  // texture itself must not repeat again — `repeat(2, 2)` made one 4×4 window tile cover 0.5 m.
  texture.wrapS = THREE.RepeatWrapping; texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(1, 1);
  texture.userData.shared = true;
  buildingTextureCache.set(size, texture); return texture;
}
/**
 * 0.8.x A: `?facade=1` swaps the tiled window texture for the four-kind procedural facade
 * atlas sample. Opt-in for the A/B review; the default path is unchanged.
 */
const FACADE_FOR_KIND: Partial<Record<MaterialKind, FacadeKind>> = {
  'building-a': 'old-residential', 'building-b': 'tower', 'building-c': 'shop',
};
let facadeMode = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('facade') === '1';
const facadeAtlasCache = new Map<string, THREE.CanvasTexture>();
const facadeSparseCache = new Map<string, THREE.CanvasTexture>();
/** 0.8.x A: the shell reads its query at mount; keep the facade switch in the same place. */
export function setFacadeMode(enabled: boolean) {
  if (facadeMode === enabled) return;
  facadeMode = enabled;
  buildingMaterialCache.clear();
  facadeFarMaterialCache.clear();
}
function facadeAtlasTexture(kind: FacadeKind, size: number) {
  const key = `${kind}|${size}`;
  const cached = facadeAtlasCache.get(key);
  if (cached) return cached;
  const canvas = createFacadeAtlasFor(kind, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping; texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.repeat.set(1, 1);
  texture.userData.shared = true;
  facadeAtlasCache.set(key, texture);
  return texture;
}
function facadeSparseTexture(kind: FacadeKind, size: number) {
  const key = `${kind}|${size}`;
  const cached = facadeSparseCache.get(key);
  if (cached) return cached;
  const canvas = createFacadeSparse(kind, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping; texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 1);
  texture.userData.shared = true;
  facadeSparseCache.set(key, texture);
  return texture;
}
/**
 * 0.5.1: materials are per (kind, quality) and were rebuilt on every stop body — 15
 * allocations per stop, dozens per full chunk. They are immutable, so share them and let
 * scene.disposeMaterial skip them (userData.shared).
 */
/** 0.6.0：`rich` 给沥青/路口底加程序化噪声；`flat` 恢复 0.5.5 的纯色。 */
let surfaceLook: Look = 'rich';
export function setSurfaceLook(look: Look) { surfaceLook = look; }
let surfaceNoise: THREE.CanvasTexture | null = null;
/** 可平铺的灰度噪声贴图（0.84..1.0 乘在基色上）。Worker 里没有 document，返回 null。 */
export function surfaceNoiseTexture(): THREE.CanvasTexture | null {
  if (surfaceNoise) return surfaceNoise;
  if (typeof document === 'undefined') return null;
  const size = 128;
  const { min, max, data } = surfaceNoiseRange(size);
  const canvas = document.createElement('canvas'); canvas.width = size; canvas.height = size;
  const context = canvas.getContext('2d')!;
  const image = context.createImageData(size, size);
  for (let index = 0; index < data.length; index++) {
    const value = Math.round(255 * (0.84 + 0.16 * (data[index] - min) / (max - min || 1)));
    image.data[index * 4] = value; image.data[index * 4 + 1] = value; image.data[index * 4 + 2] = value; image.data[index * 4 + 3] = 255;
  }
  context.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping; texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter; texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.userData.shared = true;
  surfaceNoise = texture;
  return texture;
}

/**
 * 0.6.1 材质参数表：站台/家具/路面按画质给 roughness / metalness / envMapIntensity。
 * 低档（Lambert）不读这些值，仍然是纯色，不增加着色成本。
 */
export interface SurfaceParams { roughness: number; metalness: number; envMapIntensity: number }
const SURFACE_PARAMS: Record<MaterialKind, readonly [number, number]> = {
  asphalt: [0.94, 0.04], 'asphalt-base': [0.94, 0.04],
  sidewalk: [0.88, 0.02], curb: [0.78, 0.02], white: [0.82, 0.02], yellow: [0.8, 0.02],
  'building-a': [0.82, 0.03], 'building-b': [0.82, 0.03], 'building-c': [0.82, 0.03], roof: [0.9, 0.02],
  shelter: [0.72, 0.12], glass: [0.16, 0.35], metal: [0.34, 0.55],
  tree: [0.9, 0], leaf: [0.85, 0], lamp: [0.3, 0.6], 'lamp-head': [0.5, 0.1],
};
export function surfaceParams(kind: MaterialKind, quality: QualityLevel): SurfaceParams {
  const envMapIntensity = QUALITY[quality].environmentIntensity;
  if (surfaceLook === 'flat') {
    // `?look=flat` rolls this table back to the 0.5.5 values, not only the lighting.
    if (kind === 'glass') {
      const physical = QUALITY[quality].materialTier === 'physical';
      return { roughness: physical ? 0.16 : 0.2, metalness: physical ? 0.35 : 0.3, envMapIntensity };
    }
    const metal = kind === 'metal' || kind === 'shelter' || kind === 'lamp';
    const roughness = kind === 'asphalt' ? 0.94 : metal ? 0.42 : 0.68;
    return { roughness, metalness: metal ? 0.45 : 0.04, envMapIntensity };
  }
  const [roughness, metalness] = SURFACE_PARAMS[kind];
  return { roughness, metalness, envMapIntensity };
}

const materialCache = new Map<string, THREE.Material>();
function material(kind: MaterialKind, quality: QualityLevel) {
  const cacheKey = `${kind}|${quality}|${surfaceLook}`;
  const cached = materialCache.get(cacheKey);
  if (cached) return cached;
  const settings = QUALITY[quality];
  const color = COLORS[kind];
  let result: THREE.Material;
  const params = surfaceParams(kind, quality);
  if (kind === 'glass') {
    if (settings.materialTier === 'physical') result = new THREE.MeshPhysicalMaterial({ color, transparent: true, opacity: 0.42, metalness: params.metalness, roughness: params.roughness, clearcoat: 0.8, envMapIntensity: params.envMapIntensity });
    else if (settings.materialTier === 'standard') result = new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.42, metalness: params.metalness, roughness: params.roughness, envMapIntensity: params.envMapIntensity });
    else result = new THREE.MeshLambertMaterial({ color, transparent: true, opacity: 0.36 });
  } else if (settings.materialTier !== 'lambert') {
    const metal = kind === 'metal' || kind === 'lamp' || kind === 'shelter';
    const MaterialClass = settings.materialTier === 'physical' && metal ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
    result = new MaterialClass({ color, roughness: params.roughness, metalness: params.metalness, envMapIntensity: params.envMapIntensity });
  } else {
    result = new THREE.MeshLambertMaterial({ color });
  }
  // Asphalt and paint share a height plane within a few millimetres. A stable
  // polygon bias keeps paint visible from the low chase camera and from the
  // 700 m overview without ever floating it above the road.
  const factor = kind === 'white' || kind === 'yellow' ? -4 : kind === 'asphalt' ? 1 : kind === 'asphalt-base' ? 2 : 0;
  if (factor) { result.polygonOffset = true; result.polygonOffsetFactor = factor; result.polygonOffsetUnits = factor; }
  if (surfaceNoiseFor(quality, surfaceLook) && (kind === 'asphalt' || kind === 'asphalt-base')) {
    const noise = surfaceNoiseTexture();
    if (noise) {
      const textured = result as THREE.MeshStandardMaterial;
      textured.map = noise;
      if ('roughnessMap' in result) textured.roughnessMap = noise;
    }
  }
  result.userData.shared = true;
  materialCache.set(cacheKey, result);
  return result;
}
const buildingMaterialCache = new Map<string, THREE.Material>();
function buildingMaterial(kind: MaterialKind, quality: QualityLevel) {
  const cacheKey = `${kind}|${quality}`;
  const cached = buildingMaterialCache.get(cacheKey);
  if (cached) return cached;
  const settings = QUALITY[quality];
  const facadeKind = FACADE_FOR_KIND[kind];
  const map = settings.buildingDetail >= 1
    ? (facadeMode && facadeKind ? facadeAtlasTexture(facadeKind, settings.textureSize) : buildingTexture(settings.textureSize))
    : null;
  const result = settings.materialTier !== 'lambert'
    ? new THREE.MeshStandardMaterial({ color: map ? 0xffffff : COLORS[kind], map, roughness: 0.82, metalness: 0.03, envMapIntensity: settings.environmentIntensity })
    : new THREE.MeshLambertMaterial({ color: map ? 0xffffff : COLORS[kind], map });
  result.userData.shared = true;
  buildingMaterialCache.set(cacheKey, result);
  return result;
}
/** 0.8.x A v2: far (base/worker) building batches use the sparse facade texture. */
const facadeFarMaterialCache = new Map<string, THREE.Material>();
function facadeFarMaterial(kind: MaterialKind, quality: QualityLevel) {
  const cacheKey = `${kind}|${quality}`;
  const cached = facadeFarMaterialCache.get(cacheKey);
  if (cached) return cached;
  const settings = QUALITY[quality];
  const facadeKind = FACADE_FOR_KIND[kind]!;
  const map = facadeSparseTexture(facadeKind, settings.textureSize);
  const result = settings.materialTier !== 'lambert'
    ? new THREE.MeshStandardMaterial({ color: 0xffffff, map, roughness: 0.82, metalness: 0.03, envMapIntensity: settings.environmentIntensity })
    : new THREE.MeshLambertMaterial({ color: 0xffffff, map });
  result.userData.shared = true;
  facadeFarMaterialCache.set(cacheKey, result);
  return result;
}

export interface RecordedPiece {
  kind: string;
  /** World height of the flat piece; vertical wall pieces are never recorded. */
  y: number;
  /** Plan coordinates (x, y) matching RoadSegment and route points. */
  points: Array<{ x: number; y: number }>;
  wayId?: string;
}
export type PieceRecorder = (piece: RecordedPiece) => void;

class MeshBuilder {
  private readonly positions: number[] = [];
  private readonly indices: number[] = [];
  /** 0.6.0: 世界坐标平面 UV，沥青噪声贴图按 SURFACE_NOISE_TILE_M 平铺。 */
  private readonly uvs: number[] = [];
  wayId?: string;
  constructor(private readonly recorder?: PieceRecorder, readonly label = '') {}
  get empty() { return this.indices.length === 0; }
  get triangleCount() { return this.indices.length / 3; }
  private pushWorld(point: THREE.Vector3) {
    this.positions.push(point.x, point.y, point.z);
    this.uvs.push(point.x / SURFACE_NOISE_TILE_M, point.z / SURFACE_NOISE_TILE_M);
    return this.positions.length / 3 - 1;
  }
  /** Record a flat piece for the surface audit; vertical faces (kerbs, walls) are skipped. */
  private record(points: THREE.Vector3[]) {
    if (!this.recorder || points.length < 3) return;
    const y = points[0].y;
    if (points.some(point => Math.abs(point.y - y) > 1e-6)) return;
    this.recorder({ kind: this.label, y, points: points.map(point => ({ x: point.x, y: -point.z })), wayId: this.wayId });
  }
  quad(points: THREE.Vector3[], hint: THREE.Vector3 = UP) {
    if (points.length !== 4) return;
    const normal = new THREE.Vector3().subVectors(points[1], points[0]).cross(new THREE.Vector3().subVectors(points[2], points[0]));
    const ordered = normal.dot(hint) < 0 ? [points[0], points[3], points[2], points[1]] : points;
    const index = this.positions.length / 3;
    for (const point of ordered) this.pushWorld(point);
    this.indices.push(index, index + 1, index + 2, index, index + 2, index + 3);
    this.record(ordered);
  }
  polygon(points: THREE.Vector3[], hint: THREE.Vector3 = UP) {
    if (points.length < 3) return;
    const normal = new THREE.Vector3().subVectors(points[1], points[0]).cross(new THREE.Vector3().subVectors(points[2], points[0]));
    const ordered = normal.dot(hint) < 0 ? points.slice().reverse() : points;
    const index = this.positions.length / 3;
    for (const point of ordered) this.pushWorld(point);
    for (let i = 1; i < ordered.length - 1; i++) this.indices.push(index, index + i, index + i + 1);
    this.record(ordered);
  }
  triangle(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, hint: THREE.Vector3 = UP) {
    const normal = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
    const ordered = normal.dot(hint) < 0 ? [a, c, b] : [a, b, c];
    const index = this.positions.length / 3;
    for (const point of ordered) this.pushWorld(point);
    this.indices.push(index, index + 1, index + 2);
    this.record(ordered);
  }
  /** Triangulate a star-shaped junction boundary from its centre; always exactly one layer. */
  fan(center: THREE.Vector3, boundary: THREE.Vector3[], hint: THREE.Vector3 = UP) {
    for (let index = 0; index < boundary.length; index++) this.triangle(center, boundary[index], boundary[(index + 1) % boundary.length], hint);
  }
  build() {
    if (!this.indices.length) return null;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    return geometry;
  }
  /**
   * 0.5.1 M2: the same geometry as `build()`, but as transferable buffers. Normals are
   * computed here, on whichever thread runs this, so the Worker carries the whole cost.
   */
  buildData(name: string, kind: MaterialKind): MeshData | null {
    const geometry = this.build();
    if (!geometry) return null;
    const buffers = buffersOf(geometry);
    geometry.dispose();
    return { kind, name, ...buffers };
  }
}

/** One merged, indexed-or-not mesh as plain buffers; `indices === null` means draw-arrays order. */
export interface MeshBuffers {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint16Array | Uint32Array | null;
  /** 0.6.0: 世界平面 UV，只有路面构建器产出；其余几何没有。 */
  uvs?: Float32Array;
}
export interface MeshData extends MeshBuffers {
  kind: MaterialKind;
  name: string;
}

function buffersOf(geometry: THREE.BufferGeometry): MeshBuffers {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const positions = position.array as Float32Array;
  const normals = normal ? normal.array as Float32Array : new Float32Array(positions.length);
  const index = geometry.getIndex();
  const uv = geometry.getAttribute('uv');
  return { positions, normals, indices: index ? index.array as Uint16Array | Uint32Array : null, uvs: uv ? uv.array as Float32Array : undefined };
}

/** Sink used by the Worker path: geometry data is emitted instead of Three.js meshes. */
export type MeshSink = (mesh: MeshData) => void;
function mergeInto(builder: MeshBuilder, kind: MaterialKind, quality: QualityLevel, name: string, sink?: MeshSink) {
  if (sink) { const data = builder.buildData(name, kind); if (data) sink(data); return null; }
  const geometry = builder.build();
  if (!geometry) return null;
  const mesh = new THREE.Mesh(geometry, material(kind, quality));
  mesh.name = name; return mesh;
}
function mergeMeshList(geometries: THREE.BufferGeometry[], kind: MaterialKind, quality: QualityLevel, name: string, sink?: MeshSink) {
  if (!geometries.length) return null;
  const merged = mergeGeometries(geometries, false);
  for (const geometry of geometries) geometry.dispose();
  if (!merged) return null;
  merged.computeVertexNormals();
  if (sink) { sink({ kind, name, ...buffersOf(merged) }); merged.dispose(); return null; }
  const mesh = new THREE.Mesh(merged, material(kind, quality));
  mesh.name = name; return mesh;
}

/** 0.5.1: rebuild a mesh from Worker buffers without recomputing normals. */
export function meshFromBuffers(data: MeshData, quality: QualityLevel) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
  if (data.uvs) geometry.setAttribute('uv', new THREE.BufferAttribute(data.uvs, 2));
  if (data.indices) geometry.setIndex(new THREE.BufferAttribute(data.indices, 1));
  // 0.8.x A: worker-built buildings arrive as buffers; in facade mode they take the sparse
  // facade material on the main thread. 0.9.x P0: the default path takes the window texture as
  // well — the generic flat material left every worker-built wall blank.
  const facadeKind = FACADE_FOR_KIND[data.kind];
  const wallMaterial = facadeKind
    ? (facadeMode ? facadeFarMaterial(data.kind, quality) : buildingMaterial(data.kind, quality))
    : null;
  const mesh = new THREE.Mesh(geometry, wallMaterial ?? material(data.kind, quality));
  mesh.name = data.name;
  return mesh;
}
function world(p: THREE.Vector2, y: number) { return new THREE.Vector3(p.x, y, -p.y); }
function worldDirection(direction: THREE.Vector2) { return new THREE.Vector3(direction.x, 0, -direction.y); }
function nodeKey(point: THREE.Vector2) { return `${Math.round(point.x * 100)}:${Math.round(point.y * 100)}`; }
function hashString(value: string) { let hash = 0; for (const character of value) hash = (hash * 31 + character.charCodeAt(0)) | 0; return Math.abs(hash); }
function roadRank(highway: string) {
  return HIGHWAY_RANK[highway] ?? 1;
}
function polygonToWorld(points: THREE.Vector2[], y: number) { return points.map(point => world(point, y)); }

interface RoadMeta { index: number; a: THREE.Vector2; b: THREE.Vector2; length: number; dir: THREE.Vector2; width: number; highway: string; oneway: boolean; lanes: number; laneWidth: number; wayId?: string; }
interface RoadEnd { road: RoadMeta; atStart: boolean; node: THREE.Vector2; dir: THREE.Vector2; halfWidth: number; trim: number; }
interface Junction { key: string; node: THREE.Vector2; boundary: THREE.Vector2[]; hull: THREE.Vector2[]; center: THREE.Vector2; }
interface Network { metas: RoadMeta[]; ends: Map<string, RoadEnd[]>; endA: RoadEnd[]; endB: RoadEnd[]; junctions: Map<string, Junction>; plan?: any; }
export interface Run { points: THREE.Vector2[]; widths: number[]; highway: string; oneway: boolean; laneWidth: number; startEnd: RoadEnd; endEnd: RoadEnd; }

export { convexHull2D } from '../scripts/road-surface.mjs';

export function buildNetwork(roads: RoadSegment[]): Network {
  const plan = planRoadNetwork(roads);
  const metas: RoadMeta[] = plan.metas.map((meta: any) => ({
    ...meta,
    a: new THREE.Vector2(meta.a.x, meta.a.y), b: new THREE.Vector2(meta.b.x, meta.b.y),
    dir: new THREE.Vector2(meta.dir.x, meta.dir.y),
  }));
  // `ends`, `endA` and `endB` must share object identity: buildRuns walks `ends` and
  // compares the ends it holds against the arrays by reference.
  const converted = new Map<any, RoadEnd>();
  const convertEnd = (end: any): RoadEnd => {
    let hit = converted.get(end);
    if (!hit) {
      hit = {
        road: metas[end.road.index], atStart: end.atStart,
        node: new THREE.Vector2(end.node.x, end.node.y), dir: new THREE.Vector2(end.dir.x, end.dir.y),
        halfWidth: end.halfWidth, trim: end.trim,
      };
      converted.set(end, hit);
    }
    return hit;
  };
  const ends = new Map<string, RoadEnd[]>();
  for (const [key, list] of plan.ends) ends.set(key, list.map(convertEnd));
  const junctions = new Map<string, Junction>();
  for (const [key, junction] of plan.junctions) {
    junctions.set(key, {
      key, node: new THREE.Vector2(junction.node.x, junction.node.y),
      boundary: junction.boundary.map((point: any) => new THREE.Vector2(point.x, point.y)),
      hull: junction.hull.map((point: any) => new THREE.Vector2(point.x, point.y)),
      center: new THREE.Vector2(junction.center.x, junction.center.y),
    });
  }
  // The plan is the draw order too; keep it on the network so buildRoadSurface and the offline
  // building clip cannot disagree about where asphalt is.
  return { metas, ends, endA: plan.endA.map(convertEnd), endB: plan.endB.map(convertEnd), junctions, plan };
}

export function buildRuns(network: Network): Run[] {
  const runs: Run[] = [];
  const visited = new Set<number>();
  const nextAt = (end: RoadEnd) => {
    const list = network.ends.get(nodeKey(end.node));
    if (!list || list.length !== 2) return null;
    const other = list[0] === end ? list[1] : list[0];
    if (!other || other.road.index === end.road.index) return null;
    if (other.dir.dot(end.dir) > -0.995) return null;
    if (other.road.highway !== end.road.highway) return null;
    if (Math.abs(other.road.width - end.road.width) > 0.5) return null;
    return other;
  };
  for (const meta of network.metas) {
    if (visited.has(meta.index)) continue;
    visited.add(meta.index);
    const points = [meta.a.clone(), meta.b.clone()];
    const widths = [meta.width];
    let startEnd = network.endA[meta.index], endEnd = network.endB[meta.index];
    for (let guard = 0; guard < 128; guard++) {
      const other = nextAt(endEnd);
      if (!other || visited.has(other.road.index)) break;
      visited.add(other.road.index);
      const far = other.atStart ? network.endB[other.road.index] : network.endA[other.road.index];
      points.push(far.node.clone()); widths.push(other.road.width); endEnd = far;
    }
    for (let guard = 0; guard < 128; guard++) {
      const other = nextAt(startEnd);
      if (!other || visited.has(other.road.index)) break;
      visited.add(other.road.index);
      const far = other.atStart ? network.endB[other.road.index] : network.endA[other.road.index];
      points.unshift(far.node.clone()); widths.unshift(other.road.width); startEnd = far;
    }
    if (points.length >= 2) runs.push({ points, widths, highway: meta.highway, oneway: meta.oneway, laneWidth: meta.laneWidth, startEnd, endEnd });
  }
  return runs;
}

/** Service runs whose centreline enters the terminal zone. Pure; unit-tested on real packs. */
export function serviceRunsNearTerminal(runs: Run[], zone: TerminalServiceZone | null): Run[] {
  if (!zone) return [];
  const radius = zone.radiusM ?? TERMINAL_SERVICE_RADIUS_M;
  // Only carriageway-width service ways: the 3 m parking aisles inside the terminal are
  // not streets and must not grow kerbs; the reported defect was a 6 m two-lane way.
  return runs.filter(run => run.highway === 'service' && Math.max(...run.widths) >= 4.5
    && run.points.some(point => Math.hypot(point.x - zone.x, point.y - zone.y) <= radius));
}

/** Two continuous edge lines at the carriageway edge; service lanes get no centre/lane paint. */
function buildServiceEdgeLines(run: Run, settings: QualitySettings, white: MeshBuilder) {
  if (settings.laneMarkingDetail <= 0) return;
  const width = Math.max(...run.widths);
  if (width < 4.5) return;
  const distances = cumulativeDistances(run.points), total = distances[distances.length - 1];
  const from = run.startEnd.trim > 0.01 ? run.startEnd.trim + 0.4 : 0.4;
  const to = run.endEnd.trim > 0.01 ? total - run.endEnd.trim - 0.4 : total - 0.4;
  if (to - from < 4) return;
  const points = slicePolyline(run.points, from, to);
  if (points.length < 2) return;
  const edge = width / 2 - 0.32;
  addSolidLine(white, points, edge, 0.12);
  addSolidLine(white, points, -edge, 0.12);
}

function buildTerminalServiceEdges(
  runs: Run[],
  zone: TerminalServiceZone | null,
  settings: QualitySettings,
  builders: { sidewalk: MeshBuilder; curb: MeshBuilder; white: MeshBuilder },
  blocked?: PieceBlocker,
  clip?: ClipRect,
) {
  const service = serviceRunsNearTerminal(runs, zone);
  for (const run of service) {
    buildSidewalks(run, settings, builders.sidewalk, builders.curb, blocked, clip, true);
    buildServiceEdgeLines(run, settings, builders.white);
  }
  return service.length;
}

/**
 * Render-free inventory used by the unit gate. Runs the exact same builders as the scene,
 * so the kerb/pavement/edge-line offsets cannot drift from what is drawn.
 */
export function collectTerminalServicePieces(data: ChunkData, quality: QualityLevel, zone: TerminalServiceZone | null): RecordedPiece[] {
  const pieces: RecordedPiece[] = [];
  if (!zone) return pieces;
  const settings = QUALITY[quality];
  const network = buildNetwork(data.roads);
  const roadPieces: RecordedPiece[] = [];
  buildRoadSurface(network, new MeshBuilder(piece => roadPieces.push(piece), 'asphalt'), new MeshBuilder(piece => roadPieces.push(piece), 'base'));
  const blocked = asphalBlocker(roadPieces);
  const [gx, gy] = data.key.split(',').map(Number);
  const clip = { minX: gx * 500, maxX: (gx + 1) * 500, minY: gy * 500, maxY: (gy + 1) * 500 };
  buildTerminalServiceEdges(buildRuns(network), zone, settings, {
    sidewalk: new MeshBuilder(piece => pieces.push(piece), 'sidewalk'),
    curb: new MeshBuilder(piece => pieces.push(piece), 'curb'),
    white: new MeshBuilder(piece => pieces.push(piece), 'white'),
  }, blocked, clip);
  return pieces;
}

function cumulativeDistances(points: THREE.Vector2[]) {
  const distances = new Float32Array(points.length);
  for (let index = 1; index < points.length; index++) distances[index] = distances[index - 1] + points[index].distanceTo(points[index - 1]);
  return distances;
}
function pointAtDistance(points: THREE.Vector2[], distances: Float32Array, distance: number) {
  const total = distances[distances.length - 1] || 0;
  const clamped = Math.min(Math.max(0, distance), total);
  let index = 1;
  while (index < distances.length - 1 && distances[index] < clamped) index++;
  const span = distances[index] - distances[index - 1] || 1;
  return points[index - 1].clone().lerp(points[index], (clamped - distances[index - 1]) / span);
}
function slicePolyline(points: THREE.Vector2[], from: number, to: number) {
  const distances = cumulativeDistances(points), total = distances[distances.length - 1];
  const start = Math.max(0, Math.min(from, total)), end = Math.max(start + 0.01, Math.min(to, total));
  const output = [pointAtDistance(points, distances, start)];
  for (let index = 0; index < points.length; index++) if (distances[index] > start + 1e-4 && distances[index] < end - 1e-4) output.push(points[index].clone());
  output.push(pointAtDistance(points, distances, end));
  return output.length >= 2 ? output : [];
}
function offsetPolyline(points: THREE.Vector2[], offset: number) {
  if (points.length < 2) return [];
  const normals: THREE.Vector2[] = [];
  for (let index = 0; index < points.length - 1; index++) {
    const dx = points[index + 1].x - points[index].x, dy = points[index + 1].y - points[index].y;
    const length = Math.hypot(dx, dy) || 1;
    normals.push(new THREE.Vector2(-dy / length, dx / length));
  }
  const output: THREE.Vector2[] = [];
  for (let index = 0; index < points.length; index++) {
    const previous = index > 0 ? normals[index - 1] : null, next = index < normals.length ? normals[index] : null;
    let normal: THREE.Vector2;
    if (previous && next) {
      normal = previous.clone().add(next);
      if (normal.lengthSq() < 1e-6) normal = previous.clone(); else normal.normalize();
      normal.multiplyScalar(1 / Math.max(0.35, normal.dot(previous)));
    } else normal = (previous ?? next ?? new THREE.Vector2(0, 1)).clone();
    output.push(points[index].clone().addScaledVector(normal, offset));
  }
  return output;
}
interface ClipRect { minX: number; minY: number; maxX: number; maxY: number }

/** Sutherland–Hodgman clip of a plan polygon against a chunk rectangle. Keeps sidewalk strips
 * from one 500 m chunk spilling into a neighbour's carriageway where its own road data cannot
 * clip them (seen as a wide light slab crossing a primary road at M288 8,435 m). */
function clipToRect(points: THREE.Vector2[], rect: ClipRect): THREE.Vector2[] {
  let output = points.map(point => point.clone());
  const edges: Array<{ inside: (p: THREE.Vector2) => boolean; at: (a: THREE.Vector2, b: THREE.Vector2) => THREE.Vector2 }> = [
    { inside: p => p.x >= rect.minX, at: (a, b) => new THREE.Vector2(rect.minX, a.y + (b.y - a.y) * (rect.minX - a.x) / (b.x - a.x)) },
    { inside: p => p.x <= rect.maxX, at: (a, b) => new THREE.Vector2(rect.maxX, a.y + (b.y - a.y) * (rect.maxX - a.x) / (b.x - a.x)) },
    { inside: p => p.y >= rect.minY, at: (a, b) => new THREE.Vector2(a.x + (b.x - a.x) * (rect.minY - a.y) / (b.y - a.y), rect.minY) },
    { inside: p => p.y <= rect.maxY, at: (a, b) => new THREE.Vector2(a.x + (b.x - a.x) * (rect.maxY - a.y) / (b.y - a.y), rect.maxY) },
  ];
  for (const edge of edges) {
    if (!output.length) return output;
    const input = output;
    output = [];
    for (let index = 0; index < input.length; index++) {
      const a = input[index], b = input[(index + 1) % input.length];
      const aIn = edge.inside(a), bIn = edge.inside(b);
      if (aIn) output.push(a);
      if (aIn !== bIn) output.push(edge.at(a, b));
    }
  }
  return output;
}

/** True when the quad touches carriageway asphalt: any sample inside asphalt or any asphalt
 * corner inside the quad. Both directions matter — a sidewalk strip can cross a road corner
 * without any of its own corners landing inside the road. */
type PieceBlocker = (points: Array<{ x: number; y: number }>) => boolean;
function quadBlocked(blocker: PieceBlocker | undefined, points: THREE.Vector2[]) {
  return blocker ? blocker(points) : false;
}
function addStrip(builder: MeshBuilder, inner: THREE.Vector2[], outer: THREE.Vector2[], y: number, blocked?: PieceBlocker, clip?: ClipRect) {
  for (let index = 0; index < inner.length - 1; index++) {
    const quad = [inner[index], outer[index], outer[index + 1], inner[index + 1]];
    if (quadBlocked(blocked, quad)) continue;
    if (clip) {
      const clipped = clipToRect(quad, clip);
      if (clipped.length >= 3) builder.polygon(polygonToWorld(clipped, y));
      continue;
    }
    builder.quad([world(inner[index], y), world(outer[index], y), world(outer[index + 1], y), world(inner[index + 1], y)]);
  }
}
function addWall(builder: MeshBuilder, points: THREE.Vector2[], yBottom: number, yTop: number, outward: THREE.Vector2) {
  const hint = worldDirection(outward);
  for (let index = 0; index < points.length - 1; index++) builder.quad([world(points[index], yBottom), world(points[index + 1], yBottom), world(points[index + 1], yTop), world(points[index], yTop)], hint);
}
function sidewalkWidth(highway: string, settings: QualitySettings) {
  const base = highway.startsWith('primary') ? 2.6 : highway.startsWith('secondary') ? 2.2 : highway.startsWith('tertiary') ? 1.9 : highway === 'unclassified' ? 1.5 : 1.6;
  const bonus = settings.sidewalkDetail >= 3 ? 0.2 : settings.sidewalkDetail === 0 ? -0.25 : 0;
  return Math.max(1.1, base + bonus);
}
function addMarkingQuad(builder: MeshBuilder, corners: THREE.Vector2[]) {
  builder.polygon(polygonToWorld(corners, MARK_Y));
}
function addLinePiece(builder: MeshBuilder, line: THREE.Vector2[], distances: Float32Array, from: number, to: number, width: number) {
  const start = pointAtDistance(line, distances, from), end = pointAtDistance(line, distances, to);
  const dx = end.x - start.x, dy = end.y - start.y, length = Math.hypot(dx, dy);
  if (length < 0.05) return;
  const renderedWidth = width * markingWidthScale;
  const px = -dy / length * renderedWidth / 2, py = dx / length * renderedWidth / 2;
  addMarkingQuad(builder, [new THREE.Vector2(start.x + px, start.y + py), new THREE.Vector2(end.x + px, end.y + py), new THREE.Vector2(end.x - px, end.y - py), new THREE.Vector2(start.x - px, start.y - py)]);
}
function addSolidLine(builder: MeshBuilder, points: THREE.Vector2[], offset: number, width: number) {
  addSolidLineClipped(builder, points, offset, width, []);
}
function addSolidLineClipped(builder: MeshBuilder, points: THREE.Vector2[], offset: number, width: number, cutSpans: Array<[number, number]>) {
  const line = offsetPolyline(points, offset);
  if (line.length < 2) return;
  const distances = cumulativeDistances(line);
  const total = distances[distances.length - 1];
  for (const [from, to] of subtractSpans(0, total, cutSpans)) {
    if (to - from > 0.3) addLinePiece(builder, line, distances, from, to, width);
  }
}
function addDashedLine(builder: MeshBuilder, points: THREE.Vector2[], offset: number, width: number, dash: number, gap: number, cutSpans: Array<[number, number]> = []) {
  const line = offsetPolyline(points, offset);
  if (line.length < 2) return;
  const distances = cumulativeDistances(line), total = distances[distances.length - 1];
  for (let start = 0.5; start < total; start += dash + gap) {
    const end = Math.min(total, start + dash);
    for (const [from, to] of subtractSpans(start, end, cutSpans)) {
      if (to - from > 0.2) addLinePiece(builder, line, distances, from, to, width);
    }
  }
}

function buildRoadSurface(network: Network, builder: MeshBuilder, base: MeshBuilder) {
  // One flat piece per planned op, in plan order: the offline building clip reads the same
  // plan, so a building can never be placed where this function draws carriageway.
  for (const op of planRoadSurface(network.plan) as any[]) {
    const target = op.kind === 'asphalt' ? builder : base;
    if (op.wayId !== undefined) target.wayId = op.wayId;
    if (op.shape === 'poly') target.polygon(op.points.map((point: any) => world(new THREE.Vector2(point.x, point.y), op.y)));
    else target.fan(world(new THREE.Vector2(op.center.x, op.center.y), op.y), op.boundary.map((point: any) => world(new THREE.Vector2(point.x, point.y), op.y)));
    if (op.wayId !== undefined) target.wayId = undefined;
  }
}
function buildSidewalks(run: Run, settings: QualitySettings, sidewalk: MeshBuilder, curb: MeshBuilder, blocked?: PieceBlocker, clip?: ClipRect, terminalService = false) {
  const serviceEdge = terminalService && run.highway === 'service';
  if (!SIDEWALK_HIGHWAYS.has(run.highway) && !serviceEdge) return;
  const distances = cumulativeDistances(run.points), total = distances[distances.length - 1];
  const from = run.startEnd.trim > 0.01 ? run.startEnd.trim + 1.2 : 0;
  const to = run.endEnd.trim > 0.01 ? total - run.endEnd.trim - 1.2 : total;
  if (to - from < 3) return;
  const points = slicePolyline(run.points, from, to);
  if (points.length < 2) return;
  const halfWidth = Math.max(...run.widths) / 2;
  // Service aprons get a narrower pavement (1.25 m) so they do not read as a street.
  const walkWidth = serviceEdge ? 1.25 : sidewalkWidth(run.highway, settings);
  for (const side of [-1, 1]) {
    const curbInner = offsetPolyline(points, side * (halfWidth + 0.02));
    const walkInner = offsetPolyline(points, side * (halfWidth + 0.17));
    const walkOuter = offsetPolyline(points, side * (halfWidth + 0.17 + walkWidth));
    // The terminal apron always shows the kerb step, even on the low preset: the black
    // slab edge is the exact defect this path exists to remove.
    if (settings.sidewalkDetail >= 1 || serviceEdge) addStrip(curb, curbInner, walkInner, CURB_TOP, blocked, clip);
    addStrip(sidewalk, walkInner, walkOuter, WALK_TOP, blocked, clip);
    // Kerb face toward the carriageway: this is the visible 15 cm step, never a floating slab.
    const faceNormals: THREE.Vector2[] = [];
    for (let index = 0; index < points.length - 1; index++) {
      const dx = points[index + 1].x - points[index].x, dy = points[index + 1].y - points[index].y, length = Math.hypot(dx, dy) || 1;
      faceNormals.push(new THREE.Vector2(-dy / length, dx / length).multiplyScalar(-side));
    }
    for (let index = 0; index < points.length - 1; index++) {
      if (blocked && blocked([curbInner[index], curbInner[index + 1]])) continue;
      if (clip && (curbInner[index].x < clip.minX || curbInner[index].x > clip.maxX || curbInner[index].y < clip.minY || curbInner[index].y > clip.maxY)) continue;
      curb.quad([world(curbInner[index], ROAD_Y + 0.002), world(curbInner[index + 1], ROAD_Y + 0.002), world(curbInner[index + 1], CURB_TOP), world(curbInner[index], CURB_TOP)], worldDirection(faceNormals[index]));
      if (settings.sidewalkDetail >= 2) sidewalk.quad([world(walkOuter[index], 0), world(walkOuter[index + 1], 0), world(walkOuter[index + 1], WALK_TOP), world(walkOuter[index], WALK_TOP)], worldDirection(faceNormals[index].clone().negate()));
    }
    if (settings.sidewalkDetail >= 3) {
      if (from > 0.01) sidewalk.quad([world(walkOuter[0], 0), world(walkInner[0], 0), world(walkInner[0], WALK_TOP), world(walkOuter[0], WALK_TOP)], worldDirection(points[0].clone().sub(points[1]).normalize()));
      if (to < total - 0.01) sidebarCap(sidewalk, walkInner, walkOuter, points, true);
    }
  }
}
function sidebarCap(builder: MeshBuilder, inner: THREE.Vector2[], outer: THREE.Vector2[], points: THREE.Vector2[], atEnd: boolean) {
  const index = atEnd ? inner.length - 1 : 0;
  const hint = atEnd ? worldDirection(points[points.length - 1].clone().sub(points[points.length - 2]).normalize()) : worldDirection(points[0].clone().sub(points[1]).normalize());
  builder.quad([world(outer[index], 0), world(inner[index], 0), world(inner[index], WALK_TOP), world(outer[index], WALK_TOP)], hint);
}
/** 路口范围裁剪（0.4.22）：交叉口内不画车道分界线/边缘线，国标要求标线在路口断开。 */
function hullContains(hull: THREE.Vector2[], x: number, y: number) {
  return polygonContains(hull as Array<{ x: number; y: number }>, x, y);
}

export function junctionSpans(line: THREE.Vector2[], hulls: THREE.Vector2[][], step = 5): Array<[number, number]> {
  if (!hulls.length || line.length < 2) return [];
  const distances = cumulativeDistances(line);
  const total = distances[distances.length - 1];
  const spans: Array<[number, number]> = [];
  let start: number | null = null;
  for (let distance = 0; distance <= total; distance += step) {
    const point = pointAtDistance(line, distances, distance);
    const inside = hulls.some(hull => hullContains(hull, point.x, point.y));
    if (inside && start === null) start = distance;
    if (!inside && start !== null) { spans.push([start, distance]); start = null; }
  }
  if (start !== null) spans.push([start, total]);
  return spans;
}

export function subtractSpans(from: number, to: number, spans: Array<[number, number]>): Array<[number, number]> {
  let pieces: Array<[number, number]> = [[from, to]];
  for (const [cutFrom, cutTo] of spans) {
    const next: Array<[number, number]> = [];
    for (const [start, end] of pieces) {
      if (cutTo <= start || cutFrom >= end) { next.push([start, end]); continue; }
      if (cutFrom > start) next.push([start, cutFrom]);
      if (cutTo < end) next.push([cutTo, end]);
    }
    pieces = next;
  }
  return pieces;
}

function runHullBBox(run: Run) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const point of run.points) {
    if (point.x < minX) minX = point.x;
    if (point.x > maxX) maxX = point.x;
    if (point.y < minY) minY = point.y;
    if (point.y > maxY) maxY = point.y;
  }
  return { minX, minY, maxX, maxY };
}

function hullBBox(hull: THREE.Vector2[]) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const point of hull) {
    if (point.x < minX) minX = point.x;
    if (point.x > maxX) maxX = point.x;
    if (point.y < minY) minY = point.y;
    if (point.y > maxY) maxY = point.y;
  }
  return { minX, minY, maxX, maxY };
}

function buildMarkings(run: Run, settings: QualitySettings, spec: MarkingSpec, junctionHulls: THREE.Vector2[][], white: MeshBuilder, yellow: MeshBuilder) {
  if (settings.laneMarkingDetail <= 0) return;
  if (!SIDEWALK_HIGHWAYS.has(run.highway)) return;
  const width = Math.min(...run.widths);
  if (width < 4.5) return;
  const distances = cumulativeDistances(run.points), total = distances[distances.length - 1];
  const from = run.startEnd.trim > 0.01 ? run.startEnd.trim + 0.4 : 0.4;
  const to = run.endEnd.trim > 0.01 ? total - run.endEnd.trim - 0.4 : total - 0.4;
  if (to - from < 4) return;
  const points = slicePolyline(run.points, from, to);
  if (points.length < 2) return;
  const runBox = runHullBBox(run);
  const nearHulls = junctionHulls.filter(hull => {
    const box = hullBBox(hull);
    return box.maxX >= runBox.minX && box.minX <= runBox.maxX && box.maxY >= runBox.minY && box.minY <= runBox.maxY;
  });
  const cutSpans = junctionSpans(points, nearHulls);
  const edge = width / 2 - 0.32;
  addSolidLineClipped(white, points, edge, spec.edgeLineWidthM, cutSpans);
  addSolidLineClipped(white, points, -edge, spec.edgeLineWidthM, cutSpans);
  if (settings.laneMarkingDetail < 2) return;
  // The pack carries the OSM lane width and direction. A one-way OSM way is one
  // carriageway (dashed lane dividers, no yellow centre); a two-way way gets a
  // yellow centre and dashed dividers inside each half.
  const laneCount = Math.max(2, Math.round(width / Math.max(2.8, run.laneWidth)));
  if (run.oneway) {
    for (let lane = 1; lane < laneCount; lane++) {
      const offset = -width / 2 + lane * (width / laneCount);
      if (Math.abs(offset) > width / 2 - 0.6) continue;
      addDashedLine(white, points, offset, spec.laneLineWidthM, spec.laneDashM, spec.laneGapM, cutSpans);
    }
  } else {
    if (settings.laneMarkingDetail >= 3) {
      const half = spec.centreGapM / 2 + spec.centreLineWidthM / 2;
      addSolidLineClipped(yellow, points, -half, spec.centreLineWidthM, cutSpans);
      addSolidLineClipped(yellow, points, half, spec.centreLineWidthM, cutSpans);
    } else addSolidLineClipped(yellow, points, 0, spec.centreLineWidthM, cutSpans);
    for (let lane = 1; lane <= Math.floor((laneCount - 1) / 2); lane++) {
      const offset = lane * (width / laneCount);
      addDashedLine(white, points, offset, spec.laneLineWidthM, spec.laneDashM, spec.laneGapM, cutSpans);
      addDashedLine(white, points, -offset, spec.laneLineWidthM, spec.laneDashM, spec.laneGapM, cutSpans);
    }
  }
}

function roadText(text: string) {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 192;
  const context = canvas.getContext('2d')!;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#f2f4ea'; context.font = '700 92px sans-serif'; context.textAlign = 'center'; context.textBaseline = 'middle';
  context.fillText(text, 256, 100);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.72), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }));
  return mesh;
}
function addStopBayPaint(stop: ChunkData['stops'][number], heading: number, settings: QualitySettings, white: MeshBuilder) {
  if (settings.stopDetail < 1) return;
  const tangent = new THREE.Vector2(Math.cos(heading), Math.sin(heading));
  const right = new THREE.Vector2(Math.sin(heading), -Math.cos(heading));
  const anchor = new THREE.Vector2(stop.anchorX ?? stop.x, stop.anchorY ?? stop.y);
  const terminal = stopIsTerminal(stop.name);
  const spec = stopBodySpec({ terminal, detail: settings.stopDetail, sidewalkDepth: sidewalkWidth('primary', settings) });
  const { length } = spec;
  const laneHalf = Math.max(1.5, (stop.laneWidth ?? 3.5) / 2);
  const bay = anchor.clone().addScaledVector(right, Math.max(0.6, laneHalf - 0.75));
  const tangentLine = (lateral: number, along: number) => bay.clone().addScaledVector(right, lateral).addScaledVector(tangent, along);
  const addBayQuad = (a: THREE.Vector2, b: THREE.Vector2, halfWidth: number) => {
    const dx = b.x - a.x, dy = b.y - a.y, length2 = Math.hypot(dx, dy) || 1;
    const renderedHalf = halfWidth * markingWidthScale;
    const px = -dy / length2 * renderedHalf, py = dx / length2 * renderedHalf;
    white.polygon([world(new THREE.Vector2(a.x + px, a.y + py), MARK_Y + 0.004), world(new THREE.Vector2(b.x + px, b.y + py), MARK_Y + 0.004), world(new THREE.Vector2(b.x - px, b.y - py), MARK_Y + 0.004), world(new THREE.Vector2(a.x - px, a.y - py), MARK_Y + 0.004)]);
  };
  const halfLength = length / 2 + 1.2;
  for (const lateral of [0.55, -0.45]) addBayQuad(tangentLine(lateral, -halfLength), tangentLine(lateral, halfLength), 0.06);
  addBayQuad(tangentLine(-0.45, -halfLength), tangentLine(0.55, -halfLength), 0.06);
  addBayQuad(tangentLine(-0.45, halfLength), tangentLine(0.55, halfLength), 0.06);
}

function buildStop(stop: ChunkData['stops'][number], heading: number, settings: QualitySettings, quality: QualityLevel, white: MeshBuilder | null, lineName: string, labels: 'create' | 'collect' = 'create') {
  const tangent = new THREE.Vector2(Math.cos(heading), Math.sin(heading));
  const right = new THREE.Vector2(Math.sin(heading), -Math.cos(heading));
  const anchor = new THREE.Vector2(stop.anchorX ?? stop.x, stop.anchorY ?? stop.y);
  const terminal = stopIsTerminal(stop.name);
  const spec = stopBodySpec({ terminal, detail: settings.stopDetail, sidewalkDepth: sidewalkWidth('primary', settings) });
  const { depth, length } = spec;
  const laneHalf = Math.max(1.5, (stop.laneWidth ?? 3.5) / 2);
  // Platform centre is the right kerb of the lane the bus uses: half lane width,
  // 17 cm kerb, half platform depth. It comes from the Amap stop mileage; it is
  // never re-snapped to a nearby side street or the opposite carriageway.
  const center = anchor.clone().addScaledVector(right, laneHalf + 0.17 + depth / 2);
  const group = new THREE.Group(); group.name = `bus stop ${stop.sequence}`;
  group.userData = { stopSequence: stop.sequence, stopName: stop.name, line: lineName, terminal };
  const mount = new THREE.Group();
  mount.position.copy(world(center, 0));
  mount.rotation.y = Math.atan2(tangent.x, -tangent.y);
  group.add(mount);
  const category = (object: THREE.Object3D, name: string) => { object.name = name; object.userData.category = name; return object; };
  /** 0.5.1: record the material kind so a Worker build can export buffers + kind. */
  const addPart = (mesh: THREE.Mesh, kind: MaterialKind | 'light' | 'label', name: string) => {
    mount.add(category(mesh, name));
    mesh.userData.materialKind = kind;
    return mesh;
  };
  // 0.4.11 pavement apron: the platform is deeper than narrow sidewalk bands, so its
  // outer edge used to stand directly on grass (a light slab reading as a loose board).
  // The apron fills from the kerb to past the platform edge at walking height and gets
  // its own vertical kerb, keeping every stop on continuous pavement.
  const apron = stopApronSpec(spec);
  const apronMesh = new THREE.Mesh(new THREE.BoxGeometry(apron.depth, apron.height, apron.length), material('sidewalk', quality));
  apronMesh.position.set(apron.margin / 2, apron.topY - apron.height / 2, 0);
  addPart(apronMesh, 'sidewalk', '站台铺装');
  const kerbMaterial = material('curb', quality);
  const outerKerb = new THREE.Mesh(new THREE.BoxGeometry(0.06, apron.height, apron.length), kerbMaterial);
  outerKerb.position.set(apron.depth - depth / 2 + 0.02, apron.topY - apron.height / 2, 0);
  addPart(outerKerb, 'curb', '站台铺装路缘');
  for (const z of [-apron.length / 2 + 0.03, apron.length / 2 - 0.03]) {
    const endKerb = new THREE.Mesh(new THREE.BoxGeometry(apron.depth, apron.height, 0.06), kerbMaterial);
    endKerb.position.set(apron.margin / 2, apron.topY - apron.height / 2, z);
    addPart(endKerb, 'curb', '站台铺装路缘');
  }
  const platform = new THREE.Mesh(new THREE.BoxGeometry(depth, spec.platformHeight, length), material('sidewalk', quality));
  // The bottom edge sits on the asphalt: a platform that floats 6 cm above the road
  // reads as a white board, which is exactly what 0.4.8 screenshots showed.
  platform.position.y = spec.platformBaseY + spec.platformHeight / 2;
  addPart(platform, 'sidewalk', '站台面');
  const poleHeight = spec.sign.poleHeight;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, poleHeight, 6), material('metal', quality));
  pole.position.set(depth / 2 - 0.18, spec.platformTopY + poleHeight / 2, length / 2 - 0.55); addPart(pole, 'metal', '站牌');
  const signText = terminal ? `${lineName} · 总站  ${stop.name}` : `${stop.line ?? lineName} · ${stop.sequence}  ${stop.name}`;
  // 0.5.1: in a Worker there is no document/canvas, so the plate is a bare plane that
  // records its text; the main thread rebuilds the real label from that description.
  const signMesh = labels === 'create' ? makeLabel(signText, 3.8, 0.95, { font: 40 }).mesh : new THREE.Mesh(new THREE.PlaneGeometry(3.8, 0.95));
  signMesh.position.set(depth / 2 - 0.18, spec.platformTopY + spec.sign.labelY, length / 2 - 0.55);
  signMesh.rotation.y = Math.PI / 2;
  signMesh.userData.label = signText; signMesh.userData.labelSize = [3.8, 0.95];
  addPart(signMesh, 'label', '站牌');
  // Canopy at every quality level: low keeps a one-piece roof on two posts, higher
  // levels add the four corner posts, back glass and lighting.
  const { canopy } = spec;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(canopy.roofWidth, canopy.roofThickness, canopy.roofLength), material('shelter', quality));
  roof.position.set(0.05, canopy.roofBottomY + canopy.roofThickness / 2, 0); addPart(roof, 'shelter', '站台顶棚');
  const postHeight = Math.max(0.4, canopy.roofBottomY - spec.platformTopY);
  const postXs = [-depth / 2 + 0.18, depth / 2 - 0.18];
  const postZs = canopy.postCount === 4 ? [-canopy.roofLength / 2 + 0.25, canopy.roofLength / 2 - 0.25] : [0];
  for (const x of postXs) for (const z of postZs) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(canopy.postSize, postHeight, canopy.postSize), material('metal', quality));
    post.position.set(x, spec.platformTopY + postHeight / 2, z);
    addPart(post, 'metal', '站台立柱');
  }
  if (spec.facade.backGlass) {
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.55, canopy.roofLength * 0.9), material('glass', quality));
    back.position.set(-depth / 2 + 0.08, spec.platformTopY + 1.55 / 2 + 0.2, 0); addPart(back, 'glass', '站台设施');
  }
  if (spec.facade.sideGlass) {
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(depth * 0.7, 1.4, 0.05), material('glass', quality));
    sideGlass.position.set(-0.1, spec.platformTopY + 1.4 / 2 + 0.2, -canopy.roofLength / 2 + 0.06); addPart(sideGlass, 'glass', '站台设施');
  }
  if (spec.facade.light) {
    const light = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 1.3), new THREE.MeshBasicMaterial({ color: 0xffe6ad }));
    light.position.set(0.05, canopy.roofBottomY - 0.08, 0); addPart(light, 'light', '站台设施');
  }
  // Bench: the low level keeps a simple board on two legs; higher levels use the
  // same board with the platform-depth offset that clears the shelter glass.
  const benchX = Math.min(0.62, depth / 2 - 0.5);
  const benchZ = terminal ? -1.2 : -0.3;
  const bench = new THREE.Mesh(new THREE.BoxGeometry(0.42, spec.bench.boardThickness, spec.bench.boardLength), material('shelter', quality));
  bench.position.set(benchX, spec.platformTopY + spec.bench.boardHeight, benchZ); addPart(bench, 'shelter', '候车座椅');
  for (const z of [benchZ - spec.bench.boardLength / 2 + 0.2, benchZ + spec.bench.boardLength / 2 - 0.2]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, spec.bench.boardHeight, 0.08), material('metal', quality));
    leg.position.set(benchX, spec.platformTopY + spec.bench.boardHeight / 2, z); addPart(leg, 'metal', '候车座椅');
  }
  if (white) addStopBayPaint(stop, heading, settings, white);
  return group;
}

/**
 * 0.5.5: stop audit metadata computed from the same part buffers the renderer uses.
 * After merging meshes by material the audit can no longer count individual meshes, so
 * the numbers are derived here from real vertex positions (no hardcoded heights).
 */
export interface StopAuditMeta {
  parts: Record<string, number>;
  platformBottomY: number | null;
  platformTopY: number | null;
  posts: number;
  postsGrounded: number;
}

let stopLightMaterial: THREE.MeshBasicMaterial | null = null;
function lightMaterial() {
  if (!stopLightMaterial) {
    stopLightMaterial = new THREE.MeshBasicMaterial({ color: 0xffe6ad });
    stopLightMaterial.userData.shared = true;
  }
  return stopLightMaterial;
}

function partBoundsY(part: StopPartData): { min: number; max: number } | null {
  if (!part.buffers) return null;
  const matrix = new THREE.Matrix4().fromArray(part.matrix);
  const point = new THREE.Vector3();
  let min = Number.POSITIVE_INFINITY, max = Number.NEGATIVE_INFINITY;
  const positions = part.buffers.positions;
  for (let index = 0; index < positions.length; index += 3) {
    point.set(positions[index], positions[index + 1], positions[index + 2]).applyMatrix4(matrix);
    if (point.y < min) min = point.y;
    if (point.y > max) max = point.y;
  }
  return Number.isFinite(min) ? { min, max } : null;
}

function auditStopParts(data: StopData): StopAuditMeta {
  const parts: Record<string, number> = {};
  const mountY = data.mountPosition[1] ?? 0;
  let platformBottomY: number | null = null, platformTopY: number | null = null;
  for (const part of data.parts) {
    parts[part.category] = (parts[part.category] ?? 0) + 1;
    if (part.category !== '站台面') continue;
    const bounds = partBoundsY(part);
    if (!bounds) continue;
    platformBottomY = Number((mountY + bounds.min).toFixed(4));
    platformTopY = Number((mountY + bounds.max).toFixed(4));
  }
  let posts = 0, postsGrounded = 0;
  for (const part of data.parts) {
    if (part.category !== '站台立柱') continue;
    posts += 1;
    const bounds = partBoundsY(part);
    if (!bounds || platformTopY === null) continue;
    const bottom = mountY + bounds.min;
    if (Math.abs(bottom - platformTopY) <= 0.05) postsGrounded += 1;
  }
  return { parts, platformBottomY, platformTopY, posts, postsGrounded };
}

/** 0.5.1: one stop part as transferable geometry + its local matrix (Worker output). */
export interface StopPartData {
  kind: MaterialKind | 'light' | 'label';
  category: string;
  buffers?: MeshBuffers;
  /** Local matrix relative to the stop mount, 16 floats. */
  matrix: number[];
  labelText?: string;
  labelSize?: [number, number];
}

export interface StopData {
  sequence: number;
  stopName: string;
  line: string;
  terminal: boolean;
  mountPosition: number[];
  mountRotationY: number;
  parts: StopPartData[];
}

/** Worker-safe: build a stop's geometry and hand back buffers + label descriptions. */
export function buildStopData(stop: ChunkData['stops'][number], heading: number, settings: QualitySettings, quality: QualityLevel, lineName: string): StopData {
  const group = buildStop(stop, heading, settings, quality, null, lineName, 'collect');
  const mount = group.children[0] as THREE.Group;
  const parts: StopPartData[] = [];
  for (const child of mount.children) {
    const mesh = child as THREE.Mesh;
    mesh.updateMatrix();
    const labelText = mesh.userData.label as string | undefined;
    if (labelText) {
      parts.push({
        kind: 'label', category: String(mesh.userData.category ?? '站牌'), matrix: mesh.matrix.toArray(),
        labelText, labelSize: mesh.userData.labelSize as [number, number] | undefined,
      });
    } else {
      parts.push({
        kind: mesh.userData.materialKind as StopPartData['kind'], category: String(mesh.userData.category ?? ''),
        buffers: buffersOf(mesh.geometry), matrix: mesh.matrix.toArray(),
      });
    }
  }
  return {
    sequence: stop.sequence, stopName: stop.name, line: stop.line ?? lineName, terminal: stopIsTerminal(stop.name),
    mountPosition: mount.position.toArray(), mountRotationY: mount.rotation.y, parts,
  };
}

/** Main thread: rebuild a stop from Worker buffers. Normals were already computed. */
export function stopFromData(data: StopData, quality: QualityLevel): THREE.Group {
  const group = new THREE.Group(); group.name = `bus stop ${data.sequence}`;
  // 0.5.5: one mesh per material kind instead of one per box; labels stay individual
  // (each carries its own canvas texture). Audit metadata comes from the same buffers.
  group.userData = {
    stopSequence: data.sequence, stopName: data.stopName, line: data.line, terminal: data.terminal,
    audit: auditStopParts(data),
  };
  const mount = new THREE.Group();
  mount.position.fromArray(data.mountPosition);
  mount.rotation.y = data.mountRotationY;
  group.add(mount);
  const byKind = new Map<string, THREE.BufferGeometry[]>();
  for (const part of data.parts) {
    if (part.kind === 'label') {
      const [width, height] = part.labelSize ?? [3.8, 0.95];
      const mesh = part.labelText === '__road_text__' ? roadText('公交 BUS') : makeLabel(part.labelText ?? '', width, height, { font: 40 }).mesh;
      mesh.name = part.category;
      mesh.userData.category = part.category;
      mesh.matrix.fromArray(part.matrix);
      mesh.matrix.decompose(mesh.position, mesh.quaternion, mesh.scale);
      mount.add(mesh);
      continue;
    }
    if (!part.buffers) continue;
    const geometry = new THREE.BufferGeometry();
    applyBuffers(geometry, part.buffers);
    geometry.applyMatrix4(new THREE.Matrix4().fromArray(part.matrix));
    const list = byKind.get(part.kind);
    if (list) list.push(geometry); else byKind.set(part.kind, [geometry]);
  }
  for (const [kind, geometries] of byKind) {
    const merged = geometries.length === 1 ? geometries[0] : mergeGeometries(geometries, false);
    if (geometries.length > 1) for (const geometry of geometries) geometry.dispose();
    if (!merged) continue;
    const mesh = kind === 'light'
      ? new THREE.Mesh(merged, lightMaterial())
      : new THREE.Mesh(merged, material(kind as MaterialKind, quality));
    mesh.name = `stop part ${kind}`;
    mesh.userData.materialKind = kind;
    mount.add(mesh);
  }
  return group;
}

/**
 * 0.5.5: merge the just-built stop groups of one detail layer by material kind, so a
 * layer with N stops costs six draw calls instead of N*7. Per-stop metadata groups stay
 * so `stopAudit()` can still name and measure every stop; label meshes are reparented
 * with their world transform kept.
 */
export function mergeStopGroups(groups: THREE.Group[], quality: QualityLevel): THREE.Group {
  const merged = new THREE.Group(); merged.name = 'merged stops';
  const byKind = new Map<string, { material: THREE.Material; geometries: THREE.BufferGeometry[] }>();
  for (const stop of groups) {
    stop.updateMatrixWorld(true);
    const meta = new THREE.Group(); meta.name = stop.name; meta.userData = stop.userData;
    merged.add(meta);
    const stale: THREE.BufferGeometry[] = [];
    const labels: THREE.Mesh[] = [];
    // Collect first: reparenting during traverse() would skip the remaining children.
    stop.traverse(child => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (mesh.userData.label || child.userData.category === '站牌') { labels.push(mesh); return; }
      const kind = mesh.userData.materialKind as string | undefined;
      if (!kind) return;
      const geometry = mesh.geometry.clone();
      geometry.applyMatrix4(mesh.matrixWorld);
      const materialForKind = mesh.material as THREE.Material;
      const entry = byKind.get(kind);
      if (entry) entry.geometries.push(geometry);
      else byKind.set(kind, { material: materialForKind, geometries: [geometry] });
      stale.push(mesh.geometry);
    });
    for (const mesh of labels) {
      const worldMatrix = mesh.matrixWorld.clone();
      mesh.removeFromParent();
      worldMatrix.decompose(mesh.position, mesh.quaternion, mesh.scale);
      meta.add(mesh);
    }
    for (const geometry of stale) geometry.dispose();
  }
  for (const [kind, entry] of byKind) {
    const mergedGeometry = entry.geometries.length === 1 ? entry.geometries[0] : mergeGeometries(entry.geometries, false);
    if (entry.geometries.length > 1) for (const geometry of entry.geometries) geometry.dispose();
    if (!mergedGeometry) continue;
    const mesh = new THREE.Mesh(mergedGeometry, entry.material);
    mesh.name = `merged stop part ${kind}`;
    mesh.userData.materialKind = kind;
    merged.add(mesh);
  }
  return merged;
}

function applyBuffers(geometry: THREE.BufferGeometry, buffers: MeshBuffers) {
  geometry.setAttribute('position', new THREE.BufferAttribute(buffers.positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(buffers.normals, 3));
  if (buffers.indices) geometry.setIndex(new THREE.BufferAttribute(buffers.indices, 1));
}

/** One InstancedMesh; `tints` are linear multipliers on the material colour, one per instance. */
function instancedMesh(geometry: THREE.BufferGeometry, meshMaterial: THREE.Material, matrices: THREE.Matrix4[], tints?: THREE.Color[]) {
  const mesh = new THREE.InstancedMesh(geometry, meshMaterial, matrices.length);
  matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
  mesh.instanceMatrix.needsUpdate = true;
  if (tints) {
    tints.forEach((tint, index) => mesh.setColorAt(index, tint));
    mesh.instanceColor!.needsUpdate = true;
  }
  return mesh;
}
export function buildFurniture(runs: Run[], stops: ChunkData['stops'], settings: QualitySettings, quality: QualityLevel, chunkKey = 'chunk') {
  const group = new THREE.Group(); group.name = 'street furniture';
  const plan = planStreetFurniture(runs, stops, quality, chunkKey);
  if (!plan.trees.length && !plan.lamps.length) return group;
  if (plan.trees.length) {
    // 0.9.x P0: high draws the 80-face crown that only ultra had (`treeDetail >= 1`), and
    // every tree above medium gets its own yaw, crown size and leaf tint so a row no longer
    // repeats one tree. The jitter is seeded by the chunk key, so a rebuilt chunk draws the
    // same trees; the crown only ever shrinks (0.84–1.00 of the planned radius), which is
    // what keeps the canopy out of the carriageway.
    const varied = settings.treeDetail >= 1;
    const random = mulberry32(hashString(`${chunkKey}|trees`));
    const trunkMatrices: THREE.Matrix4[] = [], crownMatrices: THREE.Matrix4[] = [], crownTints: THREE.Color[] = [];
    for (const spot of plan.trees) {
      const yaw = varied ? random() * Math.PI * 2 : 0;
      const size = varied ? 0.84 + random() * 0.16 : 1;
      const tall = varied ? 0.9 + random() * 0.2 : 1;
      const tint = new THREE.Color(1, 1, 1);
      if (varied) {
        // Linear multipliers on the leaf colour: brightness 0.74–1.14 and a warm/cool shift
        // (red 0.6–1.6 against blue 1.6–0.6) that reads as yellow-green to blue-green.
        const warm = random(), bright = 0.74 + random() * 0.4;
        tint.setRGB(bright * (0.6 + warm), bright, bright * (1.6 - warm));
      }
      const rotation = new THREE.Quaternion().setFromAxisAngle(UP, yaw);
      const crown = spot.crownRadius * size;
      trunkMatrices.push(new THREE.Matrix4().compose(new THREE.Vector3(spot.position.x, 1.2, -spot.position.y), rotation, new THREE.Vector3(1, 1, 1)));
      crownMatrices.push(new THREE.Matrix4().compose(new THREE.Vector3(spot.position.x, 2.55, -spot.position.y), rotation, new THREE.Vector3(crown, crown * tall, crown)));
      crownTints.push(tint);
    }
    group.add(instancedMesh(new THREE.CylinderGeometry(0.13, 0.2, 2.4, 5), material('tree', quality), trunkMatrices));
    group.add(instancedMesh(new THREE.IcosahedronGeometry(1, varied ? 1 : 0), material('leaf', quality), crownMatrices, varied ? crownTints : undefined));
  }
  if (plan.lamps.length) {
    const poleMatrices: THREE.Matrix4[] = [], armMatrices: THREE.Matrix4[] = [], headMatrices: THREE.Matrix4[] = [];
    plan.lamps.forEach(spot => {
      const towardRoad = spot.normal.clone().negate();
      const yaw = Math.atan2(towardRoad.y, towardRoad.x);
      const rotation = new THREE.Quaternion().setFromAxisAngle(UP, yaw);
      poleMatrices.push(new THREE.Matrix4().compose(new THREE.Vector3(spot.position.x, 3.55, -spot.position.y), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1)));
      if (settings.lampDetail >= 1) armMatrices.push(new THREE.Matrix4().compose(new THREE.Vector3(spot.position.x, 6.95, -spot.position.y), rotation, new THREE.Vector3(1, 1, 1)));
      headMatrices.push(new THREE.Matrix4().compose(new THREE.Vector3(spot.position.x, 6.9, -spot.position.y), rotation, new THREE.Vector3(1, 1, 1)));
    });
    group.add(instancedMesh(new THREE.CylinderGeometry(0.075, 0.11, 7.1, 6), material('lamp', quality), poleMatrices));
    if (settings.lampDetail >= 1) {
      const armGeometry = new THREE.BoxGeometry(1.2, 0.1, 0.12); armGeometry.translate(0.6, 0, 0);
      group.add(instancedMesh(armGeometry, material('lamp', quality), armMatrices));
    }
    const headGeometry = new THREE.BoxGeometry(0.9, 0.16, 0.3); headGeometry.translate(settings.lampDetail >= 1 ? 1.2 : 0, 0, 0);
    group.add(instancedMesh(headGeometry, material('lamp-head', quality), headMatrices));
  }
  return group;
}

/** 0.9.x P0: one texture tile is 4 × 4 window cells; a cell is one bay wide and one storey tall. */
const FACADE_BAY_M = 3.2;
const FACADE_FLOOR_M = 3.0;
const FACADE_TILE_CELLS = 4;

interface BuildingGeometry { walls: THREE.BufferGeometry; roof: THREE.BufferGeometry }

/**
 * 0.9.x P0: walls and roof as separate geometry. Wall UVs are measured in bays and storeys,
 * so one window cell covers about 3.2 m × 3.0 m; `ExtrudeGeometry`'s metre UVs with
 * `repeat(2, 2)` had squeezed the same 4×4 tile into 0.5 m (12.5 cm windows) and had put the
 * window texture on the roof as well. `unit` maps one whole facade image onto one wall face
 * (the `?facade=1` path). Every wall gets a whole number of bays and the whole building a
 * whole number of storeys, so no window is cut at a corner or at the parapet.
 */
function buildingGeometry(
  polygon: Array<{ x: number; y: number }>, height: number,
  uvMode: 'tile' | 'unit', cell: { x: number; y: number } | null,
): BuildingGeometry | null {
  if (polygon.length < 3 || !(height > 0)) return null;
  let area2 = 0;
  for (let index = 0; index < polygon.length; index++) {
    const a = polygon[index], b = polygon[(index + 1) % polygon.length];
    area2 += a.x * b.y - b.x * a.y;
  }
  if (!Number.isFinite(area2) || Math.abs(area2) < 1e-6) return null;
  // Outward normal of a counter-clockwise ring is to the right of the directed edge.
  const orientation = area2 > 0 ? 1 : -1;
  const floors = Math.max(1, Math.round(height / FACADE_FLOOR_M));
  const vEnd = uvMode === 'tile' ? floors / FACADE_TILE_CELLS : 1;
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], indices: number[] = [];
  for (let index = 0; index < polygon.length; index++) {
    const a = polygon[index], b = polygon[(index + 1) % polygon.length];
    const dx = b.x - a.x, dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    if (length < 1e-4) continue;
    // World space is (x, height, -y): the footprint's y points north.
    const nx = (dy / length) * orientation, nz = (dx / length) * orientation;
    const bays = Math.max(1, Math.round(length / FACADE_BAY_M));
    const uEnd = uvMode === 'tile' ? bays / FACADE_TILE_CELLS : 1;
    const base = positions.length / 3;
    positions.push(a.x, 0, -a.y, b.x, 0, -b.y, b.x, height, -b.y, a.x, height, -a.y);
    for (let repeat = 0; repeat < 4; repeat++) normals.push(nx, 0, nz);
    const u0 = cell ? cell.x * 0.5 : 0, v0 = cell ? cell.y * 0.5 : 0;
    const scale = cell ? 0.5 : 1;
    uvs.push(u0, v0, u0 + uEnd * scale, v0, u0 + uEnd * scale, v0 + vEnd * scale, u0, v0 + vEnd * scale);
    // Triangle (A, B, B_top) faces (dy, 0, dx) in world space; flip it on a clockwise ring.
    if (orientation > 0) indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    else indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
  }
  if (!indices.length) return null;
  const walls = new THREE.BufferGeometry();
  walls.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  walls.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  walls.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  walls.setIndex(indices);
  const shape = new THREE.Shape();
  polygon.forEach((point, index) => index ? shape.lineTo(point.x, point.y) : shape.moveTo(point.x, point.y));
  const roof = new THREE.ShapeGeometry(shape);
  roof.rotateX(-Math.PI / 2);
  roof.translate(0, height, 0);
  return { walls, roof };
}
/** Pin every UV of a roof to one texel, so the roof renders flat whatever the wall texture is. */
function pinRoofUv(roof: THREE.BufferGeometry, uv: number): THREE.BufferGeometry {
  const attribute = roof.getAttribute('uv');
  for (let index = 0; index < attribute.count; index++) attribute.setXY(index, uv, uv);
  return roof;
}
function buildBuildings(buildings: BuildingBlock[], quality: QualityLevel, excluded: Set<string>, sink?: MeshSink, variantMode: 'near' | 'far' = 'near', nameTag = '') {
  const walls = new Map<MaterialKind, THREE.BufferGeometry[]>();
  const roofs: THREE.BufferGeometry[] = [];
  // 0.9.x P0 (draw gate): a separate roof batch cost one draw call per chunk that has
  // buildings, which pushed the worst overview past its 80-call budget. On the default path
  // the roof rides in its wall mesh with every UV pinned to one wall-base texel, so it stays
  // flat, never shows a window and costs nothing. `?facade=1` keeps its own roof batch: its
  // atlas has no guaranteed flat texel.
  const foldRoof = !facadeMode;
  const roofUv = 0.5 / QUALITY[quality].textureSize;
  for (const building of buildings) {
    if (excluded.has(building.id) || building.polygon.length < 3) continue;
    try {
      // 0.8.x A v2: each near building samples one of the 2×2 variant cells; far batches and
      // the default window texture tile instead.
      const variant = hashString(building.id) % FACADE_VARIANTS;
      const atlas = facadeMode && variantMode === 'near';
      const built = buildingGeometry(building.polygon, building.height, facadeMode ? 'unit' : 'tile', atlas ? { x: variant % 2, y: Math.floor(variant / 2) } : null);
      if (!built) continue;
      const kind = buildingColor(building.id);
      if (!walls.has(kind)) walls.set(kind, []);
      walls.get(kind)!.push(built.walls);
      if (foldRoof) walls.get(kind)!.push(pinRoofUv(built.roof, roofUv)); else roofs.push(built.roof);
    } catch (error) { console.warn(`Skipped invalid building ${building.id}`, error); }
  }
  const group = new THREE.Group(); group.name = 'buildings';
  for (const [kind, geometries] of walls) {
    const mesh = mergeMeshList(geometries, kind, quality, `buildings${nameTag} ${kind}`, sink);
    if (mesh) { mesh.material = buildingMaterial(kind, quality); group.add(mesh); }
  }
  const roofMesh = mergeMeshList(roofs, 'roof', quality, `building roofs${nameTag}`, sink);
  if (roofMesh) group.add(roofMesh);
  return group;
}
/**
 * 0.4.20 W66-3: the buildings beside the terminal were extruded flat-coloured footprints.
 * From the 6 m follow camera the nearest ones fill about a third of the frame as blank
 * beige walls. Keep the same massing, but cut a horizontal window band into every near
 * facade (3 m spacing, 0.22 m tall, 0.16 m proud of the wall) so the silhouette reads as a
 * building rather than an unfinished box. "Near" is bounded by the terminal stop so the
 * detail cost stays local; distant blocks keep their cheaper flat walls.
 */
export interface FacadeNear { x: number; y: number; radiusM: number }
export interface WindowBandPlan { buildingId: string; levels: number[] }

/** Distance from `near` to an axis-aligned footprint box; 0 when the point is inside it. */
function nearDistance(polygon: Array<{ x: number; y: number }>, near: FacadeNear): number {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const point of polygon) {
    if (point.x < minX) minX = point.x;
    if (point.x > maxX) maxX = point.x;
    if (point.y < minY) minY = point.y;
    if (point.y > maxY) maxY = point.y;
  }
  const dx = Math.max(minX - near.x, 0, near.x - maxX);
  const dy = Math.max(minY - near.y, 0, near.y - maxY);
  return Math.hypot(dx, dy);
}

/** Pure band schedule: which near buildings get a band and at what heights. */
export function planWindowBands(buildings: readonly BuildingBlock[], excluded: ReadonlySet<string>, near: FacadeNear | null): WindowBandPlan[] {
  if (!near) return [];
  const plan: WindowBandPlan[] = [];
  for (const building of buildings) {
    if (excluded.has(building.id) || building.polygon.length < 3) continue;
    if (nearDistance(building.polygon, near) > near.radiusM) continue;
    const levels: number[] = [];
    if (building.height < 4.5) {
      // A kiosk still needs a seam rather than one blank cube.
      levels.push(Math.max(1, building.height * 0.6));
    } else {
      for (let level = 3; level <= building.height - 1.2; level += 3) levels.push(level);
    }
    if (!levels.length) continue;
    plan.push({ buildingId: building.id, levels: levels.slice(0, 12) });
  }
  return plan;
}

function bandGeometry(polygon: Array<{ x: number; y: number }>, heightM: number): THREE.BufferGeometry | null {
  let cx = 0, cy = 0;
  for (const point of polygon) { cx += point.x; cy += point.y; }
  cx /= polygon.length; cy /= polygon.length;
  let radius = 0.5;
  for (const point of polygon) radius = Math.max(radius, Math.hypot(point.x - cx, point.y - cy));
  // Keep the band 0.16 m proud of the wall regardless of building size.
  const scale = (radius + 0.16) / radius;
  try {
    const shape = new THREE.Shape();
    polygon.forEach((point, index) => {
      const x = cx + (point.x - cx) * scale, y = cy + (point.y - cy) * scale;
      if (index) shape.lineTo(x, y); else shape.moveTo(x, y);
    });
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.22, bevelEnabled: false, curveSegments: 1 });
    geometry.rotateX(-Math.PI / 2);
    geometry.translate(0, heightM, 0);
    return geometry;
  } catch { return null; }
}

export function buildNearWindowBands(
  buildings: readonly BuildingBlock[], excluded: ReadonlySet<string>, near: FacadeNear | null,
): { mesh: THREE.Mesh | null; nearBuildings: number; banded: number; bands: number } {
  const plan = planWindowBands(buildings, excluded, near);
  if (!plan.length) return { mesh: null, nearBuildings: 0, banded: 0, bands: 0 };
  const byId = new Map(buildings.map(building => [building.id, building]));
  const geometries: THREE.BufferGeometry[] = [];
  let bands = 0;
  for (const item of plan) {
    const building = byId.get(item.buildingId);
    if (!building) continue;
    for (const level of item.levels) {
      const geometry = bandGeometry(building.polygon, level);
      if (geometry) { geometries.push(geometry); bands += 1; }
    }
  }
  if (!geometries.length) return { mesh: null, nearBuildings: plan.length, banded: 0, bands: 0 };
  const merged = mergeGeometries(geometries, false);
  for (const geometry of geometries) geometry.dispose();
  if (!merged) return { mesh: null, nearBuildings: plan.length, banded: 0, bands: 0 };
  const mesh = new THREE.Mesh(merged, new THREE.MeshLambertMaterial({ color: 0x2f3a40 }));
  mesh.name = '近景窗带';
  return { mesh, nearBuildings: plan.length, banded: plan.length, bands };
}

function buildingColor(id: string) {
  let hash = 0; for (const character of id) hash = (hash * 31 + character.charCodeAt(0)) | 0;
  return (['building-a', 'building-b', 'building-c'] as const)[Math.abs(hash) % 3];
}

/**
 * Render-free surface inventory for the 5 m cross-section gate. Runs the exact builders the
 * scene uses (road quads, junction fan/stub/hull/base, sidewalks and kerbs) and records every
 * flat piece with its height and way id, so the audit cannot drift from what is drawn.
 */
function polygonContains(points: Array<{ x: number; y: number }>, x: number, y: number) {
  let hit = false;
  for (let index = 0, previous = points.length - 1; index < points.length; previous = index++) {
    const a = points[index], b = points[previous];
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

function segmentsIntersect(a1: { x: number; y: number }, a2: { x: number; y: number }, b1: { x: number; y: number }, b2: { x: number; y: number }) {
  const cross = (o: { x: number; y: number }, p: { x: number; y: number }, q: { x: number; y: number }) => (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x);
  const d1 = cross(b1, b2, a1), d2 = cross(b1, b2, a2), d3 = cross(a1, a2, b1), d4 = cross(a1, a2, b2);
  return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0));
}

function asphalBlocker(pieces: RecordedPiece[]): PieceBlocker {
  const boxes = pieces.map(piece => {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const point of piece.points) {
      if (point.x < minX) minX = point.x;
      if (point.x > maxX) maxX = point.x;
      if (point.y < minY) minY = point.y;
      if (point.y > maxY) maxY = point.y;
    }
    return { piece, minX, minY, maxX, maxY };
  });
  return (points) => {
    const samples = [...points];
    for (let index = 0; index < points.length; index++) {
      const next = points[(index + 1) % points.length];
      samples.push({ x: (points[index].x + next.x) / 2, y: (points[index].y + next.y) / 2 });
    }
    samples.push({ x: points.reduce((sum, point) => sum + point.x, 0) / points.length, y: points.reduce((sum, point) => sum + point.y, 0) / points.length });
    let edgesCross = false;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const point of points) {
      if (point.x < minX) minX = point.x;
      if (point.x > maxX) maxX = point.x;
      if (point.y < minY) minY = point.y;
      if (point.y > maxY) maxY = point.y;
    }
    for (const box of boxes) {
      if (box.maxX < minX || box.minX > maxX || box.maxY < minY || box.minY > maxY) continue;
      if (samples.some(sample => polygonContains(box.piece.points, sample.x, sample.y))) return true;
      if (box.piece.points.some(point => polygonContains(points, point.x, point.y))) return true;
      // A long strip can cross a road in a thin sliver that misses every sample: test edges too.
      for (let a = 0; a < points.length && !edgesCross; a++) {
        const a1 = points[a], a2 = points[(a + 1) % points.length];
        for (let b = 0; b < box.piece.points.length; b++) {
          const b1 = box.piece.points[b], b2 = box.piece.points[(b + 1) % box.piece.points.length];
          if (segmentsIntersect(a1, a2, b1, b2)) { edgesCross = true; break; }
        }
      }
      if (edgesCross) return true;
    }
    return false;
  };
}

export function collectChunkSurfacePieces(data: ChunkData, quality: QualityLevel): RecordedPiece[] {
  const settings = QUALITY[quality];
  const pieces: RecordedPiece[] = [];
  const network = buildNetwork(data.roads);
  const roadPieces: RecordedPiece[] = [];
  buildRoadSurface(network, new MeshBuilder(piece => roadPieces.push(piece), 'asphalt'), new MeshBuilder(piece => roadPieces.push(piece), 'base'));
  pieces.push(...roadPieces);
  const blocked = asphalBlocker(roadPieces);
  const [gx, gy] = data.key.split(',').map(Number);
  const clip = { minX: gx * 500, maxX: (gx + 1) * 500, minY: gy * 500, maxY: (gy + 1) * 500 };
  const runs = buildRuns(network);
  const sidewalk = new MeshBuilder(piece => pieces.push(piece), 'sidewalk');
  const curb = new MeshBuilder(piece => pieces.push(piece), 'curb');
  for (const run of runs) buildSidewalks(run, settings, sidewalk, curb, blocked, clip);
  return pieces;
}

/** 0.5.1: one place for the clearRect building filter, shared by both build paths. */
function clearedBuildings(buildings: BuildingBlock[], clearRect: { minX: number; maxX: number; minY: number; maxY: number } | null) {
  if (!clearRect) return buildings;
  return buildings.filter(building => {
    const xs = building.polygon.map(point => point.x);
    const ys = building.polygon.map(point => point.y);
    const overlaps = Math.max(...xs) >= clearRect.minX && Math.min(...xs) <= clearRect.maxX
      && Math.max(...ys) >= clearRect.minY && Math.min(...ys) <= clearRect.maxY;
    return !overlaps;
  });
}

/**
 * 0.5.1 M2: the geometry-heavy body of one chunk as plain buffers. Everything here is
 * Worker-safe (Three.js math only, no DOM, no materials). `buildChunkDetails` and the
 * Worker both call this, so the shipped geometry cannot drift between the two paths.
 */
export function buildChunkGeometryInto(
  data: ChunkData, quality: QualityLevel, landmarkIds: ReadonlySet<string>,
  detail: 'full' | 'medium', clearRect: { minX: number; maxX: number; minY: number; maxY: number } | null,
  stopHeadings: ReadonlyMap<string, number>, sink: MeshSink,
  terminalServiceZone: TerminalServiceZone | null = null,
): { runs: Run[] } {
  const settings = QUALITY[quality];
  const network = buildNetwork(data.roads);
  const roadPieces: RecordedPiece[] = [];
  const asphalt = new MeshBuilder(piece => roadPieces.push(piece), 'asphalt');
  const junctionBase = new MeshBuilder(piece => roadPieces.push(piece), 'base');
  buildRoadSurface(network, asphalt, junctionBase);
  mergeInto(asphalt, 'asphalt', quality, 'road surface', sink);
  mergeInto(junctionBase, 'asphalt-base', quality, 'junction base', sink);
  const blocked = asphalBlocker(roadPieces);
  const [gx, gy] = data.key.split(',').map(Number);
  const clip = { minX: gx * 500, maxX: (gx + 1) * 500, minY: gy * 500, maxY: (gy + 1) * 500 };
  const runs = buildRuns(network);
  const sidewalk = new MeshBuilder(), curb = new MeshBuilder(), white = new MeshBuilder(), yellow = new MeshBuilder();
  for (const run of runs) buildSidewalks(run, settings, sidewalk, curb, blocked, clip);
  const marking = markingSpec();
  const junctionHulls = [...network.junctions.values()].map(junction => junction.hull);
  for (const run of runs) buildMarkings(run, settings, marking, junctionHulls, white, yellow);
  // Bus-stop bay paint belongs to this geometry batch; the stop bodies themselves need
  // canvas textures, so they stay wherever buildChunkDetails is composed.
  for (const stop of data.stops) addStopBayPaint(stop, stopHeadings.get(stop.id) ?? 0, settings, white);
  // 0.7.2: the terminal apron gets its own named batches so the browser audit can prove
  // the kerb/pavement/edge lines exist without counting every sidewalk in the chunk.
  if (terminalServiceZone) {
    const serviceWalk = new MeshBuilder(), serviceCurb = new MeshBuilder(), serviceWhite = new MeshBuilder();
    buildTerminalServiceEdges(runs, terminalServiceZone, settings, { sidewalk: serviceWalk, curb: serviceCurb, white: serviceWhite }, blocked, clip);
    for (const [builder, kind, name] of [[serviceWalk, 'sidewalk', 'terminal service sidewalks'], [serviceCurb, 'curb', 'terminal service kerbs'], [serviceWhite, 'white', 'terminal service edge lines']] as const) {
      mergeInto(builder, kind, quality, name, sink);
    }
  }
  for (const [builder, kind, name] of [[sidewalk, 'sidewalk', 'sidewalks'], [curb, 'curb', 'kerbs'], [white, 'white', 'lane markings'], [yellow, 'yellow', 'centre line']] as const) {
    mergeInto(builder, kind, quality, name, sink);
  }
  // 0.9.x P0: buildings are resident in every chunk, so the city exists beyond the near ring.
  // The near layer re-draws the same footprints with the near material; the base batch skips a
  // chunk while its near layer is attached (scene.rebuildBaseBatches), so nothing double-draws.
  buildBuildings(clearedBuildings(data.buildings, clearRect), quality, new Set(landmarkIds), sink, detail === 'full' ? 'near' : 'far', detail === 'full' ? '' : ' far');
  return { runs };
}

/**
 * 0.5.1 M2: the texture-bearing part of a full-detail chunk (stop bodies, near-facade
 * window bands, furniture). It stays on the main thread in both build paths; the Worker
 * only carries geometry. `runs` comes from buildChunkGeometryInto so the two never drift.
 */
export function buildChunkExtras(
  data: ChunkData, runs: Run[], quality: QualityLevel, landmarkIds: ReadonlySet<string>,
  stopGroups: THREE.Group[],
  clearRect: { minX: number; maxX: number; minY: number; maxY: number } | null,
  facadeNear: FacadeNear | null,
) {
  const settings = QUALITY[quality];
  const group = new THREE.Group(); group.name = `street extras ${data.key}`;
  const stopsMs = 0;
  const facadeStarted = performance.now();
  const buildings = clearedBuildings(data.buildings, clearRect);
  const facades = buildNearWindowBands(buildings, new Set(landmarkIds), facadeNear);
  if (facades.mesh) group.add(facades.mesh);
  const facadeMs = performance.now() - facadeStarted;
  group.userData.facade = { nearBuildings: facades.nearBuildings, banded: facades.banded, bands: facades.bands };
  for (const stopGroup of stopGroups) group.add(stopGroup);
  const furnitureStarted = performance.now();
  group.add(buildFurniture(runs, data.stops, settings, quality, data.key));
  recordExtrasDetail(stopsMs, facadeMs, performance.now() - furnitureStarted);
  return group;
}

/** Extras only, for the Worker path: rebuilds the network here so the Worker never has
 *  to serialise its junction/run graph. Full-detail chunks are the few around the bus. */
export function buildChunkExtrasForData(
  data: ChunkData, quality: QualityLevel, landmarkIds: ReadonlySet<string>, stopGroups: THREE.Group[],
  clearRect: { minX: number; maxX: number; minY: number; maxY: number } | null, facadeNear: FacadeNear | null,
) {
  const network = buildNetwork(data.roads);
  return buildChunkExtras(data, buildRuns(network), quality, landmarkIds, stopGroups, clearRect, facadeNear);
}

/**
 * 0.5.4 M2: buildings only, as plain buffers, for the additive near layer. The base
 * chunk already carries the buildings, so this layer re-draws the same footprints with the near
 * material and the scene skips the base pieces while it is attached. Worker-safe (no DOM, no
 * materials).
 */
export function buildChunkBuildingsInto(
  data: ChunkData, quality: QualityLevel, landmarkIds: ReadonlySet<string>,
  clearRect: { minX: number; maxX: number; minY: number; maxY: number } | null, sink: MeshSink,
) {
  buildBuildings(clearedBuildings(data.buildings, clearRect), quality, new Set(landmarkIds), sink, 'far');
}

/**
 * 0.5.4 M2: the main-thread fallback for the near layer (same children as the Worker
 * path: buildings, stop bodies, window bands, furniture). No carriageway geometry.
 */
export function buildChunkDetailLayer(
  data: ChunkData, quality: QualityLevel, landmarkIds: ReadonlySet<string>,
  stopHeadings: ReadonlyMap<string, number> = new Map(), lineName = 'M288',
  skipStops: ReadonlySet<string> = new Set(),
  clearRect: { minX: number; maxX: number; minY: number; maxY: number } | null = null,
  facadeNear: FacadeNear | null = null,
) {
  const group = new THREE.Group(); group.name = `street detail layer ${data.key}`;
  const buildings = buildBuildings(clearedBuildings(data.buildings, clearRect), quality, new Set(landmarkIds));
  while (buildings.children.length) group.add(buildings.children[0]);
  const settings = QUALITY[quality];
  const stopGroups = data.stops
    .filter(stop => !skipStops.has(stop.id))
    .map(stop => buildStop(stop, stopHeadings.get(stop.id) ?? 0, settings, quality, null, lineName));
  const network = buildNetwork(data.roads);
  const extras = buildChunkExtras(data, buildRuns(network), quality, landmarkIds, [], clearRect, facadeNear);
  group.userData.facade = extras.userData.facade;
  while (extras.children.length) group.add(extras.children[0]);
  if (stopGroups.length) group.add(mergeStopGroups(stopGroups, quality));
  return group;
}

export function buildChunkDetails(data: ChunkData, quality: QualityLevel, landmarkIds: Set<string>, stopHeadings: Map<string, number> = new Map(), detail: 'full' | 'medium' = 'full', lineName = 'M288', skipStops: ReadonlySet<string> = new Set(), clearRect: { minX: number; maxX: number; minY: number; maxY: number } | null = null, facadeNear: FacadeNear | null = null, terminalServiceZone: TerminalServiceZone | null = null) {
  const group = new THREE.Group(); group.name = `street details ${data.key}`;
  // 0.5.1: geometry comes through the shared buffer path even on the main thread, so the
  // Worker path and this path build the exact same vertices and normals.
  const meshes: MeshData[] = [];
  const { runs } = buildChunkGeometryInto(data, quality, landmarkIds, detail, clearRect, stopHeadings, mesh => meshes.push(mesh), terminalServiceZone);
  for (const mesh of meshes) group.add(meshFromBuffers(mesh, quality));
  if (detail === 'full') {
    const settings = QUALITY[quality];
    const stopGroups = data.stops
      .filter(stop => !skipStops.has(stop.id))
      .map(stop => buildStop(stop, stopHeadings.get(stop.id) ?? 0, settings, quality, null, lineName));
    const extras = buildChunkExtras(data, runs, quality, landmarkIds, stopGroups, clearRect, facadeNear);
    group.userData.facade = extras.userData.facade;
    while (extras.children.length) group.add(extras.children[0]);
  }
  return group;
}
