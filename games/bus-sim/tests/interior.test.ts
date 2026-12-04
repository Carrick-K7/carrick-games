import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildK8Bus } from '../src/bus-model';

/**
 * Cabin interior gate (0.4.5, merged form since 0.6.2). The parts are counted by name
 * before the per-material merge and recorded on the root, so every seat and pole is still
 * audited while the scene draws the cabin as a handful of meshes. The isolated cabin render
 * uses those merged meshes (they stay tagged `interior`).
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

describe('0.4.5 车厢内饰', () => {
  const model = buildK8Bus('medium');
  const parts = model.root.userData.interiorParts as Record<string, number>;
  const stats = model.root.userData.mergeStats as { interiorBefore: number; interiorMerged: number };

  it('builds the named cabin parts (recorded before the merge)', () => {
    expect(parts['座椅']).toBeGreaterThanOrEqual(8);
    expect(parts['扶手立杆']).toBeGreaterThanOrEqual(4);
    expect(parts['扶手横杆']).toBeGreaterThanOrEqual(1);
    expect(parts['地板']).toBe(1);
    expect(parts['侧窗内壁']).toBe(2);
    expect(parts['前部线路牌']).toBe(1);
    expect(parts['刷卡机']).toBe(1);
  });

  it('merges the cabin by material and keeps it renderable alone', () => {
    const meshes = interiorMeshes(model.root);
    expect(meshes).toBe(stats.interiorMerged);
    expect(stats.interiorBefore).toBeGreaterThan(30);
    expect(meshes).toBeGreaterThanOrEqual(4);
    expect(meshes).toBeLessThanOrEqual(12);
    model.root.traverse(object => {
      const mesh = object as THREE.Mesh;
      if (mesh.isMesh && object.userData.interior === true) expect(object.userData.interiorMerged).toBe(true);
    });
    // 0.6.3: wheels (18 -> 3) and door leaves (16 -> 4) left the exterior count; the
    // shell, lamps, cabin and wheels still have to be there.
    expect(exteriorMeshes(model.root)).toBeGreaterThanOrEqual(30);
  });

  it('keeps the interior when both doors swing open', () => {
    const before = { ...parts };
    model.setDoors(1, 1);
    expect(model.root.userData.interiorParts).toEqual(before);
    expect((model.doors.front.userData.leaves as THREE.Group[]).length).toBe(2);
  });
});
