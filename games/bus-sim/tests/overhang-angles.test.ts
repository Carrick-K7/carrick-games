import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildK8Bus, measureK8Bus, overhangAngleDeg } from '../src/bus-model';

/**
 * 0.9.x Phase 2-6：公告接近角 / 离去角 9°/9°。
 *
 * 车轴之前 / 之后的任何车身点都必须在「与轮胎相切的 9° 切线」之上：
 *   y ≥ tanθ·d − R·(1/cosθ − 1)，d 为到车轴的水平距离，R 为轮胎半径。
 * 做法：逐顶点量真实几何（三角形上的最小值必在顶点），再用从地面向上的射线抽查裙边 / 底架 /
 * 保险杠 / 门槛下板的下沿。公告值 9° 与车轴位置写死在这里，不从模型常量导入。
 */
const APPROACH_DEG = 9, DEPARTURE_DEG = 9;
const FRONT_AXLE_Z = 2.915, REAR_AXLE_Z = -2.085, WHEEL_RADIUS = 0.47825;
const SKIRT_BOTTOM = 0.24, WALL_HALF = 1.25;

type BusModel = ReturnType<typeof buildK8Bus>;

/** 独立于模型常量的切线限值。 */
function limit(distanceM: number, angleDeg: number): number {
  const rad = angleDeg * Math.PI / 180;
  return Math.tan(rad) * distanceM - WHEEL_RADIUS * (1 / Math.cos(rad) - 1);
}

/** 悬长里所有车身顶点中切线角最小的那个，以及所有低于切线的顶点。 */
function scanOverhang(model: BusModel, end: 'front' | 'rear') {
  model.root.updateMatrixWorld(true);
  const inverseRoot = new THREE.Matrix4().copy(model.root.matrixWorld).invert();
  const local = new THREE.Matrix4();
  const vertex = new THREE.Vector3();
  const angleDeg = end === 'front' ? APPROACH_DEG : DEPARTURE_DEG;
  let lowest = { deg: 90, z: 0, y: 0 };
  const offenders: string[] = [];
  model.root.traverse(object => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    if ((mesh as THREE.InstancedMesh).isInstancedMesh) return;      // 车轮是切线的基准，不参与
    for (let walk: THREE.Object3D | null = mesh; walk; walk = walk.parent) if (walk.userData.auditExclude) return;
    const position = mesh.geometry.getAttribute('position');
    local.multiplyMatrices(inverseRoot, mesh.matrixWorld);
    for (let index = 0; index < position.count; index++) {
      vertex.fromBufferAttribute(position, index).applyMatrix4(local);
      const distance = end === 'front' ? vertex.z - FRONT_AXLE_Z : REAR_AXLE_Z - vertex.z;
      if (distance <= 0) continue;
      const deg = overhangAngleDeg(distance, vertex.y, WHEEL_RADIUS);
      if (deg < lowest.deg) lowest = { deg, z: vertex.z, y: vertex.y };
      if (vertex.y < limit(distance, angleDeg) - 1e-9) {
        offenders.push(`${end} d=${distance.toFixed(3)} y=${vertex.y.toFixed(4)} limit=${limit(distance, angleDeg).toFixed(4)}`);
      }
    }
  });
  return { lowest, offenders };
}

/** 从地面向上打射线，返回第一层车身的高度（没有命中返回 NaN）。 */
function underside(model: BusModel, x: number, z: number): number {
  model.root.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(new THREE.Vector3(x, -1, z), new THREE.Vector3(0, 1, 0));
  const hit = ray.intersectObject(model.root, true)[0];
  return hit ? hit.point.y : Number.NaN;
}

