import * as THREE from 'three';
import { ovalLoop, type P3 } from './villaVehicleSections.js';
import { executiveJetSkinX } from './villaExecutiveJetModelDatums.js';
import { J, mix, type JetRig, type JetStock } from './villaExecutiveJetModelStock.js';

// Semi-span, wing waterline, leading and trailing stations, camber scale.
export const EXECUTIVE_WING = [
  [.83, 1.31, -1.80, 2.60, .385], [1.70, 1.325, -1.58, 2.77, .350], [3.05, 1.395, -.93, 2.91, .29],
  [5.40, 1.52, .24, 3.08, .21], [7.15, 1.664, 1.02, 3.18, .155], [9.55, 1.815, 2.08, 3.28, .103],
  [9.96, 1.89, 2.25, 3.29, .096], [10.28, 2.01, 2.46, 3.31, .072],
  [10.55, 2.31, 2.66, 3.34, .058], [10.70, 2.64, 2.85, 3.38, .045],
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
    return [side * (tuck ? Math.max(x, executiveJetSkinX(py, z) - .012) : x), py, z];
  };
  return [...ts.map(t => skin(t, 1)), ...ts.slice().reverse().filter(t => t > 0).map(t => skin(t, 2))];
}
export interface SurfaceHinge { bone: THREE.Bone; axis: THREE.Vector3; sign: number }
const hingeLine = (a: P3, b: P3) => new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
export function executiveJetFlyingSurfaces(fixed: JetStock, rig: JetRig) {
  const ailerons: SurfaceHinge[] = [], flaps: SurfaceHinge[] = [], elevators: SurfaceHinge[] = [];
  for (const side of [-1, 1]) {
    const name = side < 0 ? 'port' : 'starboard';
    const panel = (b: JetStock, stations: readonly Station[], t0: number, t1: number, c: number, tuck = false) =>
      b.loft(stations.map((s, i) => loftAirfoil(side, s, t0, t1, tuck && i === 0)), c, [side, 0, 0]);
    const articulated = (type: string, stations: readonly Station[], chord: number, dst: SurfaceHinge[], colour: number) => {
      const at = (s: Station): P3 => [side * s[0], s[1] + .085 * s[4], mix(s[2], s[3], chord)];
      const pivot = at(stations[0]), end = at(stations[stations.length - 1]), axis = hingeLine(pivot, end);
      const bone = rig.hinge(`${name}-${type}`, pivot); dst.push({ bone, axis, sign: side });
      panel(rig.stock(bone), stations, chord + .003, 1, colour);
    };
    // Metal leading-edge boots and aft control quadrants occupy different pieces
    // of the SAME section; no full wing left behind the lowered flap/aileron.
    panel(fixed, EXECUTIVE_WING.slice(0, 7), 0, .065, J.machined, true);
    panel(fixed, EXECUTIVE_WING.slice(0, 2), .065, 1, J.ivory, true);
    panel(fixed, EXECUTIVE_WING.slice(1, 6), .065, .735, J.highlight);
    articulated('flap', EXECUTIVE_WING.slice(1, 4), .735, flaps, J.shade);
    articulated('aileron', EXECUTIVE_WING.slice(3, 6), .735, ailerons, J.ivory);
    panel(fixed, EXECUTIVE_WING.slice(5, 7), .065, 1, J.ivory);
    panel(fixed, EXECUTIVE_WING.slice(6, 8), 0, 1, J.ivory);
    panel(fixed, EXECUTIVE_WING.slice(7, 9), 0, 1, J.spruce);
    panel(fixed, EXECUTIVE_WING.slice(8), 0, 1, J.green);
    const lamp = new THREE.SphereGeometry(1, 10, 7); lamp.scale(.033, .051, .117);
    fixed.put(lamp, side < 0 ? 0xc96956 : 0x6ca596, [side * 10.674, 2.602, 2.956]);
    // Flap jack fairings are slender canoe sections below the hinges, not props.
    for (const s of [EXECUTIVE_WING[2], EXECUTIVE_WING[3]]) {
      const z = mix(s[2], s[3], .715), x = side * s[0], y = s[1] - s[4] * .21;
      const slices = [[-.57, .012, .018], [-.30, .084, .095], [0, .098, .135], [.40, .061, .085], [.64, .016, .021]];
      fixed.loft(slices.map(([d, w, h]) => ovalLoop(w, h, 12).map(([u, v]): P3 => [x + u, y + v - .028, z + d])), J.shade, [0, 0, 1]);
    }
    // Blended wing-body glove wraps the OUTSIDE of the pressure vessel. Interior
    // aisle, feet and window recesses stay on the other side of the shell.
    const glove = [[-2.48, 1.335, .018, .025], [-1.91, 1.34, .26, .17], [-.65, 1.31, .43, .252],
      [1.30, 1.275, .54, .30], [2.52, 1.335, .39, .228], [3.15, 1.41, .17, .12], [3.67, 1.505, .018, .026]];
    fixed.loft(glove.map(([z, y, w, h]) => ovalLoop(w, h, 18).map(([u, v]): P3 => [side * (executiveJetSkinX(y + v, z) - .017 + Math.max(0, u)), y + v, z])), J.shade, [0, 0, 1]);

    const tail: Station[] = [[.037, 5.615, 7.04, 8.79, .127], [1.03, 5.66, 7.32, 8.95, .109],
      [2.80, 5.759, 7.94, 9.23, .071], [3.42, 5.80, 8.23, 9.28, .054], [3.60, 5.82, 8.47, 9.22, .033]];
    panel(fixed, tail, 0, .716, J.ivory); articulated('elevator', tail, .716, elevators, J.ivory);
  }
  // Vertical airfoil with its own swept hinge axis. Leading dorsal fillet ends
  // at the pressure cone; the T-plane sits ON the fin, not above a floating gap.
  const fin = [[2.62, 4.83, 8.29, 9.13, .213], [3.17, 5.10, 8.34, 9.18, .176], [3.46, 5.68, 8.40, 9.13, .146],
    [4.52, 6.45, 8.58, 9.05, .105], [5.12, 6.89, 8.69, 9.00, .077], [5.25, 6.98, 8.71, 8.985, .067],
    [5.65, 7.36, 8.78, 8.93, .046], [5.77, 7.53, 8.79, 8.89, .027]];
  const slice = ([y, lead, hinge, end, thick]: number[], aft = false): P3[] => {
    const l = aft ? hinge + .012 : lead, r = aft ? end : hinge;
    return [[0, 0], [.048, .57], [.24, 1], [.65, .60], [1, .15], [1, -.15], [.65, -.60], [.24, -1], [.048, -.57]].map(([u, h]) => [(aft ? thick * .45 : thick) * h, y, mix(l, r, u)]);
  };
  const pivot: P3 = [0, fin[0][0], fin[0][2]], top = fin[fin.length - 1];
  const rudder = rig.hinge('rudder', pivot), rudderAxis = hingeLine(pivot, [0, top[0], top[2]]);
  for (const [lo, hi, col] of [[0, 4, J.green], [4, 5, J.copper], [5, 7, J.spruce]]) {
    fixed.loft(fin.slice(lo, hi + 1).map(v => slice(v)), col, [0, 1, 0], lo === 0, hi === 7);
    rig.stock(rudder).loft(fin.slice(lo, hi + 1).map(v => slice(v, true)), col, [0, 1, 0], lo === 0, hi === 7);
  }
  return { ailerons, flaps, elevators, rudder, rudderAxis };
}

