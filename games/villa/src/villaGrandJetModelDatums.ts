/** Gulfstream G700, forward galley and Grand Suite. Metres, -Z forward.
 * Envelope and capacity: https://www.gulfstream.com/en/aircraft/gulfstream-g700/
 * The loft, gear, fittings and window stations are estimates, not manufacturer CAD. */
export const VILLA_GRAND_JET_GEAR = [
  { x: 0, z: -8.33, r: .250, trunnion: [0, 1.27, -8.17] },
  { x: -1.93, z: 3.60, r: .425, trunnion: [-1.66, 1.43, 3.37] },
  { x: 1.93, z: 3.60, r: .425, trunnion: [1.66, 1.43, 3.37] },
] as const;

/** Longitudinal station, waterline of section centre, half beam, vertical radius.
 * The radome droops forward; the tail cone rises as both cheeks draw together.
 * Barrel section: cy 2.300, rx 1.380, ry 1.300 -> belly 1.00, crown 3.60,
 * widest point 2.300 (the cabin belt line, 0.760 m above the carpet). */
export const GRAND_JET_SECTIONS = [
  [-16.74, 2.100, .020, .020], [-16.485, 2.110, .105, .090], [-16.185, 2.130, .215, .195],
  [-15.835, 2.155, .350, .320], [-15.485, 2.175, .510, .450], [-15.135, 2.195, .650, .575],
  [-14.785, 2.215, .780, .700], [-14.385, 2.240, .905, .810], [-13.985, 2.265, 1.030, .905],
  [-13.585, 2.285, 1.150, 1.000], [-13.135, 2.296, 1.255, 1.095], [-12.635, 2.302, 1.335, 1.205],
  [-12.035, 2.302, 1.375, 1.270], [-11.535, 2.300, 1.380, 1.300],
  [7.500, 2.300, 1.380, 1.300], [8.135, 2.335, 1.370, 1.282], [9.535, 2.390, 1.330, 1.230],
  [10.935, 2.470, 1.248, 1.145], [12.235, 2.570, 1.120, 1.025], [13.435, 2.690, .950, .880],
  [14.435, 2.820, .760, .720], [15.335, 2.955, .540, .540], [16.085, 3.090, .340, .350],
  [16.74, 3.220, .110, .120],
] as const;

/** Shape-preserving cubic interpolation: a line of cabin frames is straight,
 * without bulging between equal stations. Nose and tail have no loft creases. */
function ordinate(i: number, k: 1 | 2 | 3, t: number) {
  const a = GRAND_JET_SECTIONS[i], b = GRAND_JET_SECTIONS[i + 1], d = b[0] - a[0];
  const slope = (j: number) => {
    const p = GRAND_JET_SECTIONS[j], left = GRAND_JET_SECTIONS[j - 1], right = GRAND_JET_SECTIONS[j + 1];
    if (!left) return (right[k] - p[k]) / (right[0] - p[0]);
    if (!right) return (p[k] - left[k]) / (p[0] - left[0]);
    const l = (p[k] - left[k]) / (p[0] - left[0]), r = (right[k] - p[k]) / (right[0] - p[0]);
    return l * r > 0 ? 2 * l * r / (l + r) : 0;
  };
  return (1 - t) ** 2 * ((1 + 2 * t) * a[k] + t * d * slope(i))
    + t * t * ((3 - 2 * t) * b[k] + (t - 1) * d * slope(i + 1));
}
export function grandJetSection(z: number) {
  const s = GRAND_JET_SECTIONS;
  let i = 0;
  while (i < s.length - 2 && z > s[i + 1][0]) i++;
  const t = Math.max(0, Math.min(1, (z - s[i][0]) / (s[i + 1][0] - s[i][0])));
  return { cy: ordinate(i, 1, t), rx: ordinate(i, 2, t), ry: ordinate(i, 3, t) };
}
/** Actual exterior half-width on the given waterline, both sides symmetric. */
export function grandJetSkinX(y: number, z: number): number {
  const { cy, rx, ry } = grandJetSection(z);
  return rx * Math.sqrt(Math.max(0, 1 - ((y - cy) / ry) ** 2));
}

const floorY = 1.54, doorZ = -9.05, sillX = -grandJetSkinX(floorY, doorZ);
export const VILLA_GRAND_JET = {
  noseZ: -16.74, tailZ: 16.74, halfSpan: 15.695, floorY, finishedCeilingY: 3.45,
  eye: { x: -.455, y: 2.84, z: -12.735, gaze: -.115 },
  pilotPfd: { x: -.455, y: 2.40, z: -13.685 },
  /** One half of the wraparound flight deck in [station z, meridian radians].
   * theta=0 at the broadest cheek, +pi/2 at the crown; mirror for port.
   * The forward screen is ONE large panel a side: it starts on the glareshield
   * line, wraps up the cheek and reaches the crown, where the two halves meet
   * in a single point over the radome. Only a narrow strip of skin along the
   * crown stays solid between them, so the pilot looks through glass ahead
   * instead of into a wall of paint. The quarter light beside the pilot is a
   * separate opening in the cheek, clear of the screen's aft pillar. */
  flightPanes: [
    { outline: [[-13.795, .44], [-13.795, 1.5506], [-15.815, Math.PI / 2], [-15.815, .95], [-15.585, .42], [-14.935, .30], [-14.335, .30]], cornerFraction: .030 },
    { outline: [[-13.585, .30], [-13.115, .58], [-12.255, .54], [-12.115, .20], [-12.495, .06], [-13.215, .10]], cornerFraction: .070 },
  ],
  cabin: { start: -10, end: 7.35, width: 2.49, height: 1.91, seats: 13, sleeps: 8 },
  windows: { z: [-5.94,-4.60,-3.26,-1.92,-.58,.76,2.10,3.44,4.78,6.12], y: 2.78, width: .7137, height: .5232 },
  door: { z: doorZ, width: .92, bottom: floorY, top: 3.34, radius: .16,
    sill: { x: sillX, y: floorY, z: doorZ }, foot: { x: sillX - 2.67, y: 0, z: doorZ }, angle: 2.26 },
  gear: VILLA_GRAND_JET_GEAR,
} as const;
/** Level tread TOP centres, arranged from apron to sill; actual tread meshes
 * and the passenger's support route consume this same schedule. foot is the
 * standing spot on the pavement outside the first nosing, not a step centre. */
export const VILLA_GRAND_JET_STEPS = Array.from({ length: 8 }, (_, i) => ({
  x: sillX - .255 * (8 - i), y: floorY * (i + 1) / 9, z: doorZ, depth: .255, width: .78,
}));
