import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import * as THREE from 'three';
import { roadSurfaceScan } from './villaRoadSurfaceScan';
import { RESIDENTS, RESIDENT_DATA_VERSION, type ResidentSpec } from '../src/villaResidentData.js';
import {
  RESIDENT_BONE_BUDGET, RESIDENT_CLIPS, RESIDENT_PALETTE_BUDGET, RESIDENT_TRIANGLE_BUDGET, RESIDENT_VERTEX_BUDGET,
  assertResidentSpec, createResidentPose, createVillaResidentRig, decodeResidentClip, decodeResidentMesh, residentLegLengths, residentSeatBones, sampleResidentClip,
} from '../src/villaResidentModel.js';
import {
  VILLA_RESIDENT_IDS, VILLA_RESIDENT_NAMES, VILLA_RESIDENT_PLACES, VILLA_RESIDENT_SCHEDULE, VILLA_RESIDENT_SEAT_SHIFT,
  villaResidentSeatFit, villaResidentSeatPoints, villaResidentSlotIndex, type VillaResidentId, type VillaResidentPlace,
} from '../src/villaResidentDailyLife.js';
import { VILLA_RESIDENT_NODES, forgetVillaResidentRoutes, villaResidentBlockedHops, villaResidentPath } from '../src/villaResidentRoutes.js';
import {
  RESIDENT_OBSTACLE_HEIGHT, RESIDENT_OBSTACLE_RADIUS, VILLA_RESIDENTS_STORAGE,
  advanceVillaResidents, attachVillaResidentMetrics, createVillaResidents, decodeVillaResidentsPreference, encodeVillaResidentsPreference,
  releaseVillaResident, syncControlledResident, syncResidentObstacles, takeVillaResident, type VillaResidentsState,
} from '../src/villaResidents.js';
import { VillaResidentRenderer } from '../src/villaResidentRender.js';
import { addSurveyedSun } from '../src/villaSolarSurvey.js';
import { furnishVilla } from '../src/villaFurnishings.js';
import { villaRelaxSeat } from '../src/villaSeating.js';
import { POOL } from '../src/villaEstateLayout.js';
import { VILLA_RAILS, VILLA_SPAWN, VILLA_WALL_COLLIDERS, villaCollides, villaSupportAt, type VillaCollider, type VillaPosition } from '../src/villaWorld.js';
import { createVillaOutdoor } from '../src/villaOutdoor.js';
import { createVillaOutdoorModel } from '../src/villaOutdoorModel.js';
import { createVillaGarden } from '../src/villaGarden.js';
import { createVillaEstateModel } from '../src/villaEstateModel.js';
import { createVillaLandingLibrary } from '../src/villaLandingLibrary.js';
import { createVillaShelterPlanting } from '../src/villaShelterPlanting.js';
import { createVillaAlpineRetreat } from '../src/villaAlpineRetreat.js';
import { createVillaPrivatePlane } from '../src/villaPrivatePlane.js';
import { createVillaElevatorColliders } from '../src/villaElevator.js';
import { createVillaDrivingCourse } from '../src/villaDrivingCourse.js';
import { createVillaVehicle } from '../src/villaVehicle.js';
import { createVillaPickupModel } from '../src/villaPickupModel.js';
import { createVillaSuvModel } from '../src/villaSuvModel.js';
import { createVillaScooterModel } from '../src/villaScooterModel.js';
import { createVillaPetModel } from '../src/villaPetModel.js';
import { createVillaPetFeederModel } from '../src/villaPetFeederModel.js';
import { createVillaHomeModel } from '../src/villaHomeModel.js';
import { createVillaSouthGate } from '../src/villaSouthGate.js';
import { createVillaStreamModel } from '../src/villaStreamModel.js';
import type { VillaLifeMoment } from '../src/villaHouseClock.js';

const moment = (minute: number): VillaLifeMoment => ({ mode: 'custom', dayKey: 0, minute: ((minute % 1440) + 1440) % 1440, discontinuity: 0 });
const specOf = (id: VillaResidentId): ResidentSpec => RESIDENTS.find(spec => spec.id === id)!;
const thighOf = (id: VillaResidentId): number => residentLegLengths(specOf(id)).thigh;
const shiftOf = (place: VillaResidentPlace, id: VillaResidentId): number => VILLA_RESIDENT_SEAT_SHIFT[place.id]?.[id] ?? 0;
const seatPlaces = Object.values(VILLA_RESIDENT_PLACES).filter(place => place.kind === 'seat');
const ready = (minute: number): VillaResidentsState => {
  const state = createVillaResidents(moment(minute));
  attachVillaResidentMetrics(state, RESIDENTS);
  state.enabled = true;
  return state;
};

let world: { colliders: VillaCollider[]; meshes: THREE.Mesh[] } | null = null;
/** The real house in Node: the colliders the game builds, with the camping chair parked where the
 *  game parks it. Nothing is stubbed out, so a blocked door or a moved chair fails the gate. */
