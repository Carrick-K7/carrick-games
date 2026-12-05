import {
  K8_DYNAMICS, K8_SPECS, k8BodyPitchRad, k8BodyRollRad, k8BrakeDecelMps2, k8DoorsMayOpen, k8DriveAccelMps2, k8OperatingMassKg, k8ResistanceAccelMps2, k8RetarderDecelMps2,
  nearestRoute, nextSignal, signalPhase, speedLimitAt, type DrivingData, type SignalState, type TrafficSignal,
} from './driving';

export interface SimPoint { x: number; y: number }
export interface SimStop {
  id: string;
  name: string;
  sequence: number;
  routeDistance: number;
  x: number;
  y: number;
}
export interface SimRoute {
  points: SimPoint[];
  stops: SimStop[];
  sourceDistanceMeters: number;
}
export type DriveMode = 'auto' | 'manual';
export type TurnSignal = 'none' | 'left' | 'right';
export interface ManualInput {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
}
export interface SignalSnapshot {
  id: string;
  routeDistance: number;
  stopLineDistance: number;
  distanceToStopLine: number;
  state: SignalState;
  remainingSeconds: number;
  source: string;
}
export type DoorAction = 'open' | 'close';
export interface DoorActionResult {
  ok: boolean;
  reason: 'opened' | 'closed' | 'not-at-stop' | 'moving' | 'already-open' | 'already-closed' | 'closing';
}

export interface BusSnapshot {
  distance: number;
  travelledMeters: number;
  /** Signed path length since the last reset/jump; wheels spin from this, not route mileage. */
  odometerMeters: number;
  /** Stops after the current one; the persistent HUD reads this as 剩余 N 站. */
  remainingStops: number;
  /** Route distance from the current position to the last stop; the HUD shows km. */
  remainingMeters: number;
  speedKmh: number;
  running: boolean;
  finished: boolean;
  dwelling: boolean;
  currentStop: SimStop;
  nextStop: SimStop | null;
  x: number;
  y: number;
  heading: number;
  mode: DriveMode;
  clockSeconds: number;
  speedLimitKmh: number;
  signal: SignalSnapshot | null;
  signalConstraint: boolean;
  signalViolations: number;
  offRouteMeters: number;
  manualInput: ManualInput;
  doors: { front: number; middle: number; frontTarget: number; middleTarget: number; state: 'closed' | 'opening' | 'open' | 'closing'; interlock: boolean; stationIndex: number | null; targetDistance: number };
  turnSignal: TurnSignal;
  throttle: number;
  brake: number;
  steerAngle: number;
  pitch: number;
  roll: number;
  heave: number;
  longitudinalAccel: number;
  lateralAccel: number;
  massKg: number;
  maxSpeedKmh: number;
}

// Public CK6100LGEV2 data: 12,650 kg curb, 17,800 kg gross, 69 km/h.
// 13,950 kg models curb + 20 passengers at 65 kg; handling forces use this load.
export const K8_MASS_KG = k8OperatingMassKg();
export const K8_MAX_SPEED_KMH = K8_SPECS.maxSpeedKmh;
export const K8_WHEELBASE_M = K8_SPECS.wheelbaseM;
export const K8_MAX_STEER_RAD = K8_DYNAMICS.maxSteerAngleRad;
/**
 * 0.4.2 C10: passive body heave. The 0.4.1 model added two fixed sine waves to the
 * clock, so the bus kept bobbing forever, including at a standstill. The body is
 * now a damped spring excited by road roughness (scaled by speed) and by
 * longitudinal acceleration; with no excitation it settles in well under 3 s.
 */
export const K8_HEAVE = {
  /** Suspension stiffness, s^-2 (≈2 Hz body mode). */
  stiffness: 160,
  /** Damping coefficient, s^-1 (ζ ≈ 0.71 at the 2 Hz mode). */
  damping: 18,
  /** Road excitation at the 2.2 rad/s and 8.5 rad/s roughness modes (m). */
  roadLow: 0.005,
  roadHigh: 0.010,
  /** Speed at which road excitation reaches full amplitude (m/s). */
  speedScaleMps: 4,
  /** Heave response to longitudinal acceleration (m per m/s²). */
  accelGain: 0.003,
  /** Excitation cap from acceleration so hard stops still look like a bus. */
  accelLimitM: 0.02,
  /**
   * 0.8.4: deterministic pseudo-random road bumps (potholes/patches). The two fixed
   * sines alone read as a periodic wobble; this adds a small aperiodic component with
   * a hard amplitude bound so the body stays inside the 0.03 m acceptance envelope.
   */
  roadBumpAmplitudeM: 0.006,
  roadBumpWavelengthM: 3.7,
} as const;

