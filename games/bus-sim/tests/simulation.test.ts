import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { DrivingData } from '../src/driving';
import { AUTO_YAW_TAU_S, BusSimulation, k8MaxYawRateRadPerS, sampleRoute, type SimRoute } from '../src/simulation';

function fixture(): SimRoute {
  return {
    points: [{ x: 0, y: 0 }, { x: 2000, y: 0 }], sourceDistanceMeters: 1800,
    stops: Array.from({ length: 31 }, (_, index) => ({ id: String(index + 1), name: `站${index + 1}`, sequence: index + 1, routeDistance: index * 60, x: index * 60, y: 0 })),
  };
}
function longFixture(): SimRoute {
  return {
    points: [{ x: 0, y: 0 }, { x: 16000, y: 0 }], sourceDistanceMeters: 15668,
    stops: Array.from({ length: 31 }, (_, index) => ({ id: String(index + 1), name: `站${index + 1}`, sequence: index + 1, routeDistance: index * 500, x: index * 500, y: 0 })),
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

  it('steers left when the left key is held, not right', () => {
    const bus = new BusSimulation(longFixture(), driving());
    bus.start(); bus.setMode('manual'); bus.setManualInput({ throttle: true });
    for (let i = 0; i < 40; i++) bus.update(0.05);
    const beforeLeft = bus.snapshot();
    bus.setManualInput({ left: true });
    for (let i = 0; i < 30; i++) bus.update(0.05);
    expect(bus.snapshot().heading).toBeGreaterThan(beforeLeft.heading + 0.02);
    expect(bus.snapshot().offRouteMeters).toBeGreaterThan(0);
    bus.reset(); bus.start(); bus.setMode('manual'); bus.setManualInput({ throttle: true });
    for (let i = 0; i < 40; i++) bus.update(0.05);
    const beforeRight = bus.snapshot();
    bus.setManualInput({ left: false, right: true });
    for (let i = 0; i < 30; i++) bus.update(0.05);
    expect(bus.snapshot().heading).toBeLessThan(beforeRight.heading - 0.02);
  });

  it('launches 0-50 km/h in <=11 s with a launch pitch peak <=1.5 deg (0.4.9 C6/C9)', () => {
    const bus = new BusSimulation(longFixture(), driving());
    bus.start(); bus.setMode('manual'); bus.setManualInput({ throttle: true });
    let elapsed = 0, speed = 0, pitchPeak = 0;
    for (; elapsed < 30 && speed < 50; elapsed += 0.01) {
      bus.update(0.01);
      const state = bus.snapshot();
      speed = state.speedKmh;
      pitchPeak = Math.max(pitchPeak, Math.abs(state.pitch));
    }
    expect(speed).toBeGreaterThanOrEqual(49.9);
    expect(elapsed, `0-50 ${elapsed.toFixed(2)} s`).toBeGreaterThanOrEqual(8.5);
    expect(elapsed, `0-50 ${elapsed.toFixed(2)} s`).toBeLessThanOrEqual(11);
    const pitchDeg = pitchPeak * 180 / Math.PI;
    expect(pitchDeg, `launch pitch peak ${pitchDeg.toFixed(2)} deg`).toBeLessThanOrEqual(1.5);
  });

  it('brakes 60-0 km/h in the documented band with a firm pedal onset (0.4.9 C6)', () => {
    const bus = new BusSimulation(longFixture(), driving());
    bus.start(); bus.setMode('manual'); bus.setManualInput({ throttle: true });
    while (bus.snapshot().speedKmh < 60) bus.update(0.01);
    const start = bus.snapshot();
    bus.setManualInput({ throttle: false, brake: true });
    let elapsed = 0, onset = 0;
    for (; elapsed < 15; elapsed += 0.01) {
      bus.update(0.01);
      const state = bus.snapshot();
      if (Math.abs(elapsed - 0.3) < 0.005) onset = (start.speedKmh - state.speedKmh) / 3.6 / 0.3;
      if (state.speedKmh <= 0.05) break;
    }
    const distance = bus.snapshot().distance - start.distance;
    expect(distance, `60-0 distance ${distance.toFixed(2)} m`).toBeGreaterThanOrEqual(26);
    expect(distance, `60-0 distance ${distance.toFixed(2)} m`).toBeLessThanOrEqual(32);
    expect(elapsed, `60-0 time ${elapsed.toFixed(2)} s`).toBeGreaterThanOrEqual(3.0);
    expect(elapsed, `60-0 time ${elapsed.toFixed(2)} s`).toBeLessThanOrEqual(3.8);
    expect(onset, `first 0.3 s decel ${onset.toFixed(2)} m/s2`).toBeGreaterThanOrEqual(3.0);
  });

  it('stops from the 69 km/h vehicle limit inside a real-bus band (0.4.9 C6)', () => {
    const bus = new BusSimulation(longFixture(), driving());
    bus.start(); bus.setMode('manual'); bus.setManualInput({ throttle: true });
    while (bus.snapshot().speedKmh < 68.9) bus.update(0.01);
    const start = bus.snapshot();
    bus.setManualInput({ throttle: false, brake: true });
    let elapsed = 0;
    for (; elapsed < 15; elapsed += 0.01) { bus.update(0.01); if (bus.snapshot().speedKmh <= 0.05) break; }
    const distance = bus.snapshot().distance - start.distance;
    expect(distance, `69-0 distance ${distance.toFixed(2)} m`).toBeGreaterThanOrEqual(32);
    expect(distance, `69-0 distance ${distance.toFixed(2)} m`).toBeLessThanOrEqual(45);
    expect(elapsed).toBeGreaterThanOrEqual(3.0);
    expect(elapsed).toBeLessThanOrEqual(4.5);
  });

  it('keeps auto heading continuous and inside the K8 yaw envelope on the real route', () => {
    const read = (path: string) => JSON.parse(readFileSync(new URL(`../public/packs/${path}`, import.meta.url), 'utf8'));
    const bus = new BusSimulation(read('m288-route.json') as SimRoute, read('driving.json') as DrivingData);
    bus.start();
    const dt = 0.1;
    let previous = bus.snapshot(), previousYaw = 0, maxDelta = 0, maxYaw = 0, maxAccel = 0, turnFrames = 0;
    for (let i = 0; i < 200000 && !bus.snapshot().finished; i++) {
      bus.update(dt);
      const state = bus.snapshot();
      const delta = Math.atan2(Math.sin(state.heading - previous.heading), Math.cos(state.heading - previous.heading));
      const yaw = delta / dt;
      maxDelta = Math.max(maxDelta, Math.abs(delta));
      maxYaw = Math.max(maxYaw, Math.abs(yaw));
      if (Math.abs(yaw) > 0.1) turnFrames++;
      if (i) maxAccel = Math.max(maxAccel, Math.abs(yaw - previousYaw) / dt);
      // The yaw applied during this frame is bounded by the speed at its start.
      expect(Math.abs(yaw)).toBeLessThanOrEqual(k8MaxYawRateRadPerS(Math.max(previous.speedKmh, state.speedKmh) / 3.6) + 0.02);
      previous = state; previousYaw = yaw;
    }
    expect(bus.snapshot().finished).toBe(true);
    expect(turnFrames).toBeGreaterThan(20);
    expect(maxDelta).toBeLessThan(0.14);
    expect(maxYaw).toBeLessThanOrEqual(k8MaxYawRateRadPerS(52 / 3.6) + 0.02);
    expect(maxAccel).toBeLessThanOrEqual(k8MaxYawRateRadPerS(52 / 3.6) / AUTO_YAW_TAU_S + 0.8);
  }, 30000);

  describe('manual takeover (0.3.2)', () => {
    function manualBus(): BusSimulation {
      const bus = new BusSimulation(fixture(), driving());
      bus.jumpTo(200);
      bus.setMode('manual');
      bus.start();
      return bus;
    }

    it('holds still with no input: <0.5 m and <0.5° over five seconds', () => {
      const bus = manualBus();
      const start = bus.snapshot();
      for (let index = 0; index < 50; index++) bus.update(0.1);
      const end = bus.snapshot();
      expect(Math.hypot(end.x - start.x, end.y - start.y)).toBeLessThan(0.5);
      expect(Math.abs(end.heading - start.heading)).toBeLessThan(0.5 * Math.PI / 180);
      expect(end.speedKmh).toBe(0);
      expect(end.odometerMeters).toBe(0);
    });

    it('takes over from a moving auto bus and holds it, not coasting', () => {
      const bus = new BusSimulation(fixture(), driving());
      bus.start();
      for (let index = 0; index < 80; index++) bus.update(0.1);
      expect(bus.snapshot().speedKmh).toBeGreaterThan(20);
      bus.setMode('manual');
      const atSwitch = bus.snapshot();
      for (let index = 0; index < 50; index++) bus.update(0.1);
      const after = bus.snapshot();
      expect(after.speedKmh).toBe(0);
      expect(Math.hypot(after.x - atSwitch.x, after.y - atSwitch.y)).toBeLessThan(0.5);
    });

    it('only moves on throttle, brakes on S, and keeps heading without steering', () => {
      const bus = manualBus();
      const start = bus.snapshot();
      bus.setManualInput({ throttle: true });
      for (let index = 0; index < 30; index++) bus.update(0.1);
      const moving = bus.snapshot();
      expect(moving.speedKmh).toBeGreaterThan(1);
      expect(moving.odometerMeters).toBeGreaterThan(0.5);
      expect(Math.abs(moving.heading - start.heading)).toBeLessThan(0.5 * Math.PI / 180);
      // 直线推进行程与里程计一致（同一几何行驶距离）。
      expect(moving.odometerMeters).toBeCloseTo(Math.hypot(moving.x - start.x, moving.y - start.y), 1);

      bus.setManualInput({ throttle: false, brake: true });
      for (let index = 0; index < 20; index++) bus.update(0.1);
      expect(bus.snapshot().speedKmh).toBe(0);
    });

    it('steers only on A/D and follows the steering angle at the front axle', () => {
      const bus = manualBus();
      bus.setManualInput({ throttle: true });
      for (let index = 0; index < 20; index++) bus.update(0.1);
      const straight = bus.snapshot();
      bus.setManualInput({ left: true });
      for (let index = 0; index < 20; index++) bus.update(0.1);
      const turning = bus.snapshot();
      expect(turning.steerAngle).toBeGreaterThan(0.1);
      expect(turning.heading).toBeGreaterThan(straight.heading + 0.02);
    });
  });

  it('samples position and heading along the actual route, clamped to its endpoints', () => {
    const points = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }];
    expect(sampleRoute(points, 150)).toEqual({ x: 100, y: 50, heading: Math.PI / 2 });
    expect(sampleRoute(points, 999).x).toBe(100);
    expect(sampleRoute(points, -1).x).toBe(0);
  });
});

