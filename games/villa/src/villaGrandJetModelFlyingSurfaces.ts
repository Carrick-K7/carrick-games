import * as THREE from 'three';
import { ovalLoop, type P3 } from './villaVehicleSections.js';
import { grandJetSkinX } from './villaGrandJetModelDatums.js';
import { J, mix, type GrandJetRig, type JetStock } from './villaGrandJetModelStock.js';

/** Semi-span, wing waterline, leading and trailing stations, camber scale.
 * The leading edge holds a 36 degree sweep from the root to the last panel
 * and the tip is RAKED: no winglet, the outboard panel simply continues the
 * sweep and narrows to a blunt raked edge. */
export const GRAND_JET_WING = [
  [0.94, 1.14, -0.60, 6.60, .38], [2.90, 1.19, 0.811, 7.330, .355], [5.00, 1.27, 2.336, 8.049, .315],
  [7.30, 1.36, 4.007, 8.837, .265], [9.60, 1.45, 5.678, 9.625, .215], [11.70, 1.53, 7.203, 10.344, .165],
  [13.40, 1.60, 8.439, 10.927, .120], [14.50, 1.66, 9.239, 11.301, .082], [15.18, 1.72, 9.950, 11.600, .058],
] as const;
/** Horizontal stabiliser of the T tail: root at the fin head, 4.85 m semi span. */
export const GRAND_JET_TAIL = [
  [0.12, 7.655, 12.55, 15.05, .19], [1.30, 7.655, 12.94, 15.07, .16],
  [2.70, 7.655, 13.39, 15.08, .125], [4.00, 7.655, 13.78, 15.09, .09], [4.85, 7.655, 14.07, 15.10, .058],
] as const;
type Station = readonly [number, number, number, number, number];
const foil = [[0, 0, 0], [.014, .40, -.18], [.065, .78, -.29], [.20, 1, -.39], [.38, .90, -.36],
  [.67, .55, -.23], [.75, .40, -.17], [.92, .16, -.09], [1, .035, -.035]];
