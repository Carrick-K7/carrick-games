import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FittingSkin } from './villaFittingGeometry.js';
import { sheet, type Point } from './villaFurnitureForms.js';
import { measuredSheet, quiltLoft } from './villaUpholsteryFinish.js';

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const bell = (x: number) => Math.exp(-x * x);

// The broad bed gets seven chambers. Cut six from the reverse end of
// the same bolt for the narrower bed. Spend extra cloth over the side drop.
function quiltU(u: number, guest: boolean) {
  const across = .5 + .46 * u + Math.sign(u) * .04 * clamp((Math.abs(u) - .89) / .11);
  return guest ? (1 - across) * 6 / 7 : across;
}

/** Same shoulder and corner radii as the mattress sections, in bed metres. */
function tickingAt(x: number, z: number, w: number) {
  const dist = (scale: number) => {
    const dx = Math.abs(x) - w * scale / 2 + .18, dz = Math.abs(z) - 3.55 * scale / 2 + .18;
    return Math.hypot(Math.max(0, dx), Math.max(0, dz)) + Math.min(0, Math.max(dx, dz)) - .18;
  };
  let d0 = dist(.70), y0 = .807;
  for (const [scale, y] of [[.949, .791], [.989, .769], [.994, .745], [1, .732]]) {
    if (d0 <= 0) return y0;
    const d1 = dist(scale); if (d1 <= 0) return THREE.MathUtils.lerp(y0, y, d0 / (d0 - d1));
    d0 = d1; y0 = y;
  }
  return y0;
}
function normal(u: number, v: number): Point {
  const a = clamp((Math.abs(u) - .90) / .071) * Math.PI / 2, b = clamp((-v - .88) / .092) * Math.PI / 2;
  const nx = Math.sign(u) * Math.sin(a), ny = Math.cos(a) * Math.cos(b), nz = -Math.sin(b), length = Math.hypot(nx, ny, nz);
  return [nx / length, ny / length, nz / length];
}
function clothPoint(w: number, u: number, v: number, under: boolean, guest: boolean): Point {
  const e = Math.abs(u), side = clamp((e - .948) / .052), foot = clamp((-v - .948) / .052), s = Math.sign(u);
  const half = w / 2, toe = 3.55 / 2, end = Math.max(side, foot);
  let x = s * half * (e <= .89 ? e / .89 * .94 : .94 + .054 * Math.min(1, (e - .89) / .058));
  // The turn-down was pulled back for one person in the master. The spare bed
  // retains its long, relatively straight foot fold; it isn't a scaled clone.
  const swept = guest ? .038 * u - .034 * bell((u + .48) / .37) : .079 * u - .288 * bell((u + .59) / .40);
  const head = clamp((v + .04) / 1.04), pull = swept * head + (guest ? .027 : .105) * (u + .23) * bell((v + .50) / .255)
    + (guest ? .018 : .106) * bell((v - .54) / .22) * bell((u - .49) / .33);
  let z = v >= -.86 ? -.595 + 1.22 * v + pull : -1.6442 - (toe * .994 - 1.6442) * clamp((-v - .86) / .088);
  let base = tickingAt(x, z, w) + .0013, scale = .994, pleat = 0;
  if (end > 0) {
    const drape = guest ? .143 : .203, longPoint = bell((v + .44) / .24) * (u < 0 ? .042 : -.022);
    const hitch = (guest ? .039 : .078) * bell((u + .85) / .105), low = (guest ? .031 : .076) * bell((u + .58) / .29);
    base = Math.min(.746 - (drape + .021 * v + longPoint - .044 * bell((v + .76) / .12)) * side, .746 - (drape + low + .031 * u - hitch) * foot);
    scale = base >= .732 ? 1 - .006 * (base - .732) / .014 : 1 - .007 * clamp((.732 - base) / .023);
    // Under the upper bead the fall bears on the mattress. Only the free hem
    // loosens and flares: not a second slab, nor a gap all along the bed.
    const heel = clamp((.657 - base) / .095), corner = bell((v + .79 + .13 * side) / .079) + bell((u + .81 - .095 * foot) / .095);
    pleat = .0014 + heel * (.008 + (guest ? .046 : .074) * corner);
    if (side) x = s * (half * scale + pleat);
    if (foot) z = -(toe * scale + pleat);
  }
  // Continue the round shoulder onto the top face. At the dropped corner
  // the two returns fan out around it rather than folding onto the same ray.
  const cx = half * scale - .18, cz = toe * scale - .18, dx = Math.abs(x) - cx, dz = -z - cz;
  if (dx > 0 && dz > 0) {
    const r = .18 + pleat, across = Math.min(1,dx/r), along = Math.min(1,dz/r);
    const roundX = across * Math.sqrt(1 - along * along / 2), roundZ = along * Math.sqrt(1 - across * across / 2);
    const a = Math.atan2(roundX,roundZ), angle = a + .14 * (side - foot) * Math.sin(2 * a);
    const length = r * Math.hypot(roundX,roundZ);
    x = s * (cx + length * Math.sin(angle));
    z = -(cz + length * Math.cos(angle));
    if (end === 0) base = tickingAt(x,z,w) + .0013;
  }
  // Ridges originate at the displaced corner/turnover; their troughs die out
  // into flatter batting. No sine wave of identical peaks on the sleeping area.
  const field = .030 + .011 * bell((u + .1) / .7);
  const ridge = .073 * bell((u - (.31 + .39 * v - .20 * v * v)) / .145) * bell((v - .34) / .75) +
    .054 * bell((u + .39 + .22 * v) / .135) * bell((v + .12) / .67) + .039 * bell((u + .68 - .39 * v) / .11) * bell((v + .58) / .36);
  const dart = .030 * bell((v + .76 - .28 * u) / .103) * bell((u - .52) / .54);
  const stitched = .014 * bell((u + .39 + .073 * v) / .071) * bell((v + .09) / .80) + .013 * bell((u - .30 + .12 * v) / .059) * bell((v - .14) / .74);
  // Let the filling rise between stitches, tapering back to the original
  // shoulder. Both the wool runner and the turnover bear on this same face.
  const crown = .014 * clamp((.93 - e) / .15) * clamp((.95 - Math.abs(v)) / .18);
  const t = under ? 0 : .017 + (1 - .47 * end) * (field + (guest ? .58 : 1.37) * ridge + dart - stitched) +
    .008 * bell((end - .89) / .082) + crown * quiltLoft(quiltU(u, guest), (1 - v) / 2);
  const n = normal(u, v); return [x + n[0] * t, base + n[1] * t, z + n[2] * t];
}

