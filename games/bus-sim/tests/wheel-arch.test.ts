import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildK8Bus } from '../src/bus-model';

/**
 * 0.9.x Phase 2-3：裙边在轮拱处是矩形切口，拱圈外侧的两个上角不能漏出车内；暗色衬板各档都要有
 * （low 档此前没有衬板，后轮拱处能看到后山甲板以上的车厢）。
 *
 * 做法：从车外正对目标点打水平射线，第一层必须是车身（裙边补板 / 衬板），不能是内饰。
 * 轮拱参数与 buildK8Bus 同源（K8_MODEL）：轴距 5.00 m、前悬 2.33 m、后悬 3.16 m、车长 10.49 m
 * → 前轴 z = 2.915、后轴 z = -2.085；轮径 0.9565 → 轮心高 0.47825；轮拱开口 1.186 → 半径 0.593。
 */
const FRONT_AXLE_Z = 2.915, REAR_AXLE_Z = -2.085, ARCH_HALF = 0.593, WHEEL_RADIUS = 0.47825;
// Phase 2-5 干线涂装：墙面外表面直接落在公告半宽 1.250 m（此前墙面内收 2 mm，靠凸出的细条撑到 1.250）。
const WALL_HALF = 1.25, LINER_X = 1.19, SKIRT_BOTTOM = 0.24;

type BusModel = ReturnType<typeof buildK8Bus>;

/** First surface a horizontal ray meets when looking at the body side from outside. */
function firstHit(model: BusModel, side: 1 | -1, y: number, z: number): THREE.Intersection | null {
  model.root.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(new THREE.Vector3(side * 3, y, z), new THREE.Vector3(-side, 0, 0));
  return ray.intersectObject(model.root, true)[0] ?? null;
}

function isInterior(object: THREE.Object3D | null): boolean {
  for (let walk = object; walk; walk = walk.parent) if (walk.userData?.interior === true) return true;
  return false;
}

describe('0.9.x Phase 2-3 轮拱上角与衬板', () => {
  // 第三条在 high 档要打约一万条射线（每条都重算一次世界矩阵），本地约 2 s、CI 机器上 5.1 s，
  // 正好压在 vitest 默认的 5 s 上。给显式超时，断言不动。
  for (const quality of ['low', 'medium', 'high'] as const) {
    it(`closes the arch corners with body panel at ${quality}`, { timeout: 60_000 }, () => {
      const model = buildK8Bus(quality);
      for (const side of [-1, 1] as const) for (const axle of [FRONT_AXLE_Z, REAR_AXLE_Z]) for (const dz of [-1, 1]) {
        // 拱圈外侧上角：离轮心 0.563 m（半个拱宽内 3 cm）、高于轮心 0.55 m，落在补板范围内。
        const hit = firstHit(model, side, WHEEL_RADIUS + 0.55, axle + dz * (ARCH_HALF - 0.03));
        expect(hit, `no hit at side ${side} axle ${axle} dz ${dz}`).not.toBeNull();
        expect(isInterior(hit!.object)).toBe(false);
        expect(Math.abs(hit!.point.x)).toBeCloseTo(WALL_HALF, 3);
      }
    });

    it(`keeps the wheel-well backing in front of the tyre edge at ${quality}`, { timeout: 60_000 }, () => {
      const model = buildK8Bus(quality);
      for (const side of [-1, 1] as const) for (const axle of [FRONT_AXLE_Z, REAR_AXLE_Z]) {
        // 轮胎外径与拱圈内径之间（半径 0.49 m，装饰圈不覆盖这里）：第一层只能是衬板。
        const hit = firstHit(model, side, WHEEL_RADIUS + 0.49, axle);
        expect(hit, `no hit at side ${side} axle ${axle}`).not.toBeNull();
        expect(isInterior(hit!.object)).toBe(false);
        expect(Math.abs(hit!.point.x)).toBeCloseTo(LINER_X, 3);
      }
    });

    it(`shows only tyre, ring and backing inside the arch opening at ${quality}`, { timeout: 60_000 }, () => {
      const model = buildK8Bus(quality);
      for (const side of [-1, 1] as const) for (const axle of [FRONT_AXLE_Z, REAR_AXLE_Z]) {
        for (let y = SKIRT_BOTTOM; y <= WHEEL_RADIUS + ARCH_HALF; y += 0.02) {
          for (let dz = -ARCH_HALF; dz <= ARCH_HALF; dz += 0.02) {
            const dy = y - WHEEL_RADIUS;
            if (dy >= 0 && Math.hypot(dy, dz) > ARCH_HALF) continue;   // 拱圈外：裙边 / 补板
            // 轮胎多边形（最粗的 low 档 14 段）的内切圆以内必是轮胎；再往外的整圈都由衬板兜住。
            if (Math.hypot(dy, dz) < WHEEL_RADIUS * Math.cos(Math.PI / 14) - 0.004) continue;
            const hit = firstHit(model, side, y, axle + dz);
            const where = `side ${side} axle ${axle} y ${y.toFixed(2)} dz ${dz.toFixed(2)}`;
            expect(hit, `no hit at ${where}`).not.toBeNull();
            expect(isInterior(hit!.object), `interior visible at ${where}`).toBe(false);
            expect(hit!.point.x * side, `far side visible at ${where}`).toBeGreaterThanOrEqual(1.15);
          }
        }
      }
    });
  }
});
