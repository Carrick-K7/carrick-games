import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { advanceVillaPark, createVillaParkRun, villaParkAvailable, villaParkBay, villaParkRoute, villaVehicleParked, type VillaParkLimits, type VillaParkVehicle } from '../src/villaAutopilot.js';
import { advanceVillaDriving, createVillaDriving, type VillaDrivingState } from '../src/villaDriving.js';
import { createVillaEstateModel } from '../src/villaEstateModel.js';
import { advanceVillaPickup, createVillaPickup } from '../src/villaPickup.js';
import { advanceVillaSuv, createVillaSuv } from '../src/villaSuv.js';
import { VILLA_GARAGE_BAYS, VILLA_SUV_LIMITS, VILLA_PICKUP_LIMITS } from '../src/villaEstateLayout.js';
import type { VillaCollider } from '../src/villaWorld.js';

const vehicles = ['car', 'pickup', 'suv'] as const;
const limits: Record<VillaParkVehicle, VillaParkLimits> = {
  car: { halfWidth: .96, halfLength: 2.36, wheelbase: 2.92, maxSpeed: 7, maxReverse: 3, maxSteer: .56 },
  pickup: VILLA_PICKUP_LIMITS,
  suv: VILLA_SUV_LIMITS,
};
const create: Record<VillaParkVehicle, () => VillaDrivingState> = { car: createVillaDriving, pickup: createVillaPickup, suv: createVillaSuv };
const advance: Record<VillaParkVehicle, typeof advanceVillaDriving> = {
  car: advanceVillaDriving, pickup: advanceVillaPickup, suv: advanceVillaSuv,
};
const dispose = (root: THREE.Object3D) => {
  const materials = new Set<THREE.Material>();
  root.traverse(node => { if (node instanceof THREE.Mesh) { node.geometry.dispose(); (Array.isArray(node.material) ? node.material : [node.material]).forEach(m => materials.add(m)); } });
  materials.forEach(m => m.dispose());
};

describe('villa one-key parking', () => {
  // Known limitation, reported rather than hidden: a car left sideways deep in
  // the garage (not in a bay) can need more maneuvering room than pure pursuit
  // gives it, so the run reports failed and the player keeps control.
  it('routes from every corner of the estate onto the drive, the apron and finally the bay', () => {
    const starts = [
      { x: 24, z: 34, yaw: -.4 },   // scenic oval, south of the house
      { x: -8, z: 60, yaw: 1.2 },   // south fields
      { x: 12, z: 14, yaw: .1 },    // entrance forecourt
      { x: 40, z: 26, yaw: 2.6 },   // east link
      { x: -14, z: 12, yaw: 3.0 },  // west lawn beside the pool
      { x: 34, z: 12, yaw: 0 },     // already on the garage drive
      { x: 33, z: 4, yaw: .3 },     // on the apron
    ];
    for (const start of starts) {
      for (const vehicle of vehicles) {
        const bay = villaParkBay(vehicle);
        const route = villaParkRoute(vehicle, start);
        expect(route.length, JSON.stringify(start)).toBeGreaterThan(2);
        expect(route[0]).toEqual({ x: start.x, z: start.z });
        expect(route[route.length - 1]).toEqual(bay);
        // The tail is always the apron line, then straight into the bay.
        expect(route[route.length - 2]).toEqual({ x: bay.x, z: route[route.length - 3]!.z });
      }
    }
  });

  describe('estate approaches', () => {
    const starts = [
      { x: 24, z: 34, yaw: -.4 }, { x: -8, z: 60, yaw: 1.2 }, { x: 12, z: 14, yaw: .1 },
      { x: 40, z: 26, yaw: 2.6 }, { x: -14, z: 12, yaw: 3.0 }, { x: 34, z: 20, yaw: 0 },
      { x: 31, z: 9, yaw: .6 },
    ];
    let obstacles: readonly VillaCollider[];
    beforeAll(() => {
      const scene = new THREE.Group();
      obstacles = createVillaEstateModel(scene).colliders;
      return () => dispose(scene);
    });

    it.each(vehicles)('drives %s home from every start pose without a collision', vehicle => {
      const drive = advance[vehicle], bay = villaParkBay(vehicle), dt = 1 / 60;
      for (const start of starts) {
        const label = `${vehicle} from ${JSON.stringify(start)}`;
        const state = Object.assign(create[vehicle](), start), run = createVillaParkRun();
        run.active = true; run.points = villaParkRoute(vehicle, state);
        let arrived = false, collisions = 0, steps = 0;
        for (; steps < 60 * 420 && !arrived; steps++) {
          const control = advanceVillaPark(vehicle, state, state.speed, limits[vehicle], run, dt);
          // Stop on the first failed tick, without building a matcher on every good one.
          if (run.failed !== '') break;
          drive(state, control.input, dt, obstacles);
          collisions += state.collisions;
          arrived = control.arrived;
        }
        expect(run.failed, `${label} at step ${steps}`).toBe('');
        expect(arrived, `${label} stopped at ${state.x}, ${state.z}`).toBe(true);
        // The same sedan run must also meet the original 300 s deadline. Count
        // completed ticks, not accumulated floating-point seconds, at the boundary.
        if (vehicle === 'car') expect(steps, label).toBeLessThanOrEqual(60 * 300);
        expect(villaVehicleParked(vehicle, state), `${label} settled in its own bay`).toBe(true);
        expect(Math.hypot(state.x - bay.x, state.z - bay.z), label).toBeLessThan(.05);
        expect(collisions, `${label} hit something`).toBe(0);
      }
    });
  });

  it('refuses a car left sideways on the garage floor and offers the estate ones', () => {
    for (const vehicle of vehicles) {
      expect(villaParkAvailable(vehicle, { x: 36, z: -6, yaw: Math.PI })).toBe(false);
      expect(villaParkAvailable(vehicle, { x: 36, z: -6, yaw: 0 })).toBe(false);
      expect(villaParkAvailable(vehicle, { x: 12, z: 16, yaw: 0 })).toBe(true);
      expect(villaParkAvailable(vehicle, { ...villaParkBay(vehicle), yaw: 0 })).toBe(true);
      expect(villaParkAvailable(vehicle, { x: villaParkBay(vehicle).x, z: 6, yaw: 0 })).toBe(true);
    }
  });
  it('reports a parked car as parked and refuses to treat another bay as home', () => {
    for (const vehicle of vehicles) {
      const state = create[vehicle]();
      expect(villaVehicleParked(vehicle, state)).toBe(true);
      const other = VILLA_GARAGE_BAYS.find(bay => bay.x !== villaParkBay(vehicle).x)!;
      expect(villaVehicleParked(vehicle, { ...state, x: other.x })).toBe(false);
      expect(villaVehicleParked(vehicle, { ...state, yaw: Math.PI / 2 })).toBe(false);
    }
  });
});