function house(): { colliders: VillaCollider[]; meshes: THREE.Mesh[] } {
  if (world) return world;
  const context = new Proxy({}, { get: () => () => undefined, set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
  const scene = new THREE.Scene(), colliders: VillaCollider[] = [...VILLA_WALL_COLLIDERS, ...VILLA_RAILS, ...furnishVilla(scene).colliders];
  const outdoor = createVillaOutdoorModel(scene);
  outdoor.update(createVillaOutdoor(), VILLA_SPAWN, 0);
  colliders.push(...outdoor.colliders, ...createVillaLandingLibrary(scene).colliders, ...createVillaGarden(scene).colliders, ...createVillaEstateModel(scene).colliders,
    ...createVillaShelterPlanting(scene).colliders, ...createVillaAlpineRetreat(scene).colliders, ...createVillaPrivatePlane(scene).colliders,
    ...createVillaElevatorColliders().colliders, ...createVillaDrivingCourse(scene).colliders, ...createVillaVehicle(scene).colliders, ...createVillaPickupModel(scene).colliders,
    ...createVillaSuvModel(scene).colliders, ...createVillaScooterModel(scene).colliders, ...createVillaPetModel(scene, { withRestPlaces: true }).restColliders,
    ...createVillaPetFeederModel(scene).colliders, ...createVillaHomeModel(scene).pathColliders, ...createVillaSouthGate(scene).colliders, ...createVillaStreamModel(scene).colliders);
  scene.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = [];
  scene.traverse(node => { if (node instanceof THREE.Mesh) meshes.push(node); });
  return (world = { colliders, meshes });
}

type SeatProbe = ReturnType<typeof roadSurfaceScan>['cast'];
const down = new THREE.Vector3(0, -1, 0);

/** Start just over the cushion so the sitter's backrest cannot count as hip support. */
function cushionBelow(cast: SeatProbe, point: VillaPosition, seatSurface: number): number {
  const hit = cast(new THREE.Vector3(point.x, point.y + seatSurface + 0.08, point.z), down, 0.5, 0)[0];
  return hit ? hit.point.y - point.y : NaN;
}

/** Height of the actual surface relative to the floor the seat stands on. */
function surfaceBelow(cast: SeatProbe, x: number, y: number, z: number): number {
  const hit = cast(new THREE.Vector3(x, y + 1.4, z), down, 2, 0)[0];
  return hit ? hit.point.y - y : NaN;
}

beforeAll(() => { house(); }, 180_000);
afterAll(() => { vi.unstubAllGlobals(); });

describe('generated resident data', () => {
  it('stays inside the published budgets', () => {
    expect(RESIDENT_DATA_VERSION).toBe(1);
    expect(RESIDENTS.map(spec => spec.id)).toEqual(['huhu', 'jiujiu']);
    let payload = 0;
    for (const spec of RESIDENTS) {
      const bytes = spec.mesh.length + spec.indices.length + spec.clips.reduce((sum, clip) => sum + clip.bytes.length, 0);
      payload += bytes;
      expect(spec.name, `${spec.id} name`).toBe(VILLA_RESIDENT_NAMES[spec.id].zh);
      expect(spec.nameEn, `${spec.id} English name`).toBe(VILLA_RESIDENT_NAMES[spec.id].en);
      expect(spec.bones.length, `${spec.id} bones`).toBeLessThanOrEqual(RESIDENT_BONE_BUDGET);
      expect(spec.palette.length, `${spec.id} palette`).toBeLessThanOrEqual(RESIDENT_PALETTE_BUDGET);
      expect(spec.vertexCount, `${spec.id} vertices`).toBeLessThanOrEqual(RESIDENT_VERTEX_BUDGET);
      expect(spec.indexCount / 3, `${spec.id} triangles`).toBeLessThanOrEqual(RESIDENT_TRIANGLE_BUDGET);
      expect(bytes, `${spec.id} packaged bytes`).toBeLessThanOrEqual(400 * 1024);
      expect(spec.clips.map(clip => clip.name), `${spec.id} clips`).toEqual([...RESIDENT_CLIPS]);
    }
    expect(payload, 'both residents packaged').toBeLessThanOrEqual(1024 * 1024);
  });

  it('decodes to unit normals, palette colours, legal joints and weights that sum to one', () => {
    for (const spec of RESIDENTS) {
      const data = decodeResidentMesh(spec);
      expect(data.positions.length).toBe(spec.vertexCount * 3);
      expect(data.indices.length).toBe(spec.indexCount);
      let worstNormal = 0, worstWeight = 0, lowest = Infinity, highest = -Infinity, worstJoint = 0, worstIndex = 0;
      for (let i = 0; i < spec.vertexCount; i++) {
        const v = i * 3, k = i * 4;
        worstNormal = Math.max(worstNormal, Math.abs(Math.hypot(data.normals[v]!, data.normals[v + 1]!, data.normals[v + 2]!) - 1));
        worstWeight = Math.max(worstWeight, Math.abs(data.skinWeights[k]! + data.skinWeights[k + 1]! + data.skinWeights[k + 2]! + data.skinWeights[k + 3]! - 1));
        for (let slot = 0; slot < 4; slot++) worstJoint = Math.max(worstJoint, data.skinIndices[k + slot]!);
        lowest = Math.min(lowest, data.positions[v + 1]!); highest = Math.max(highest, data.positions[v + 1]!);
      }
      for (const index of data.indices) worstIndex = Math.max(worstIndex, index);
      expect(worstNormal, `${spec.id} normals`).toBeLessThan(1e-5);
      expect(worstWeight, `${spec.id} weights`).toBeLessThan(1e-5);
      expect(worstJoint, `${spec.id} joints`).toBeLessThan(spec.bones.length);
      expect(worstIndex, `${spec.id} indices`).toBeLessThan(spec.vertexCount);
      expect(lowest, `${spec.id} soles`).toBeGreaterThan(-0.02);
      // The stated height is the top of the head; the mesh's highest point is an ear tip.
      expect(highest - spec.height, `${spec.id} ears above the stated height`).toBeGreaterThan(0.15);
      expect(highest - spec.height, `${spec.id} ears above the stated height`).toBeLessThan(0.4);
    }
  });

  it('keeps every looping clip seamless and every one-shot clip clamped', () => {
    for (const spec of RESIDENTS) for (const name of RESIDENT_CLIPS) {
      const clip = decodeResidentClip(spec, spec.clips.find(item => item.name === name)!), pose = createResidentPose(spec), other = createResidentPose(spec);
      const bones = spec.bones.length, turn = (a: number, b: number) => {
        const k = a * 4, j = b * 4;
        return 2 * Math.acos(Math.min(1, Math.abs(clip.rotations[k]! * clip.rotations[j]! + clip.rotations[k + 1]! * clip.rotations[j + 1]! + clip.rotations[k + 2]! * clip.rotations[j + 2]! + clip.rotations[k + 3]! * clip.rotations[j + 3]!)));
      };
      let interior = 0, seam = 0;
      for (let bone = 0; bone < bones; bone++) {
        for (let frame = 1; frame < clip.frames; frame++) interior = Math.max(interior, turn((frame - 1) * bones + bone, frame * bones + bone));
        seam = Math.max(seam, turn((clip.frames - 1) * bones + bone, bone));
      }
      expect(interior, `${spec.id} ${name} is animated`).toBeGreaterThan(0);
      if (clip.loop) {
        expect(seam, `${spec.id} ${name} seam`).toBeLessThanOrEqual(interior * 1.5);
        sampleResidentClip(clip, clip.duration, pose); sampleResidentClip(clip, 0, other);
        expect(Array.from(pose.rotations), `${spec.id} ${name} wraps`).toEqual(Array.from(other.rotations));
      } else {
        sampleResidentClip(clip, clip.duration + 5, pose); sampleResidentClip(clip, clip.duration, other);
        expect(Array.from(pose.rotations), `${spec.id} ${name} clamps`).toEqual(Array.from(other.rotations));
      }
    }
  });

  it('builds one skinned draw, a contact disc and no texture at all', () => {
    for (const spec of RESIDENTS) {
      const rig = createVillaResidentRig(spec);
      expect(rig.mesh).toBeInstanceOf(THREE.SkinnedMesh);
      expect(rig.mesh.material).toBeInstanceOf(THREE.MeshStandardMaterial);
      expect(rig.mesh.geometry.getAttribute('uv')).toBeUndefined();
      expect(rig.clips.size).toBe(RESIDENT_CLIPS.length);
      expect(rig.subtle.length).toBe(10);
      expect(rig.standHipsY).toBeGreaterThan(rig.sitHipsY);
      expect(rig.seatWeight(rig.standHipsY)).toBe(0);
      expect(rig.seatWeight(rig.sitHipsY)).toBe(1);
      let draws = 0, textures = 0;
      rig.root.traverse(node => {
        const mesh = node as THREE.Mesh;
        if (!mesh.isMesh) return;
        draws++;
        for (const value of Object.values(mesh.material as unknown as Record<string, unknown>)) if (value instanceof THREE.Texture) textures++;
      });
      expect(draws, `${spec.id} draws`).toBe(2);
      expect(textures, `${spec.id} textures`).toBe(0);
      expect((rig.mesh.material as THREE.MeshStandardMaterial).map, `${spec.id} map`).toBeNull();
      // A prop a clip does not name collapses to nothing instead of becoming another draw.
      const pose = rig.newPose();
      rig.apply(pose, ['cupR']);
      expect(rig.bones[spec.bones.findIndex(bone => bone.name === 'cupR')]!.scale.x).toBe(1);
      expect(rig.bones[spec.bones.findIndex(bone => bone.name === 'bookL')]!.scale.x).toBe(spec.alwaysProps.includes('bookL') ? 1 : 0);
      rig.dispose();
      expect(rig.root.parent).toBeNull();
    }
  });

  it('rejects malformed data instead of half-building a body', () => {
    const good = specOf('huhu'), jiujiu = specOf('jiujiu');
    const broken: [string, ResidentSpec][] = [
      ['an out-of-range bone parent', { ...good, bones: good.bones.map((bone, i) => i === 2 ? { ...bone, parent: 999 } : bone) }],
      ['no hips bone', { ...good, bones: good.bones.map(bone => bone.name === 'hips' ? { ...bone, name: 'pelvis' } : bone) }],
      ['a missing clip', { ...good, clips: good.clips.filter(clip => clip.name !== 'wave') }],
      ['too many vertices', { ...good, vertexCount: RESIDENT_VERTEX_BUDGET + 1 }],
      ['a truncated mesh', { ...good, mesh: good.mesh.slice(0, 64) }],
      ['a truncated clip', { ...good, clips: good.clips.map(clip => clip.name === 'walk' ? { ...clip, bytes: clip.bytes.slice(0, 64) } : clip) }],
      ['a foreign palette entry', { ...jiujiu, palette: [...jiujiu.palette.slice(0, -1), 'green'] }],
    ];
    for (const [why, spec] of broken) {
      expect(() => { assertResidentSpec(spec); decodeResidentMesh(spec); for (const clip of spec.clips) decodeResidentClip(spec, clip); }, why).toThrow();
    }
  });

  it('keeps the suspended residents out of the shipped entry: no import, no chunk and no storage key', () => {
    const srcDir = new URL('../src/', import.meta.url);
    const files = readdirSync(srcDir).filter(name => name.endsWith('.ts'));
    // Every resident source stays in the repository, ready for a future restoration.
    expect(files.filter(name => /Resident/.test(name)).sort()).toEqual(['villaResidentDailyLife.ts', 'villaResidentData.ts',
      'villaResidentModel.ts', 'villaResidentRender.ts', 'villaResidentRoutes.ts', 'villaResidents.ts']);
    // No other module may reach them, so neither the generated data nor the runtime can reach the bundle.
    for (const name of files.filter(name => !/Resident/.test(name))) {
      const source = readFileSync(new URL(name, srcDir), 'utf8');
      expect(source, name).not.toMatch(/villaResident|VillaResident|ResidentSpec/);
      expect(source, name).not.toMatch(/carrick:villa:residents/);
    }
    // The retained sources still need no runtime model loader.
    const resident = ['villaResidentModel.ts', 'villaResidents.ts', 'villaResidentRoutes.ts', 'villaResidentDailyLife.ts']
      .map(name => readFileSync(new URL(name, srcDir), 'utf8')).join('\n');
    expect(resident).not.toMatch(/GLTFLoader|OBJLoader|FBXLoader|TextureLoader|ImageLoader|new THREE\.Texture|fetch\(|XMLHttpRequest|atob\(/);
    expect(readFileSync(new URL('villaResidents.ts', srcDir), 'utf8')).toMatch(/import type \{ ResidentSpec \} from '\.\/villaResidentData\.js'/);
  });
});

describe('seat fit', () => {
  it('lifts on a high seat, folds the legs on a low one and never pushes a foot through the floor', () => {
    for (const spec of RESIDENTS) {
      const rig = createVillaResidentRig(spec), seat = residentSeatBones(spec), pose = rig.newPose(), hips = new THREE.Vector3();
      sampleResidentClip(rig.clips.get('sit')!, rig.clips.get('sit')!.duration, pose);
      const feet = () => { rig.root.updateMatrixWorld(true); return [0, 1].map(side => rig.bones[seat.foot[side]!]!.getWorldPosition(new THREE.Vector3())); };
      rig.apply(pose, [], 0);
      const authored = feet();
      expect(rig.bones[seat.hips]!.getWorldPosition(hips).y).toBeCloseTo(rig.sitHipsY, 4);
      for (const place of seatPlaces) {
        const fit = villaResidentSeatFit(place.seatSurface, spec.seatHeight);
        expect(fit.lift * fit.fold, `${place.id} for ${spec.id}`).toBe(0);
        expect(fit.lift, `${place.id} lift for ${spec.id}`).toBeLessThanOrEqual(0.3);
        expect(fit.fold, `${place.id} fold for ${spec.id}`).toBeLessThanOrEqual(0.2);
        rig.apply(pose, [], fit.fold);
        const folded = feet();
        expect(rig.bones[seat.hips]!.getWorldPosition(hips).y, `${place.id} hips for ${spec.id}`).toBeCloseTo(rig.sitHipsY - fit.fold, 3);
        for (let side = 0; side < 2; side++) {
          expect(folded[side]!.distanceTo(authored[side]!), `${place.id} foot ${side} stays put for ${spec.id}`).toBeLessThan(0.002);
          // A lifted sitter dangles its feet above the floor; a folded one keeps them on it.
          expect(folded[side]!.y + fit.lift, `${place.id} foot ${side} height for ${spec.id}`).toBeGreaterThan(0.02);
        }
      }
      rig.dispose();
    }
  });
});

describe('routes and seats against the real house', () => {
  it('validates every authored hop in both directions', () => {
    expect(villaResidentBlockedHops(house().colliders)).toEqual([]);
  }, 120_000);

  it('reaches every standing spot from its node in one straight hop', () => {
    const { colliders } = house();
    for (const place of Object.values(VILLA_RESIDENT_PLACES)) for (const id of VILLA_RESIDENT_IDS) {
      if (place.kind !== 'seat' && id === 'jiujiu') continue;
      const target = place.kind === 'seat' ? villaResidentSeatPoints(place, thighOf(id), shiftOf(place, id)).stand : place;
      const path = villaResidentPath(VILLA_RESIDENT_NODES[place.node], target.x, target.z, colliders);
      expect(path, `${place.id} for ${id}`).not.toBeNull();
    }
  }, 120_000);

  it('measures every seat against the furniture it really sits on', ({ onTestFinished }) => {
    const { colliders, meshes } = house();
    // The furnished scene stays in its parked pose for all probes, including
    // every 2 cm step to the front edge. Index the rigid batches once.
    const { cast, dispose } = roadSurfaceScan(meshes);
    onTestFinished(dispose);
    for (const place of seatPlaces) {
      const anchor = villaRelaxSeat(place.seatId!)!, fx = -Math.sin(anchor.yaw), fz = -Math.cos(anchor.yaw);
      const surface = surfaceBelow(cast, anchor.seat.x, anchor.seat.y, anchor.seat.z);
      expect(Math.abs(surface - place.seatSurface), `${place.id} cushion height`).toBeLessThan(0.02);
      let front = 0;
      for (let d = 0.02; d < 2.6; d += 0.02) {
        if (!(surfaceBelow(cast, anchor.seat.x + fx * d, anchor.seat.y, anchor.seat.z + fz * d) > surface - 0.12)) { front = d; break; }
      }
      expect(Math.abs(front - place.seatFront), `${place.id} cushion front`).toBeLessThan(0.06);
      for (const id of VILLA_RESIDENT_IDS) {
        const points = villaResidentSeatPoints(place, thighOf(id), shiftOf(place, id));
        const under = cushionBelow(cast, points.hip, place.seatSurface);
        expect(Math.abs(under - place.seatSurface), `${place.id} under the hips of ${id}`).toBeLessThan(0.03);
        expect(villaCollides(points.stand, colliders), `${place.id} standing spot for ${id}`).toBe(false);
        expect(villaSupportAt(points.stand.x, points.stand.z, points.stand.y), `${place.id} standing floor for ${id}`).not.toBeNull();
      }
    }
  }, 120_000);

  it('keeps every outdoor waypoint on the west pool deck, never on a driveway or an apron', () => {
    const outdoor = Object.entries(VILLA_RESIDENT_NODES).filter(([, node]) => node.x <= -25.5);
    expect(outdoor.map(([id]) => id).sort()).toEqual(['deckEast', 'deckWest', 'poolEast', 'poolSouth', 'poolWest', 'westPath']);
    for (const [id, node] of outdoor) {
      expect(node.x, `${id} x`).toBeGreaterThanOrEqual(POOL.minX);
      expect(node.x, `${id} x`).toBeLessThanOrEqual(-26);
      expect(node.z, `${id} z`).toBeGreaterThanOrEqual(POOL.minZ);
      expect(node.z, `${id} z`).toBeLessThanOrEqual(POOL.maxZ + 5);
    }
  });

  it('walks a whole day on the real colliders without a failed route, a teleport or a fall', () => {
    const { colliders } = house(), state = ready(0), dt = 0.1;
    forgetVillaResidentRoutes(colliders);
    const nodes = Object.values(VILLA_RESIDENT_NODES), area = {
      minX: Math.min(...nodes.map(node => node.x)) - 2, maxX: Math.max(...nodes.map(node => node.x)) + 2,
      minZ: Math.min(...nodes.map(node => node.z)) - 2, maxZ: Math.max(...nodes.map(node => node.z)) + 2,
    };
    const last = state.residents.map(r => ({ x: r.x, y: r.y, z: r.z, slot: r.slot, at: r.at, phase: r.phase }));
    const jumps: string[] = [], late: string[] = [], strays: string[] = [];
    for (let tick = 0; tick < 86_400 / dt; tick++) {
      advanceVillaResidents(state, dt, colliders, moment(tick * dt / 60), null);
      state.residents.forEach((r, i) => {
        const was = last[i]!;
        // A teleport between rooms or a fall through a floor would show up here; stairs climb steadily.
        if (Math.hypot(r.x - was.x, r.z - was.z) > 0.5 || Math.abs(r.y - was.y) > 0.12) jumps.push(`${r.id} at minute ${(tick * dt / 60).toFixed(1)}`);
        if (r.x < area.minX || r.x > area.maxX || r.z < area.minZ || r.z > area.maxZ) strays.push(`${r.id} at (${r.x.toFixed(1)}, ${r.z.toFixed(1)})`);
        if (r.slot !== was.slot) {
          const wanted = VILLA_RESIDENT_SCHEDULE[r.id][was.slot]!.place;
          if (was.at !== wanted || (was.phase !== 'seated' && was.phase !== 'idle')) late.push(`${r.id} slot ${was.slot} ended ${was.phase} at ${was.at}`);
        }
        last[i] = { x: r.x, y: r.y, z: r.z, slot: r.slot, at: r.at, phase: r.phase };
      });
    }
    expect(state.failures, 'failed routes').toBe(0);
    expect(jumps.slice(0, 5), 'teleports or falls').toEqual([]);
    expect(strays.slice(0, 5), 'left the authored area').toEqual([]);
    expect(late, 'slots that ended away from their place').toEqual([]);
    expect(state.residents.every(r => !r.stuck), 'stuck residents').toBe(true);
    for (const r of state.residents) {
      expect(r.y, `${r.id} final floor`).toBeCloseTo(VILLA_RESIDENT_PLACES[r.place].y, 3);
    }
  }, 300_000);
});

describe('daily life', () => {
  it('covers every minute of the day exactly once for both residents', () => {
    for (const id of VILLA_RESIDENT_IDS) {
      const cover = new Uint8Array(1440);
      for (const slot of VILLA_RESIDENT_SCHEDULE[id]) {
        const minutes = slot.from <= slot.to ? slot.to - slot.from : 1440 - slot.from + slot.to;
        for (let m = 0; m < minutes; m++) cover[(slot.from + m) % 1440]!++;
      }
      expect(Array.from(cover).every(count => count === 1), `${id} schedule`).toBe(true);
    }
  });

  it('starts each resident where the clock says', () => {
    for (const minute of [0, 389, 390, 479, 480, 554, 555, 689, 690, 809, 810, 1019, 1020, 1139, 1140, 1319, 1320]) {
      const state = createVillaResidents(moment(minute));
      for (const r of state.residents) {
        const index = villaResidentSlotIndex(r.id, minute), slot = VILLA_RESIDENT_SCHEDULE[r.id][index]!;
        expect(r.slot, `${r.id} at ${minute}`).toBe(index);
        expect(r.place, `${r.id} at ${minute}`).toBe(slot.place);
        expect(r.activity, `${r.id} at ${minute}`).toBe(slot.activity);
        expect(r.at, `${r.id} at ${minute}`).toBe(slot.place);
        expect(r.phase, `${r.id} at ${minute}`).toBe(VILLA_RESIDENT_PLACES[slot.place].kind === 'seat' ? 'seated' : 'idle');
      }
    }
  });

  it('never advances while switched off', () => {
    const state = createVillaResidents(moment(500)), before = JSON.stringify(state.residents);
    attachVillaResidentMetrics(state, RESIDENTS);
    advanceVillaResidents(state, 30, [], moment(600));
    expect(JSON.stringify(state.residents)).toBe(before);
    expect(state.time).toBe(0);
    expect(state.obstacles.every(box => box.maxY === -1000)).toBe(true);
  });

  it('waves once at a visitor who comes close, then leaves it alone', () => {
    const state = ready(540), jiujiu = state.residents.find(r => r.id === 'jiujiu')!, kitchen = VILLA_RESIDENT_PLACES.kitchen;
    const visitor: VillaPosition = { x: kitchen.x + 1, y: 0, z: kitchen.z };
    const run = (seconds: number, who: VillaPosition = visitor) => {
      let waving = 0;
      for (let t = 0; t < seconds; t += 0.1) { advanceVillaResidents(state, 0.1, [], moment(540), who); if (jiujiu.phase === 'wave') waving++; }
      return waving;
    };
    expect(jiujiu.at).toBe('kitchen');
    expect(run(5.5), 'opening cooldown').toBe(0);
    expect(run(3), 'one wave').toBeGreaterThan(0);
    expect(jiujiu.phase).toBe('idle');
    expect(run(20), 'cooldown after a wave').toBe(0);
    expect(run(8), 'greets again later').toBeGreaterThan(0);
    // A visitor out of reach is ignored altogether.
    expect(run(40, { x: kitchen.x + 30, y: 0, z: kitchen.z })).toBe(0);
    expect(jiujiu.at).toBe('kitchen');
  });

  it('stops retrying a place it cannot reach instead of teleporting', () => {
    const state = ready(400), huhu = state.residents[0]!, place = VILLA_RESIDENT_PLACES['bedroom-sofa'];
    const cage: VillaCollider = { minX: huhu.x - 2, maxX: huhu.x + 2, minZ: huhu.z - 2, maxZ: huhu.z + 2, minY: 0, maxY: 6 };
    const stand = villaResidentSeatPoints(place, thighOf('huhu'), shiftOf(place, 'huhu')).stand;
    for (let t = 0; t < 30; t += 0.1) advanceVillaResidents(state, 0.1, [cage], moment(480), null);
    expect(state.failures).toBe(3);
    expect(huhu.stuck).toBe(true);
    expect(huhu.phase).toBe('idle');
    expect({ x: huhu.x, y: huhu.y, z: huhu.z }).toEqual(stand);
  });
});

describe('playing as a resident', () => {
  it('refuses to take anyone over while the feature is off', () => {
    const state = createVillaResidents(moment(400));
    attachVillaResidentMetrics(state, RESIDENTS);
    expect(takeVillaResident(state, 'huhu')).toBeNull();
    expect(state.controlled).toBe('none');
  });

  it('takes a sitter over on the free spot in front of its seat and leaves the other resident alone', () => {
    const { colliders } = house(), state = ready(400), [huhu, jiujiu] = state.residents as [typeof state.residents[0], typeof state.residents[0]];
    const place = VILLA_RESIDENT_PLACES['bedroom-sofa'], stand = villaResidentSeatPoints(place, thighOf('huhu'), shiftOf(place, 'huhu')).stand;
    const untouched = { x: jiujiu.x, y: jiujiu.y, z: jiujiu.z };
    const start = takeVillaResident(state, 'huhu')!;
    expect(state.controlled).toBe('huhu');
    expect(start.position).toEqual(stand);
    expect(start.yaw).toBe(place.yaw);
    expect(villaCollides(start.position, colliders)).toBe(false);
    expect(villaSupportAt(stand.x, stand.z, stand.y)).not.toBeNull();
    syncControlledResident(state, start.position, start.yaw);
    for (let t = 0; t < 5; t += 0.1) advanceVillaResidents(state, 0.1, colliders, moment(400), null);
    expect({ x: huhu.x, y: huhu.y, z: huhu.z }).toEqual(stand);
    expect({ x: jiujiu.x, y: jiujiu.y, z: jiujiu.z }).toEqual(untouched);
    // The played body never gets a vehicle box: a car must not stop for its own driver.
    expect(state.obstacles[0]!.maxY).toBe(-1000);
    expect(state.obstacles[1]!.minX).toBeCloseTo(jiujiu.x - RESIDENT_OBSTACLE_RADIUS, 6);
    expect(state.obstacles[1]!.maxY).toBeCloseTo(jiujiu.y + RESIDENT_OBSTACLE_HEIGHT, 6);
  });

  it('keeps exactly one resident under control across a switch', () => {
    const state = ready(400);
    takeVillaResident(state, 'huhu');
    const start = takeVillaResident(state, 'jiujiu')!;
    expect(state.controlled).toBe('jiujiu');
    expect(state.residents.filter(r => r.id === state.controlled).length).toBe(1);
    expect(start.position).toEqual(villaResidentSeatPoints(VILLA_RESIDENT_PLACES['bedroom-chair'], thighOf('jiujiu'), 0).stand);
    expect(state.residents[0]!.at).toBeNull();
  });

  it('hands the walker back to the resident it was, who then walks to its slot', () => {
    const { colliders } = house(), state = ready(400), huhu = state.residents[0]!, walker = { ...VILLA_RESIDENT_NODES.hall };
    takeVillaResident(state, 'huhu');
    syncControlledResident(state, walker, 1.5);
    expect({ x: huhu.x, y: huhu.y, z: huhu.z, yaw: huhu.yaw }).toEqual({ ...walker, yaw: 1.5 });
    releaseVillaResident(state, walker, 1.5, 400);
    expect(state.controlled).toBe('none');
    expect(huhu.at).toBeNull();
    expect(huhu.place).toBe('bedroom-sofa');
    syncResidentObstacles(state);
    expect(state.obstacles[0]!.minY).toBe(walker.y);
    for (let t = 0; t < 240; t += 0.5) advanceVillaResidents(state, 0.5, colliders, moment(400), null);
    expect(state.failures).toBe(0);
    expect(huhu.at).toBe('bedroom-sofa');
    expect(huhu.phase).toBe('seated');
  }, 120_000);

  it('round-trips the stored preference and never turns itself on', () => {
    expect(VILLA_RESIDENTS_STORAGE).toBe('carrick:villa:residents:v1');
    const off = { enabled: false, controlled: 'none' };
    for (const saved of [null, undefined, '', 'not json', '{}', '{"v":2,"enabled":true}', '{"v":1,"enabled":"yes"}', 'x'.repeat(129)]) {
      expect(decodeVillaResidentsPreference(saved), String(saved).slice(0, 24)).toEqual(off);
    }
    // A saved switch stays honoured, but a name that is neither resident is nobody.
    expect(decodeVillaResidentsPreference('{"v":1,"enabled":true,"controlled":"someone"}')).toEqual({ enabled: true, controlled: 'none' });
    for (const preference of [off, { enabled: true, controlled: 'none' }, { enabled: true, controlled: 'huhu' }, { enabled: true, controlled: 'jiujiu' }] as const) {
      const saved = encodeVillaResidentsPreference(preference);
      expect(saved.length).toBeLessThanOrEqual(128);
      expect(decodeVillaResidentsPreference(saved)).toEqual(preference);
    }
  });
});

describe('scene wiring of the suspended renderer', () => {
  /** The scene side of the residents moved out of `villaScene.ts` in 1.25.1 and is no longer reachable
   *  from the game entry. It is retained and still has to work, so a restoration needs no rewrite. */
  const fixture = () => {
    const scene = new THREE.Scene(), lists = [[], [], [], []] as VillaCollider[][];
    const host = { scene, drivingObstacles: lists[0], pickupObstacles: lists[1], suvObstacles: lists[2], scooterObstacles: lists[3],
      surveyedSun: null as { wireReceiver(material: THREE.Material): void } | null };
    const eye = { x: -17, y: 0, z: 19.5 };
    return { renderer: new VillaResidentRenderer(host), host, scene, lists, eye };
  };
  const residentObjects = (scene: THREE.Scene) => { const found: string[] = []; scene.traverse(node => { if (node.name.startsWith('villa-resident')) found.push(node.name); }); return found; };

  it('builds nothing until the game hands over the decoded residents', () => {
    const { renderer, scene, lists, eye } = fixture();
    expect(renderer.drawCount).toBe(0);
    expect(() => { renderer.update(0, undefined, eye); renderer.update(1, ready(400), eye); }).not.toThrow();
    expect(residentObjects(scene)).toEqual([]);
    expect(lists.flat()).toEqual([]);
  });

  it('adds both bodies and their vehicle boxes, then removes every trace', () => {
    const { renderer, scene, lists, eye } = fixture(), state = ready(400);
    renderer.setResidents(RESIDENTS, state.obstacles);
    expect(residentObjects(scene).filter(name => !name.includes('/')).sort()).toEqual(['villa-resident-huhu', 'villa-resident-jiujiu']);
    expect(lists.every(list => list.length === 2 && list[0] === state.obstacles[0] && list[1] === state.obstacles[1])).toBe(true);
    renderer.update(1, state, eye);
    expect(renderer.drawCount).toBe(2);
    renderer.setResidents(null, null);
    expect(residentObjects(scene)).toEqual([]);
    expect(lists.flat()).toEqual([]);
    expect(renderer.drawCount).toBe(0);
  });

  it('never draws the body the player is, nor a body the camera stands inside', () => {
    const { renderer, scene, eye } = fixture(), state = ready(400), [huhu, jiujiu] = state.residents;
    renderer.setResidents(RESIDENTS, state.obstacles);
    state.controlled = 'huhu';
    renderer.update(1, state, eye);
    const rigs = scene.children.filter(node => node.name.startsWith('villa-resident-'));
    expect(rigs[0]!.children[0]!.visible).toBe(false);
    expect(rigs[1]!.children[0]!.visible).toBe(true);
    expect(rigs[0]!.position.x).toBe(huhu.x);
    expect(renderer.drawCount).toBe(1);
    eye.x = jiujiu.x + 0.3; eye.y = jiujiu.y; eye.z = jiujiu.z;
    renderer.update(1.1, state, eye);
    expect(renderer.drawCount).toBe(0);
    eye.x = 0; eye.z = 0;
    state.controlled = 'none';
    renderer.update(1.2, state, eye);
    expect(renderer.drawCount).toBe(2);
  });

  it('leaves no half-built rig behind when one spec is bad', () => {
    const { renderer, scene, lists } = fixture(), state = ready(400), jiujiu = specOf('jiujiu');
    const bad: ResidentSpec = { ...jiujiu, bones: jiujiu.bones.map((bone, i) => i === 4 ? { ...bone, parent: 999 } : bone) };
    expect(() => renderer.setResidents([specOf('huhu'), bad], state.obstacles)).toThrow();
    expect(residentObjects(scene)).toEqual([]);
    expect(lists.flat()).toEqual([]);
    expect(renderer.drawCount).toBe(0);
  });

  it('hands every body to the surveyed sun so a room lights it like its furniture', () => {
    const { renderer, host, scene } = fixture(), state = ready(400), wired: THREE.Material[] = [];
    host.surveyedSun = { wireReceiver: (mat: THREE.Material) => { wired.push(mat); } };
    renderer.setResidents(RESIDENTS, state.obstacles);
    const bodies = scene.children.filter(node => node.name.startsWith('villa-resident-')).map(node => (node.children[0] as THREE.SkinnedMesh).material);
    expect(wired.length).toBe(2);
    expect(wired[0]).toBe(bodies[0]);
    expect(wired[1]).toBe(bodies[1]);
    // Switched off and on again the body is a new material, so it has to be handed over again.
    renderer.setResidents(null, null);
    renderer.setResidents(RESIDENTS, state.obstacles);
    expect(wired.length).toBe(4);
  });

  it('compiles the room daylight term into a body through the real surveyed sun', () => {
    const sun = addSurveyedSun(new THREE.Scene()), rig = createVillaResidentRig(specOf('huhu'));
    sun.wireReceiver(rig.material);
    const shader = { uniforms: { pointLights: { value: [] } }, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader } as Parameters<THREE.Material['onBeforeCompile']>[0];
    rig.material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    expect(shader.vertexShader).toContain('vEstateSun');
    expect(shader.fragmentShader).toContain('villaRoomIrradiance');
    expect(rig.material.customProgramCacheKey()).toContain('estate-sun-and-room-field');
    sun.dispose(); rig.dispose();
  });
});
