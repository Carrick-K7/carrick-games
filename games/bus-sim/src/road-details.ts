import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { BuildingBlock, ChunkData, RoadSegment } from './data';
import type { QualityLevel } from './quality';
import { QUALITY } from './quality';
import { makeLabel } from './labels';

type MaterialKind = 'asphalt' | 'sidewalk' | 'curb' | 'white' | 'yellow' | 'building-a' | 'building-b' | 'building-c' | 'shelter' | 'glass' | 'metal' | 'tree' | 'leaf' | 'lamp' | 'lamp-head';
const COLORS: Record<MaterialKind, number> = {
  asphalt: 0x3d484d, sidewalk: 0xb9b8ae, curb: 0xd5d1c3, white: 0xf1f3e8, yellow: 0xe3b63c,
  'building-a': 0xb8ad9b, 'building-b': 0xc9beaa, 'building-c': 0x9ba5a4, shelter: 0x295369, glass: 0x8cc6d4, metal: 0x394e58,
  tree: 0x5b4631, leaf: 0x436f3b, lamp: 0x2e3d43, 'lamp-head': 0xf4e2a1,
};
let buildingTextureCache: THREE.CanvasTexture | null = null;
function buildingTexture() {
  if (buildingTextureCache) return buildingTextureCache;
  const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 128;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#d7cfc1'; context.fillRect(0, 0, 128, 128);
  for (let row = 0; row < 4; row++) for (let column = 0; column < 4; column++) {
    const x = 10 + column * 30, y = 9 + row * 29;
    context.fillStyle = row % 2 ? '#51636a' : '#3d5660';
    context.fillRect(x, y, 18, 15);
    context.fillStyle = '#b7c9c9'; context.fillRect(x + 2, y + 2, 5, 1);
  }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping; texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(2, 2);
  texture.userData.shared = true;
  buildingTextureCache = texture; return texture;
}
function material(kind: MaterialKind, quality: QualityLevel) {
  const color = COLORS[kind];
  if (kind === 'glass') return quality === 'low' || quality === 'medium' ? new THREE.MeshLambertMaterial({ color, transparent: true, opacity: 0.36 }) : new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.42, metalness: 0.3, roughness: 0.2 });
  if (quality === 'high' || quality === 'ultra') {
    const map = kind.startsWith('building-') ? buildingTexture() : null;
    return new THREE.MeshStandardMaterial({ color: map ? 0xffffff : color, map, roughness: kind === 'asphalt' ? 0.94 : 0.68, metalness: kind === 'metal' || kind === 'lamp' ? 0.45 : 0.04 });
  }
  return new THREE.MeshLambertMaterial({ color });
}

