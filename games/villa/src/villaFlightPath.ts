/** Surveyed ground guides are for a fictional touring game, not aircraft procedures.
 * +X east, +Z south. A path is ONLY a steering target: wheels are never put on its
 * coordinates. This module is a leaf: the airfield layout builds its own routes from
 * it, and the flight route re-exports it, so neither imports the other. */
export type FlightPoint = { x: number; z: number };

export const flightDistance = (a: FlightPoint, b: FlightPoint) => Math.hypot(a.x - b.x, a.z - b.z);

/** The compass bearing of b seen from a, in the same convention as a flight
 * heading: 0 points north (-Z), +pi/2 points east (+X). */
export const flightBearing = (a: FlightPoint, b: FlightPoint) => Math.atan2(b.x - a.x, a.z - b.z);

export const flightAngle = (r: number) => Math.atan2(Math.sin(r), Math.cos(r));
export const limit = (value: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, value));

/** A circular arc about (x, z). The angle runs counter-clockwise in the survey
 * frame, so a DECREASING sweep is a left turn on the map and an increasing one
 * is a right turn. */
export function flightArc(x: number, z: number, radius: number, from: number, to: number, steps: number): FlightPoint[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const angle = from + (to - from) * i / steps;
    return { x: x + radius * Math.cos(angle), z: z + radius * Math.sin(angle) };
  });
}

/** A polyline with the chainage every point carries. */
export function flightPath(points: readonly FlightPoint[]) {
  let s = 0;
  return points.filter((v, i) => !i || flightDistance(v, points[i - 1]) > .00001)
    .map((v, i, a) => ({ ...v, s: s += i ? flightDistance(v, a[i - 1]) : 0 }));
}

export type FlightTrack = ReturnType<typeof flightPath>;
