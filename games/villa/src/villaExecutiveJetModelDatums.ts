/** Skylark: one metre drawing shared by airframe, cabin, boarding and flight.
 * +X starboard, +Y up, -Z nose. The origin is on the three tyre contact plane,
 * NOT on the cabin floor or at an eyeball. This module has no rendering imports. */
export const VILLA_EXECUTIVE_JET_GEAR = [
  { x: 0, z: -6.23, r: .305, trunnion: [0, 1.27, -6.10] },
  { x: -1.70, z: 1.70, r: .390, trunnion: [-1.48, 1.25, 1.47] },
  { x: 1.70, z: 1.70, r: .390, trunnion: [1.48, 1.25, 1.47] },
] as const;

// Longitudinal station, waterline of section centre, half beam, vertical radius.
// The radome droops forward; the tail cone rises as both cheeks draw together.
export const EXECUTIVE_JET_SECTIONS = [
  [-9.35, 1.865, .018, .019], [-9.18, 1.874, .171, .123], [-8.80, 1.894, .371, .244],
  [-8.16, 1.916, .589, .375], [-7.52, 1.947, .756, .490], [-6.95, 2.002, .904, .648],
  [-6.45, 2.075, 1.026, .812], [-5.85, 2.133, 1.137, 1.002], [-5.12, 2.155, 1.201, 1.123],
  [-4.50, 2.160, 1.220, 1.160], [3.75, 2.160, 1.220, 1.160], [4.52, 2.177, 1.183, 1.120],
  [5.48, 2.216, 1.044, 1.021], [6.45, 2.293, .821, .836], [7.50, 2.401, .560, .611],
  [8.44, 2.514, .332, .382], [9.10, 2.599, .150, .182], [9.35, 2.633, .074, .090],
] as const;

/** Shape-preserving cubic interpolation: a line of cabin frames is straight,
 * without bulging between equal stations. Nose and tail have no loft creases. */
function ordinate(i: number, k: 1 | 2 | 3, t: number) {
  const a = EXECUTIVE_JET_SECTIONS[i], b = EXECUTIVE_JET_SECTIONS[i + 1], d = b[0] - a[0];
  const slope = (j: number) => {
    const p = EXECUTIVE_JET_SECTIONS[j], left = EXECUTIVE_JET_SECTIONS[j - 1], right = EXECUTIVE_JET_SECTIONS[j + 1];
    if (!left) return (right[k] - p[k]) / (right[0] - p[0]);
    if (!right) return (p[k] - left[k]) / (p[0] - left[0]);
    const l = (p[k] - left[k]) / (p[0] - left[0]), r = (right[k] - p[k]) / (right[0] - p[0]);
    return l * r > 0 ? 2 * l * r / (l + r) : 0;
  };
  return (1 - t) ** 2 * ((1 + 2 * t) * a[k] + t * d * slope(i))
    + t * t * ((3 - 2 * t) * b[k] + (t - 1) * d * slope(i + 1));
}
export function executiveJetSection(z: number) {
  const s = EXECUTIVE_JET_SECTIONS;
  let i = 0;
  while (i < s.length - 2 && z > s[i + 1][0]) i++;
  const t = Math.max(0, Math.min(1, (z - s[i][0]) / (s[i + 1][0] - s[i][0])));
  return { cy: ordinate(i, 1, t), rx: ordinate(i, 2, t), ry: ordinate(i, 3, t) };
}
/** Actual exterior half-width on the given waterline, both sides symmetric. */
export function executiveJetSkinX(y: number, z: number): number {
  const { cy, rx, ry } = executiveJetSection(z);
  return rx * Math.sqrt(Math.max(0, 1 - ((y - cy) / ry) ** 2));
}

const floorY = 1.34, doorZ = -3.75, sillX = -executiveJetSkinX(floorY, doorZ);
export const VILLA_EXECUTIVE_JET = {
  noseZ: -9.35, tailZ: 9.35, halfSpan: 10.70, floorY, finishedCeilingY: 3.22,
  eye: { x: -.435, y: 2.62, z: -5.08, gaze: -.115 },
  pilotPfd: { x: -.435, y: 2.30, z: -5.93 },
  // One half of the wraparound flight deck in [station z, meridian radians].
  // theta=0 at the broadest cheek, +pi/2 at the crown; mirror for port.
  flightPanes: [
    { outline: [[-7.97, 1.552], [-6.16, 1.552], [-5.65, .861], [-6.90, .155], [-7.46, .463], [-7.88, 1.10]], cornerFraction: .055 },
    { outline: [[-6.795, .162], [-5.575, .846], [-4.77, .819], [-4.65, .50], [-4.69, .215]], cornerFraction: .075 },
  ],
  windows: { z: [-2.58, -1.59, -.60, .39, 1.38, 2.37, 3.36], y: 2.61, width: .64, height: .50 },
  door: { z: doorZ, width: .90, bottom: floorY, top: 3.00, radius: .13,
    sill: { x: sillX, y: floorY, z: doorZ }, foot: { x: -3.05, y: 0, z: doorZ }, angle: 2.30 },
  gear: VILLA_EXECUTIVE_JET_GEAR,
} as const;
/** Level tread TOP centres, arranged from apron to sill; actual tread meshes
 * and the passenger's support route consume this same schedule. foot is the
 * standing spot on the pavement outside the first nosing, not a step centre. */
export const VILLA_EXECUTIVE_JET_STEPS = Array.from({ length: 7 }, (_, i) => ({
  x: sillX - .224 * (7 - i), y: floorY * (i + 1) / 8, z: doorZ, depth: .235, width: .726,
}));
