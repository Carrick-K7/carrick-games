import { VILLA_GRAND_JET as jet, grandJetSection, grandJetSkinX } from './villaGrandJetModelDatums.js';
import { GRAND_JET_CLUB_ROWS, GRAND_JET_CLUB_SEAT_X } from './villaGrandJetCabinLayout.js';
import { CabinBatch, type CabinShop, type P3, TAU, ellipseInPlan, mix, mount, palette as C, plan, trimPlate } from './villaExecutiveCabinStock.js';
import { ovalLoop, roundedLoop } from './villaVehicleSections.js';
import { upholsteredSeat } from './villaExecutiveCabinSaloon.js';

/** Shape references only (no downloaded pixels in the model):
 * https://en.wikipedia.org/wiki/Gulfstream_G650 - oval cabin section, eight
 * panoramic windows a side, the wide flat-sided Gulfstream cabin.
 * https://www.gulfstream.com/en/aircraft/gulfstream-g650/ - window light,
 * continuous cornice and the forward galley.
 * The finishes, marquetry and both upholstery patterns here are original. */
const F = jet.floorY, WAL = jet.windows;
const first = -8.60, last = 5.20, capY = 3.10;
/** The passenger lining stops BEHIND the flight deck. Its head liner and side
 * walls must not reach forward into the windscreen, and they must leave the
 * pilot's own side light open. */
const deckFront = -10.40;
const cheek = (y: number, z: number) => grandJetSkinX(y, z) - .085;
/** The headliner may never rise through the pressure crown. The nose crown
 * falls away forward of the flight deck, so the roof lift is scaled by the
 * local section height instead of using one flat cabin height. */
const crownOf = (z: number) => { const s = grandJetSection(z); return s.cy + s.ry; };
const roofLift = (z: number) => Math.max(0, Math.min(1, (crownOf(z) - .10 - capY) / (jet.finishedCeilingY - capY)));
const yOfRoof = (u: number, z: number) => capY + (jet.finishedCeilingY - capY) * (1 - u * u) * roofLift(z);
const wall = (sg: number, y: number, z: number, inset = .085): P3 => [sg * (grandJetSkinX(y, z) - inset), y - F, z];
const oval = (z: number, rz: number, ry: number, a: number) => [z + Math.cos(a) * rz, WAL.y + Math.sin(a) * ry];

/** Mirror-moulded shell liners. Each window bay is an actual pierced annulus;
 * the cream flare returns to the exterior gasket without duplicating its glazing. */