describe('0.9.x Phase 2-6 接近角 / 离去角 9°', () => {
  it('measures the 9° line against the flat skirt it replaces (fail-proof)', () => {
    // 9° 切线在车头（d = 2.33 m）与车尾（d = 3.16 m）都高于 0.24 m 的平直裙边：把这两个点代进
    // 同一个角度函数必须小于 9°，否则这道门禁量不出问题。
    expect(limit(2.33, APPROACH_DEG)).toBeGreaterThan(SKIRT_BOTTOM);
    expect(limit(3.16, DEPARTURE_DEG)).toBeGreaterThan(SKIRT_BOTTOM);
    expect(overhangAngleDeg(2.33, SKIRT_BOTTOM, WHEEL_RADIUS)).toBeLessThan(APPROACH_DEG);
    expect(overhangAngleDeg(3.16, SKIRT_BOTTOM, WHEEL_RADIUS)).toBeLessThan(DEPARTURE_DEG);
    // 反过来，切线上的点必须正好量出 9°。
    expect(overhangAngleDeg(2.33, limit(2.33, APPROACH_DEG), WHEEL_RADIUS)).toBeCloseTo(APPROACH_DEG, 6);
    expect(overhangAngleDeg(3.16, limit(3.16, DEPARTURE_DEG), WHEEL_RADIUS)).toBeCloseTo(DEPARTURE_DEG, 6);
  });

  for (const quality of ['low', 'medium', 'high', 'ultra'] as const) {
    it(`keeps every overhang vertex above the 9° line (${quality})`, () => {
      const model = buildK8Bus(quality);
      const front = scanOverhang(model, 'front'), rear = scanOverhang(model, 'rear');
      expect(front.offenders.slice(0, 5)).toEqual([]);
      expect(rear.offenders.slice(0, 5)).toEqual([]);
      expect(front.lowest.deg).toBeGreaterThanOrEqual(APPROACH_DEG);
      expect(rear.lowest.deg).toBeGreaterThanOrEqual(DEPARTURE_DEG);
      // 不能靠把悬长整个切掉过关：实测值离公告值不超过 0.5°。
      expect(front.lowest.deg).toBeLessThanOrEqual(APPROACH_DEG + 0.5);
      expect(rear.lowest.deg).toBeLessThanOrEqual(DEPARTURE_DEG + 0.5);
      // 限制点必须落在悬长末端（车头 / 车尾），不是别处碰巧更低。
      expect(front.lowest.z).toBeGreaterThan(5);
      expect(rear.lowest.z).toBeLessThan(-4.9);
    });

    it(`reports the measured angles in the model audit (${quality})`, () => {
      const angles = measureK8Bus(buildK8Bus(quality)).angles;
      expect(angles.approachDeg).toBeGreaterThanOrEqual(APPROACH_DEG);
      expect(angles.departureDeg).toBeGreaterThanOrEqual(DEPARTURE_DEG);
      expect(angles.approachLimit).not.toBeNull();
      expect(angles.departureLimit).not.toBeNull();
      console.log(`[overhang-angles] ${quality} ` + JSON.stringify(angles));
    });

    it(`raises the skirt, underbody, bumpers and door sill along the line (${quality})`, () => {
      const model = buildK8Bus(quality);
      const side = WALL_HALF - 0.025;
      // 轴距之间与轮拱旁：裙边下沿仍是 0.24 m（厂家「裙边离地间隙 240 mm」）。
      expect(underside(model, side, 0)).toBeCloseTo(SKIRT_BOTTOM, 3);
      expect(underside(model, side, 4.0)).toBeCloseTo(SKIRT_BOTTOM, 3);
      expect(underside(model, side, -3.0)).toBeCloseTo(SKIRT_BOTTOM, 3);
      // 悬长里：下沿贴着 9° 切线（+3 mm 余量），不再低于它。
      for (const [x, z] of [[side, 5.15], [-side, 5.15], [0, 4.9], [-side, -5.15], [side, -5.15], [0, -4.9]] as const) {
        const distance = z > 0 ? z - FRONT_AXLE_Z : REAR_AXLE_Z - z;
        const angleDeg = z > 0 ? APPROACH_DEG : DEPARTURE_DEG;
        const y = underside(model, x, z);
        expect(y, `x ${x} z ${z}`).toBeGreaterThanOrEqual(limit(distance, angleDeg));
        expect(y, `x ${x} z ${z}`).toBeLessThanOrEqual(limit(distance, angleDeg) + 0.01);
      }
      // 前门门槛下的青绿板跟着上收；门槛板（0.30 m）仍在切线之上。
      expect(underside(model, -side, 4.2)).toBeCloseTo(SKIRT_BOTTOM + 0.01, 3);
      expect(underside(model, -side, 4.65)).toBeGreaterThanOrEqual(limit(4.65 - FRONT_AXLE_Z, APPROACH_DEG));
      expect(underside(model, -1.0, 4.65)).toBeCloseTo(0.30, 3);
      // 保险杠下沿：车头 0.37 m、车尾 0.50 m（切线限值 0.356 / 0.487）。
      expect(underside(model, 0, 5.2)).toBeGreaterThanOrEqual(limit(5.2 - FRONT_AXLE_Z, APPROACH_DEG));
      expect(underside(model, 0, 5.2)).toBeLessThanOrEqual(0.40);
      expect(underside(model, 0, -5.2)).toBeGreaterThanOrEqual(limit(REAR_AXLE_Z + 5.2, DEPARTURE_DEG));
      expect(underside(model, 0, -5.2)).toBeLessThanOrEqual(0.52);
    });
  }
});
