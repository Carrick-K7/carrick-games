import * as THREE from 'three';
import { describe, it, expect } from 'vitest';
import { SPORTS } from '../src/villaSports';
import { createSport } from '../src/villaSportsModel';
import { VILLA_ROAD_SPECS } from '../src/villaFleet';
import { VILLA_ROAD_SIGHT } from '../src/villaRoadSight';

describe.each(SPORTS)('%s sports cabin', (id) => {
  it('keeps a laminated windshield in front of the actual driver and only the Roadster has roof glass', () => {
    const root = new THREE.Group(),
      rig = createSport(root, id);
    const pose = VILLA_ROAD_SPECS[id].create();
    const state = { [id]: pose };
    rig.update(0, state);
    root.updateMatrixWorld(true);
    const car = root.getObjectByName('villa-' + id)!;
    const s = VILLA_ROAD_SIGHT[id],
      origin = car.localToWorld(new THREE.Vector3(s.x, s.y, s.z));
    const ray = (dx: number, dy: number, dz: number) => {
      const cast = new THREE.Raycaster(origin, new THREE.Vector3(dx, dy, dz).normalize(), 0.001, 2.1);
      return cast.intersectObject(car).map((hit) => (hit.object as THREE.Mesh).material as THREE.Material);
    };
    for (const x of [-0.23, 0, 0.17]) {
      const glass = ray(x, -0.04, 1)[0] as THREE.MeshPhysicalMaterial;
      expect(glass?.isMeshPhysicalMaterial).toBe(true);
      expect(glass.transparent && !glass.depthWrite && glass.side === THREE.DoubleSide).toBe(true);
      expect(glass.opacity).toBeGreaterThan(0.3);
    }
    expect(ray(0, 1, 0).some((m) => m.transparent)).toBe(id === 'roadster');
    const ink = car.getObjectByName('bonded-driver-readouts') as THREE.Mesh;
    const ranges = ink.userData.roadReadouts,
      v = ink.geometry.index!.version;
    expect(ranges.gear.count).toBeGreaterThan(0);
    Object.assign(pose, { speed: 25, steering: 0.18, x: pose.x - 5 });
    const lastX = rig.colliders[0].minX;
    rig.update(0.25, state);
    expect(ranges.speed.count).toBeGreaterThan(12);
    expect(ink.geometry.index!.version).toBeGreaterThan(v);
    expect(rig.colliders[0].minX - lastX).toBeCloseTo(-5, 2);
    expect(Math.abs(car.getObjectByName(id + '-steering')!.rotation.z)).toBeGreaterThan(0.25);
    pose.speed = 0;
    rig.update(0, { ...state, [id + 'DoorOpen']: true });
    expect(rig.doorProgress).toBe(1);
    expect(Math.abs(car.getObjectByName(id + '-driver-door')!.rotation.y)).toBeGreaterThan(0.95);
    const materials = new Set<THREE.Material>();
    root.traverse((m) => {
      if (m instanceof THREE.Mesh) {
        m.geometry.dispose();
        materials.add(m.material);
      }
    });
    for (const m of materials) m.dispose();
  });
});
