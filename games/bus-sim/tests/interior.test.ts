import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildK8Bus } from '../src/bus-model';

/**
 * 0.4.5 cabin interior gate (in isolation from the render audit in
 * `terminal-interior.spec.ts`): the bus must expose named seats, grab poles,
 * floor, front sign, card reader and window liners, and every interior mesh is
 * tagged so the scene can render the cabin without the body shell.
 */
function countName(root: THREE.Object3D, name: string): number {
  let count = 0;
  root.traverse(object => { if (object.name === name) count++; });
  return count;
}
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
  const names = ['座椅', '扶手立杆', '扶手横杆', '地板', '侧窗内壁', '前部线路牌', '刷卡机'] as const;

  it('builds the named cabin parts', () => {
    expect(countName(model.root, '座椅')).toBeGreaterThanOrEqual(8);
    expect(countName(model.root, '扶手立杆')).toBeGreaterThanOrEqual(4);
    expect(countName(model.root, '扶手横杆')).toBeGreaterThanOrEqual(1);
    expect(countName(model.root, '地板')).toBe(1);
    expect(countName(model.root, '侧窗内壁')).toBe(2);
    expect(countName(model.root, '前部线路牌')).toBe(1);
    expect(countName(model.root, '刷卡机')).toBe(1);
  });

  it('tags interior meshes for the isolated cabin render', () => {
    expect(interiorMeshes(model.root)).toBeGreaterThan(30);
    expect(exteriorMeshes(model.root)).toBeGreaterThan(50);
  });

  it('keeps the interior when both doors swing open', () => {
    const before = names.map(name => countName(model.root, name));
    model.setDoors(1, 1);
    expect(names.map(name => countName(model.root, name))).toEqual(before);
    expect((model.doors.front.userData.leaves as THREE.Group[]).length).toBe(2);
  });
});