function hash01(value: number) {
  const x = Math.sin(value * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function smoothNoise(value: number) {
  const base = Math.floor(value), fraction = value - base;
  const blend = fraction * fraction * (3 - 2 * fraction);
  return hash01(base) * (1 - blend) + hash01(base + 1) * blend;
}

/**
 * Aperiodic road excitation, in metres, keyed by travelled distance so every run is
 * reproducible. Bounded to ±roadBumpAmplitudeM; callers also scale it by speed.
 */
export function roadBumpMeters(odometerMeters: number): number {
  if (!Number.isFinite(odometerMeters) || odometerMeters <= 0) return 0;
  const coarse = smoothNoise(odometerMeters / K8_HEAVE.roadBumpWavelengthM) * 2 - 1;
  const fine = smoothNoise(odometerMeters / (K8_HEAVE.roadBumpWavelengthM * 0.43) + 19.7) * 2 - 1;
  return (coarse * 0.75 + fine * 0.25) * K8_HEAVE.roadBumpAmplitudeM;
}

/** First-order response of the auto-mode yaw rate (seconds). */
export const AUTO_YAW_TAU_S = 0.15;
/** Physical yaw-rate limit of the K8 at a given speed. */
export function k8MaxYawRateRadPerS(speedMps: number) {
  return Math.abs(speedMps) / K8_WHEELBASE_M * Math.tan(K8_MAX_STEER_RAD);
}

const routeLengthCache = new WeakMap<SimPoint[], number>();
function cachedRouteLength(points: SimPoint[]) {
  let total = routeLengthCache.get(points);
  if (total === undefined) {
    total = 0;
    for (let index = 1; index < points.length; index++) total += Math.hypot(points[index].x - points[index - 1].x, points[index].y - points[index - 1].y);
    routeLengthCache.set(points, total);
  }
  return total;
}

export function sampleRoute(points: SimPoint[], distance: number) {
  if (points.length < 2) throw new Error('Route requires two points');
  const total = cachedRouteLength(points);
  let target = Math.max(0, Math.min(total, distance)), walked = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], length = Math.hypot(b.x - a.x, b.y - a.y);
    if (walked + length >= target && length > 0) {
      const t = (target - walked) / length;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, heading: Math.atan2(b.y - a.y, b.x - a.x) };
    }
    walked += length;
  }
  const a = points[points.length - 2], b = points[points.length - 1];
  return { x: b.x, y: b.y, heading: Math.atan2(b.y - a.y, b.x - a.x) };
}

function emptyDriving(route: SimRoute): DrivingData {
  const total = route.points.slice(1).reduce((sum, point, index) => sum + Math.hypot(point.x - route.points[index].x, point.y - route.points[index].y), 0);
  return {
    schemaVersion: 1, routeId: 'm288', totalDistanceMeters: total,
    basis: { speedLimits: 'fallback', signals: 'none', landmarks: 'none' },
    signalTiming: { cycleSeconds: 60, greenSeconds: 28, amberSeconds: 3, allRedSeconds: 2, crossGreenSeconds: 25, crossAmberSeconds: 2, source: 'fallback' },
    signals: [], speedLimits: [{ start: 0, end: total, limitKmh: 40, source: 'fallback' }], landmarks: [],
  };
}

export class BusSimulation {
  readonly route: SimRoute;
  readonly driving: DrivingData;
  private readonly maxSpeed = K8_MAX_SPEED_KMH / 3.6;
  private distance = 0;
  private speed = 0;
  private running = false;
  private finished = false;
  private doorState: 'closed' | 'opening' | 'open' | 'closing' = 'closed';
  private doorFront = 0;
  private doorMiddle = 0;
  private doorFrontTarget = 0;
  private doorMiddleTarget = 0;
  private turnSignal: TurnSignal = 'none';
  private doorStation: number | null = null;
  private doorSettle = 0;
  private doorHold = 0;
  private lastDockedStop: string | null = null;
  private currentIndex = 0;
  private mode: DriveMode = 'auto';
  private clockSeconds = 0;
  private signalConstraint = false;
  private signalViolations = 0;
  private readonly passedSignals = new Set<string>();
  private manualX = 0;
  private manualY = 0;
  private manualHeading = 0;
  private autoHeading = 0;
  private autoYawRate = 0;
  private offRoute = 0;
  private manualInput: ManualInput = { throttle: false, brake: false, left: false, right: false };
  private odometer = 0;
  private throttlePedal = 0;
  private brakePedal = 0;
  private steerAngle = 0;
  private pitch = 0;
  private roll = 0;
  private heave = 0;
  private heaveVelocity = 0;
  private longitudinalAccel = 0;
  private lateralAccel = 0;

