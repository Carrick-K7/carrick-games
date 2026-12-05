import {
  K8_DYNAMICS, k8BodyPitchRad, k8BodyRollRad, k8LateralAccelMps2, type DrivingData,
} from './driving';
import { lampBrightness, resolveLights } from './lights';
import { BusSimulation, roadBumpMeters, type SimRoute } from './simulation';

/**
 * 0.8.4 Bus-feel acceptance probe.
 *
 * The four items (launch curve, brake pitch, cornering roll/heave, tail lamp) are
 * measured on the real `BusSimulation`, not on a parallel spreadsheet model. The probe
 * is imported on demand by `?bench=1` and by the unit/browser gates, so a normal load
 * never ships or runs it.
 */

const DT = 0.02;

function straightRoute(lengthMeters: number, stopCount = 2): SimRoute {
  return {
    points: [{ x: 0, y: 0 }, { x: lengthMeters, y: 0 }],
    sourceDistanceMeters: lengthMeters,
    stops: Array.from({ length: stopCount }, (_, index) => ({
      id: String(index + 1),
      name: `测量站${index + 1}`,
      sequence: index + 1,
      routeDistance: index === 0 ? 0 : lengthMeters,
      x: index === 0 ? 0 : lengthMeters,
      y: 0,
    })),
  };
}

function drivingData(limitKmh: number, lengthMeters: number): DrivingData {
  return {
    schemaVersion: 1, routeId: 'm288', totalDistanceMeters: lengthMeters,
    basis: { speedLimits: 'feel-probe', signals: 'feel-probe', landmarks: 'feel-probe' },
    signalTiming: { cycleSeconds: 60, greenSeconds: 28, amberSeconds: 3, allRedSeconds: 2, crossGreenSeconds: 25, crossAmberSeconds: 2, source: 'feel-probe' },
    signals: [], speedLimits: [{ start: 0, end: lengthMeters, limitKmh: limitKmh, source: 'feel-probe' }], landmarks: [],
  };
}

function circularRoute(radiusMeters: number): SimRoute {
  const points = Array.from({ length: 721 }, (_, index) => {
    const angle = (index / 720) * Math.PI * 2;
    return { x: radiusMeters * Math.sin(angle), y: radiusMeters * (1 - Math.cos(angle)) };
  });
  const length = 2 * Math.PI * radiusMeters;
  return {
    points,
    sourceDistanceMeters: length,
    stops: [
      { id: '1', name: '环线起点', sequence: 1, routeDistance: 0, x: 0, y: 0 },
      { id: '2', name: '环线终点', sequence: 2, routeDistance: length, x: 0, y: 0 },
    ],
  };
}

const rad2deg = (value: number) => value * 180 / Math.PI;
const round = (value: number, digits = 3) => Math.round(value * 10 ** digits) / 10 ** digits;

export interface FeelReport {
  schemaVersion: 1;
  kind: 'carrick-bus-sim-feel';
  /** The probe's fixed step; numbers below are invalid if this changes without a gate update. */
  dtSeconds: number;
  accel: {
    /** 0→40 and 40→60 wall time, plus the average-slope ratio (0–40 vs 40–60). */
    t40Seconds: number;
    t60Seconds: number;
    segment40to60Seconds: number;
    averageSlopeRatio: number;
    averageAccel0to40Mps2: number;
    averageAccel40to60Mps2: number;
    /** Decimated curve for the `?bench=1` chart and JSON export. */
    curve: Array<{ tSeconds: number; speedKmh: number }>;
  };
  brake: {
    hardPeakDeg: number;
    hardPeakDecelMps2: number;
    hardStopSeconds: number;
    /** |pitch| 0.4 s after the bus reached 0 km/h with the brake still held. */
    pitchAt04sDeg: number;
    /** Manual coast (retarder + resistance) from 40 km/h: the gentle-brake reference. */
    coastPeakDeg: number;
    coastDecelMps2: number;
    transfer: {
      hardDecelMps2: number;
      hardPitchDeg: number;
      gentleDecelMps2: number;
      gentlePitchDeg: number;
      /** Sign relation: braking is nose-down (negative pitch), accelerating is nose-up. */
      brakingPitchSign: number;
      acceleratingPitchSign: number;
    };
  };
  roll: {
    /** Criterion state: 60 km/h through R = 200 m. */
    speedKmh: number;
    radiusM: number;
    lateralAccelMps2: number;
    targetRollDeg: number;
    /** Signed target: positive lateral acceleration (left turn) leans outward, i.e. negative roll. */
    signedTargetRollDeg: number;
    /** Measured in a real circle at the same lateral acceleration (52 km/h, R = 150 m). */
    measuredRollDeg: number;
    measuredLateralAccelMps2: number;
    maxFrameDeltaDeg: number;
    measuredWindowSeconds: number;
  };
  heave: {
    maxAbsM: number;
    windowSeconds: number;
    /** Bounds of the deterministic aperiodic road component, sampled over 1 km. */
    roadBumpMinM: number;
    roadBumpMaxM: number;
    roadBumpDistinctSamples: number;
  };
  tailLamp: {
    position: boolean;
    brake: boolean;
    brakeDay: 'off' | 'on';
    brightness: ReturnType<typeof lampBrightness>;
    /** The rendered day/brake luminance gain the screenshot gate must also see. */
    requiredPixelGain: number;
  };
}

