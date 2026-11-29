import type { SimPoint } from './simulation';

export interface SpeedLimit {
  start: number;
  end: number;
  limitKmh: number;
  source: string;
}
export interface TrafficTiming {
  cycleSeconds: number;
  greenSeconds: number;
  amberSeconds: number;
  allRedSeconds: number;
  crossGreenSeconds: number;
  crossAmberSeconds: number;
  source: string;
}
export interface TrafficSignal {
  id: string;
  routeDistance: number;
  stopLineDistance: number;
  x: number;
  y: number;
  heading: number;
  offsetSeconds: number;
  source: string;
}
export interface Landmark {
  id: string;
  name: string;
  nameZh: string | null;
  kind: string;
  mileage: number;
  x: number;
  y: number;
  height: number;
  heightSource: string;
  polygon: SimPoint[];
}
export interface DrivingBasis {
  speedLimits: string;
  signals: string;
  landmarks: string;
}
export interface DrivingData {
  schemaVersion: 1;
  routeId: 'm288';
  totalDistanceMeters: number;
  basis: DrivingBasis;
  signalTiming: TrafficTiming;
  signals: TrafficSignal[];
  speedLimits: SpeedLimit[];
  landmarks: Landmark[];
}
export type SignalState = 'green' | 'amber' | 'red';
export interface SignalPhase {
  state: SignalState;
  remainingSeconds: number;
  elapsedInCycle: number;
}

export function signalPhase(timing: TrafficTiming, signal: Pick<TrafficSignal, 'offsetSeconds'>, elapsedSeconds: number): SignalPhase {
  const cycle = timing.cycleSeconds;
  const t = ((elapsedSeconds + signal.offsetSeconds) % cycle + cycle) % cycle;
  const green = timing.greenSeconds, amber = timing.amberSeconds, allRed = timing.allRedSeconds;
  if (t < green) return { state: 'green', remainingSeconds: green - t, elapsedInCycle: t };
  if (t < green + amber) return { state: 'amber', remainingSeconds: green + amber - t, elapsedInCycle: t };
  return { state: 'red', remainingSeconds: cycle - t, elapsedInCycle: t };
}

export function speedLimitAt(data: DrivingData, distance: number): SpeedLimit {
  const clamped = Math.max(0, Math.min(data.totalDistanceMeters, distance));
  for (const interval of data.speedLimits) {
    if (clamped >= interval.start && clamped <= interval.end) return interval;
  }
  return data.speedLimits[data.speedLimits.length - 1] ?? { start: 0, end: data.totalDistanceMeters, limitKmh: 40, source: 'fallback' };
}

export function nextSignal(data: DrivingData, distance: number): TrafficSignal | null {
  return data.signals.find(signal => signal.stopLineDistance >= distance - 0.5) ?? null;
}

export function nextSignalAfter(data: DrivingData, distance: number, afterDistance: number): TrafficSignal | null {
  return data.signals.find(signal => signal.routeDistance > afterDistance && signal.stopLineDistance >= distance - 0.5) ?? null;
}

export function nearestRoute(points: SimPoint[], x: number, y: number) {
  let bestDistance = Infinity, mileage = 0, bestMileage = 0, heading = 0;
  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1], b = points[index];
    const dx = b.x - a.x, dy = b.y - a.y, length2 = dx * dx + dy * dy;
    const segmentLength = Math.sqrt(length2);
    const t = length2 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / length2)) : 0;
    const px = a.x + dx * t, py = a.y + dy * t;
    const distance = Math.hypot(x - px, y - py);
    if (distance < bestDistance) {
      bestDistance = distance;
      bestMileage = mileage + segmentLength * t;
      heading = Math.atan2(dy, dx);
    }
    mileage += segmentLength;
  }
  return { distance: bestDistance, mileage: bestMileage, heading };
}
