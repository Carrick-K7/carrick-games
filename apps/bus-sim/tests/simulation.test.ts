import { describe, expect, it } from 'vitest';
import { BusSimulation, sampleRoute, type SimRoute } from '../src/simulation';

function fixture(): SimRoute {
  return {
    points: [{ x: 0, y: 0 }, { x: 2000, y: 0 }], sourceDistanceMeters: 1800,
    stops: Array.from({ length: 31 }, (_, index) => ({ id: String(index + 1), name: `站${index + 1}`, sequence: index + 1, routeDistance: index * 60, x: index * 60, y: 0 })),
  };
}

describe('M288 playable bus simulation', () => {
  it('starts paused, accelerates, brakes, dwells and completes all 31 stops in order', () => {
    const bus = new BusSimulation(fixture());
    expect(bus.snapshot().currentStop.sequence).toBe(1);
    expect(bus.snapshot().nextStop?.sequence).toBe(2);
    expect(bus.snapshot().running).toBe(false);
    bus.start();
    let sawDwell = false, maxSpeed = 0;
    for (let i = 0; i < 60000 && !bus.snapshot().finished; i++) {
      bus.update(0.1);
      const state = bus.snapshot(); maxSpeed = Math.max(maxSpeed, state.speedKmh);
      sawDwell ||= state.dwelling;
      expect(state.currentStop.sequence).toBeGreaterThanOrEqual(1);
      expect(state.nextStop?.sequence ?? 32).toBeGreaterThanOrEqual(state.currentStop.sequence);
    }
    const final = bus.snapshot();
    expect(sawDwell).toBe(true); expect(maxSpeed).toBeLessThanOrEqual(30.01);
    expect(final.currentStop.sequence).toBe(31); expect(final.nextStop).toBeNull();
    expect(final.travelledMeters).toBe(1800); expect(final.speedKmh).toBe(0); expect(final.running).toBe(false);
  });

  it('pauses without moving and resets every visible HUD field', () => {
    const bus = new BusSimulation(fixture()); bus.start();
    for (let i = 0; i < 100; i++) bus.update(0.1);
    bus.pause(); const paused = bus.snapshot(); bus.update(10);
    expect(bus.snapshot().distance).toBe(paused.distance);
    bus.reset(); const state = bus.snapshot();
    expect(state.currentStop.sequence).toBe(1); expect(state.travelledMeters).toBe(0);
    expect(state.speedKmh).toBe(0); expect(state.running).toBe(false); expect(state.finished).toBe(false);
  });

  it('samples position and heading along the actual route, clamped to its endpoints', () => {
    const points = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }];
    expect(sampleRoute(points, 150)).toEqual({ x: 100, y: 50, heading: Math.PI / 2 });
    expect(sampleRoute(points, 999).x).toBe(100);
    expect(sampleRoute(points, -1).x).toBe(0);
  });
});
