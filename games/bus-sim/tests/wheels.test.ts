import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { applyWheelPose, buildK8Bus, FRONT_WHEEL_COUNT, wheelSpinRadians } from '../src/bus-model';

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

  it('keeps the rolling angle and front steering in the per-instance matrices', () => {
    // 舰长点名的验收项：合并/实例化之后，按距离真实滚动 + 前轮转向仍必须逐实例成立。
    const model = buildK8Bus('low');
    const pose = { odometerMeters: 10, steerAngleRad: 0.2 };
    applyWheelPose(model.wheels, pose);
    model.syncWheelInstances();
    const matrix = new THREE.Matrix4(), position = new THREE.Vector3(), quaternion = new THREE.Quaternion(), scale = new THREE.Vector3();
    const read = (index: number) => { model.wheelInstances[0].getMatrixAt(index, matrix); matrix.decompose(position, quaternion, scale); return quaternion.clone(); };
    const radius = Number(model.wheels[0].userData.radius);
    const expectedSpin = wheelSpinRadians(10, radius);
    // 实例矩阵存在 Float32Array 里：按元素与独立算出的期望矩阵比较（实测舍入 3.8e-8）。
    // 不用四元数 `angleTo` 当门限——它走 acos，分解出的四元数与期望只差 8e-10 的点积
    // 也会被放大成 7.9e-5，1e-6 的门限只在点积恰好 ≥ 1（被截断）时才成立。
    const expected = (index: number, steer: number) => new THREE.Matrix4()
      .compose(model.wheels[index].position, new THREE.Quaternion().setFromEuler(new THREE.Euler(expectedSpin, steer, 0, 'YXZ')), new THREE.Vector3(1, 1, 1))
      .multiply(new THREE.Matrix4().makeScale(Number(model.wheels[index].userData.widthM), 1, 1));
    const maxDelta = (index: number, target: THREE.Matrix4) => {
      model.wheelInstances[0].getMatrixAt(index, matrix);
      return Math.max(...matrix.elements.map((value, i) => Math.abs(value - target.elements[i])));
    };
    expect(maxDelta(0, expected(0, 0.2)), 'front instance carries spin + steer').toBeLessThan(1e-6);
    expect(maxDelta(2, expected(2, 0)), 'rear instance carries spin only').toBeLessThan(1e-6);
    // Distance really rolls the wheels: twice the distance is a different matrix.
    const before = read(0);
    applyWheelPose(model.wheels, { ...pose, odometerMeters: 20 });
    model.syncWheelInstances();
    expect(read(0).angleTo(before)).toBeGreaterThan(0.1);
  });
});