/**
 * 0.4.2 C10: the 0.4.1 body heave was two sine waves added to the clock, so the
 * bus kept bobbing forever, even parked. The body is now a damped spring: road
 * excitation scales with speed, the spring settles to rest, and braking still
 * produces a weight-transfer transient. Fix-before numbers: cruise std 9.46 mm
 * but a stopped bus still swung 25.3 mm peak-to-peak in the last second.
 */
describe('K8 body heave (0.4.2 C10)', () => {
  function heaveRun() {
    const bus = new BusSimulation(longFixture(), driving());
    bus.start();
    bus.setMode('manual');
    bus.setManualInput({ throttle: true });
    for (let index = 0; index < 2000 && bus.snapshot().speedKmh < 30; index++) bus.update(0.05);
    // 0.4.22: 手动模式松电门会触发 0.65 m/s² 缓速器，车不再“松油门稳速巡航”；
    // 用速度保持油门维持 30 km/h，保持这条门禁原本要测的“稳态巡航”语义。
    for (let index = 0; index < 100; index++) { bus.setManualInput({ throttle: bus.snapshot().speedKmh < 30 }); bus.update(0.05); }
    return bus;
  }

  it('keeps heave below 2 cm at a steady cruise', () => {
    const bus = heaveRun();
    const samples: number[] = [];
    for (let index = 0; index < 200; index++) { bus.setManualInput({ throttle: bus.snapshot().speedKmh < 30 }); bus.update(0.05); samples.push(bus.snapshot().heave); }
    const mean = samples.reduce((sum, value) => sum + value, 0) / samples.length;
    const std = Math.sqrt(samples.reduce((sum, value) => sum + (value - mean) ** 2, 0) / samples.length);
    expect(bus.snapshot().speedKmh, 'cruise speed').toBeGreaterThan(15);
    expect(std, `cruise heave std ${(std * 1000).toFixed(2)} mm`).toBeLessThan(0.02);
    // Not a plank either: the road still moves the body a little.
    expect(std, 'heave must still respond to the road').toBeGreaterThan(0.001);
  });

  it('stays bounded when frames arrive at the 0.1 s shell cap (10 fps software rendering)', () => {
    // Real shell frame intervals reach the 0.1 s cap; a single-step explicit spring
    // diverged there (body offset ran to +2 m → −38 m → +250 km in 6 s), which made the
    // bus body leave the camera. Assert the capped-step path stays physically bounded.
    const bus = new BusSimulation(longFixture(), driving());
    bus.start();
    bus.setMode('auto');
    const samples: number[] = [];
    for (let index = 0; index < 200; index++) { bus.update(0.1); const value = bus.snapshot().heave; samples.push(value); }
    expect(samples.every(value => Number.isFinite(value))).toBe(true);
    expect(Math.max(...samples.map(value => Math.abs(value))), 'peak |heave| at 10 fps').toBeLessThan(0.25);
    expect(Math.abs(samples[samples.length - 1]), 'final |heave| at 10 fps').toBeLessThan(0.1);
  });

  it('settles to rest within 3 s of stopping instead of bobbing forever', () => {
    const bus = heaveRun();
    bus.setManualInput({ throttle: false, brake: true });
    for (let index = 0; index < 400 && bus.snapshot().speedKmh > 0.01; index++) bus.update(0.05);
    bus.setManualInput({ brake: false });
    expect(bus.snapshot().speedKmh).toBe(0);
    const samples: number[] = [];
    for (let index = 0; index < 60; index++) { bus.update(0.05); samples.push(bus.snapshot().heave); }
    const tail = samples.slice(-20); // last second of the 3 s window
    const amplitude = Math.max(...tail) - Math.min(...tail);
    expect(amplitude, `stopped heave amplitude ${(amplitude * 1000).toFixed(3)} mm`).toBeLessThan(0.002);
    expect(Math.abs(samples[samples.length - 1]), 'final heave').toBeLessThan(0.001);
    // A motionless bus must not keep a non-zero heave velocity either.
    const rate = Math.abs(samples[samples.length - 1] - samples[samples.length - 2]) / 0.05;
    expect(rate, 'final heave rate').toBeLessThan(0.01);
  });

  it('still transfers weight under braking', () => {
    const bus = heaveRun();
    bus.setManualInput({ throttle: false, brake: true });
    let minimum = 0;
    for (let index = 0; index < 60; index++) {
      bus.update(0.05);
      minimum = Math.min(minimum, bus.snapshot().heave);
      if (bus.snapshot().speedKmh === 0) break;
    }
    expect(minimum, 'braking heave dip').toBeLessThan(-0.001);
  });
});
