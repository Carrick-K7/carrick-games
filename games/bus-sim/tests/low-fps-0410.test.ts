import { describe, expect, it } from 'vitest';
import type { DrivingData } from '../src/driving';
import { BusSimulation, type SimRoute } from '../src/simulation';

/** 16 km straight line, 31 stops every 500 m — same fixture shape as the 0.4.9 tests. */
function longFixture(): SimRoute {
  return {
    points: [{ x: 0, y: 0 }, { x: 16000, y: 0 }], sourceDistanceMeters: 15668,
    stops: Array.from({ length: 31 }, (_, index) => ({ id: String(index + 1), name: `站${index + 1}`, sequence: index + 1, routeDistance: index * 500, x: index * 500, y: 0 })),
  };
}
function driving(): DrivingData {
  return {
    schemaVersion: 1, routeId: 'm288', totalDistanceMeters: 16000,
    basis: { speedLimits: 'test', signals: 'test', landmarks: 'test' },
    signalTiming: { cycleSeconds: 60, greenSeconds: 28, amberSeconds: 3, allRedSeconds: 2, crossGreenSeconds: 25, crossAmberSeconds: 2, source: 'test' },
    signals: [], speedLimits: [{ start: 0, end: 16000, limitKmh: 60, source: 'test' }], landmarks: [],
  };
}

describe('0.4.10 低帧率/卡顿边界（dt 钳到 0.1 s，约 5 fps）', () => {
  it('加速、巡航、制动、悬挂在 0.1 s 步进下不发散、不抖，pitch 仍 ≤1.5°', () => {
    const bus = new BusSimulation(longFixture(), driving());
    bus.start(); bus.setMode('manual'); bus.setManualInput({ throttle: true });
    let pitchPeak = 0, heavePeak = 0, speedPeak = 0;
    for (let step = 0; step < 1200; step += 1) {
      bus.update(0.1);
      const state = bus.snapshot();
      expect(Number.isFinite(state.speedKmh), `speed finite at step ${step}`).toBe(true);
      expect(Number.isFinite(state.heave), `heave finite at step ${step}`).toBe(true);
      expect(Number.isFinite(state.pitch), `pitch finite at step ${step}`).toBe(true);
      expect(Number.isFinite(state.odometerMeters), `odometer finite at step ${step}`).toBe(true);
      pitchPeak = Math.max(pitchPeak, Math.abs(state.pitch));
      heavePeak = Math.max(heavePeak, Math.abs(state.heave));
      speedPeak = Math.max(speedPeak, state.speedKmh);
    }
    expect(speedPeak, 'no runaway speed').toBeLessThan(80);
    expect(heavePeak, `heave peak ${heavePeak.toFixed(3)} m`).toBeLessThan(0.08);
    expect(pitchPeak * 180 / Math.PI, `pitch peak ${(pitchPeak * 180 / Math.PI).toFixed(2)} deg`).toBeLessThanOrEqual(1.5);

    bus.setManualInput({ throttle: false, brake: true });
    for (let step = 0; step < 400; step += 1) {
      bus.update(0.1);
      const state = bus.snapshot();
      expect(Number.isFinite(state.speedKmh)).toBe(true);
      expect(state.speedKmh).toBeGreaterThanOrEqual(0);
    }
    expect(bus.snapshot().speedKmh, 'brakes to standstill at 0.1 s steps').toBe(0);
    for (let step = 0; step < 40; step += 1) bus.update(0.1);
    expect(Math.abs(bus.snapshot().heave), 'heave settles after the stop').toBeLessThan(0.02);
  });
});
