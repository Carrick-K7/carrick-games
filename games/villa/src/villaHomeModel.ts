import * as THREE from 'three';
import {villaBadmintonRoofAt} from './villaBadmintonLayout.js';
import { VillaModelBuilder, villaMaterial } from './villaModel.js';
import { makeCeilingFixture, makePathLantern } from './villaLightFixtures.js';
import { VILLA_HOME_LIGHTS, villaAtmosphere, type VillaHomeState } from './villaHome.js';
import { VILLA_EAST_WALL as EAST, VILLA_WEST_WALL as WEST, VILLA_NORTH_WALL as NORTH, VILLA_SOUTH_WALL as SOUTH, VILLA_ESTATE_BUILDINGS, villaTerrainHeight } from './villaEstateLayout.js';
import { VILLA_BLOCKS, type VillaCollider, type VillaPosition } from './villaWorld.js';
import { VILLA_STREAM, villaStreamContains } from './villaStream.js';

export interface VillaHomeModel {
  glow(room: string): THREE.MeshStandardMaterial;
  update(time: number, state: VillaHomeState, view: VillaPosition): void;
  setView(state: VillaHomeState, view: VillaPosition): void;
}
/** The stair pavilion moved west with the stairwell; rain must clear its roof. */
export const VILLA_HEADHOUSE = { minX: -1.25, maxX: 3.37, minZ: -7.6, maxZ: 1.5, roofTop: 10.73 } as const;

const OPAQUE_LIGHT_BLOCKERS: readonly VillaCollider[] = VILLA_BLOCKS
  .filter(b => b.solid && b.material !== 'glass')
  .map(b => ({ minX: b.x - b.w / 2, maxX: b.x + b.w / 2, minZ: b.z - b.d / 2, maxZ: b.z + b.d / 2, minY: b.y - b.h / 2, maxY: b.y + b.h / 2 }));

const COMPACT_ENCLOSED_ROOMS = new Set(['tea-room', 'utility', 'cinema', 'wardrobe', 'ensuite', 'study', 'massage', 'bath']);

function opaqueWallBlocksLight(from: VillaPosition, to: VillaPosition): boolean {
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
  for (const c of OPAQUE_LIGHT_BLOCKERS) {
    let lo = .04, hi = .94;
    for (const [o, d, min, max] of [[from.x, dx, c.minX, c.maxX], [from.y, dy, c.minY, c.maxY], [from.z, dz, c.minZ, c.maxZ]] as const) {
      if (Math.abs(d) < 1e-7) { if (o < min || o > max) { lo = 1; break; } }
      else {
        const a = (min - o) / d, b = (max - o) / d;
        lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b));
        if (lo > hi) break;
      }
    }
    if (lo <= hi) return true;
  }
  return false;
}