export function runFeelProbe(): FeelReport {
  // ---- 1. Launch curve -------------------------------------------------------
  const accelBus = new BusSimulation(straightRoute(30_000), drivingData(60, 30_000));
  accelBus.start(); accelBus.setMode('manual'); accelBus.setManualInput({ throttle: true });
  const curve: Array<{ tSeconds: number; speedKmh: number }> = [];
  let t40 = 0, t60 = 0, elapsed = 0, nextSample = 0;
  for (; elapsed < 30 && t60 === 0; elapsed += DT) {
    accelBus.update(DT);
    const speed = accelBus.snapshot().speedKmh;
    if (elapsed + DT >= nextSample) { curve.push({ tSeconds: round(elapsed + DT, 2), speedKmh: round(speed, 2) }); nextSample += 0.25; }
    if (t40 === 0 && speed >= 40) t40 = elapsed + DT;
    if (t60 === 0 && speed >= 60) t60 = elapsed + DT;
  }
  const segment40to60 = t60 - t40;
  const averageAccel0to40Mps2 = (40 / 3.6) / Math.max(1e-6, t40);
  const averageAccel40to60Mps2 = (20 / 3.6) / Math.max(1e-6, segment40to60);

  // ---- 2. Brake pitch --------------------------------------------------------
  const brakeBus = new BusSimulation(straightRoute(30_000), drivingData(60, 30_000));
  brakeBus.start(); brakeBus.setMode('manual'); brakeBus.setManualInput({ throttle: true });
  let guard = 0;
  while (brakeBus.snapshot().speedKmh < 50 && guard++ < 10_000) brakeBus.update(DT);
  brakeBus.setManualInput({ throttle: false, brake: true });
  let hardPeakRad = 0, hardPeakDecel = 0, hardStop = 0, previousSpeed = brakeBus.snapshot().speedKmh;
  for (let t = 0; t < 15; t += DT) {
    brakeBus.update(DT);
    const state = brakeBus.snapshot();
    hardPeakRad = Math.max(hardPeakRad, Math.abs(state.pitch));
    const decel = (previousSpeed - state.speedKmh) / 3.6 / DT;
    if (decel > 0) hardPeakDecel = Math.max(hardPeakDecel, decel);
    previousSpeed = state.speedKmh;
    if (state.speedKmh <= 0.05) { hardStop = t + DT; break; }
  }
  for (let t = 0; t < 0.4; t += DT) brakeBus.update(DT);
  const pitchAt04sRad = Math.abs(brakeBus.snapshot().pitch);

  const coastBus = new BusSimulation(straightRoute(30_000), drivingData(60, 30_000));
  coastBus.start(); coastBus.setMode('manual'); coastBus.setManualInput({ throttle: true });
  guard = 0;
  while (coastBus.snapshot().speedKmh < 40 && guard++ < 10_000) coastBus.update(DT);
  const coastStartSpeed = coastBus.snapshot().speedKmh;
  coastBus.setManualInput({ throttle: false, brake: false });
  let coastPeakRad = 0, coastElapsed = 0;
  for (; coastElapsed < 4 && coastBus.snapshot().speedKmh > 10; coastElapsed += DT) {
    coastBus.update(DT);
    coastPeakRad = Math.max(coastPeakRad, Math.abs(coastBus.snapshot().pitch));
  }
  const coastDecel = (coastStartSpeed - coastBus.snapshot().speedKmh) / 3.6 / Math.max(DT, coastElapsed);

  // ---- 3. Roll + heave at the criterion lateral load -------------------------
  // Auto cruise is capped at 52 km/h; a 150 m radius at 52 km/h produces exactly the
  // 60 km/h / R=200 m lateral acceleration (v²/R = 1.389 m/s²), so the measured body
  // roll is the same physical state the criterion names.
  const criterionSpeedKmh = 60, criterionRadiusM = 200;
  const criterionLateral = k8LateralAccelMps2(criterionSpeedKmh, criterionRadiusM);
  const rollBus = new BusSimulation(circularRoute(150), drivingData(60, 2 * Math.PI * 150));
  rollBus.start();
  let maxRollRad = 0, measuredLateral = 0, maxRollDeltaRad = 0, previousRoll = 0;
  let heaveMax = 0, windowSamples = 0;
  for (let t = 0; t < 25; t += DT) {
    rollBus.update(DT);
    const state = rollBus.snapshot();
    if (t > 12 && t <= 22) {
      maxRollRad = Math.max(maxRollRad, Math.abs(state.roll));
      maxRollDeltaRad = Math.max(maxRollDeltaRad, Math.abs(state.roll - previousRoll));
      measuredLateral = Math.max(measuredLateral, Math.abs(state.lateralAccel));
      heaveMax = Math.max(heaveMax, Math.abs(state.heave));
      windowSamples++;
    }
    previousRoll = state.roll;
  }

  // ---- 4. Tail lamp ----------------------------------------------------------
  const brightness = lampBrightness();
  const dayLights = resolveLights({ manualInput: { left: false, right: false, brake: false }, brake: 0, mode: 'manual' }, 0);
  const brakeLights = resolveLights({ manualInput: { left: false, right: false, brake: true }, brake: 1, mode: 'manual' }, 0);

  const bumpSamples = Array.from({ length: 1000 }, (_, index) => roadBumpMeters(index));
  const bumpMin = Math.min(...bumpSamples), bumpMax = Math.max(...bumpSamples);

  return {
    schemaVersion: 1,
    kind: 'carrick-bus-sim-feel',
    dtSeconds: DT,
    accel: {
      t40Seconds: round(t40),
      t60Seconds: round(t60),
      segment40to60Seconds: round(segment40to60),
      averageSlopeRatio: round(averageAccel0to40Mps2 / Math.max(1e-9, averageAccel40to60Mps2), 2),
      averageAccel0to40Mps2: round(averageAccel0to40Mps2, 3),
      averageAccel40to60Mps2: round(averageAccel40to60Mps2, 3),
      curve,
    },
    brake: {
      hardPeakDeg: round(rad2deg(hardPeakRad), 2),
      hardPeakDecelMps2: round(hardPeakDecel, 2),
      hardStopSeconds: round(hardStop, 2),
      pitchAt04sDeg: round(rad2deg(pitchAt04sRad), 2),
      coastPeakDeg: round(rad2deg(coastPeakRad), 2),
      coastDecelMps2: round(coastDecel, 2),
      transfer: {
        hardDecelMps2: K8_DYNAMICS.serviceBrakeMaxMps2,
        hardPitchDeg: round(rad2deg(k8BodyPitchRad(K8_DYNAMICS.serviceBrakeMaxMps2)), 2),
        gentleDecelMps2: 1.5,
        gentlePitchDeg: round(rad2deg(k8BodyPitchRad(1.5)), 2),
        brakingPitchSign: Math.sign(k8BodyPitchRad(-K8_DYNAMICS.serviceBrakeMaxMps2)),
        acceleratingPitchSign: Math.sign(k8BodyPitchRad(K8_DYNAMICS.serviceBrakeMaxMps2)),
      },
    },
    roll: {
      speedKmh: criterionSpeedKmh,
      radiusM: criterionRadiusM,
      lateralAccelMps2: round(criterionLateral, 3),
      targetRollDeg: round(Math.abs(rad2deg(k8BodyRollRad(criterionLateral))), 2),
      signedTargetRollDeg: round(rad2deg(k8BodyRollRad(criterionLateral)), 2),
      measuredRollDeg: round(rad2deg(maxRollRad), 2),
      measuredLateralAccelMps2: round(measuredLateral, 3),
      maxFrameDeltaDeg: round(rad2deg(maxRollDeltaRad), 3),
      measuredWindowSeconds: round(windowSamples * DT, 1),
    },
    heave: {
      maxAbsM: round(heaveMax, 4),
      windowSeconds: round(windowSamples * DT, 1),
      roadBumpMinM: round(bumpMin, 4),
      roadBumpMaxM: round(bumpMax, 4),
      roadBumpDistinctSamples: new Set(bumpSamples.map(value => value.toFixed(6))).size,
    },
    tailLamp: {
      position: dayLights.position && brakeLights.position,
      brake: brakeLights.brake,
      brakeDay: dayLights.brake ? 'on' : 'off',
      brightness,
      requiredPixelGain: 0.3,
    },
  };
}
