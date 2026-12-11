import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildK8Bus, measureK8Bus } from '../src/bus-model';

/**
 * Cabin interior gate (0.4.5, merged form since 0.6.2). The parts are counted by name
 * before the per-material merge and recorded on the root, so every seat and pole is still
 * audited while the scene draws the cabin as a handful of meshes. The isolated cabin render
 * uses those merged meshes (they stay tagged `interior`).
 *
 * 0.9.x Phase 2-2: the cabin is the 二踏 structure with the factory 31-seat layout, so the
 * gate pins the seat count and measures the real floor heights with vertical rays.
 */
function interiorMeshes(root: THREE.Object3D): number {
  let count = 0;
  root.traverse(object => { if ((object as THREE.Mesh).isMesh && object.userData.interior === true) count++; });
  return count;
}
function exteriorMeshes(root: THREE.Object3D): number {
  let count = 0;
  root.traverse(object => { if ((object as THREE.Mesh).isMesh && object.userData.interior !== true) count++; });
  return count;
}

/** First surface a vertical ray meets, in metres above the ground. */
function surfaceBelow(model: ReturnType<typeof buildK8Bus>, x: number, z: number, fromY = 2.0): number {
  model.root.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(new THREE.Vector3(x, fromY, z), new THREE.Vector3(0, -1, 0));
  const hits = ray.intersectObject(model.root, true);
  if (!hits.length) throw new Error(`no surface under x=${x} z=${z}`);
  return hits[0].point.y;
}

describe('0.4.5 车厢内饰', () => {
  const model = buildK8Bus('medium');
  const parts = model.root.userData.interiorParts as Record<string, number>;
  const stats = model.root.userData.mergeStats as { interiorBefore: number; interiorMerged: number };

  it('builds the named cabin parts (recorded before the merge)', () => {
    // 原厂乘客座位 31（厂家/深交资料）；司机座椅另计。
    expect(parts['座椅']).toBe(31);
    expect(parts['司机座椅']).toBe(1);
    expect(parts['扶手立杆']).toBeGreaterThanOrEqual(4);
    expect(parts['扶手横杆']).toBeGreaterThanOrEqual(1);
    expect(parts['地板']).toBe(1);
    expect(parts['后山甲板']).toBe(1);
    // Phase 2-4：玻璃透明后两块不透明的侧窗内壁撤掉了。
    expect(parts['侧窗内壁']).toBeUndefined();
    expect(parts['前部线路牌']).toBe(1);
    expect(parts['刷卡机']).toBe(1);
  });

  it('merges the cabin by material and keeps it renderable alone', () => {
    const meshes = interiorMeshes(model.root);
    expect(meshes).toBe(stats.interiorMerged);
    expect(stats.interiorBefore).toBeGreaterThan(30);
    expect(meshes).toBeGreaterThanOrEqual(1);
    expect(meshes).toBeLessThanOrEqual(3);
    model.root.traverse(object => {
      const mesh = object as THREE.Mesh;
      if (mesh.isMesh && object.userData.interior === true) expect(object.userData.interiorMerged).toBe(true);
    });
    // 0.6.3: wheels (18 -> 3) and door leaves (16 -> 4) left the exterior count; the
    // shell, lamps, cabin and wheels still have to be there.
    expect(exteriorMeshes(model.root)).toBeGreaterThanOrEqual(10);
  });

  it('keeps the interior when both doors swing open', () => {
    const before = { ...parts };
    model.setDoors(1, 1);
    expect(model.root.userData.interiorParts).toEqual(before);
    expect((model.doors.front.userData.leaves as THREE.Group[]).length).toBe(2);
  });
});

describe('0.9.x Phase 2-2 二踏结构', () => {
  const model = buildK8Bus('high');

  it('puts the threshold at 0.34 m, the main floor at 0.64 m and the rear deck at 1.02 m', () => {
    // 向下打射线量真实几何：门槛（一级踏步）、主地板（二踏的第二级）、甲板中间踏步、后山甲板。
    expect(surfaceBelow(model, -1.08, 4.15)).toBeCloseTo(0.34, 3);
    expect(surfaceBelow(model, -1.08, -0.70)).toBeCloseTo(0.34, 3);
    expect(surfaceBelow(model, 0, 0.70)).toBeCloseTo(0.64, 3);
    expect(surfaceBelow(model, 0, -1.20)).toBeCloseTo(0.83, 3);
    expect(surfaceBelow(model, 0, -3.20)).toBeCloseTo(1.02, 3);
  });

  it('keeps the announced height from the ground and reports the 240 mm skirt clearance', () => {
    const audit = measureK8Bus(model);
    expect(audit.dimensions.heightM).toBeCloseTo(3.15, 3);
    expect(audit.dimensions.groundClearanceM).toBeCloseTo(0.24, 3);
  });
});