function cabinLining({ soft: b, satin, light }: CabinShop) {
  const lower = WAL.y - .40, upper = capY;
  for (const sg of [-1, 1]) {
    const sidePatch = (z0: number, z1: number, h0: number, h1: number, col: number, rows = 5, inset = .085) =>
      b.patch(Math.max(2, Math.ceil((z1 - z0) * 2)), rows, (u, v) => wall(sg, mix(h0, h1, v), mix(z0, z1, u), inset), col, [-sg, 0, 0], (u, v) => .90 + .10 * v);
    const door = jet.door;
    const doorLo = door.z - door.width / 2 - .015, doorHi = door.z + door.width / 2 + .015;
    // The port wall stops CLEAR of the doorway. The entry is a real opening in
    // the liner, not a painted recess behind a closed panel.
    // The flight deck keeps a dark dado below the quarter light: the wall
    // beside the captain is a finished moulding, not bare shell. It stops
    // under the window sill, so the light itself stays open.
    sidePatch(-12.24, deckFront, F, 2.28, C.basalt, 6);
    if (sg < 0) {
      sidePatch(deckFront, doorLo, F, upper, C.mould);
    } else sidePatch(deckFront, first, F, upper, C.mould);
    if (sg < 0) sidePatch(doorHi, last, F, lower, C.mould, 8);
    else sidePatch(first, last, F, lower, C.mould, 8);
    WAL.z.forEach((z, j) => {
      const z0 = j === 0 ? (sg < 0 ? doorHi : first) : (WAL.z[j - 1] + z) / 2, z1 = j === WAL.z.length - 1 ? last : (z + WAL.z[j + 1]) / 2;
      const contour = (kind: number, a: number): P3 => {
        const c = Math.cos(a), s = Math.sin(a);
        if (kind === 0) { const t = 1 / Math.max(Math.abs(c), Math.abs(s)); return wall(sg, WAL.y + (s > 0 ? upper - WAL.y : WAL.y - lower) * s * t, z + (c > 0 ? z1 - z : z - z0) * c * t); }
        // The thinnest part stays 22 mm inside the exterior skin. The interior
        // mould opens OUT towards the visitor; its aperture never caps the sky.
        const [rz, ry, offset] = kind === 1 ? [.453, .331, .085] : kind === 2 ? [.421, .306, .093] : kind === 3 ? [.383, .278, .063] : [WAL.width * .487, WAL.height * .482, .022];
        const [zz, yy] = oval(z, rz, ry, a); return wall(sg, yy, zz, offset);
      };
      b.part(`window-${sg < 0 ? 'port' : 'starboard'}-${j}`, () => {
        // Winding towards the aisle, both in the annular bay and on its flare.
        const rings = Array.from({ length: 5 }, (_, k) => Array.from({ length: 32 }, (_, i) => contour(k, i * TAU / 32)));
        for (let k = 0; k < 4; k++) b.loft([rings[k], rings[k + 1]], k === 0 ? C.ivory : k === 1 ? C.chalk : k === 2 ? C.parchment : C.mould, [-sg, 0, 0], false, false);
      });
      // A slim spliced joint in the mould is visible between windows, not across a pane.
      if (j) b.patch(1, 7, (u, v) => wall(sg, mix(lower + .004, upper - .016, v), z0 + .003 * (u - .5), .085), C.mould, [-sg, 0, 0]);
    });
    // The buckled ceiling is three trimmed fabric fields. Stop short of the
    // upper corner of the door: the head lining must not bridge the aperture.
    const roof = (u: number, z: number, drop = 0): P3 => [sg * u * cheek(capY, z), yOfRoof(u, z) - F - drop, z];
    const roofPatch = (a: number, d: number, z0: number, z1: number, drop: number, col: number) =>
      b.patch(6, 8, (u, v) => roof(mix(a, d, u), mix(z0, z1, v), drop), col, [0, -1, 0], (u, v) => 1 - .09 * u);
    roofPatch(0, .51, deckFront, last, .015, C.ivory);
    roofPatch(.51, .555, deckFront, last, .006, C.mould);
    roofPatch(.555, .84, deckFront, last, .001, C.chalk);
    if (sg === 1) roofPatch(.84, 1, deckFront, last, 0, C.chalk);
    else { roofPatch(.84, 1, deckFront, door.z - door.width / 2 - .015, 0, C.chalk); roofPatch(.84, 1, door.z + door.width / 2 + .015, last, 0, C.chalk); }
    // Shielded linear source, not a freestanding lamp or world-scale glow.
    light.patch(1, 10, (u, v) => roof(.520 + .019 * u, mix(deckFront + .06, 5.06, v), .009), C.pool, [0, -1, 0]);
    // Escutcheons sit on the actual arched ceiling mould. Eyeball lamp + air nozzle
    // per seating station; concentric turned lips have a dark recessed throat.
    for (const [j, row] of GRAND_JET_CLUB_ROWS.entries()) for (const vent of [false, true]) {
      const z = row.z + (vent ? .105 : -.062), u = .82, x = sg * u * cheek(capY, z), cy = yOfRoof(u, z) - F - .002;
      const dir: P3 = [-sg * .47, -.882, 0], across: P3 = [.882, -sg * .47, 0];
      const ring = (r: number, p: number) => ovalLoop(r, r, 16).map(([a, d]): P3 => [x + across[0] * a + dir[0] * p, cy + across[1] * a + dir[1] * p, z + d]);
      satin.part(`reading-head-${sg}-${j}`, () => satin.loft([ring(.043, .001), ring(.044, .008), ring(.036, .015), ring(.029, .013), ring(.027, .003)], C.silver, dir, false, false));
      if (vent) { b.face(ring(.028, .003), C.ink, dir); for (const d of [-.009, .007]) satin.tube([[x - .019, cy + .007, z + d], [x + .019, cy - .013, z + d]], .0023, C.slate, 5); }
      else { light.face(ring(.026, .004), C.pool, dir); }
    }
  }
  // The aft pressure bulkhead has a real bottom, cheeks and curved top. A closed
  // wardrobe terminates the tour without a false passage into the tail cone.
  const aft = 5.20, half = cheek(capY, aft);
  const rim: P3[] = [[-cheek(F, aft), 0, aft], [cheek(F, aft), 0, aft], wall(1, 1.65, aft), wall(1, 2.15, aft), wall(1, 2.58, aft), wall(1, capY, aft)];
  for (let i = 1; i < 16; i++) { const u = 1 - 2 * i / 16; rim.push([u * half, yOfRoof(u, aft) - F, aft]); }
  rim.push(wall(-1, capY, aft), wall(-1, 2.58, aft), wall(-1, 2.15, aft), wall(-1, 1.65, aft));
  b.face(rim, C.mould, [0, 0, -1]);
  // The flight deck bulkhead: TWO real panels either side of an open doorway on
  // the centreline, so the pilot walks forward through the saloon and the
  // cabin never ends in a painted false wall.
  const fwd = first, fhalf = cheek(capY, fwd), gate = .46;
  for (const [a0, a1] of [[-1, -gate], [gate, 1]] as const) {
    const rim: P3[] = [[a0 * fhalf, 0, fwd], [a0 * fhalf, 1.24, fwd]];
    for (let i = 0; i <= 8; i++) {
      const u = mix(a0, a1, i / 8);
      rim.push([u * fhalf, yOfRoof(Math.min(1, Math.abs(u)), fwd) - F, fwd]);
    }
    rim.push([a1 * fhalf, 1.24, fwd], [a1 * fhalf, 0, fwd]);
    b.face(rim, C.mould, [0, 0, 1]);
    // A shallow return so the partition is solid from the flight deck too.
    const back: P3[] = rim.map(p => [p[0], p[1], p[2] - .055]);
    b.face(back, C.mould, [0, 0, -1]);
  }
  // Level cut-pile carpet; slight warp and bounded pile variation (no external map).
  const floorStart = -12.30;
  b.patch(24, 92, (u, v) => { const z = mix(floorStart, aft, v); return [(2 * u - 1) * Math.max(.2, cheek(F, z)), 0, z]; }, C.wool, [0, 1, 0], (u, v) => {
    const z = mix(floorStart, aft, v), x = Math.abs(2 * u - 1);
    const shade = Math.min(1, GRAND_JET_CLUB_ROWS.reduce((t, s) => Math.min(t, Math.abs(s.z - z) * 1.7), 1));
    return .73 + .105 * Math.sin(u * 43 + 1.5 * Math.cos(v * 63)) ** 2 + .035 * Math.sin(v * 153) ** 2 + .12 * (1 - Math.min(1, x) * (.44 + .56 * (1 - shade)));
  });
  for (const sg of [-1, 1]) for (const [off, w] of [[.278, .009], [.297, .004]])
    b.patch(1, 1, (u, v) => [sg * (off + w * u), .0009, mix(-5.10, 5.04, v)], C.border, [0, 1, 0]);
  // The structural floor finishes just inside the shell; bridge the last few
  // cm only in the door, to the shared sill datum (not a plate through closed skin).
  b.patch(1, 1, (u, v) => [mix(jet.door.sill.x, -cheek(F, jet.door.z), u), 0, jet.door.z + (v - .5) * .81], C.wool, [0, 1, 0]);
}

