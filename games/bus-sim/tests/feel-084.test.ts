import { beforeAll, describe, expect, it } from 'vitest';
import { K8_DYNAMICS, k8BodyPitchRad, k8BodyRollRad, k8LateralAccelMps2, type DrivingData } from '../src/driving';
import { runFeelProbe, type FeelReport } from '../src/feel-probe';
import { resolveLights } from '../src/lights';
import { BusSimulation, roadBumpMeters, type SimRoute } from '../src/simulation';

const rad2deg = (value: number) => value * 180 / Math.PI;
const deg2rad = (value: number) => value * Math.PI / 180;

function fixture(): SimRoute {
  return {
    points: [{ x: 0, y: 0 }, { x: 10_000, y: 0 }], sourceDistanceMeters: 10_000,
    stops: [
      { id: '1', name: '站1', sequence: 1, routeDistance: 0, x: 0, y: 0 },
      { id: '2', name: '站2', sequence: 2, routeDistance: 10_000, x: 10_000, y: 0 },
    ],
  };
}
function driving(): DrivingData {
  return {
    schemaVersion: 1, routeId: 'm288', totalDistanceMeters: 10_000,
    basis: { speedLimits: 'test', signals: 'test', landmarks: 'test' },
    signalTiming: { cycleSeconds: 60, greenSeconds: 28, amberSeconds: 3, allRedSeconds: 2, crossGreenSeconds: 25, crossAmberSeconds: 2, source: 'test' },
    signals: [], speedLimits: [{ start: 0, end: 10_000, limitKmh: 60, source: 'test' }], landmarks: [],
  };
}

let report: FeelReport;
beforeAll(() => { report = runFeelProbe(); });

describe('0.8.4 bus feel: launch curve (item 1)', () => {
  it('spends 8–10 s to 40 km/h and another 6–8 s to 60 km/h', () => {
    expect(report.accel.t40Seconds, `0–40 = ${report.accel.t40Seconds}s`).toBeGreaterThanOrEqual(8);
    expect(report.accel.t40Seconds, `0–40 = ${report.accel.t40Seconds}s`).toBeLessThanOrEqual(10);
    expect(report.accel.segment40to60Seconds, `40–60 = ${report.accel.segment40to60Seconds}s`).toBeGreaterThanOrEqual(6);
    expect(report.accel.segment40to60Seconds, `40–60 = ${report.accel.segment40to60Seconds}s`).toBeLessThanOrEqual(8);
  });

  it('has a front-to-rear average-slope ratio of at least 1.4', () => {
    expect(report.accel.averageSlopeRatio, `slope ratio = ${report.accel.averageSlopeRatio}`).toBeGreaterThanOrEqual(1.4);
    expect(report.accel.averageAccel0to40Mps2).toBeGreaterThan(report.accel.averageAccel40to60Mps2 * 1.4);
  });

  it('exports a monotonic speed-time curve that is not a straight line', () => {
    const curve = report.accel.curve;
    expect(curve.length).toBeGreaterThan(40);
    expect(curve[0].speedKmh).toBeLessThan(1);
    expect(curve[curve.length - 1].speedKmh).toBeGreaterThanOrEqual(59.9);
    for (let index = 1; index < curve.length; index++) expect(curve[index].speedKmh).toBeGreaterThanOrEqual(curve[index - 1].speedKmh);
    // Equal time steps, unequal speed steps: the second half must add less speed than the first.
    const middle = Math.floor(curve.length / 2);
    const firstHalf = curve[middle].speedKmh - curve[0].speedKmh;
    const secondHalf = curve[curve.length - 1].speedKmh - curve[middle].speedKmh;
    expect(secondHalf).toBeLessThan(firstHalf * 0.85);
  });
});