class StripBuilder {
  readonly positions: number[] = [];
  readonly indices: number[] = [];
  quad(a: THREE.Vector3, b: THREE.Vector3, offset: number, width: number, y: number) {
    const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
    if (length < 0.001) return;
    const nx = -dz / length * width / 2, nz = dx / length * width / 2;
    const index = this.positions.length / 3;
    this.positions.push(a.x + nx, y, a.z + nz, a.x - nx, y, a.z - nz, b.x + nx, y, b.z + nz, b.x - nx, y, b.z - nz);
    this.indices.push(index, index + 1, index + 2, index + 2, index + 1, index + 3);
  }
  build() {
    if (!this.positions.length) return null;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setIndex(this.indices); geometry.computeVertexNormals(); return geometry;
  }
}
function pointAt(segment: RoadSegment, t: number, offset: number) {
  const x = segment.a.x + (segment.b.x - segment.a.x) * t, y = segment.a.y + (segment.b.y - segment.a.y) * t;
  const dx = segment.b.x - segment.a.x, dy = segment.b.y - segment.a.y, length = Math.hypot(dx, dy) || 1;
  return new THREE.Vector3(x + (-dy / length) * offset, 0, -(y + (dx / length) * offset));
}
function addSegmentQuad(builder: StripBuilder, segment: RoadSegment, offset: number, width: number, y: number) {
  const a = pointAt(segment, 0, offset), b = pointAt(segment, 1, offset);
  builder.quad(a, b, 0, width, y);
}
function addDashes(builder: StripBuilder, segment: RoadSegment, offset: number, width: number, y: number) {
  const length = Math.hypot(segment.b.x - segment.a.x, segment.b.y - segment.a.y);
  const dash = 3.6, gap = 4.2;
  for (let distance = 1; distance < length; distance += dash + gap) {
    const t0 = distance / length, t1 = Math.min(1, (distance + dash) / length);
    const a = pointAt(segment, t0, offset), b = pointAt(segment, t1, offset);
    builder.quad(a, b, 0, width, y);
  }
}
function buildingColor(id: string) {
  let hash = 0; for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return (['building-a', 'building-b', 'building-c'] as const)[Math.abs(hash) % 3];
}
function buildBuildings(buildings: BuildingBlock[], quality: QualityLevel, excluded: Set<string>) {
  const groups = new Map<MaterialKind, THREE.BufferGeometry[]>();
  for (const building of buildings) {
    if (excluded.has(building.id) || building.polygon.length < 3) continue;
    try {
      const shape = new THREE.Shape();
      building.polygon.forEach((point, index) => index ? shape.lineTo(point.x, point.y) : shape.moveTo(point.x, point.y));
      const geometry = new THREE.ExtrudeGeometry(shape, { depth: building.height, bevelEnabled: false, curveSegments: 1 });
      geometry.rotateX(-Math.PI / 2);
      const kind = buildingColor(building.id);
      if (!groups.has(kind)) groups.set(kind, []);
      groups.get(kind)!.push(geometry);
    } catch (error) { console.warn(`Skipped invalid building ${building.id}`, error); }
  }
  const group = new THREE.Group(); group.name = 'buildings';
  for (const [kind, geometries] of groups) {
    const merged = mergeGeometries(geometries, false); geometries.forEach(geometry => geometry.dispose());
    if (merged) group.add(new THREE.Mesh(merged, material(kind, quality)));
  }
  return group;
}
function stopGroup(stop: ChunkData['stops'][number], quality: QualityLevel, heading: number) {
  const group = new THREE.Group(); group.name = `bus stop ${stop.sequence}`;
  group.position.set(stop.x, 0, -stop.y); group.rotation.y = Math.atan2(Math.cos(heading), -Math.sin(heading));
  const platform = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.16, 2.1), material('sidewalk', quality));
  platform.position.set(4.0, 0.16, 0); group.add(platform);
  const curb = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.18, 0.16), material('curb', quality));
  curb.position.set(4.0, 0.17, -1.02); group.add(curb);
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.4, 0.12), material('metal', quality)); post.position.set(6.7, 1.4, -0.65); group.add(post);
  const sign = makeLabel(`M288 · ${stop.sequence}  ${stop.name}`, 4.2, 1.05, { font: 38 });
  sign.mesh.position.set(6.7, 3.0, -0.65); group.add(sign.mesh);
  if (quality !== 'low') {
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.16, 2.0), material('shelter', quality)); roof.position.set(3.7, 2.8, 0); group.add(roof);
    for (const x of [1.9, 5.5]) { const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.65, 0.1), material('metal', quality)); pillar.position.set(x, 1.45, -0.9); group.add(pillar); }
    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.55, 0.45), material('shelter', quality)); bench.position.set(3.7, 0.52, -0.65); group.add(bench);
    const back = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.5, 0.07), material('glass', quality)); back.position.set(3.7, 1.55, -1.02); group.add(back);
  }
  return group;
}
function buildFurniture(roads: RoadSegment[], quality: QualityLevel) {
  const settings = QUALITY[quality];
  const group = new THREE.Group(); group.name = 'street furniture';
  const lampPositions: THREE.Vector3[] = [], treePositions: THREE.Vector3[] = [];
  for (const [index, road] of roads.entries()) {
    if (road.width < 5) continue;
    const length = Math.hypot(road.b.x - road.a.x, road.b.y - road.a.y);
    if (length < 8) continue;
    if (index % settings.lampStride === 0) lampPositions.push(pointAt(road, 0.5, road.width / 2 + 1.7).setY(0));
    if (index % settings.treeStride === 0) treePositions.push(pointAt(road, 0.22, -(road.width / 2 + 3.2)).setY(0));
    if (lampPositions.length > 28 && treePositions.length > 32) break;
  }
  if (lampPositions.length) {
    const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.075, 0.11, 7.2, 6), material('lamp', quality), lampPositions.length);
    const head = new THREE.InstancedMesh(new THREE.BoxGeometry(1.1, 0.16, 0.28), material('lamp-head', quality), lampPositions.length);
    const matrix = new THREE.Matrix4();
    lampPositions.forEach((position, index) => { matrix.makeTranslation(position.x, 3.6, position.z); pole.setMatrixAt(index, matrix); matrix.makeTranslation(position.x, 7.2, position.z); head.setMatrixAt(index, matrix); });
    group.add(pole, head);
  }
  if (treePositions.length) {
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.22, 2.8, 5), material('tree', quality), treePositions.length);
    const crown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.4, quality === 'ultra' ? 1 : 0), material('leaf', quality), treePositions.length);
    const matrix = new THREE.Matrix4();
    treePositions.forEach((position, index) => {
      const scale = 0.82 + (index % 5) * 0.06;
      matrix.compose(new THREE.Vector3(position.x, 1.4 * scale, position.z), new THREE.Quaternion(), new THREE.Vector3(scale, scale, scale)); trunk.setMatrixAt(index, matrix);
      matrix.compose(new THREE.Vector3(position.x, 3.0 * scale, position.z), new THREE.Quaternion(), new THREE.Vector3(scale * 1.15, scale, scale * 1.15)); crown.setMatrixAt(index, matrix);
    });
    group.add(trunk, crown);
  }
  return group;
}