/** Outer rim of a rectangular counter cut, sampled on the same 24 radials
 * as the rolled circular socket so both rings meet without T-junctions. */
function ringsAroundWell(x: number, y: number, z: number, halfWidth: number, halfDepth: number): P3[] {
  return Array.from({ length: 24 }, (_, i) => { const a = i * TAU / 24, c = Math.cos(a), s = Math.sin(a), t = 1 / Math.max(Math.abs(c), Math.abs(s));
    return [x + halfWidth * c * t, y, z + halfDepth * s * t]; });
}
function furniture(shop: CabinShop) {
  const { soft: b, satin, light } = shop;
  const mould = { soft: new CabinBatch(), satin: new CabinBatch(), light: new CabinBatch() }; upholsteredSeat(mould);
  for (const [row, r] of GRAND_JET_CLUB_ROWS.entries()) for (const sg of [-1, 1])
    mount(shop, `club-${row}-${sg < 0 ? 'port' : 'starboard'}`, sg * GRAND_JET_CLUB_SEAT_X, 0, r.z, r.facing === 1 ? Math.PI : 0, () => {
      b.stamp(mould.soft); satin.stamp(mould.satin);
    });
  for (const sg of [-1, 1]) {
    const front = -6.20, end = 5.20;
    // Sideboard profile: the outer face follows the wider fuselage at elbow
    // height, then rolls under towards the narrower foot of the section. No
    // base sticks through the shell.
    const profile: readonly (readonly [number, number])[] = [
      [.06, .17], [.13, .15], [.42, .12], [.56, .11], [.62, .12], [.68, .11], [.69, .09], [.62, .08],
    ];
    // The sideboard dies into the aft bulkhead: its last ring collapses onto
    // the shell so the closing cap is a zero-area sliver, not a dark slab.
    const ledge = (z: number, collapse = false): P3[] => [
      ...profile.map(([h, ins]) => [sg * (grandJetSkinX(F + h, z) - (collapse ? .085 : ins)), h, z] as P3),
      wall(sg, F + .62, z), wall(sg, F + .08, z),
    ];
    b.loft([ledge(front), ledge(-4.40), ledge(1.60), ledge(4.84), ledge(end, true)], C.basalt, [0, 0, 1]);
    // The counter sits far enough inboard that the rolled well lip and the
    // drawer slats stay inside the pressure skin at the widest station.
    const inner = grandJetSkinX(F + .70, 0) - .195, outer = grandJetSkinX(F + .70, 0) - .075;
    const cx = (inner + outer) / 2;
    const plank = (a: number, d: number) => satin.patch(5, Math.max(2, Math.ceil((d - a) * 13)), (u, v) => [sg * mix(inner, outer, u), .712, mix(a, d, v)],
      C.burl, [0, 1, 0], (u, v) => grain(u, (mix(a, d, v) - front) * .62));
    satin.patch(1, 3, (u, v) => [sg * (inner - .001 + u * .002), .700 + u * .012, mix(front, end, v)], C.champagne, [-sg, .2, 0]);
    let before = front;
    for (const z of [-5.50, sg < 0 ? -3.80 : -3.20, -1.20, 1.10, 3.00, 4.40]) {
      plank(before, z - .075); before = z + .075;
      const ring = (w: number, y: number) => ellipseInPlan(sg * cx, y, z, w, w, 24);
      // The counter itself is pierced. These are deep, socketed cupholders, not
      // black disks laid over uninterrupted timber.
      const outside = ringsAroundWell(sg * cx, .712, z, (outer - inner) / 2, .075);
      satin.loft([outside, ring(.082, .712)], C.burl, [0, 1, 0], false, false);
      satin.loft([ring(.082, .712), ring(.080, .718), ring(.070, .722), ring(.063, .714), ring(.058, .656)], C.champagne, [0, 1, 0], false, false);
      b.face(ring(.058, .656), C.seal, [0, 1, 0]);
    }
    plank(before, end);
    for (const z of [-5.20, -2.60, .30, 3.30]) for (let i = 0; i < 4; i++)
      satin.box(sg * (outer + .004 + .016 * i), .715, z, .006, .003, .34, C.root);
    // Port counterpart: the other leaf is unmistakably stowed in its slot.
    if (sg < 0) { b.box(-outer + .020, .590, -3.50, .018, .082, .73, C.ink); satin.box(-outer + .033, .603, -3.50, .017, .043, .67, C.walnut);
      satin.tube([[-outer + .036, .598, -3.568], [-outer + .051, .586, -3.551], [-outer + .051, .586, -3.446], [-outer + .036, .598, -3.429]], .006, C.champagne); }
  }
  // Cantilevered starboard club desk: a framed walnut writing surface, buried
  // knuckle at the sidewall and two triangulated under-brackets, no aisle leg.
  const tx = .700, tz = -.80;
  trimPlate(satin, tx, .700, tz, .660, .050, .840, .090, C.walnut);
  const leaf = (u: number, v: number): P3 => [mix(.402, 1.010, u), .726, mix(tz - .357, tz + .357, v)];
  satin.patch(20, 22, leaf, C.burl, [0, 1, 0], (u, v) => grain(Math.abs(2 * u - 1), v));
  for (const x of [.420, .992]) satin.box(x, .7272, tz, .003, .0015, .681, C.edge);
  for (const side of [-1, 1]) {
    const zz = tz + side * .236;
    satin.tube([[.965, .402, zz], [.755, .600, zz], [.512, .663, zz]], .013, C.silver);
    satin.box(.982, .665, zz, .06, .044, .163, C.champagne);
  }
  // A slim closed folio (paper edges, stitched dark cover and a brass clip) gives
  // the desk a use without hiding its timber or putting objects into the aisle.
  mount(shop, 'desk-folio', .760, .7241, tz + .025, -.16, () => {
    trimPlate(b, 0, .008, 0, .20, .012, .276, .014, C.pool); trimPlate(b, 0, .018, 0, .208, .011, .283, .014, C.seal);
    satin.box(-.074, .026, -.020, .004, .004, .201, C.champagne);
  });
  // Forward refreshment centre opposite the door. Cabinet faces flank an OPEN
  // coffee niche with its own backsplash, counter, tap and lipped ceramic cup.
  const z0 = -7.55, z1 = -6.37, mid = (z0 + z1) / 2;
  const cabinet = (a: number, d: number, lo: number, hi: number) => {
    const row = (z: number): P3[] => [[.610, lo, z], [.592, lo + .026, z], [.594, hi - .015, z], [.622, hi, z],
      wall(1, F + hi, z, .096), wall(1, F + lo, z, .096)];
    satin.loft([row(a), row(d)], C.walnut, [0, 0, 1]);
    satin.patch(20, 9, (u, v) => [.589, mix(lo + .035, hi - .024, v), mix(a + .014, d - .014, u)], C.burl, [-1, 0, 0], (u, v) => grain(u, v));
  };
  cabinet(z0, z1, .088, .69);
  b.loft([plan(.772, .015, mid, .264, z1 - z0 - .12, .035), plan(.794, .105, mid, .353, z1 - z0 - .05, .045)], C.seal, [0, 1, 0]);
  trimPlate(satin, .888, .726, mid, .616, .038, z1 - z0, .06, C.parchment);
  for (const zz of [-7.28, -6.91, -6.57]) {
    satin.box(.586, .387, zz, .006, .54, .007, C.root);
    satin.tube([[.590, .613, zz + .033], [.566, .604, zz + .036], [.566, .604, zz + .120], [.590, .613, zz + .124]], .005, C.champagne);
  }
  // High cupboard ends curve IN below the shrinking crown, not through it.
  cabinet(z0, z0 + .105, .727, 1.438); cabinet(z1 - .105, z1, .727, 1.438); cabinet(z0 + .102, z1 - .102, 1.222, 1.438);
  b.patch(6, 4, (u, v) => wall(1, F + .728 + v * .495, mix(z0 + .10, z1 - .10, u), .114), C.basalt, [-1, 0, 0]);
  light.box(.728, 1.211, mid, .022, .011, .77, C.pool);
  // Espresso boiler, side handle, turned spout, open cup and saucer.
  const carafe = (x: number, y: number, z: number, stations: number[][], col: number, target: CabinBatch) =>
    target.loft(stations.map(([h, r]) => ellipseInPlan(x, y + h, z, r * 2, r * 2, 20)), col, [0, 1, 0]);
  carafe(.922, .747, -7.255, [[0, .076], [.028, .092], [.168, .081], [.211, .064], [.224, .048]], C.silver, satin);
  carafe(.922, .960, -7.255, [[0, .067], [.019, .064], [.032, .028]], C.seal, b);
  b.tube([[.922, .939, -7.307], [.919, .943, -7.370], [.905, .922, -7.400], [.897, .825, -7.395], [.911, .805, -7.320]], .012, C.seal);
  satin.tube([[.911, .952, -7.210], [.902, .966, -7.169], [.892, .998, -7.141]], .013, C.silver);
  carafe(.808, .746, -6.821, [[0, .066], [.007, .077], [.011, .074]], C.chalk, b);
  const cup = (y: number, r: number) => ellipseInPlan(.808, y, -6.821, r * 2, r * 2, 20);
  b.loft([cup(.758, .033), cup(.772, .036), cup(.831, .044), cup(.835, .042), cup(.831, .0385), cup(.771, .031)], C.chalk, [0, 1, 0], true, false);
  b.face(cup(.772, .030), C.walnut, [0, 1, 0]); b.tube([[.811, .823, -6.782], [.808, .827, -6.759], [.807, .812, -6.747], [.808, .788, -6.756], [.809, .787, -6.784]], .0056, C.chalk);
  // Aft wall: bookmatched paired wardrobe and linen drawers. Purposeful storage
  // in front of the tail pressure wall, never a painted gateway.
  for (const sg of [-1, 1]) {
    const ring = (z: number, k: number) => roundedLoop(.690 * k, 1.33 * k, .087, 4).map(([x, y]): P3 => [sg * (.365 + x), .80 + y, z]);
    satin.loft([ring(5.192, .98), ring(5.127, 1), ring(5.110, .966)], C.walnut, [0, 0, -1]);
    satin.patch(19, 14, (u, v) => [sg * (.062 + .60 * u), .203 + 1.182 * v, 5.108], C.burl, [0, 0, -1], (u, v) => grain(u, v * .75));
    satin.tube([[sg * .117, .828, 5.105], [sg * .109, .820, 5.080], [sg * .109, .706, 5.080], [sg * .117, .700, 5.105]], .0065, C.champagne);
  }
}
function grain(u: number, v: number) {
  // Figure at veneer scale. Grain follows the cabinet's cut, not world axes.
  const s = u + .045 * Math.sin(v * 5 + .8 * Math.cos(u * 4)) + .028 * Math.sin(v * 2.7 + u * 6);
  return .94 + .12 * Math.sin(s * 44) + .063 * Math.sin(s * 79 + v * 2) + .027 * Math.cos(s * 112);
}
export function fitGrandJetSaloon(shop: CabinShop) {
  mount(shop, 'pierced saloon and carpet', 0, F, 0, 0, () => cabinLining(shop));
  mount(shop, 'finished salon', 0, F, 0, 0, () => furniture(shop));
}
