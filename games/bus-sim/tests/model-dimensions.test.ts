import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildK8Bus, K8_MODEL, measureK8Bus, type K8ModelAudit } from '../src/bus-model';

/**
 * W17-4 acceptance numbers are hard-coded here, not imported from the model, so
 * the test cannot be satisfied by merely changing the model's own constants.
 *
 * Sources: 公告 CK6100LGEV2 (length 10490, width 2500, height 3150, wheelbase 5000,
 * overhangs 2330/3160, tyre 275/70R22.5 → nominal outer diameter 0.9565 m);
 * 厂家资料 (裙边离地间隙 240 mm, 踏步数二踏); * W17-4 sheet (threshold ≈340 mm); 参考照片比例 (arch/wheel 1.24, window sill 1.54,
 * pillar 0.10, windshield rake 8°, fascia radii 0.26/0.24).
 */
const ACCEPTANCE = {
  lengthM: 10.49,
  widthM: 2.5,
  heightM: 3.15,
  groundClearanceM: 0.24,
  lengthToWidth: 4.196,
  heightToLength: 3.15 / 10.49,
  wheelDiameterM: 0.9565,
  archToDiameterRatio: 1.24,
  diameterToHeightRatio: 0.9565 / 3.15,
  wheelbaseM: 5.0,
  frontOverhangM: 2.33,
  rearOverhangM: 3.16,
  frontDoorWidthM: 1.1,
  middleDoorWidthM: 1.35,
  doorHeightM: 2.0,
  doorThresholdM: 0.34,
  windowBottomM: 1.54,
  windowBandToHeightRatio: 1.04 / 3.15,
  windowPillarM: 0.1,
  windshieldRakeDeg: 8,
  frontCornerRadiusM: 0.26,
  rearCornerRadiusM: 0.24,
} as const;

function auditFor(quality: 'low' | 'high'): { audit: K8ModelAudit; model: ReturnType<typeof buildK8Bus> } {
  const model = buildK8Bus(quality);
  return { audit: measureK8Bus(model), model };
}

function relativeError(value: number, target: number): number {
  return Math.abs(value - target) / Math.abs(target);
}

function expectNear(value: number, target: number, tolerance: number, label: string) {
  expect(relativeError(value, target), `${label}: measured ${value}, target ${target}, tolerance ${tolerance * 100}%`).toBeLessThanOrEqual(tolerance);
}

