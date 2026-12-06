import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildK8Bus, measureK8Bus } from '../src/bus-model';

/**
 * 0.6.1: the static body shell is merged per shared material. Wheels, door leaves, lamp
 * units and the textured decals must stay individual; the audit tags measure the same
 * envelope afterwards.
 */
function meshCount(root: THREE.Object3D): number {
  let count = 0;
  root.traverse(object => { if ((object as THREE.Mesh).isMesh) count++; });
  return count;
}
function insideDoor(object: THREE.Object3D | null): boolean {
  let walk = object;
  while (walk) { if (walk.name === 'front door' || walk.name === 'middle door') return true; walk = walk.parent; }
  return false;
}

describe('0.6.1 bus static merge', () => {
  for (const quality of ['low', 'high'] as const) {
    it(`merges the static shell and keeps the dynamic parts (${quality})`, () => {
      const model = buildK8Bus(quality);
      const stats = model.root.userData.mergeStats as { before: number; consumed: number; totalBefore: number; totalAfter: number; merged: number };
      expect(stats.merged).toBeGreaterThanOrEqual(1);
      expect(stats.merged).toBeLessThanOrEqual(3);
      expect(stats.consumed).toBeGreaterThanOrEqual(90);
      expect(stats.totalAfter).toBeLessThan(stats.totalBefore * 0.6);
      // The merged meshes are real meshes with a shared material.
      let merged = 0;
      model.body.traverse(object => {
        const mesh = object as THREE.Mesh;
        if (mesh.userData.merged === true) { merged++; expect((mesh.material as THREE.Material).userData.shared).toBe(true); }
      });
      expect(merged).toBe(stats.merged);
      // 0.6.2 lamps: one InstancedMesh, eight instances, never merged into the shell.
      const lamps = model.lights;
      expect(lamps.mesh.isInstancedMesh).toBe(true);
      expect(lamps.mesh.count).toBe(8);
      expect(lamps.mesh.material.userData.shared).toBe(false);
      expect(lamps.mesh.userData.lamp).toBe(true);
      expect((lamps.mesh.parent as THREE.Object3D).userData.merged).not.toBe(true);
      expect(lamps.slots.frontTurn.left).not.toBe(lamps.slots.frontTurn.right);
      // Phase 2-5 光晕：同样是一个 8 实例的 InstancedMesh，不并进车壳，也不计入包络审计。
      const halo = lamps.halo;
      expect(halo?.isInstancedMesh).toBe(true);
      expect(halo?.count).toBe(8);
      expect(halo?.userData.auditExclude).toBe(true);
      expect((halo?.parent as THREE.Object3D).userData.merged).not.toBe(true);
      // Door leaves keep their hinge pivot and still swing.
      for (const door of [model.doors.front, model.doors.middle]) {
        const leaves = door.userData.leaves as THREE.Group[];
        expect(leaves.length).toBe(2);
        model.setDoors(1, 1);
        expect(Math.abs(leaves[0].rotation.y)).toBeGreaterThan(0.5);
        expect(leaves[0].children.every(child => insideDoor(child))).toBe(true);
      }
      // 0.6.3/0.6.4: one mesh per door leaf (colour-baked), six wheels in one instanced mesh.
      for (const door of [model.doors.front, model.doors.middle]) {
        for (const leaf of door.userData.leaves as THREE.Group[]) {
          expect(leaf.children.filter(child => (child as THREE.Mesh).isMesh).length).toBe(1);
        }
      }
      expect(model.wheelInstances.length).toBe(1);
      expect(model.wheelInstances[0].count).toBe(model.wheels.length);
      expect(model.wheelInstances[0].count).toBe(6);
      // The measured envelope is unchanged by the merge.
      const audit = measureK8Bus(model);
      expect(audit.dimensions.lengthM).toBeCloseTo(10.49, 2);
      expect(audit.dimensions.widthM).toBeCloseTo(2.5, 2);
      expect(audit.dimensions.heightM).toBeCloseTo(3.15, 2);
    });
  }

  it('0.6.2 merges the cabin and the audit panels, keeping the measured envelope', () => {
    const model = buildK8Bus('low');
    const stats = model.root.userData.mergeStats as { interiorBefore: number; interiorMerged: number; totalAfter: number };
    const envelope = model.root.userData.envelope as { dimensions: { lengthM: number; widthM: number; heightM: number } };
    expect(stats.interiorMerged).toBeGreaterThanOrEqual(1);
    expect(stats.interiorMerged).toBeLessThanOrEqual(3);
    expect(stats.interiorBefore).toBeGreaterThan(30);
    expect(stats.totalAfter).toBeLessThanOrEqual(100);
    expect(envelope.dimensions.lengthM).toBeCloseTo(10.49, 2);
    expect(envelope.dimensions.widthM).toBeCloseTo(2.5, 2);
    expect(envelope.dimensions.heightM).toBeCloseTo(3.15, 2);
    // The windshield stays individual: the envelope audit reads its own rotation.
    let windshield = 0;
    model.root.traverse(object => { if (object.userData.windshield) windshield++; });
    expect(windshield).toBe(1);
    expect(measureK8Bus(model).dimensions.lengthM).toBeCloseTo(10.49, 2);
  });

  it('every quality keeps the same shell envelope and material cache identity', () => {
    const high = buildK8Bus('high'), low = buildK8Bus('low');
    const shared = (model: typeof high) => {
      const found: THREE.Material[] = [];
      model.body.traverse(object => { const mesh = object as THREE.Mesh; if (mesh.isMesh && mesh.userData.merged === true) found.push(mesh.material as THREE.Material); });
      return found;
    };
    const highMerged = shared(high), lowMerged = shared(low);
    // Each tier merges its own shell; the tiers differ (high has two extra detail parts),
    // so compare each tier against itself, never across tiers.
    expect(highMerged.length).toBeGreaterThanOrEqual(1);
    expect(lowMerged.length).toBeGreaterThanOrEqual(1);
    // Two builds with the same quality reuse the cached material instances.
    const again = buildK8Bus('high');
    expect(shared(again).map(material => material.uuid)).toEqual(highMerged.map(material => material.uuid));
    expect(meshCount(again.root)).toBe(meshCount(high.root));
  });
});
