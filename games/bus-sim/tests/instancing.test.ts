import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { QUALITY } from '../src/quality';
import { ROAD_BASE_Y } from '../src/surfaces';
import type { StopData, StopPartData } from '../src/road-details';
import { mergeStopGroups, stopFromData } from '../src/road-details';
import { buildSignalWorld, updateSignalLights } from '../src/global-details';
import type { TrafficSignal, TrafficTiming, DrivingData } from '../src/driving';

function boxPart(kind: StopPartData['kind'], category: string, size: [number, number, number], y: number): StopPartData {
  const geometry = new THREE.BoxGeometry(size[0], size[1], size[2]);
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const index = geometry.getIndex()!;
  return {
    kind, category,
    buffers: {
      positions: new Float32Array(position.array as Float32Array),
      normals: new Float32Array(normal.array as Float32Array),
      indices: new Uint16Array(index.array as Uint16Array),
    },
    matrix: new THREE.Matrix4().makeTranslation(0, y, 0).toArray(),
  };
}

function fakeStop(sequence: number, parts: StopPartData[]): StopData {
  return {
    sequence, stopName: `测试站 ${sequence}`, line: 'M288', terminal: false,
    mountPosition: [sequence * 20, 0, 0], mountRotationY: 0, parts,
  };
}

/** Platform bottom at ROAD_BASE_Y, two posts standing on the platform top. */
function normalStop(sequence = 1): StopData {
  const platformHeight = 0.2;
  return fakeStop(sequence, [
    boxPart('sidewalk', '站台面', [2.2, platformHeight, 12], ROAD_BASE_Y + platformHeight / 2),
    boxPart('curb', '站台铺装路缘', [0.06, platformHeight, 12], ROAD_BASE_Y + platformHeight / 2),
    boxPart('curb', '站台铺装路缘', [0.06, platformHeight, 12], ROAD_BASE_Y + platformHeight / 2),
    boxPart('curb', '站台铺装路缘', [0.06, platformHeight, 12], ROAD_BASE_Y + platformHeight / 2),
    boxPart('metal', '站台立柱', [0.08, 2.4, 0.08], ROAD_BASE_Y + platformHeight + 1.2),
    boxPart('metal', '站台立柱', [0.08, 2.4, 0.08], ROAD_BASE_Y + platformHeight + 1.2),
    boxPart('metal', '站牌', [0.06, 2.6, 0.06], ROAD_BASE_Y + platformHeight + 1.3),
    boxPart('shelter', '站台顶棚', [2.4, 0.1, 12], ROAD_BASE_Y + platformHeight + 2.45),
    boxPart('shelter', '候车座椅', [0.42, 0.08, 2.4], ROAD_BASE_Y + platformHeight + 0.45),
  ]);
}

describe('0.5.5 signal instancing', () => {
  const signals: TrafficSignal[] = [0, 1, 2].map(index => ({
    id: `signal-${index}`, routeDistance: index * 100, stopLineDistance: index * 100 + 10,
    x: index * 120, y: 0, heading: 0, offsetSeconds: 0, source: 'test',
  }));
  const timing: TrafficTiming = {
    cycleSeconds: 60, greenSeconds: 30, amberSeconds: 5, allRedSeconds: 2,
    crossGreenSeconds: 20, crossAmberSeconds: 5, source: 'test',
  };

  it('leaves a route with no signals empty and safe to update', () => {
    const world = buildSignalWorld([], 'low');
    updateSignalLights(world, { signalTiming: timing } as DrivingData, 1);
    expect(world.group.children).toHaveLength(0);
    expect([world.red, world.amber, world.green]).toEqual([null, null, null]);
    expect(world.states).toEqual([]);
  });

  it('merges the six structural parts and keeps one InstancedMesh per lens colour', () => {
    const world = buildSignalWorld(signals, 'low');
    const instanced = world.group.children.filter(child => (child as THREE.InstancedMesh).isInstancedMesh);
    // 0.6.4: the pole/foot/arm/backboard/housing/visor are one merged structure mesh;
    // only the three lens colours stay instanced (their state is per signal).
    expect(instanced).toHaveLength(3);
    expect(world.red?.count).toBe(signals.length);
    expect(world.amber?.count).toBe(signals.length);
    expect(world.green?.count).toBe(signals.length);
    // One merged structure mesh + one merged marking mesh for all crossings.
    const plain = world.group.children.filter(child => (child as THREE.Mesh).isMesh && !(child as THREE.InstancedMesh).isInstancedMesh);
    expect(plain).toHaveLength(2);
    expect(plain.some(child => child.name === 'signal structure')).toBe(true);
  });

  it('a phase change writes instance colours, a steady phase writes nothing', () => {
    // Two signals half a cycle apart: one is green while the other is red.
    const split: TrafficSignal[] = signals.slice(0, 2).map((signal, index) => ({ ...signal, offsetSeconds: index === 1 ? 40 : 0 }));
    const world = buildSignalWorld(split, 'low');
    const driving = { signalTiming: timing } as unknown as DrivingData;
    updateSignalLights(world, driving, 0);
    const green = world.green!.instanceColor!;
    const red = world.red!.instanceColor!;
    // Colour values are linear-sRGB now; compare bright vs dim rather than raw 0-1.
    expect(green.getX(0)).toBeGreaterThan(green.getX(1) * 5);
    expect(red.getX(1)).toBeGreaterThan(red.getX(0) * 5);
    const version = green.version;
    updateSignalLights(world, driving, 1); // still green; no buffer upload
    expect(green.version).toBe(version);
    updateSignalLights(world, driving, 40); // signal 0 is red now
    expect(red.getX(0)).toBeGreaterThan(red.getX(1));
    expect(green.version).toBeGreaterThan(version);
  });

  it('reuses the shared material library instead of allocating per build', () => {
    const a = buildSignalWorld(signals, 'low');
    const b = buildSignalWorld(signals, 'low');
    const structureOf = (world: ReturnType<typeof buildSignalWorld>) => world.group.children.find(child => child.name === 'signal structure') as THREE.Mesh;
    expect(structureOf(a).material).toBe(structureOf(b).material);
    expect((structureOf(a).material as THREE.Material).userData.shared).toBe(true);
  });
});

