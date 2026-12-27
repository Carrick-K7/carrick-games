import * as THREE from 'three';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  advanceVillaWardrobes, createVillaWardrobe, createVillaWardrobes, toggleVillaWardrobe,
  VILLA_MASTER_WARDROBE as W, villaOpenableLabel,
} from '../src/villaWardrobe.js';
import { villaCollides } from '../src/villaWorld.js';

const room = new THREE.Group(), wardrobe = createVillaWardrobe(room);
const doors = wardrobe.root.children.filter((o): o is THREE.InstancedMesh => o instanceof THREE.InstancedMesh);
const brass = doors.find(o => (o.material as THREE.Material).name === 'wardrobe/satin-pull')!;
const leaves = Array.from({ length: 10 }, (_, i) => room.getObjectByName(`wardrobe/door-${i + 1}`)!);
beforeEach(() => { wardrobe.update(); room.updateMatrixWorld(true); });
afterAll(() => {
  const materials = new Set<THREE.Material>();
  room.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    if (o instanceof THREE.InstancedMesh) o.dispose();
    o.geometry.dispose(); materials.add(o.material);
  });
  for (const m of materials) {
    for (const value of Object.values(m)) if (value instanceof THREE.Texture) value.dispose();
    m.dispose();
  }
  room.clear();
});

type Point = [number, number, number];
function cast(leaf: THREE.Object3D, from: Point, to: Point) {
  const a = leaf.localToWorld(new THREE.Vector3(...from)), b = leaf.localToWorld(new THREE.Vector3(...to));
  return new THREE.Raycaster(a, b.clone().sub(a).normalize(), 0, a.distanceTo(b)).intersectObjects(doors, false)[0];
}

describe('master wardrobe brasswork', () => {
  it('seats both bevelled rings into the panel and maintains a 78 mm finger space on all ten closed fronts', () => {
    for (const [i, leaf] of leaves.entries()) {
      for (const y of [-.32, .01]) {
        const depth = (x: number) => {
          const hit = cast(leaf, [x, y, .15], [x, y, 0]);
          expect(hit.instanceId).toBe(i);
          return leaf.worldToLocal(hit.point).z;
        };
        const rim = depth(.0234);
        expect(rim - depth(.0166)).toBeGreaterThan(.0015);
        expect(rim - depth(.025)).toBeGreaterThan(.003);
        expect(depth(.027)).toBeCloseTo(.013, 4);
        expect(cast(leaf, [0, y, -.04], [0, y, 0]).object).toBe(brass);
      }
      for (const y of [-.266, -.155, -.044]) {
        const back = cast(leaf, [0, y, .052], [0, y, .14]);
        const oak = cast(leaf, [0, y, .052], [0, y, 0]);
        expect(back.object).toBe(brass);
        expect(back.distance + oak.distance).toBeCloseTo(.078, 4);
        expect(cast(leaf, [-.055, y, .078], [.055, y, .078])).toBeUndefined();
      }
    }
  });

  it('keeps the directional satin strokes and straight specular line in the existing metal draw', () => {
    expect(doors).toHaveLength(3);
    expect(doors.every(m => m.count === 10 && !m.geometry.groups.length)).toBe(true);
    expect(brass.geometry.index!.count / 3).toBeLessThanOrEqual(432);
    const material = brass.material as THREE.MeshStandardMaterial;
    const map = material.roughnessMap as THREE.DataTexture;
    expect(map.generateMipmaps).toBe(true);
    expect(map.image.data!.byteLength).toBeLessThanOrEqual(1024);
    const grain = Array.from(map.image.data! as Uint8Array).filter((_, i) => i % 2);
    expect(Math.max(...grain) - Math.min(...grain)).toBeGreaterThan(80);
    const sample = (x: number, y: number) => cast(leaves[6], [x, y, .14], [x, y, .10]);
    const top = sample(.002, -.04), base = sample(.002, -.27), side = sample(.009, -.04);
    expect(top.uv!.y).toBeCloseTo(base.uv!.y, 5);
    expect(Math.abs(top.uv!.y - side.uv!.y)).toBeGreaterThan(.08);
    expect(top.normal!.normalize().dot(base.normal!.normalize())).toBeGreaterThan(.9999);
  });

  it('holds the hinge axis and fourth-bay interaction through a timed open and close', () => {
    const state = createVillaWardrobes(), bay = room.getObjectByName('Bedroom/wardrobe-bay-4')!;
    const carcass = wardrobe.colliders.filter(c => !wardrobe.doorColliders.includes(c));
    expect(2.90 - Math.max(...carcass.map(c => c.maxZ))).toBeCloseTo(1.97, 5);
    expect(bay.position.x).toBeCloseTo(W.approach.x, 5);
    expect(W.approach).toEqual({ x: -12.26, y: 3.6, z: 2.05 });
    const pivot = (leaf: THREE.Object3D, i: number) => leaf.localToWorld(new THREE.Vector3(i % 2 ? .248 : -.248, 0, 0));
    const hinges = leaves.map(pivot);
    for (const opening of [true, false]) {
      expect(toggleVillaWardrobe(state, W.id)).toBe(true);
      expect(villaOpenableLabel(W.id, state.wardrobes[W.id].open, true)).toBe(opening ? '关闭衣柜' : '打开衣柜');
      for (const progress of [.5, opening ? 1 : 0]) {
        advanceVillaWardrobes(state, .475);
        expect(wardrobe.update(state)).toBe(true);
        room.updateMatrixWorld(true);
        expect(villaCollides(W.approach, wardrobe.colliders, 1.75)).toBe(false);
        for (const [i, leaf] of leaves.entries()) {
          expect(leaf.userData.openFraction).toBeCloseTo(progress);
          expect(pivot(leaf, i).distanceTo(hinges[i])).toBeLessThan(1e-6);
          const handle = cast(leaf, [0, -.15, .14], [0, -.15, .10]);
          expect(handle.object).toBe(brass);
          expect(handle.instanceId).toBe(i);
          if (!progress) expect(handle.point.z).toBeCloseTo(W.handleFrontZ, 5);
          expect(leaf.worldToLocal(handle.point).z).toBeCloseTo(.119, 5);
        }
      }
    }
  });
});