function loftAirfoil(side: number, s: Station, t0: number, t1: number, tuck = false) {
  const [x, y, front, aft, thick] = s;
  const ts = [t0, ...foil.map(f => f[0]).filter(t => t > t0 && t < t1), t1];
  const skin = (t: number, face: number): P3 => {
    let i = 1; while (i < foil.length - 1 && t > foil[i][0]) i++;
    const a = foil[i - 1], b = foil[i], k = (t - a[0]) / (b[0] - a[0]);
    const py = y + thick * mix(a[face], b[face], k), z = mix(front, aft, t);
    return [side * (tuck ? Math.max(x, grandJetSkinX(py, z) - .012) : x), py, z];
  };
  return [...ts.map(t => skin(t, 1)), ...ts.slice().reverse().filter(t => t > 0).map(t => skin(t, 2))];
}
export interface GrandJetSurfaceHinge { bone: THREE.Bone; axis: THREE.Vector3; sign: number }
const hingeLine = (a: P3, b: P3) => new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
export function grandJetFlyingSurfaces(fixed: JetStock, rig: GrandJetRig) {
  const ailerons: GrandJetSurfaceHinge[] = [], flaps: GrandJetSurfaceHinge[] = [], elevators: GrandJetSurfaceHinge[] = [];
  for (const side of [-1, 1]) {
    const name = side < 0 ? 'port' : 'starboard';
    const panel = (b: JetStock, stations: readonly Station[], t0: number, t1: number, c: number, tuck = false) =>
      b.loft(stations.map((s, i) => loftAirfoil(side, s, t0, t1, tuck && i === 0)), c, [side, 0, 0]);
    const articulated = (type: string, stations: readonly Station[], chord: number, dst: GrandJetSurfaceHinge[], colour: number) => {
      const at = (s: Station): P3 => [side * s[0], s[1] + .085 * s[4], mix(s[2], s[3], chord)];
      const pivot = at(stations[0]), end = at(stations[stations.length - 1]), axis = hingeLine(pivot, end);
      const bone = rig.hinge(`${name}-${type}`, pivot); dst.push({ bone, axis, sign: side });
      panel(rig.stock(bone), stations, chord + .003, 1, colour);
    };
    // Metal leading-edge boots and aft control quadrants occupy different pieces
    // of the SAME section; no full wing left behind the lowered flap/aileron.
    panel(fixed, GRAND_JET_WING.slice(0, 7), 0, .065, J.machined, true);
    panel(fixed, GRAND_JET_WING.slice(0, 2), .065, 1, J.ivory, true);
    panel(fixed, GRAND_JET_WING.slice(1, 6), .065, .735, J.highlight);
    articulated('flap', GRAND_JET_WING.slice(1, 4), .735, flaps, J.shade);
    articulated('aileron', GRAND_JET_WING.slice(3, 6), .735, ailerons, J.ivory);
    panel(fixed, GRAND_JET_WING.slice(5, 7), .065, 1, J.ivory);
    panel(fixed, GRAND_JET_WING.slice(6, 8), 0, 1, J.ivory);
    panel(fixed, GRAND_JET_WING.slice(7, 9), 0, 1, J.spruce);
    panel(fixed, GRAND_JET_WING.slice(8), 0, 1, J.green);
    const lamp = new THREE.SphereGeometry(1, 10, 7); lamp.scale(.036, .056, .128);
    fixed.put(lamp, side < 0 ? 0xc96956 : 0x6ca596, [side * 15.14, 1.735, 11.72]);
    // Flap jack fairings are slender canoe sections below the hinges, not props.
    for (const s of [GRAND_JET_WING[2], GRAND_JET_WING[3]]) {
      const z = mix(s[2], s[3], .715), x = side * s[0], y = s[1] - s[4] * .21;
      const slices = [[-.57, .012, .018], [-.30, .084, .095], [0, .098, .135], [.40, .061, .085], [.64, .016, .021]];
      fixed.loft(slices.map(([d, w, h]) => ovalLoop(w, h, 12).map(([u, v]): P3 => [x + u, y + v - .028, z + d])), J.shade, [0, 0, 1]);
    }
    // Blended wing-body glove wraps the OUTSIDE of the pressure vessel and
    // carries the main gear trunnion. Interior aisle, feet and window
    // recesses stay on the other side of the shell.
    const glove = [[-.90, 1.30, .020, .028], [.60, 1.18, .320, .240], [2.40, 1.10, .600, .340],
      [4.20, 1.06, .640, .360], [6.00, 1.10, .560, .330], [7.40, 1.22, .340, .240], [8.60, 1.36, .020, .030]];
    fixed.loft(glove.map(([z, y, w, h]) => ovalLoop(w, h, 18).map(([u, v]): P3 =>
      [side * (grandJetSkinX(y + v, z) - .017 + Math.max(0, u)), y + v, z])), J.shade, [0, 0, 1]);

    panel(fixed, GRAND_JET_TAIL, 0, .716, J.ivory);
    articulated('elevator', GRAND_JET_TAIL, .716, elevators, J.ivory);
  }
  // Vertical airfoil with its own swept hinge axis. Leading dorsal fillet ends
  // at the pressure cone; the T-plane sits ON the fin, not above a floating gap.
  const fin = [[2.90, 9.40, 13.00, 14.42, .27], [4.20, 10.50, 13.32, 14.50, .225],
    [5.50, 11.58, 13.65, 14.56, .170], [6.60, 12.48, 13.92, 14.60, .122],
    [7.30, 13.14, 14.12, 14.63, .086], [7.50, 13.44, 14.25, 14.66, .055],
    [7.62, 13.72, 14.38, 14.68, .026]];
  const slice = ([y, lead, hinge, end, thick]: number[], aft = false): P3[] => {
    const l = aft ? hinge + .012 : lead, r = aft ? end : hinge;
    return [[0, 0], [.048, .57], [.24, 1], [.65, .60], [1, .15], [1, -.15], [.65, -.60], [.24, -1], [.048, -.57]].map(([u, h]) => [(aft ? thick * .45 : thick) * h, y, mix(l, r, u)]);
  };
  const pivot: P3 = [0, fin[0][0], fin[0][2]], top = fin[fin.length - 1];
  const rudder = rig.hinge('rudder', pivot), rudderAxis = hingeLine(pivot, [0, top[0], top[2]]);
  for (const [lo, hi, col] of [[0, 3, J.ivory], [3, 4, J.copper], [4, 6, J.spruce]]) {
    fixed.loft(fin.slice(lo, hi + 1).map(v => slice(v)), col, [0, 1, 0], lo === 0, hi === 7);
    rig.stock(rudder).loft(fin.slice(lo, hi + 1).map(v => slice(v, true)), col, [0, 1, 0], lo === 0, hi === 7);
  }
  return { ailerons, flaps, elevators, rudder, rudderAxis };
}