describe('0.5.5 stop merging and audit metadata', () => {
  it('merges a stop to one mesh per material kind', () => {
    const group = stopFromData(normalStop(), 'low');
    const mount = group.children[0] as THREE.Group;
    // sidewalk (platform) + curb (3 kerbs) + metal (2 posts + sign pole) + shelter (roof + bench)
    expect(mount.children).toHaveLength(4);
    const kinds = mount.children.map(child => (child as THREE.Mesh).userData.materialKind).sort();
    expect(kinds).toEqual(['curb', 'metal', 'shelter', 'sidewalk']);
  });

  it('derives platform and post audit numbers from the real part buffers', () => {
    const group = stopFromData(normalStop(), 'low');
    const audit = group.userData.audit as {
      parts: Record<string, number>; platformBottomY: number; platformTopY: number;
      posts: number; postsGrounded: number;
    };
    expect(audit.parts['站台面']).toBe(1);
    expect(audit.parts['站台立柱']).toBe(2);
    expect(audit.parts['站牌']).toBe(1);
    expect(audit.parts['站台顶棚']).toBe(1);
    expect(audit.parts['候车座椅']).toBe(1);
    expect(audit.platformBottomY).toBeCloseTo(ROAD_BASE_Y, 3);
    expect(audit.platformTopY).toBeCloseTo(ROAD_BASE_Y + 0.2, 3);
    expect(audit.posts).toBe(2);
    expect(audit.postsGrounded).toBe(2);
  });

  it('a floating platform changes the audit instead of passing silently', () => {
    const data = normalStop();
    const platform = data.parts[0];
    platform.matrix = new THREE.Matrix4().makeTranslation(0, ROAD_BASE_Y + 0.35, 0).toArray();
    const audit = stopFromData(data, 'low').userData.audit as { platformBottomY: number; postsGrounded: number; posts: number };
    expect(audit.platformBottomY).not.toBeCloseTo(ROAD_BASE_Y, 3);
    expect(audit.postsGrounded).toBeLessThan(audit.posts);
  });

  it('merges several stops by material while keeping one metadata group per stop', () => {
    const groups = [stopFromData(normalStop(1), 'low'), stopFromData(normalStop(2), 'low')];
    const merged = mergeStopGroups(groups);
    const meshes = merged.children.filter(child => (child as THREE.Mesh).isMesh);
    const metadata = merged.children.filter(child => child.name.startsWith('bus stop '));
    expect(metadata).toHaveLength(2);
    expect(metadata.map(group => (group.userData.audit as { parts: Record<string, number> }).parts['站台面'])).toEqual([1, 1]);
    // Two stops, four material kinds: still four draw units, not two stops × four.
    expect(meshes).toHaveLength(4);
    expect(meshes.every(mesh => (mesh as THREE.Mesh).userData.materialKind)).toBe(true);
  });
});