const columns = [-1, -.975, -.948, -.923, -.89, -.83, -.76, -.63, -.51, -.40, -.26, -.12, .03, .17, .31, .44, .57, .70, .80, .89, .923, .948, .975, 1];
// A folded lip and a pair of corded lines along the leading edge of each cut.
// Carry all these stations into the quilt so the underside bears on precisely
// the same triangles even around the two tight bends at the mattress shoulder.
const hemRows = (start: number, stop: number) => Array.from({ length: 5 }, (_, i) => start + (stop - start) * i / 4);
const scarf = [...hemRows(-.72, -.69), -.58, -.47, ...hemRows(-.35, -.31)];
const facing = [...hemRows(.56, .60), .73, .85, .93, .974, 1];
const whole = [-1, -.988, -.975, -.948, -.919, -.86, ...scarf, -.09, .12, .35, ...facing];
export type BedLayer = 'quilt' | 'throw' | 'facing';

/** Knots are threaded through the folded end in *placed* cloth coordinates.
 * A tuft falls under gravity beyond the timber side rail. The two ends pay
 * out different amounts of yarn as the blanket slips to one side. */
function fringed(g: THREE.BufferGeometry, w: number, guest: boolean) {
  const skin = new FittingSkin(), uv: number[] = [], rgb: number[] = [];
  const pos = g.getAttribute('position'), nx = columns.length, count = guest ? 9 : 10;
  for (const side of [-1, 1]) for (let i = 0; i < count; i++) {
    const phase = i * 2.36 + side * .91, t = (i + .5 + .074 * Math.sin(phase)) / count;
    const v = THREE.MathUtils.lerp(scarf[0], scarf[scarf.length - 1], t);
    const row = scarf.findIndex(stop => stop >= v) - 1;
    const a = row * nx + (side === 1 ? nx - 1 : 0);
    const stitch = new THREE.Vector3().fromBufferAttribute(pos, a).lerp(new THREE.Vector3().fromBufferAttribute(pos, a + nx),
      (v - scarf[row]) / (scarf[row + 1] - scarf[row]));
    const x = Math.abs(stitch.x) - .006, length = (guest ? .066 : .088) + .008 * Math.sin(phase);
    const yarn = (drop: number, radius: number, spread: number, value: number, fork = 0) => {
      const fall = drop / length, drift = Math.sin(phase) * .007 * fall * fall + fork * (.0008 + .0056 * fall);
      const edge = Math.max(x, w / 2 + .070) + .0015 * Math.cos(phase);
      const reach = THREE.MathUtils.lerp(x, edge, THREE.MathUtils.smoothstep(drop, 0, .027));
      const sides = fork ? 4 : 5;
      return Array.from({ length: radius ? sides : 1 }, (_, j) => {
        const angle = j * Math.PI * 2 / sides + .37 * fall;
        const dx = Math.cos(angle) * radius, dz = Math.sin(angle) * spread;
        // The knot starts five millimetres inside the turn. Include
        // the buried end of the string when unwrapping the two caps.
        uv.push((side + 1) / 2 - side * (drop + .005) / (w + .38), t + (dz + drift) / .58);
        rgb.push(value, value * (guest ? 1 : 1.20), value * (guest ? .95 : 1.36));
        return skin.point(side * reach + dx, stitch.y - drop + dz * .18 * Math.cos(phase), stitch.z + drift + dz);
      });
    };
    const knot = yarn(.022, 0, 0, .92);
    for (const fork of [-1, 1]) {
      const tip = length + fork * .005 * Math.cos(phase);
      const ends = yarn(tip - .005, .0036, .0057, fork === 1 ? 1.98 : 1.49, fork);
      const twist = yarn(.027, .003, .003, 1.33, fork);
      skin.join(yarn(tip,0,0,1.15,fork), ends); skin.join(ends, twist); skin.join(twist, knot);
    }
    const binding = [knot, yarn(.026, .005, .007, .80), yarn(.018, .008, .010, 2.05),
      yarn(.010, .005, .006, .76), yarn(-.004, .004, .009, 1.3), yarn(-.005, 0, 0, 1)];
    for (let j = 1; j < binding.length; j++) skin.join(binding[j - 1], binding[j]);
  }
  const fringe = skin.geometry();
  fringe.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  fringe.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
  const joined = mergeGeometries([g, fringe])!;
  g.dispose(); fringe.dispose();
  return joined;
}