  constructor(route: SimRoute, driving?: DrivingData) {
    if (route.stops.length < 2) throw new Error(`A bus route needs at least two stops, got ${route.stops.length}`);
    route.stops.forEach((stop, index) => {
      if (stop.sequence !== index + 1 || (index && stop.routeDistance < route.stops[index - 1].routeDistance)) throw new Error('Stops must have continuous ascending order');
    });
    this.route = route;
    this.driving = driving ?? emptyDriving(route);
    this.reset();
  }

  reset() {
    this.distance = this.route.stops[0].routeDistance;
    this.speed = 0; this.running = false; this.finished = false; this.currentIndex = 0; this.doorState = 'closed'; this.doorFront = 0; this.doorMiddle = 0; this.doorFrontTarget = 0; this.doorMiddleTarget = 0; this.turnSignal = 'none'; this.doorStation = null; this.doorSettle = 0; this.doorHold = 0;
    this.lastDockedStop = this.route.stops[0].id;
    this.mode = 'auto'; this.clockSeconds = 0; this.signalViolations = 0; this.passedSignals.clear();
    this.throttlePedal = 0; this.brakePedal = 0; this.steerAngle = 0; this.pitch = 0; this.roll = 0; this.heave = 0; this.heaveVelocity = 0;
    this.longitudinalAccel = 0; this.lateralAccel = 0;
    this.manualInput = { throttle: false, brake: false, left: false, right: false };
    this.odometer = 0;
    const pose = sampleRoute(this.route.points, this.distance);
    this.manualX = pose.x; this.manualY = pose.y; this.manualHeading = pose.heading; this.offRoute = 0;
    this.autoHeading = this.tangentAt(this.distance); this.autoYawRate = 0;
  }
  start() { if (!this.finished) this.running = true; }
  pause() { this.running = false; }
  toggle() { this.running ? this.pause() : this.start(); }
  setMode(mode: DriveMode) {
    if (mode === this.mode) return;
    if (mode === 'manual') {
      const pose = sampleRoute(this.route.points, this.distance);
      this.manualX = pose.x; this.manualY = pose.y;
      this.manualHeading = this.mode === 'auto' ? this.autoHeading : pose.heading;
      this.offRoute = 0;
      // 手动接管 = 驾驶员接管：自动控制器与残留踏板全部归零，不给油就不动。
      // 验收：手动模式 5 s 无输入位移 < 0.5 m（切换瞬间也不许靠惯性自己走）。
      this.speed = 0; this.throttlePedal = 0; this.brakePedal = 0; this.steerAngle = 0;
      this.autoYawRate = 0; this.longitudinalAccel = 0; this.lateralAccel = 0;
    } else {
      const nearest = nearestRoute(this.route.points, this.manualX, this.manualY);
      this.distance = nearest.mileage;
      this.currentIndex = this.indexAtDistance(this.distance);
      this.offRoute = nearest.distance;
      this.autoHeading = this.tangentAt(this.distance);
      this.autoYawRate = 0;
    }
    this.mode = mode;
  }
  setManualInput(input: Partial<ManualInput>) {
    this.manualInput = { ...this.manualInput, ...input };
  }
  /**
   * 0.7.3 manual doors. `open` only at a settled stop (doorStation set, speed 0, settle
   * finished); `close` also works in auto mode to close early during the dwell. The
   * interlock itself is unchanged: while doorStation is set or any leaf is open, the bus
   * cannot move (updateDoors pins speed 0 and returns before the drive update).
   */
  operateDoors(action: DoorAction): DoorActionResult {
    if (action === 'open') {
      if (this.doorStation === null) return { ok: false, reason: 'not-at-stop' };
      if (this.speed > 0.05 || this.doorSettle > 0) return { ok: false, reason: 'moving' };
      if (this.doorFrontTarget === 1 && this.doorMiddleTarget === 1) return { ok: false, reason: 'already-open' };
      this.doorFrontTarget = 1; this.doorMiddleTarget = 1;
      this.doorState = 'opening';
      return { ok: true, reason: 'opened' };
    }
    if (this.doorFrontTarget === 0 && this.doorMiddleTarget === 0 && this.doorFront === 0 && this.doorMiddle === 0) return { ok: false, reason: 'already-closed' };
    if (this.doorFrontTarget === 0 && this.doorMiddleTarget === 0) return { ok: false, reason: 'closing' };
    this.doorFrontTarget = 0; this.doorMiddleTarget = 0;
    this.doorState = 'closing';
    this.doorHold = 0;
    return { ok: true, reason: 'closed' };
  }
  /** 0.8.4: the operation bar opens/closes the front and middle leaves independently. */
  operateDoor(which: 'front' | 'middle', action: DoorAction): DoorActionResult {
    const value = which === 'front' ? this.doorFront : this.doorMiddle;
    const target = which === 'front' ? this.doorFrontTarget : this.doorMiddleTarget;
    if (action === 'open') {
      if (this.doorStation === null) return { ok: false, reason: 'not-at-stop' };
      if (this.speed > 0.05 || this.doorSettle > 0) return { ok: false, reason: 'moving' };
      if (target === 1) return { ok: false, reason: 'already-open' };
      if (which === 'front') this.doorFrontTarget = 1; else this.doorMiddleTarget = 1;
      this.doorState = 'opening';
      return { ok: true, reason: 'opened' };
    }
    if (target === 0 && value === 0) return { ok: false, reason: 'already-closed' };
    if (target === 0) return { ok: false, reason: 'closing' };
    if (which === 'front') this.doorFrontTarget = 0; else this.doorMiddleTarget = 0;
    this.doorState = 'closing';
    this.doorHold = 0;
    return { ok: true, reason: 'closed' };
  }
  setTurnSignal(signal: TurnSignal) { this.turnSignal = signal; }
  /** Operation bar order: none → left → right → none. The HUD keeps a steady arrow. */
  cycleTurnSignal(): TurnSignal {
    this.turnSignal = this.turnSignal === 'none' ? 'left' : this.turnSignal === 'left' ? 'right' : 'none';
    return this.turnSignal;
  }