describe('0.8.4 bus feel: brake pitch (item 2)', () => {
  it('nods 1.0–2.0° under a full-service stop and returns within 0.05° in 0.4 s', () => {
    expect(report.brake.hardPeakDeg, `hard peak = ${report.brake.hardPeakDeg}°`).toBeGreaterThanOrEqual(1.0);
    expect(report.brake.hardPeakDeg, `hard peak = ${report.brake.hardPeakDeg}°`).toBeLessThanOrEqual(2.0);
    expect(report.brake.pitchAt04sDeg, `pitch at +0.4 s = ${report.brake.pitchAt04sDeg}°`).toBeLessThanOrEqual(0.05);
  });

  it('barely nods under gentle deceleration', () => {
    expect(report.brake.coastPeakDeg, `coast peak = ${report.brake.coastPeakDeg}°`).toBeLessThan(0.5);
    expect(report.brake.transfer.gentlePitchDeg).toBeLessThan(0.5);
  });

  it('maps pitch to deceleration in both directions, with braking nose-down', () => {
    expect(report.brake.transfer.hardPitchDeg).toBeGreaterThanOrEqual(1.0);
    expect(report.brake.transfer.hardPitchDeg).toBeLessThanOrEqual(2.0);
    expect(report.brake.transfer.brakingPitchSign).toBe(-1);
    expect(report.brake.transfer.acceleratingPitchSign).toBe(1);
    expect(deg2rad(report.brake.transfer.hardPitchDeg)).toBeCloseTo(k8BodyPitchRad(K8_DYNAMICS.serviceBrakeMaxMps2), 2);
    expect(Math.abs(k8BodyPitchRad(-1.5))).toBeLessThan(Math.abs(k8BodyPitchRad(-K8_DYNAMICS.serviceBrakeMaxMps2)));
  });

  it('unfreezes the nose-down pose while dwelling instead of holding it', () => {
    const bus = new BusSimulation(fixture(), driving());
    bus.start(); bus.setMode('manual'); bus.setManualInput({ throttle: true });
    for (let index = 0; index < 2000 && bus.snapshot().speedKmh < 40; index++) bus.update(0.02);
    bus.setManualInput({ throttle: false, brake: true });
    for (let index = 0; index < 2000 && bus.snapshot().speedKmh > 0.05; index++) bus.update(0.02);
    expect(bus.snapshot().speedKmh).toBe(0);
    expect(bus.snapshot().pitch).toBeLessThan(0);
    for (let index = 0; index < 20; index++) bus.update(0.02);
    expect(Math.abs(bus.snapshot().pitch)).toBeLessThan(deg2rad(0.05));
  });
});

describe('0.8.4 bus feel: roll and heave (item 3)', () => {
  it('leans at most 2.0° at 60 km/h through R = 200 m', () => {
    const lateral = k8LateralAccelMps2(60, 200);
    expect(lateral).toBeCloseTo(1.389, 3);
    expect(Math.abs(rad2deg(k8BodyRollRad(lateral))), 'target roll').toBeLessThanOrEqual(2.0);
    expect(report.roll.lateralAccelMps2).toBeCloseTo(lateral, 2);
    expect(Math.abs(report.roll.targetRollDeg)).toBeLessThanOrEqual(2.0);
    // The measured circle reproduces the same lateral load (52 km/h, R = 150 m).
    expect(report.roll.measuredLateralAccelMps2).toBeGreaterThan(1.3);
    expect(report.roll.measuredRollDeg).toBeLessThanOrEqual(2.0);
    expect(report.roll.measuredRollDeg).toBeGreaterThan(0.5);
  });

  it('has no roll jump above 5° between consecutive 50 Hz frames', () => {
    expect(report.roll.maxFrameDeltaDeg).toBeLessThan(5);
  });

  it('bounds road-induced heave at 0.03 m and adds an aperiodic bump component', () => {
    expect(report.heave.maxAbsM, `max |heave| = ${report.heave.maxAbsM} m`).toBeLessThanOrEqual(0.03);
    expect(report.heave.maxAbsM).toBeGreaterThan(0.002);
    expect(report.heave.roadBumpMinM).toBeGreaterThanOrEqual(-0.0061);
    expect(report.heave.roadBumpMaxM).toBeLessThanOrEqual(0.0061);
    expect(report.heave.roadBumpDistinctSamples).toBeGreaterThan(500);
    // Deterministic per distance: the same metre always produces the same bump.
    expect(roadBumpMeters(123.4)).toBe(roadBumpMeters(123.4));
    expect(roadBumpMeters(123.4)).not.toBe(roadBumpMeters(124.4));
    expect(roadBumpMeters(0)).toBe(0);
  });
});

describe('0.8.4 bus feel: tail lamp (item 4)', () => {
  it('keeps the day lamp on and gains at least 30% luminance on the brake', () => {
    expect(report.tailLamp.position).toBe(true);
    expect(report.tailLamp.brake).toBe(true);
    expect(report.tailLamp.brakeDay).toBe('off');
    expect(report.tailLamp.brightness.brakeGain, `lamp gain = ${report.tailLamp.brightness.brakeGain}`).toBeGreaterThanOrEqual(0.3);
    expect(report.tailLamp.brightness.tailBrake).toBeGreaterThan(report.tailLamp.brightness.tailDay);
  });

  it('turns the brake state on with the pedal, not with the clock', () => {
    const base = { manualInput: { left: false, right: false, brake: false }, mode: 'manual' as const };
    expect(resolveLights({ ...base, brake: 0 }, 0).brake).toBe(false);
    expect(resolveLights({ ...base, brake: 0.05 }, 0).brake).toBe(false);
    expect(resolveLights({ ...base, brake: 0.5 }, 0).brake).toBe(true);
    expect(resolveLights({ ...base, brake: 0.5 }, 0).position).toBe(true);
  });
});
