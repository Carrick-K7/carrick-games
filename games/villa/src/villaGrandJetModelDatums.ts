/** Grand Jet: Gulfstream G650ER class large-cabin business jet. One metre
 * drawing shared by airframe, cabin, boarding and flight.
 * +X starboard, +Y up, -Z nose. The origin is on the three tyre contact plane,
 * NOT on the cabin floor or at an eyeball. This module has no rendering imports.
 *
 * Published figures used (metres): length 30.41, span 30.36, height 7.82,
 * cabin length 14.27, 16 oval panoramic windows (8 per side, 0.71 x 0.52),
 * 36 deg quarter-chord wing sweep, raked wingtip, T tail, two aft Rolls-Royce
 * BR725 A1-12 turbofans, PlaneView II with four 14 inch displays.
 * Sources: https://en.wikipedia.org/wiki/Gulfstream_G650 (length, span, cabin
 * width 2.59 m, cabin height 1.91 m, eight oval windows each side at 28 in
 * wide), https://www.gulfstream.com/en/aircraft/gulfstream-g650/ , and the
 * G650ER spec tables at https://www.airport-technology.com/?p=114335 ,
 * https://myauthority.com and https://www.myvipaviation.org/aircraft/gulfstream-g650
 * (cabin cross section, sweep, window size 28 x 20.5 in, four 14 in displays).
 *
 * CABIN CROSS SECTION - two public figures exist and both are used by
 * operators: 2.59 x 1.96 m (8 ft 6 in x 6 ft 5 in) and 2.49 x 1.91 m
 * (8 ft 2 in x 6 ft 3 in). This drawing takes 2.59 x 1.96 m: the width is
 * corroborated by the Wikipedia cabin sentence and by the independent spec
 * tables above, the height follows the Gulfstream brochure reproduction, and
 * the larger pair gives the passenger room rather than a tight cabin. The
 * interior envelope below is therefore 2.59 m across at the belt line and
 * 1.96 m from carpet to headliner.
 *
 * NOTHING in this file states or implies a performance figure. */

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
  [-15.205, 2.100, .020, .020], [-14.950, 2.110, .105, .090], [-14.650, 2.130, .215, .195],
  [-14.300, 2.155, .350, .320], [-13.950, 2.175, .510, .450], [-13.600, 2.195, .650, .575],
  [-13.250, 2.215, .780, .700], [-12.850, 2.240, .905, .810], [-12.450, 2.265, 1.030, .905],
  [-12.050, 2.285, 1.150, 1.000], [-11.600, 2.296, 1.255, 1.095], [-11.100, 2.302, 1.335, 1.205],
  [-10.500, 2.302, 1.375, 1.270], [-10.000, 2.300, 1.380, 1.300],
  [5.200, 2.300, 1.380, 1.300], [6.600, 2.335, 1.370, 1.282], [8.000, 2.390, 1.330, 1.230],
  [9.400, 2.470, 1.248, 1.145], [10.700, 2.570, 1.120, 1.025], [11.900, 2.690, .950, .880],
  [12.900, 2.820, .760, .720], [13.800, 2.955, .540, .540], [14.550, 3.090, .340, .350],
  [15.205, 3.220, .110, .120],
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

const floorY = 1.54, doorZ = -7.60, sillX = -grandJetSkinX(floorY, doorZ);
export const VILLA_GRAND_JET = {
  noseZ: -15.205, tailZ: 15.205, halfSpan: 15.18, floorY, finishedCeilingY: 3.50,
  eye: { x: -.455, y: 2.84, z: -11.20, gaze: -.115 },
  pilotPfd: { x: -.455, y: 2.40, z: -12.15 },
  /** One half of the wraparound flight deck in [station z, meridian radians].
   * theta=0 at the broadest cheek, +pi/2 at the crown; mirror for port.
   * The forward screen is ONE large panel a side: it starts on the glareshield
   * line, wraps up the cheek and reaches the crown, where the two halves meet
   * in a single point over the radome. Only a narrow strip of skin along the
   * crown stays solid between them, so the pilot looks through glass ahead
   * instead of into a wall of paint. The quarter light beside the pilot is a
   * separate opening in the cheek, clear of the screen's aft pillar. */
  flightPanes: [
    { outline: [[-12.26, .44], [-12.26, 1.5506], [-14.28, Math.PI / 2], [-14.28, .95], [-14.05, .42], [-13.40, .30], [-12.80, .30]], cornerFraction: .030 },
    { outline: [[-12.05, .30], [-11.58, .58], [-10.72, .54], [-10.58, .20], [-10.96, .06], [-11.68, .10]], cornerFraction: .070 },
  ],
  /** Sixteen panoramic ovals, eight a side. 0.71 m wide x 0.52 m high. */
  windows: { z: [-5.20, -3.80, -2.40, -1.00, .40, 1.80, 3.20, 4.60], y: 2.78, width: .71, height: .52 },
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