export function executiveJetPowerplants(fixed: JetStock, rig: JetRig) {
  const fans: THREE.Bone[] = [];
  for (const side of [-1, 1]) {
    const firstVertex = fixed.positions.length / 3, firstTriangle = fixed.indices.length / 3;
    const x = 1.89 * side, y = 2.72, front = 3.942, aft = 6.846;
    const ring = (z: number, w: number, h = w, drift = 0): P3[] => ovalLoop(w, h, 32).map(([u, v]) => [x + u, y + v + drift, z]);
    const nacelle = [ring(front, .508), ring(4.075, .558), ring(4.37, .592), ring(4.86, .608), ring(5.38, .573),
      ring(5.91, .494, .485, .014), ring(6.42, .357, .35, .025), ring(6.61, .315, .312, .022)];
    // Annular lipped intake, real throat and a separate hot-section exhaust.
    fixed.loft(nacelle, J.ivory, [0, 0, 1], false, false);
    fixed.loft([ring(4.075, .558), ring(front, .508), ring(3.925, .482), ring(3.949, .465), ring(4.017, .455)], J.machined, [0, 0, -1], false, false);
    fixed.loft([ring(4.017, .455), ring(4.125, .453), ring(4.286, .464)], J.graphite, [0, 0, 1], false, false);
    const throat = ring(4.319, .467); fixed.polygon(throat, J.seal, [0, 0, -1]);
    fixed.loft([ring(6.61, .315, .312, .022), ring(6.70, .312, .304, .022), ring(aft, .267, .258, .022), ring(aft + .006, .247, .24, .022), ring(6.57, .214, .20, .022)], J.graphite, [0, 0, 1], false, false);
    fixed.polygon(ring(6.565, .22, .206, .022), J.seal, [0, 0, 1]);
    fixed.loft([ring(6.55, .114, .112, .022), ring(6.70, .085, .08, .022), ring(6.85, .018, .018, .022)], J.steel, [0, 0, 1]);
    // The pylon is a finite, faired cantilever running into the nacelle's side.
    const pylon = [[.87, 4.26, 6.10, .20], [1.19, 4.35, 6.04, .20], [1.50, 4.57, 5.86, .16]];
    fixed.loft(pylon.map(([px, zl, zr, h]) => loftAirfoil(side, [px, 2.67 + (px - 1) * .06, zl, zr, h], 0, 1)), J.spruce, [side, 0, 0]);
    fixed.mark(`${side < 0 ? 'port' : 'starboard'}-nacelle`, firstVertex, firstTriangle);
    const fan = rig.hinge(`${side < 0 ? 'port' : 'starboard'}-fan`, [x, y, 4.223]); fans.push(fan);
    const b = rig.stock(fan), nz = 4.238, tau = Math.PI * 2;
    for (let i = 0; i < 17; i++) {
      const base = i * tau / 17;
      const profiles = [[.090, 0, .24, -.030], [.21, .02, .235, -.038], [.338, .085, .20, -.024], [.455, .201, .163, .001]];
      const rings = profiles.map(([r, sweep, width, dz]) => [[-width / 2, -.017], [0, -.022], [width / 2, .012], [0, .016]].map(([u, depth]): P3 =>
        [x + r * Math.cos(base + sweep + u), y + r * Math.sin(base + sweep + u), nz + dz + depth]));
      b.loft(rings, i % 3 ? J.graphite : J.steel, [Math.cos(base), Math.sin(base), 0]);
    }
    b.loft([ring(4.062, .024), ring(4.088, .068), ring(4.14, .103), ring(4.251, .121)], J.steel, [0, 0, 1]);
    b.rod([x + .018, y, 4.068], [x + .056, y + .026, 4.103], .008, J.copper, .005, 6);
  }
  return fans;
}