export function buildChunkDetails(data: ChunkData, quality: QualityLevel, landmarkIds: Set<string>, stopHeadings: Map<string, number> = new Map()) {
  const group = new THREE.Group(); group.name = `street details ${data.key}`;
  const roadGeometries = new Map<string, THREE.BufferGeometry[]>();
  const sidewalkGeometries: THREE.BufferGeometry[] = [], curbGeometries: THREE.BufferGeometry[] = [];
  const white = new StripBuilder(), yellow = new StripBuilder();
  for (const road of data.roads) {
    const dx = road.b.x - road.a.x, dy = road.b.y - road.a.y, length = Math.hypot(dx, dy);
    if (length < 0.01) continue;
    const nx = -dy / length * road.width / 2, ny = dx / length * road.width / 2;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([
      road.a.x + nx, 0, -(road.a.y + ny), road.a.x - nx, 0, -(road.a.y - ny),
      road.b.x + nx, 0, -(road.b.y + ny), road.b.x - nx, 0, -(road.b.y - ny),
    ], 3));
    geometry.setIndex([0, 1, 2, 2, 1, 3]); geometry.computeVertexNormals();
    if (!roadGeometries.has(road.highway)) roadGeometries.set(road.highway, []);
    roadGeometries.get(road.highway)!.push(geometry);
    if (quality !== 'low' && ['primary', 'secondary', 'tertiary'].includes(road.highway)) {
      const mid = { x: (road.a.x + road.b.x) / 2, y: (road.a.y + road.b.y) / 2 };
      const nx = -dy / length, ny = dx / length;
      for (const side of [-1, 1]) {
        const sidewalk = new THREE.BoxGeometry(length + 0.25, 0.12, 1.8);
        sidewalk.applyMatrix4(new THREE.Matrix4().makeRotationY(Math.atan2(dy, dx)).setPosition(mid.x + nx * side * (road.width / 2 + 1.3), 0.12, -(mid.y + ny * side * (road.width / 2 + 1.3))));
        sidewalkGeometries.push(sidewalk);
        const curb = new THREE.BoxGeometry(length + 0.25, 0.22, 0.14);
        curb.applyMatrix4(new THREE.Matrix4().makeRotationY(Math.atan2(dy, dx)).setPosition(mid.x + nx * side * (road.width / 2 + 0.08), 0.12, -(mid.y + ny * side * (road.width / 2 + 0.08))));
        curbGeometries.push(curb);
      }
    }
    if (road.width >= 5) {
      addSegmentQuad(yellow, road, 0, 0.2, 0.16);
      const laneWidth = 3.5, boundaries = Math.max(0, Math.floor(road.width / laneWidth) - 1);
      for (let lane = 1; lane <= boundaries; lane++) {
        const offset = -road.width / 2 + road.width * lane / (boundaries + 1);
        if (Math.abs(offset) > 0.6) addDashes(white, road, offset, 0.14, 0.16);
      }
    }
  }
  const roadSurfaceGeometries = [...roadGeometries.values()].flat();
  const roadSurface = roadSurfaceGeometries.length ? mergeGeometries(roadSurfaceGeometries, false) : null;
  roadSurfaceGeometries.forEach(geometry => geometry.dispose());
  if (roadSurface) { const mesh = new THREE.Mesh(roadSurface, material('asphalt', quality)); mesh.position.y = 0.004; group.add(mesh); }
  const sidewalkMerged = sidewalkGeometries.length ? mergeGeometries(sidewalkGeometries, false) : null; sidewalkGeometries.forEach(geometry => geometry.dispose());
  if (sidewalkMerged) group.add(new THREE.Mesh(sidewalkMerged, material('sidewalk', quality)));
  const curbMerged = curbGeometries.length ? mergeGeometries(curbGeometries, false) : null; curbGeometries.forEach(geometry => geometry.dispose());
  if (curbMerged) group.add(new THREE.Mesh(curbMerged, material('curb', quality)));
  for (const [builder, kind] of [[white, 'white'], [yellow, 'yellow']] as const) {
    const geometry = builder.build(); if (geometry) group.add(new THREE.Mesh(geometry, material(kind, quality)));
  }
  group.add(buildBuildings(data.buildings, quality, landmarkIds));
  if (data.stops.length) {
    for (const stop of data.stops) group.add(stopGroup(stop, quality, stopHeadings.get(stop.id) ?? 0));
  }
  if (quality === 'medium' || quality === 'high' || quality === 'ultra') group.add(buildFurniture(data.roads, quality));
  return group;
}