export function bedLayer(w: number, layer: BedLayer, guest: boolean) {
  const rows = layer === 'quilt' ? whole : layer === 'throw' ? scarf : facing, start = rows[0], end = rows[rows.length - 1];
  const welt = (v: number) => {
    if (layer === 'quilt') return 0;
    const edge = v <= rows[4] ? 0 : layer === 'throw' ? rows.length - 5 : -1;
    if (edge < 0 || v < rows[edge]) return 0;
    const a = (v - rows[edge]) / (rows[edge + 4] - rows[edge]);
    return bell((a - .25) / .12) + bell((a - .75) / .12);
  };
  const g = sheet(columns, rows, (u, v, under) => {
    const p = clothPoint(w, u, v, layer === 'quilt' && under, guest); if (layer === 'quilt') return p;
    const n = normal(u, v), t = (v - start) / (end - start);
    // Identical triangles underneath both attached pieces, even on the eased
    // corners. Thickness is along the local normal (horizontal on the sides).
    const loft = layer === 'throw' ? .014 + .009 * bell((t - .12) / .10) + .007 * bell((u + .32 - .24 * t) / .19) :
      .010 + .063 * bell((t - .84) / .19) + .018 * (1 + u) * bell((t - .36) / .33);
    const offset = under ? .00085 : loft + .0046 * welt(v);
    for (let i = 0; i < 3; i++) p[i] += n[i] * offset; return p;
  });
  // The two wool dyes take different amounts of undyed binding to reach the
  // same flax-coloured pinstripes. The contrast stays visible past arm's reach.
  const yarn = layer !== 'throw' ? [.34,.44,.52] : guest ? [1.48,1.16,.80] : [.99,1.98,2.60];
  const uv = g.getAttribute('uv'), col: number[] = [];
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i) * 2 - 1, v = uv.getY(i) * 2 - 1, t = (v - start) / (end - start);
    const hem = t < .023 || t > .97, valley = layer === 'quilt' ? .13 * bell((u + .39 + .073 * v) / .075) * bell((v + .09) / .80)
      + .095 * bell((u - .30 + .12 * v) / .069) * bell((v - .14) / .74) : 0;
    // Shade the lip below the rolled cuff and the free hem where it turns
    // back under the mattress. The rest of the fabric follows house lighting.
    const roll = layer === 'facing' ? .08 * bell((t - .83) / .16) - .12 * bell((t - .25) / .23) : 0;
    const fall = layer === 'quilt' ? .19 * clamp((Math.max(Math.abs(u), -v) - .944) / .056) : 0;
    const cord = welt(v), tone = (hem ? .88 : 1) - valley + roll - fall;
    col.push(tone + yarn[0] * cord, tone + yarn[1] * cord, tone + yarn[2] * cord); uv.setXY(i, (u + 1) / 2, t);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const cloth = measuredSheet(layer === 'throw' ? fringed(g, w, guest) : g, w + .38, (end - start) * 1.42);
  if (layer === 'quilt') {
    // Keep the weave in metres. Only the finite dye panel uses head-first UVs.
    const chart = cloth.getAttribute('uv1');
    for (let i = 0; i < chart.count; i++) chart.setXY(i, quiltU(chart.getX(i) * 2 - 1, guest), 1 - chart.getY(i));
  }
  return cloth;
}