describe('K8 model envelope (W17-4)', () => {
  for (const quality of ['high', 'low'] as const) {
    it(`meets the announced/acceptance envelope and ratios at ${quality} quality`, () => {
      const { audit } = auditFor(quality);
      expect(audit.dimensions.lengthM).toBeCloseTo(ACCEPTANCE.lengthM, 2);
      // 公告宽/高按毫米对齐：实测包络必须落在 0.5 mm 内（此前宽 2.504 m、高 3.20 m）。
      expect(audit.dimensions.widthM).toBeCloseTo(ACCEPTANCE.widthM, 3);
      expect(audit.dimensions.heightM).toBeCloseTo(ACCEPTANCE.heightM, 3);
      // 裙边离地间隙 240 mm（厂家资料）：车高自地面起算，挡泥板不计入离地间隙。
      expect(audit.dimensions.groundClearanceM).toBeCloseTo(ACCEPTANCE.groundClearanceM, 3);
      expectNear(audit.ratios.lengthToWidth, ACCEPTANCE.lengthToWidth, 0.03, 'length:width');
      expectNear(audit.ratios.heightToLength, ACCEPTANCE.heightToLength, 0.03, 'height:length');
      // Each linear dimension must be within 3% on its own as well.
      for (const [label, value, target] of [
        ['length', audit.dimensions.lengthM, ACCEPTANCE.lengthM],
        ['width', audit.dimensions.widthM, ACCEPTANCE.widthM],
        ['height', audit.dimensions.heightM, ACCEPTANCE.heightM],
      ] as const) expectNear(value, target, 0.03, label);
      expectNear(audit.axles.wheelbaseM, ACCEPTANCE.wheelbaseM, 0.01, 'wheelbase');
      expectNear(audit.axles.frontOverhangM, ACCEPTANCE.frontOverhangM, 0.01, 'front overhang');
      expectNear(audit.axles.rearOverhangM, ACCEPTANCE.rearOverhangM, 0.01, 'rear overhang');
    });

    it(`meets the wheel/arch/height ratios at ${quality} quality`, () => {
      const { audit } = auditFor(quality);
      expectNear(audit.wheel.diameterM, ACCEPTANCE.wheelDiameterM, 0.05, 'wheel diameter');
      expectNear(audit.wheel.archToDiameterRatio, ACCEPTANCE.archToDiameterRatio, 0.05, 'arch/wheel');
      expectNear(audit.wheel.diameterToHeightRatio, ACCEPTANCE.diameterToHeightRatio, 0.05, 'wheel/height');
    });

    it(`models two double inward-swing doors with threshold at 340 mm (${quality})`, () => {
      const { audit, model } = auditFor(quality);
      expect(audit.doors.front.leafCount).toBe(2);
      expect(audit.doors.middle.leafCount).toBe(2);
      expectNear(audit.doors.front.widthM, ACCEPTANCE.frontDoorWidthM, 0.02, 'front door width');
      expectNear(audit.doors.middle.widthM, ACCEPTANCE.middleDoorWidthM, 0.02, 'middle door width');
      expectNear(audit.doors.front.heightM, ACCEPTANCE.doorHeightM, 0.02, 'door height');
      expectNear(audit.doors.front.thresholdM, ACCEPTANCE.doorThresholdM, 0.05, 'door threshold');
      expect(audit.doors.front.swingDeg).toBe(72);
      // Closed leaves must sit in the openings: two hinge pivots, opening - 1 cm apart.
      for (const door of [model.doors.front, model.doors.middle]) {
        const opening = Number(door.userData.openingWidthM);
        const leaves = door.userData.leaves as import('three').Group[];
        expect(leaves).toHaveLength(2);
        const pivots = leaves.map(leaf => leaf.position.z).sort((left, right) => left - right);
        expect(pivots[1] - pivots[0]).toBeCloseTo(opening - 0.01, 6);
      }
    });

    it(`keeps the side window band and pillar widths (${quality})`, () => {
      const { audit } = auditFor(quality);
      expectNear(audit.windows.bottomM, ACCEPTANCE.windowBottomM, 0.02, 'window sill');
      expectNear(audit.windows.bandToHeightRatio, ACCEPTANCE.windowBandToHeightRatio, 0.05, 'window band/height');
      expectNear(audit.windows.pillarWidthM, ACCEPTANCE.windowPillarM, 0.05, 'window pillar width');
      expect(audit.windows.pillarCount).toBeGreaterThan(0);
      expect(audit.windows.topM).toBeGreaterThan(audit.windows.bottomM);
    });

    it(`rakes the windshield and rounds both fascias (${quality})`, () => {
      const { audit, model } = auditFor(quality);
      expectNear(audit.windshield.rakeDeg, ACCEPTANCE.windshieldRakeDeg, 0.05, 'windshield rake');
      expect(audit.fascia.frontCornerRadiusM).toBeCloseTo(ACCEPTANCE.frontCornerRadiusM, 2);
      expect(audit.fascia.rearCornerRadiusM).toBeCloseTo(ACCEPTANCE.rearCornerRadiusM, 2);
      let windshieldRotation: number | null = null;
      model.root.traverse(object => { if (object.userData.windshield) windshieldRotation = object.rotation.x; });
      expect(windshieldRotation).not.toBeNull();
      expect(windshieldRotation!).toBeCloseTo(-ACCEPTANCE.windshieldRakeDeg * Math.PI / 180, 6);
    });
  }

  it('keeps the model constants aligned with the acceptance sheet', () => {
    expect(K8_MODEL.lengthM).toBe(ACCEPTANCE.lengthM);
    expect(K8_MODEL.widthM).toBe(ACCEPTANCE.widthM);
    expect(K8_MODEL.heightM).toBe(ACCEPTANCE.heightM);
    expect(K8_MODEL.wheelRadiusM * 2).toBeCloseTo(ACCEPTANCE.wheelDiameterM, 6);
    expect(K8_MODEL.frontDoorWidthM).toBe(ACCEPTANCE.frontDoorWidthM);
    expect(K8_MODEL.middleDoorWidthM).toBe(ACCEPTANCE.middleDoorWidthM);
    expect(K8_MODEL.doorThresholdM).toBe(ACCEPTANCE.doorThresholdM);
    expect(K8_MODEL.windshieldRakeDeg).toBe(ACCEPTANCE.windshieldRakeDeg);
  });

  it('prints the measured audit for the evidence table', () => {
    const { audit } = auditFor('high');
    console.log('[model-audit] ' + JSON.stringify(audit));
  });
});

/**
 * 0.4.2 B3: the passenger doors must be on the right-hand side of the bus in the
 * world frame (kerb side when driving on the right), not on the left where 0.4.1
 * had them. The check uses the real hinge world position, so moving the geometry
 * without updating the claim cannot pass it.
 */
describe('K8 door side (0.4.2 B3)', () => {
  const RIGHT = (heading: number) => new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading));

  it('puts the front and middle doors on the right of the bus for every heading', () => {
    for (const heading of [0, Math.PI / 2, 1.1, -2.3]) {
      const model = buildK8Bus('low');
      const root = new THREE.Group();
      root.add(model.root);
      root.rotation.y = Math.atan2(Math.cos(heading), -Math.sin(heading));
      root.updateMatrixWorld(true);
      const right = RIGHT(heading);
      for (const [name, door] of Object.entries(model.doors)) {
        const hinge = (door.userData.leaves as THREE.Group[])[0];
        const world = hinge.getWorldPosition(new THREE.Vector3());
        world.y = 0;
        const lateral = world.dot(right) - root.position.dot(right);
        // The hinge sits just inside the 1.25 m body side; 1.0 m is the acceptance floor.
        expect(lateral, `${name} at heading ${heading.toFixed(2)}`).toBeGreaterThan(1.0);
        expect(lateral, `${name} at heading ${heading.toFixed(2)}`).toBeLessThan(1.25);
      }
    }
  });

  it('keeps the audit side in sync with the geometry', () => {
    const audit = measureK8Bus(buildK8Bus('low'));
    for (const door of [audit.doors.front, audit.doors.middle]) {
      expect(door.side).toBe('right');
      expect(door.lateralOffsetM).toBeLessThan(0);
      expect(Math.abs(door.lateralOffsetM)).toBeGreaterThan(1.0);
    }
  });
});
