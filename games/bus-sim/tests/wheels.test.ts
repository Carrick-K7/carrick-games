import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { applyWheelPose, FRONT_WHEEL_COUNT, wheelSpinRadians } from '../src/bus-model';

function wheels(count = 6, radiusM = 0.4783): THREE.Group[] {
  return Array.from({ length: count }, () => {
    const wheel = new THREE.Group();
    wheel.userData.radius = radiusM;
    return wheel;
  });
}

describe('K8 wheel geometry', () => {
  it('turns wheels by travelled distance divided by radius', () => {
    expect(wheelSpinRadians(10, 0.5)).toBeCloseTo(20, 12);
    const k8 = wheels();
    applyWheelPose(k8, { odometerMeters: 100, steerAngleRad: 0 });
    for (const wheel of k8) expect(wheel.rotation.x).toBeCloseTo(100 / 0.4783, 9);
  });

  it('flips the spin sign when the bus rolls backwards', () => {
    const k8 = wheels();
    applyWheelPose(k8, { odometerMeters: 12, steerAngleRad: 0 });
    expect(k8[0]!.rotation.x).toBeGreaterThan(0);
    applyWheelPose(k8, { odometerMeters: -12, steerAngleRad: 0 });
    expect(k8[0]!.rotation.x).toBeLessThan(0);
    expect(k8[0]!.rotation.x).toBeCloseTo(-12 / 0.4783, 9);
  });

  it('steers only the front pair and uses the steered spin axis', () => {
    const k8 = wheels();
    applyWheelPose(k8, { odometerMeters: 6, steerAngleRad: 0.3 });
    for (let index = 0; index < FRONT_WHEEL_COUNT; index++) {
      expect(k8[index]!.rotation.y).toBeCloseTo(0.3, 12);
      expect(k8[index]!.rotation.order).toBe('YXZ');
    }
    for (let index = FRONT_WHEEL_COUNT; index < k8.length; index++) {
      expect(k8[index]!.rotation.y).toBe(0);
      expect(k8[index]!.rotation.order).toBe('YXZ');
    }
  });

  it('never divides by a zero/degenerate radius', () => {
    expect(Number.isFinite(wheelSpinRadians(5, 0))).toBe(true);
    expect(wheelSpinRadians(5, 0)).toBeCloseTo(100, 9);
  });
});