  setSignalConstraint(enabled: boolean) { this.signalConstraint = enabled; }
  /** Evidence/test hook: place the bus at a route mileage without changing routes. */
  jumpTo(distance: number) {
    const total = this.route.stops[this.route.stops.length - 1].routeDistance;
    this.distance = Math.max(this.route.stops[0].routeDistance, Math.min(total, distance));
    this.speed = 0; this.throttlePedal = 0; this.brakePedal = 0; this.steerAngle = 0;
    this.doorStation = null; this.doorState = 'closed'; this.doorFront = 0; this.doorMiddle = 0; this.doorFrontTarget = 0; this.doorMiddleTarget = 0; this.doorSettle = 0; this.doorHold = 0;
    this.currentIndex = this.indexAtDistance(this.distance);
    this.running = false; this.finished = false;
    const pose = sampleRoute(this.route.points, this.distance);
    this.manualX = pose.x; this.manualY = pose.y; this.manualHeading = pose.heading;
    this.autoHeading = this.tangentAt(this.distance); this.autoYawRate = 0;
    this.offRoute = 0; this.longitudinalAccel = 0; this.lateralAccel = 0; this.odometer = 0;
    // Do not immediately re-open the doors of the stop we were placed at.
    this.lastDockedStop = this.route.stops[this.currentIndex].id;
    this.passedSignals.clear();
  }

