import { describe, expect, it } from 'vitest';
import type { DrivingData } from '../src/driving';
import { BusSimulation, type BusSnapshot, type SimRoute } from '../src/simulation';

/**
 * 0.7.3 manual door control (captain: "支持手动开关门。不应该只支持自动的。").
 *
 * Three required cases plus the auto early-close path:
 *   1. open is rejected until the bus is stopped and settled at a stop;
 *   2. open while moving is rejected and leaves the doors closed;
 *   3. closing releases the interlock and the bus can move again;
 *   4. auto mode still opens by itself, and P closes early during the dwell.
 * Manual mode must NOT auto-open: after arrival the doors stay closed until O.
 */

function fixture(): SimRoute {
  return {
    points: [{ x: 0, y: 0 }, { x: 2000, y: 0 }], sourceDistanceMeters: 1800,
    stops: Array.from({ length: 31 }, (_, index) => ({ id: String(index + 1), name: `站${index + 1}`, sequence: index + 1, routeDistance: index * 60, x: index * 60, y: 0 })),
  };
}
function driving(): DrivingData {
  return {
    schemaVersion: 1, routeId: 'm288', totalDistanceMeters: 2000,
    basis: { speedLimits: 'test', signals: 'test', landmarks: 'test' },
    signalTiming: { cycleSeconds: 60, greenSeconds: 28, amberSeconds: 3, allRedSeconds: 2, crossGreenSeconds: 25, crossAmberSeconds: 2, source: 'test' },
    signals: [], speedLimits: [{ start: 0, end: 2000, limitKmh: 40, source: 'test' }], landmarks: [],
  };
}
function runUntil(bus: BusSimulation, test: (state: BusSnapshot) => boolean, maxSteps = 60000) {
  for (let step = 0; step < maxSteps; step++) {
    bus.update(0.1);
    if (test(bus.snapshot())) return bus.snapshot();
  }
  throw new Error('simulation did not reach the expected state');
}
function runSteps(bus: BusSimulation, steps: number) {
  for (let step = 0; step < steps; step++) bus.update(0.1);
}

describe('0.7.3 手动开关门', () => {
  it('手动模式不自动开门；停稳后 O 可开，P 关门后联锁解除并能起步', () => {
    const bus = new BusSimulation(fixture(), driving());
    bus.start();
    runUntil(bus, state => state.dwelling);
    bus.setMode('manual');
    runSteps(bus, 20);

    // Manual mode: the bus has arrived and settled, but the doors stay closed until O.
    const settled = bus.snapshot();
    expect(settled.dwelling).toBe(true);
    expect(settled.doors.state).toBe('closed');
    expect(settled.doors.interlock).toBe(true);
    expect(bus.operateDoors('open')).toEqual({ ok: true, reason: 'opened' });
    runUntil(bus, state => state.doors.state === 'open');
    expect(bus.snapshot().doors.interlock).toBe(true);

    expect(bus.operateDoors('close')).toEqual({ ok: true, reason: 'closed' });
    runUntil(bus, state => state.doors.state === 'closed' && !state.dwelling);
    expect(bus.snapshot().doors.interlock).toBe(false);

    bus.setManualInput({ throttle: true });
    runSteps(bus, 40);
    expect(bus.snapshot().speedKmh).toBeGreaterThan(0);
  });

  it('行驶中开门被拒，门保持关闭', () => {
    const bus = new BusSimulation(fixture(), driving());
    bus.start();
    bus.setMode('manual');
    bus.setManualInput({ throttle: true });
    runSteps(bus, 40);
    const moving = bus.snapshot();
    expect(moving.speedKmh).toBeGreaterThan(5);
    expect(bus.operateDoors('open')).toEqual({ ok: false, reason: 'not-at-stop' });
    expect(bus.snapshot().doors.state).toBe('closed');
    expect(bus.snapshot().doors.front).toBe(0);
    expect(bus.snapshot().doors.middle).toBe(0);
  });

  it('停稳前（settle 阶段）开门被拒，停稳后放行', () => {
    const bus = new BusSimulation(fixture(), driving());
    bus.start();
    runUntil(bus, state => state.dwelling);
    bus.setMode('manual');
    expect(bus.operateDoors('open')).toEqual({ ok: false, reason: 'moving' });
    runSteps(bus, 20);
    expect(bus.operateDoors('open')).toEqual({ ok: true, reason: 'opened' });
  });

  it('自动模式仍自动开门，P 可提前关门并解除联锁', () => {
    const bus = new BusSimulation(fixture(), driving());
    bus.start();
    runUntil(bus, state => state.doors.state === 'open');
    expect(bus.operateDoors('close')).toEqual({ ok: true, reason: 'closed' });
    runUntil(bus, state => state.doors.state === 'closed' && !state.dwelling);
    expect(bus.snapshot().doors.interlock).toBe(false);
  });
});