/** Rain starts above roofs instead of leaking into the occupied living spaces. */
export function villaRainFloor(x: number, z: number): number {
  let floor = villaBadmintonRoofAt(x,z) ?? villaTerrainHeight(x, z);
  if (villaStreamContains(x, z, 0, true)) floor = Math.max(floor, VILLA_STREAM.waterY);
  for (const building of VILLA_ESTATE_BUILDINGS) {
    if (x < building.minX - .3 || x > building.maxX + .3 || z < building.minZ - .3 || z > building.maxZ + .3) continue;
    floor = Math.max(floor, building.id === 'garage' ? 3.63 : 7.24);
  }
  const head = VILLA_HEADHOUSE;
  if (x >= head.minX && x <= head.maxX && z >= head.minZ && z <= head.maxZ) floor = Math.max(floor, head.roofTop);
  return floor;
}
/** Logical per-room lamps share six unshadowed light slots, not dozens of expensive lights. */
export function createVillaHomeModel(parent: THREE.Object3D): VillaHomeModel {
  const root = new THREE.Group(); root.name = 'villa-smart-home'; parent.add(root);
  const materials = new Map<string, THREE.MeshStandardMaterial>();
  const glow = (room: string) => {
    let material = materials.get(room);
    if (!material) {
      material = villaMaterial('#e9e2cc', .65);
      material.name = `villa-lamp/${room}`; material.emissive.set('#ffd397');
      materials.set(room, material);
    }
    return material;
  };
  const b = new VillaModelBuilder(root, 'villa-room-light-fixtures');
  const metal = villaMaterial('#504b44', .64, .3), pale = villaMaterial('#d8d3c4', .78);
  for (const room of VILLA_HOME_LIGHTS) for (const [index, p] of room.fixtures.entries()) {
    const light = glow(room.id), marker = new THREE.Object3D();
    marker.name = `home-light/${room.id}/${index}`; marker.position.set(p.x, p.y, p.z);
    marker.userData = { room: room.id, floor: room.floor }; root.add(marker);
    if (room.id === 'garden') {
      makePathLantern(b,p.x,p.z,1.2,metal,light);
    } else if (room.id !== 'terrace') {
      const ceiling = room.id === 'gallery-2' ? 10.48 : room.id === 'garage' ? 3.38 : room.floor * 3.6 + 3.39;
      makeCeilingFixture(b,room.id,p,ceiling,metal,pale,light);
    }
  }
  for (const floor of [0, 1]) {
    b.box(-1.7, floor * 3.6 + 3.27, 0, .028, .025, 17.35, glow(`gallery-${floor}`), .006);
  }
  const roof = glow('terrace');
  const bandWest = WEST.outer - .24 - .0175, bandEast = EAST.outer + .24 + .0175;
  const bandNorth = NORTH.outer - .24 - .0175, bandSouth = SOUTH.outer + .24 + .0175, bandMid = (bandWest + bandEast) / 2;
  for (const z of [bandNorth, bandSouth]) {
    b.box((bandWest + bandMid) / 2, 7.045, z, bandMid - bandWest + .002, .085, .035, roof, .008);
    b.box((bandMid + bandEast) / 2, 7.045, z, bandEast - bandMid + .002, .085, .035, roof, .008);
  }
  const bandDepth = bandSouth - bandNorth;
  for (const x of [bandWest + .0175, bandEast - .0175]) b.box(x, 7.045, (bandNorth + bandSouth) / 2, .035, .085, bandDepth, roof, .008);
  b.finish();
  const fixtures = VILLA_HOME_LIGHTS.flatMap(room => room.fixtures.map(position => ({ room, position })));
  const pool = Array.from({ length: 6 }, (_, i) => {
    const light = new THREE.PointLight('#ffd5a2', 0, 14, 2);
    light.name = `villa-home-light-slot-${i}`; light.castShadow = false; root.add(light); return light;
  });
  const setView = (state: VillaHomeState, view: VillaPosition) => {
    const atmosphere = villaAtmosphere(state);
    const indoors = VILLA_ESTATE_BUILDINGS.some(building => view.x >= building.minX && view.x <= building.maxX && view.z >= building.minZ && view.z <= building.maxZ);
    const relativeY = indoors ? view.y : view.y - villaTerrainHeight(view.x, view.z);
    const candidates = fixtures.map(fixture => {
      const { position, room } = fixture;
      const level = state.lightLevels[room.id] ?? 0;
      const floorBlend = Math.max(0, 1 - Math.abs(relativeY - (room.floor * 3.6 + 1.6)) / 3.6) ** 2;
      const distance = Math.hypot(position.x - view.x, position.y - view.y, position.z - view.z);
      const horizon = Math.max(0, Math.min(1, (23 - distance) / 6));
      const wallAttenuation = distance > .6 && opaqueWallBlocksLight(view, { x: position.x, y: position.y - .15, z: position.z }) ? .24 : 1;
      const gain = level * floorBlend * horizon * wallAttenuation;
      const score = distance + (1 - gain) * 9;
      return { fixture, gain, distance, score };
    }).filter(candidate => candidate.gain > .004 && candidate.distance < 23)
      .sort((a, c) => a.score - c.score);
    const runnerUp = candidates[6];
    pool.forEach((light, index) => {
      const candidate = candidates[index];
      if (!candidate) { light.intensity = 0; return; }
      const { fixture: { position, room }, gain, score } = candidate;
      // Taper the 6th slot smoothly as it approaches rank-7 tie so walking down
      // corridors never pops a full-intensity lamp from one room to another.
      const rankTaper = index === 5 && runnerUp ? Math.max(0, Math.min(1, (runnerUp.score - score) / 2.2)) : 1;
      light.position.set(position.x, position.y - .06, position.z);
      light.intensity = (room.id === 'garden' ? 4 : 15) * atmosphere.lampStrength * gain * rankTaper;
      light.distance = room.id === 'garage' ? 17 : room.id === 'garden' ? 6 : COMPACT_ENCLOSED_ROOMS.has(room.id) ? 10.5 : 14;
      light.userData.room = room.id;
    });
  };
  const count = 480, rainGeometry = new THREE.BufferGeometry(), points = new Float32Array(count * 6);
  rainGeometry.setAttribute('position', new THREE.BufferAttribute(points, 3).setUsage(THREE.DynamicDrawUsage));
  const rainMaterial = new THREE.LineBasicMaterial({ color: '#b4d0e0', transparent: true, opacity: 0, depthWrite: false });
  const rain = new THREE.LineSegments(rainGeometry, rainMaterial);
  rain.name = 'villa-rain-streaks'; rain.frustumCulled = false; rain.userData = { count, outdoorOnly: true }; root.add(rain);
  const wrap = (n: number, width: number) => ((n % width) + width) % width;
  const update = (time: number, state: VillaHomeState, view: VillaPosition) => {
    const atmosphere = villaAtmosphere(state);
    for (const [room, material] of materials) material.emissiveIntensity = (state.lightLevels[room] ?? 0) * atmosphere.lampStrength * (room === 'terrace' ? 3.5 : 1.8);
    setView(state, view);
    rain.visible = state.rain > .001; rainMaterial.opacity = state.rain * (.35 + atmosphere.night * .1);
    if (!rain.visible) return;
    for (let i = 0; i < count; i++) {
      const x = view.x + wrap(i * 13.731 - view.x + 28, 56) - 28;
      const z = view.z + wrap(i * 23.173 - view.z + 28, 56) - 28;
      const floor = villaRainFloor(x, z) + .03;
      const y = floor + 16 - wrap(time * (9 + i % 5) + i * .731, 16), length = .25 + (i % 7) * .045;
      const offset = i * 6;
      points[offset] = x; points[offset + 1] = y; points[offset + 2] = z;
      points[offset + 3] = x + .055; points[offset + 4] = Math.max(floor, y - length); points[offset + 5] = z + .025;
    }
    rainGeometry.getAttribute('position').needsUpdate = true;
  };
  root.userData = { roomCount: VILLA_HOME_LIGHTS.length, physicalLightBudget: pool.length, weather: true };
  return { glow, update, setView };
}
