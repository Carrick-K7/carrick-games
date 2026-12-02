import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { brakingMetrics, k8RetarderDecelMps2, nearestRoute, signalPhase, speedLimitAt, type DrivingData } from '../src/driving';

const read = (path: string) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
const pack = read('public/packs/driving.json') as DrivingData;

describe('OSM-derived driving data', () => {
  it('keeps the route pack and derived driving pack separate', () => {
    expect(pack.schemaVersion).toBe(1); expect(pack.routeId).toBe('m288');
    // 0.4.14 filters the five underground-only stations; 0.4.19 adds real above-ground
    // buildings so the reviewed set keeps the >=5 named-landmark contract.
    expect(pack.landmarks.length).toBeGreaterThanOrEqual(5);
    const names = pack.landmarks.map(item => item.name);
    expect(names).toContain('维也纳酒店');
    expect(names).toContain('翰宇创新产业大楼');
    for (const undergroundOnly of ['坂田站', '贝尔路站', '华为站', '岗头站', '竹村站']) {
      expect(names, `${undergroundOnly} is an underground-only station and must not be a landmark`).not.toContain(undergroundOnly);
    }
    expect(pack.signals.length).toBeGreaterThan(10);
    expect(pack.signalTiming.cycleSeconds).toBe(60);
    expect(pack.signalTiming.source).toContain('推定');
  });

  it('covers the whole lane with ordered speed-limit intervals', () => {
    expect(pack.speedLimits.length).toBeGreaterThan(2);
    expect(pack.speedLimits[0].start).toBe(0);
    expect(pack.speedLimits[pack.speedLimits.length - 1].end).toBeCloseTo(pack.totalDistanceMeters, 0);
    for (let index = 1; index < pack.speedLimits.length; index++) {
      expect(pack.speedLimits[index].start).toBeCloseTo(pack.speedLimits[index - 1].end, 1);
      expect(pack.speedLimits[index].limitKmh).toBeLessThanOrEqual(60);
    }
    expect(speedLimitAt(pack, 1000).limitKmh).toBeGreaterThan(0);
  });

  it('runs an explicit fixed signal cycle and marks amber/red as stop states', () => {
    const signal = pack.signals[0];
    const green = signalPhase(pack.signalTiming, signal, -signal.offsetSeconds + 1);
    const amber = signalPhase(pack.signalTiming, signal, -signal.offsetSeconds + 29);
    const red = signalPhase(pack.signalTiming, signal, -signal.offsetSeconds + 40);
    expect(green.state).toBe('green'); expect(amber.state).toBe('amber'); expect(red.state).toBe('red');
    expect(red.remainingSeconds).toBeGreaterThan(0);
  });

  it('projects a manual position back onto the same route', () => {
    const route = read('public/packs/m288-route.json');
    const hit = nearestRoute(route.points, route.points[10].x, route.points[10].y + 2);
    expect(hit.mileage).toBeGreaterThan(0);
    expect(hit.distance).toBeLessThan(3);
  });
});

describe('braking acceptance metrics', () => {
  it('integrates stopping distance from equal-step samples', () => {
    // 50 km/h, constant 5 m/s²: v²/(2a) = 19.3 m. The trapezoid over 0.1 s steps is exact here.
    const initialKmh = 50;
    const samples: number[] = [];
    let mps = initialKmh / 3.6;
    while (mps > 0) { mps = Math.max(0, mps - 5 * 0.1); samples.push(mps * 3.6); }
    const metrics = brakingMetrics(initialKmh, samples, 0.1);
    expect(metrics.distanceM).toBeGreaterThan(18.9);
    expect(metrics.distanceM).toBeLessThan(19.7);
    expect(metrics.peakDecelMps2).toBeCloseTo(5, 1);
    expect(metrics.latencyS).toBeCloseTo(0.1, 5);
    expect(metrics.timeS).toBeCloseTo(samples.length * 0.1, 5);
  });

  it('reports no latency when the speed never drops', () => {
    const metrics = brakingMetrics(30, [30, 30, 30], 0.1);
    expect(metrics.latencyS).toBeNull();
    expect(metrics.peakDecelMps2).toBe(0);
    expect(metrics.distanceM).toBeCloseTo((30 / 3.6) * 0.3, 5);
  });

  it('rejects inputs a brake probe must never accept', () => {
    expect(() => brakingMetrics(-1, [0], 0.1)).toThrow();
    expect(() => brakingMetrics(10, [5], 0)).toThrow();
    expect(() => brakingMetrics(10, [Number.NaN], 0.1)).toThrow();
  });
});

describe('retarder (0.4.22 缓速器)', () => {
  it('brakes a rolling manual bus when the throttle is released', () => {
    const decel = k8RetarderDecelMps2({ manual: true, throttle01: 0, brake01: 0, speedMps: 13.9 });
    expect(decel).toBeGreaterThanOrEqual(0.5);
    expect(decel).toBeLessThanOrEqual(0.8);
  });

  it('stays out of auto mode, pedals and standstill', () => {
    expect(k8RetarderDecelMps2({ manual: false, throttle01: 0, brake01: 0, speedMps: 13.9 })).toBe(0);
    expect(k8RetarderDecelMps2({ manual: true, throttle01: 1, brake01: 0, speedMps: 13.9 })).toBe(0);
    expect(k8RetarderDecelMps2({ manual: true, throttle01: 0, brake01: 0.2, speedMps: 13.9 })).toBe(0);
    expect(k8RetarderDecelMps2({ manual: true, throttle01: 0, brake01: 0, speedMps: 1 })).toBe(0);
  });
});