export function grandJetPowerplants(fixed: JetStock, rig: GrandJetRig) {
  const fans: THREE.Bone[] = [];
  for (const side of [-1, 1]) {
    const firstVertex = fixed.positions.length / 3, firstTriangle = fixed.indices.length / 3;
    const x = 2.62 * side, y = 2.48, front = 7.30, aft = 12.62;
    const ring = (z: number, w: number, h = w, drift = 0): P3[] => ovalLoop(w, h, 32).map(([u, v]) => [x + u, y + v + drift, z]);
    // Annular lipped intake, real throat and a separate hot-section exhaust.
    const nacelle = [ring(front, .700), ring(7.58, .775), ring(8.00, .812), ring(8.70, .820), ring(9.50, .790),
      ring(10.30, .690), ring(11.05, .565), ring(11.70, .445), ring(12.25, .355), ring(aft, .310)];
    fixed.loft(nacelle, J.ivory, [0, 0, 1], false, false);
    fixed.loft([ring(7.58, .775), ring(front, .700), ring(7.16, .668), ring(7.19, .650), ring(7.27, .640)], J.machined, [0, 0, -1], false, false);
    fixed.loft([ring(7.27, .640), ring(7.39, .638), ring(7.56, .652)], J.graphite, [0, 0, 1], false, false);
    const throat = ring(7.60, .656); fixed.polygon(throat, J.seal, [0, 0, -1]);
    fixed.loft([ring(aft, .310, .304, .018), ring(12.70, .308, .300, .018), ring(aft, .268, .256, .018),
      ring(12.628, .248, .238, .018), ring(12.58, .216, .202, .018)], J.graphite, [0, 0, 1], false, false);
    fixed.polygon(ring(12.585, .222, .208, .018), J.seal, [0, 0, 1]);
    fixed.loft([ring(12.57, .118, .116, .018), ring(12.74, .088, .083, .018), ring(12.92, .020, .020, .018)], J.steel, [0, 0, 1]);
    // The pylon is a finite, faired cantilever running into the nacelle's side.
    const pylon = [[1.05, 9.55, 11.10, .24], [1.46, 9.30, 10.85, .22], [1.84, 9.02, 10.62, .18]];
    fixed.loft(pylon.map(([px, zl, zr, h]) => loftAirfoil(side, [px, 2.46 + (px - 1.5) * .05, zl, zr, h], 0, 1)), J.spruce, [side, 0, 0]);
    fixed.mark(`${side < 0 ? 'port' : 'starboard'}-nacelle`, firstVertex, firstTriangle);
    const fan = rig.hinge(`${side < 0 ? 'port' : 'starboard'}-fan`, [x, y, 7.70]); fans.push(fan);
    const b = rig.stock(fan), nz = 7.72, tau = Math.PI * 2;
    for (let i = 0; i < 22; i++) {
      const base = i * tau / 22;
      const profiles = [[.095, 0, .250, -.032], [.22, .02, .244, -.040], [.35, .090, .208, -.026], [.462, .212, .170, .001]];
      const rings = profiles.map(([r, sweep, width, dz]) => [[-width / 2, -.018], [0, -.024], [width / 2, .013], [0, .017]].map(([u, depth]): P3 =>
        [x + r * Math.cos(base + sweep + u), y + r * Math.sin(base + sweep + u), nz + dz + depth]));
      b.loft(rings, i % 3 ? J.graphite : J.steel, [Math.cos(base), Math.sin(base), 0]);
    }
    b.loft([ring(7.556, .026), ring(7.584, .072), ring(7.640, .110), ring(7.756, .129)], J.steel, [0, 0, 1]);
    b.rod([x + .019, y, 7.562], [x + .060, y + .028, 7.600], .009, J.copper, .005, 6);
  }
  return fans;
}