  private indexAtDistance(distance: number) {
    let index = 0;
    for (let i = 0; i < this.route.stops.length; i++) if (this.route.stops[i].routeDistance <= distance + 0.25) index = i;
    return index;
  }
  private phase(signal: TrafficSignal) { return signalPhase(this.driving.signalTiming, signal, this.clockSeconds); }
  private signalSnapshot(): SignalSnapshot | null {
    const signal = nextSignal(this.driving, this.distance);
    if (!signal) return null;
    const phase = this.phase(signal);
    return { id: signal.id, routeDistance: signal.routeDistance, stopLineDistance: signal.stopLineDistance, distanceToStopLine: signal.stopLineDistance - this.distance, state: phase.state, remainingSeconds: phase.remainingSeconds, source: signal.source };
  }
  private checkSignalCrossing(previousDistance: number) {
    const now = this.distance;
    for (const signal of this.driving.signals) {
      if (previousDistance < signal.stopLineDistance && now >= signal.stopLineDistance) {
        if (this.passedSignals.has(signal.id)) continue;
        this.passedSignals.add(signal.id);
        if (this.phase(signal).state !== 'green') this.signalViolations += 1;
      }
    }
  }
  private tractionAccel(speed: number, throttle: number) {
    return k8DriveAccelMps2(speed, throttle, K8_MASS_KG);
  }
  private brakeDecel(pedal: number) {
    return k8BrakeDecelMps2(pedal);
  }
  private resistanceAccel(speed: number) {
    return k8ResistanceAccelMps2(speed, K8_MASS_KG);
  }
  private integrateSpeed(dt: number, throttle: number, brake: number) {
    const throttleRate = 2.5, brakeApply = K8_DYNAMICS.brakeApplyRatePerS, brakeRelease = K8_DYNAMICS.brakeReleaseRatePerS;
    this.throttlePedal += Math.max(-throttleRate * dt, Math.min(throttleRate * dt, throttle - this.throttlePedal));
    const rate = brake > this.brakePedal ? brakeApply : brakeRelease;
    this.brakePedal += Math.max(-rate * dt, Math.min(rate * dt, brake - this.brakePedal));
    const previous = this.speed;
    const retarder = k8RetarderDecelMps2({ manual: this.mode === 'manual', throttle01: this.throttlePedal, brake01: this.brakePedal, speedMps: this.speed });
    const accel = this.tractionAccel(this.speed, this.throttlePedal) - this.brakeDecel(this.brakePedal) - this.resistanceAccel(this.speed) - retarder;
    this.speed = Math.max(0, Math.min(this.maxSpeed, this.speed + accel * dt));
    if (this.speed < K8_DYNAMICS.stopLatchSpeedMps && this.brakePedal > 0.2) this.speed = 0;
    // 0.8.4: do not differentiate the speed clamp at standstill. `(0 - v) / dt` spikes to
    // -hundreds of m/s² on the stopping frame and would pin the nose-down pose at its cap
    // for a whole second. A stopped, held bus has zero longitudinal load and must回正.
    let raw: number;
    if (this.speed === 0 && previous > 0) raw = accel;
    else if (this.speed === 0 && previous === 0) raw = 0;
    else raw = (this.speed - previous) / Math.max(dt, 1e-4);
    this.longitudinalAccel += (raw - this.longitudinalAccel) * Math.min(1, dt * 12);
  }
  private bodyState(dt: number, routeCurvature: number) {
    const targetRoll = k8BodyRollRad(this.lateralAccel);
    const targetPitch = k8BodyPitchRad(this.longitudinalAccel);
    this.roll += (targetRoll - this.roll) * Math.min(1, dt * K8_DYNAMICS.rollResponsePerS);
    this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * K8_DYNAMICS.pitchResponsePerS);
    // Road excitation fades with speed, so a stopped bus has a zero target; the
    // spring then settles to rest instead of bobbing on the clock forever.
    const speedFactor = Math.min(1, Math.abs(this.speed) / K8_HEAVE.speedScaleMps);
    const excitation = speedFactor * (
      Math.sin(this.clockSeconds * 8.5) * K8_HEAVE.roadHigh + Math.sin(this.clockSeconds * 2.2) * K8_HEAVE.roadLow
      + roadBumpMeters(this.odometer)
    );
    const accelTarget = Math.max(-K8_HEAVE.accelLimitM, Math.min(K8_HEAVE.accelLimitM, this.longitudinalAccel * K8_HEAVE.accelGain));
    const targetHeave = excitation + accelTarget;
    // Explicit integration of a 160 s⁻² spring is only stable below ~1/40 s; the shell
    // caps dt at 0.1 s (10 fps software rendering), where the single-step update diverges
    // (0.4.2 measured +2 m → −38 m → +250 km of body offset within 6 s). Substep at 60 Hz
    // so the same spring is stable at any frame interval the game can deliver.
    const substeps = Math.max(1, Math.min(60, Math.ceil(dt * 60)));
    const stepDt = dt / substeps;
    for (let step = 0; step < substeps; step++) {
      this.heaveVelocity += (-K8_HEAVE.stiffness * (this.heave - targetHeave) - K8_HEAVE.damping * this.heaveVelocity) * stepDt;
      this.heave += this.heaveVelocity * stepDt;
    }
    // Safety net for an abnormal caller interval; the substepping is the real fix.
    this.heave = Math.max(-0.25, Math.min(0.25, this.heave));
    void routeCurvature;
  }
  /** Continuous tangent at a distance: centre difference over ±2 m. */
  private tangentAt(distance: number) {
    const a = sampleRoute(this.route.points, distance - 2), b = sampleRoute(this.route.points, distance + 2);
    return Math.atan2(b.y - a.y, b.x - a.x);
  }
  private maxYawRate() { return k8MaxYawRateRadPerS(this.speed); }
  /**
   * Auto steering: continuous tangent -> physical yaw-rate clamp -> first-order
   * low pass (0.15 s). Segment bearings would jump every ~48 m; this never does.
   */
  private updateAutoHeading(dt: number) {
    const target = this.tangentAt(this.distance);
    const delta = Math.atan2(Math.sin(target - this.autoHeading), Math.cos(target - this.autoHeading));
    const limit = this.maxYawRate();
    // The low-pass can be expressed as a bounded change of yaw rate, so the
    // angular acceleration is explicitly limited by the same physical envelope.
    const maxYawAccel = limit / AUTO_YAW_TAU_S;
    const desired = Math.max(-limit, Math.min(limit, delta / Math.max(dt, 1e-3)));
    const change = Math.max(-maxYawAccel * dt, Math.min(maxYawAccel * dt, desired - this.autoYawRate));
    this.autoYawRate = Math.max(-limit, Math.min(limit, this.autoYawRate + change));
    const next = this.autoHeading + this.autoYawRate * dt;
    this.autoHeading = Math.atan2(Math.sin(next), Math.cos(next));
    // 车轮要真的跟着转向：自动模式把实际横摆角速度反解成前轮转角。
    const speed = Math.abs(this.speed);
    this.steerAngle = speed < 0.3
      ? 0
      : Math.max(-K8_MAX_STEER_RAD, Math.min(K8_MAX_STEER_RAD, Math.atan((K8_WHEELBASE_M * this.autoYawRate) / speed)));
  }
  private autoCurvature() {
    const delta = Math.atan2(
      Math.sin(this.tangentAt(this.distance + 4) - this.tangentAt(this.distance - 4)),
      Math.cos(this.tangentAt(this.distance + 4) - this.tangentAt(this.distance - 4)),
    );
    return delta / 8;
  }

  private beginDoorStop(stationIndex: number) {
    this.speed = 0; this.throttlePedal = 0; this.brakePedal = 1;
    this.currentIndex = stationIndex;
    this.doorStation = stationIndex; this.doorState = 'closed'; this.doorFront = 0; this.doorMiddle = 0; this.doorFrontTarget = 0; this.doorMiddleTarget = 0;
    this.doorSettle = K8_DYNAMICS.doorSettleSeconds; this.doorHold = 0;
    this.lastDockedStop = this.route.stops[stationIndex].id;
  }
  private updateDoors(dt: number) {
    if (this.doorStation === null) return;
    this.speed = 0; this.throttlePedal = 0; this.brakePedal = 1;
    if (this.doorSettle > 0) { this.doorSettle = Math.max(0, this.doorSettle - dt); return; }
    if (this.mode === 'auto' && this.doorState === 'closed' && this.doorFrontTarget === 0 && this.doorMiddleTarget === 0) {
      // 0.7.3: auto arrival opens both; manual mode waits for the player.
      this.doorFrontTarget = 1; this.doorMiddleTarget = 1; this.doorState = 'opening';
    }
    const openStep = dt / K8_DYNAMICS.doorOpenSeconds;
    const closeStep = dt / K8_DYNAMICS.doorCloseSeconds;
    const move = (value: number, target: number, step: number) => target > value ? Math.min(target, value + step) : Math.max(target, value - step);
    this.doorFront = move(this.doorFront, this.doorFrontTarget, this.doorFrontTarget > this.doorFront ? openStep : closeStep);
    this.doorMiddle = move(this.doorMiddle, this.doorMiddleTarget, this.doorMiddleTarget > this.doorMiddle ? openStep : closeStep);
    const opening = this.doorFrontTarget > this.doorFront || this.doorMiddleTarget > this.doorMiddle;
    const closing = this.doorFrontTarget < this.doorFront || this.doorMiddleTarget < this.doorMiddle;
    if (opening) { this.doorState = 'opening'; return; }
    if (closing) { this.doorState = 'closing'; return; }
    if (this.doorFront === 0 && this.doorMiddle === 0) {
      // Manual mode sits at a stop with both leaves closed until the player opens one;
      // keep the door station so the operation bar can open the front/middle leaf.
      if (this.doorState === 'closed' && this.mode === 'manual' && this.doorFrontTarget === 0 && this.doorMiddleTarget === 0) return;
      const station = this.doorStation;
      this.doorState = 'closed'; this.doorStation = null;
      if (station === this.route.stops.length - 1) { this.finished = true; this.running = false; }
      return;
    }
    this.doorState = 'open';
    // Manual mode leaves the doors open until the player closes them; auto mode holds
    // both for the dwell then closes both. A player can still close one leaf early.
    if (this.mode !== 'auto') return;
    if (this.doorHold <= 0) this.doorHold = K8_DYNAMICS.doorDwellSeconds;
    this.doorHold = Math.max(0, this.doorHold - dt);
    if (this.doorHold === 0) {
      this.doorFrontTarget = 0; this.doorMiddleTarget = 0; this.doorState = 'closing';
    }
  }
  update(elapsedSeconds: number) {
    if (!this.running || this.finished) return;
    const dt = Math.max(0, Math.min(0.1, elapsedSeconds));
    this.clockSeconds += dt;
    if (this.doorStation !== null) {
      this.updateDoors(dt);
      // 0.8.4: doors pin the bus at 0 km/h; without this branch the pitch froze at its
      // nose-down value for the whole dwell (0.4 s回正 acceptance could never pass).
      this.lateralAccel = 0;
      this.longitudinalAccel += (0 - this.longitudinalAccel) * Math.min(1, dt * 12);
      this.bodyState(dt, 0);
      return;
    }
    if (this.mode === 'manual') { this.updateManual(dt); return; }
    this.updateAuto(dt);
    this.updateAutoHeading(dt);
  }

  private autoTarget(): { target: number; signal: TrafficSignal | null; red: boolean } {
    const next = this.route.stops[this.currentIndex + 1];
    const limit = speedLimitAt(this.driving, this.distance).limitKmh;
    let target = Math.min(limit, K8_DYNAMICS.autoCruiseCapKmh) / 3.6;
    const remaining = next ? Math.max(0, next.routeDistance - this.distance) : 0;
    target = Math.min(target, Math.sqrt(2 * K8_DYNAMICS.stationDecelMps2 * Math.max(0, remaining - 0.25)));
    const signal = nextSignal(this.driving, this.distance);
    let red = false;
    if (signal) {
      const toLine = signal.stopLineDistance - this.distance;
      if (signal.routeDistance - this.distance < 50) target = Math.min(target, 25 / 3.6);
      if (this.phase(signal).state !== 'green' && toLine >= -0.3) {
        red = true;
        target = Math.min(target, Math.sqrt(2 * K8_DYNAMICS.signalDecelMps2 * Math.max(0, toLine - 0.2)));
      }
    }
    return { target, signal, red };
  }

  private updateAuto(dt: number) {
    const next = this.route.stops[this.currentIndex + 1];
    if (!next) { this.finished = true; this.running = false; this.speed = 0; return; }
    const { target, signal, red } = this.autoTarget();
    const error = target - this.speed;
    const throttle = error > 0.03 ? Math.max(0, Math.min(1, error * 0.55)) : 0;
    const brake = error < -0.03 ? Math.max(0, Math.min(1, -error * 0.72)) : 0;
    this.integrateSpeed(dt, throttle, brake);
    const previousDistance = this.distance;
    const step = this.speed * dt;
    const toStop = next.routeDistance - this.distance;
    const toLine = signal ? signal.stopLineDistance - this.distance : Infinity;
    if (red && signal && toLine >= -0.25 && step >= Math.max(0, toLine - 0.05)) {
      this.distance = Math.max(previousDistance, Math.min(signal.stopLineDistance, previousDistance + step));
      this.speed = 0; this.brakePedal = 1;
      this.checkSignalCrossing(previousDistance);
      this.lateralAccel = 0; this.bodyState(dt, 0);
      return;
    }
    if (toStop <= 0.35 || step >= toStop - 0.08) {
      this.distance = next.routeDistance; this.speed = 0; this.currentIndex++;
      this.checkSignalCrossing(previousDistance);
      this.beginDoorStop(this.currentIndex);
      this.lateralAccel = 0; this.bodyState(dt, 0);
      return;
    }
    this.distance += step;
    this.odometer += step;
    const curvature = this.autoCurvature();
    this.lateralAccel = this.speed * this.speed * curvature;
    this.checkSignalCrossing(previousDistance);
    this.bodyState(dt, curvature);
  }

  private updateManual(dt: number) {
    const input = this.manualInput;
    const throttle = input.throttle ? 1 : 0;
    let brake = input.brake ? 1 : 0;
    // Positive steer angle is a positive (left) yaw in the map frame. Pressing
    // A/left must therefore increase heading; pressing D/right must decrease it.
    const steer = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    const steerTarget = steer * K8_MAX_STEER_RAD;
    const steerStep = (steer ? K8_DYNAMICS.steerRateRadPerS : K8_DYNAMICS.steerReturnRateRadPerS) * dt;
    this.steerAngle += Math.max(-steerStep, Math.min(steerStep, steerTarget - this.steerAngle));
    const signal = nextSignal(this.driving, this.distance);
    if (signal && this.signalConstraint) {
      const phase = this.phase(signal), toLine = signal.stopLineDistance - this.distance;
      if (phase.state !== 'green' && toLine >= -0.2 && toLine < 90) {
        const allowed = Math.sqrt(2 * K8_DYNAMICS.signalDecelMps2 * Math.max(0, toLine - 0.2));
        if (this.speed > allowed) brake = Math.max(brake, Math.min(1, (this.speed - allowed) * 0.55 + 0.15));
      }
    }
    this.integrateSpeed(dt, throttle, brake);
    const previousDistance = this.distance;
    const yawRate = this.speed / K8_WHEELBASE_M * Math.tan(this.steerAngle);
    this.manualHeading += yawRate * dt;
    this.manualX += Math.cos(this.manualHeading) * this.speed * dt;
    this.manualY += Math.sin(this.manualHeading) * this.speed * dt;
    this.odometer += this.speed * dt;
    this.lateralAccel = this.speed * yawRate;
    const nearest = nearestRoute(this.route.points, this.manualX, this.manualY);
    this.distance = nearest.mileage;
    this.offRoute = nearest.distance;
    this.currentIndex = this.indexAtDistance(this.distance);
    this.checkSignalCrossing(previousDistance);
    if (this.lastDockedStop !== null) {
      const docked = this.route.stops.find(stop => stop.id === this.lastDockedStop);
      if (docked && Math.abs(this.distance - docked.routeDistance) > K8_DYNAMICS.dockRangeM * 1.5) this.lastDockedStop = null;
    }
    if (this.distance >= this.route.stops[this.route.stops.length - 1].routeDistance - 0.2) {
      this.distance = this.route.stops[this.route.stops.length - 1].routeDistance; this.speed = 0;
      this.beginDoorStop(this.route.stops.length - 1);
    } else if (k8DoorsMayOpen(this.speed * 3.6) && this.lastDockedStop === null) {
      const stopIndex = this.route.stops.findIndex(stop => Math.abs(stop.routeDistance - this.distance) <= K8_DYNAMICS.dockRangeM);
      if (stopIndex >= 0) this.beginDoorStop(stopIndex);
    }
    this.bodyState(dt, 0);
  }

  snapshot(): BusSnapshot {
    const first = this.route.stops[0].routeDistance;
    const routePose = sampleRoute(this.route.points, this.distance);
    const pose = this.mode === 'manual'
      ? { x: this.manualX, y: this.manualY, heading: this.manualHeading }
      : { ...routePose, heading: this.autoHeading };
    return {
      distance: this.distance,
      travelledMeters: Math.max(0, this.distance - first),
      odometerMeters: Math.max(0, this.odometer),
      remainingStops: Math.max(0, this.route.stops.length - 1 - this.currentIndex),
      remainingMeters: Math.max(0, this.route.stops[this.route.stops.length - 1].routeDistance - this.distance),
      speedKmh: this.speed * 3.6,
      running: this.running, finished: this.finished, dwelling: this.doorStation !== null,
      currentStop: this.route.stops[this.currentIndex], nextStop: this.route.stops[this.currentIndex + 1] || null,
      ...pose,
      mode: this.mode,
      turnSignal: this.turnSignal,
      clockSeconds: this.clockSeconds,
      speedLimitKmh: speedLimitAt(this.driving, this.distance).limitKmh,
      signal: this.signalSnapshot(),
      signalConstraint: this.signalConstraint,
      signalViolations: this.signalViolations,
      offRouteMeters: this.offRoute,
      manualInput: { ...this.manualInput },
      doors: {
        front: this.doorFront, middle: this.doorMiddle, frontTarget: this.doorFrontTarget, middleTarget: this.doorMiddleTarget, state: this.doorState,
        interlock: this.doorStation !== null || this.doorFront > 0 || this.doorMiddle > 0,
        stationIndex: this.doorStation,
        targetDistance: (this.route.stops[Math.min(this.currentIndex + 1, this.route.stops.length - 1)].routeDistance) - this.distance,
      },
      throttle: this.throttlePedal,
      brake: this.brakePedal,
      steerAngle: this.steerAngle,
      pitch: this.pitch,
      roll: this.roll,
      heave: this.heave,
      longitudinalAccel: this.longitudinalAccel,
      lateralAccel: this.lateralAccel,
      massKg: K8_MASS_KG,
      maxSpeedKmh: K8_MAX_SPEED_KMH,
    };
  }
}
