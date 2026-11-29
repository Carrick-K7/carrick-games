import { describe, expect, it } from 'vitest';
import type { DrivingData } from '../src/driving';
import { BusSimulation, sampleRoute, type SimRoute } from '../src/simulation';

function fixture(): SimRoute {
  return {
    points: [{ x: 0, y: 0 }, { x: 2000, y: 0 }], sourceDistanceMeters: 1800,
    stops: Array.from({ length: 31 }, (_, index) => ({ id: String(index + 1), name: `站${index + 1}`, sequence: index + 1, routeDistance: index * 60, x: index * 60, y: 0 })),
  };
}
function driving(overrides: Partial<DrivingData> = {}): DrivingData {
  return {
    schemaVersion: 1, routeId: 'm288', totalDistanceMeters: 2000,
    basis: { speedLimits: 'test', signals: 'test', landmarks: 'test' },
    signalTiming: { cycleSeconds: 60, greenSeconds: 28, amberSeconds: 3, allRedSeconds: 2, crossGreenSeconds: 25, crossAmberSeconds: 2, source: 'test' },
    signals: [], speedLimits: [{ start: 0, end: 2000, limitKmh: 40, source: 'test' }], landmarks: [], ...overrides,
  };
}

describe('M288 playable bus simulation', () => {
  it('starts paused, accelerates, stops for doors and completes all 31 stops in order', () => {
    const bus = new BusSimulation(fixture(), driving());
    expect(bus.snapshot().currentStop.sequence).toBe(1);
    expect(bus.snapshot().nextStop?.sequence).toBe(2);
    expect(bus.snapshot().running).toBe(false);
    bus.start();
    let sawDwell = false, sawDoors = false, maxSpeed = 0;
    for (let i = 0; i < 60000 && !bus.snapshot().finished; i++) {
      bus.update(0.1);
      const state = bus.snapshot(); maxSpeed = Math.max(maxSpeed, state.speedKmh);
      sawDwell ||= state.dwelling;
      sawDoors ||= state.doors.state === 'open';
      if (state.doors.interlock) expect(state.speedKmh).toBe(0);
      expect(state.currentStop.sequence).toBeGreaterThanOrEqual(1);
      expect(state.nextStop?.sequence ?? 32).toBeGreaterThanOrEqual(state.currentStop.sequence);
    }
    const final = bus.snapshot();
    expect(sawDwell).toBe(true); expect(sawDoors).toBe(true);
    expect(maxSpeed).toBeGreaterThan(25); expect(maxSpeed).toBeLessThanOrEqual(40.01);
    expect(final.currentStop.sequence).toBe(31); expect(final.nextStop).toBeNull();
    expect(final.travelledMeters).toBe(1800); expect(final.speedKmh).toBe(0); expect(final.running).toBe(false);
    expect(final.doors.state).toBe('closed');
  });

  it('keeps the door interlock closed before a stop is stable and while doors close', () => {
    const bus = new BusSimulation(fixture(), driving()); bus.start();
    for (let i = 0; i < 20000 && !bus.snapshot().dwelling; i++) bus.update(0.1);
    const arriving = bus.snapshot();
    expect(arriving.dwelling).toBe(true); expect(arriving.speedKmh).toBe(0); expect(arriving.doors.interlock).toBe(true);
    expect(arriving.doors.front).toBeGreaterThanOrEqual(0); expect(arriving.doors.middle).toBeGreaterThanOrEqual(0);
    const fixedDistance = arriving.distance;
    for (let i = 0; i < 25; i++) bus.update(0.1);
    expect(bus.snapshot().distance).toBe(fixedDistance);
    expect(bus.snapshot().doors.state).toBe('open');
    bus.setMode('manual'); bus.setManualInput({ throttle: true });
    for (let i = 0; i < 30; i++) bus.update(0.1);
    expect(bus.snapshot().speedKmh).toBe(0); // doors are still open
  });

  it('drives manually with visible acceleration and braking and keeps the current route position', () => {
    const bus = new BusSimulation(fixture(), driving()); bus.start(); bus.setMode('manual');
    expect(bus.snapshot().mode).toBe('manual');
    bus.setManualInput({ throttle: true });
    for (let i = 0; i < 100; i++) bus.update(0.1);
    const moving = bus.snapshot();
    expect(moving.distance).toBeGreaterThan(0); expect(moving.speedKmh).toBeGreaterThan(5);
    expect(moving.offRouteMeters).toBeLessThan(2);
    bus.setManualInput({ throttle: false, brake: true });
    for (let i = 0; i < 50; i++) bus.update(0.1);
    expect(bus.snapshot().speedKmh).toBeLessThan(moving.speedKmh);
    bus.setMode('auto');
    expect(bus.snapshot().mode).toBe('auto');
    expect(bus.snapshot().distance).toBeGreaterThan(0);
  });

  it('stops an automatic bus at a red signal and resumes after the cycle', () => {
    const signal = { id: 'test-signal', routeDistance: 200, stopLineDistance: 190, x: 190, y: 0, heading: 0, offsetSeconds: 40, source: 'test' };
    const bus = new BusSimulation(fixture(), driving({ signals: [signal] })); bus.start();
    let sawRedStop = false;
    for (let i = 0; i < 3000 && !sawRedStop; i++) {
      bus.update(0.1);
      const state = bus.snapshot();
      if (state.signal?.state === 'red' && state.speedKmh === 0 && state.distance >= 189.5) sawRedStop = true;
    }
    expect(sawRedStop).toBe(true);
    const stopped = bus.snapshot();
    expect(stopped.distance).toBeLessThanOrEqual(190.1);
    expect(stopped.signal?.state).toBe('red');
    for (let i = 0; i < 300; i++) bus.update(0.1);
    expect(bus.snapshot().distance).toBeGreaterThan(190);
  });

  it('pauses without moving and resets every visible HUD field', () => {
    const bus = new BusSimulation(fixture(), driving()); bus.start();
    for (let i = 0; i < 100; i++) bus.update(0.1);
    bus.pause(); const paused = bus.snapshot(); bus.update(10);
    expect(bus.snapshot().distance).toBe(paused.distance);
    bus.reset(); const state = bus.snapshot();
    expect(state.currentStop.sequence).toBe(1); expect(state.travelledMeters).toBe(0);
    expect(state.speedKmh).toBe(0); expect(state.running).toBe(false); expect(state.finished).toBe(false);
    expect(state.doors.state).toBe('closed');
  });

  it('samples position and heading along the actual route, clamped to its endpoints', () => {
    const points = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }];
    expect(sampleRoute(points, 150)).toEqual({ x: 100, y: 50, heading: Math.PI / 2 });
    expect(sampleRoute(points, 999).x).toBe(100);
    expect(sampleRoute(points, -1).x).toBe(0);
  });
});
