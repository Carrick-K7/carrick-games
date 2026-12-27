import * as THREE from 'three';
import { deckLip } from './villaCoachDetails.js';
import { coachLine, coachMix, coachPanel, coachSheet, type coachCanopy, type coachHull, type CoachPoint } from './villaCoachwork.js';
import { VillaModelBuilder } from './villaModel.js';
import { villaRoadLidHinge } from './villaRoadPanels.js';
import type { RoadStocks } from './villaRoadPanelsDoors.js';
import type { VillaRoadParts } from './villaRoadPanelsRig.js';
import { roundedLoop, sectionLoft } from './villaVehicleSections.js';
import { pressFascia } from './villaCoachPressings.js';

type Hull = ReturnType<typeof coachHull>;
type Canopy = ReturnType<typeof coachCanopy>;
type End = 'front' | 'rear';

function hinged(parts: VillaRoadParts, body: VillaModelBuilder, key: End) {
  const frame = new THREE.Group();
  const { y, z, angle } = villaRoadLidHinge(parts.id, key);
  frame.name = parts.id + '-' + key + '-lid';
  frame.position.set(0, y, z);
  body.root.parent!.add(frame);
  const lid = new VillaModelBuilder(frame, frame.name + '-skin');
  lid.root.position.set(0, -y, -z);
  return { lid, frame, finish() { lid.finish(); parts.lid(key, frame, angle); } };
}

/** Two-point gas springs with a moving rod and a fixed-length housing. Both
 * pivots remain attached when the hood reverses halfway through its stroke. */
function supports(
  parts: VillaRoadParts, body: VillaModelBuilder, frame: THREE.Group, key: End,
  bottom: CoachPoint, upper: CoachPoint, { dark, metal }: RoadStocks,
) {
  for (const sign of [-1, 1]) {
    const foot = new THREE.Vector3(sign * bottom[0], bottom[1], bottom[2]);
    const pin = new THREE.Vector3(sign * upper[0], upper[1], upper[2]).sub(frame.position);
    const axis = new THREE.Vector3(0, 1, 0), direction = new THREE.Vector3();
    const piece = (kind: string, r: number, stock: THREE.Material) => {
      const shaft = new VillaModelBuilder(body.root.parent!, frame.name + '-' + kind);
      shaft.cylinder(0, .5, 0, r, r, 1, stock, [0, 0, 0], 7);
      const group = shaft.finish();
      group.userData.panel = key;
      group.position.copy(foot);
      parts.sliding.push(group);
      return group;
    };
    const tube = piece('cylinder', .016, dark), piston = piece('piston', .008, metal);
    const set = () => {
      direction.copy(pin).applyQuaternion(frame.quaternion).add(frame.position).sub(foot);
      piston.scale.y = direction.length();
      tube.quaternion.setFromUnitVectors(axis, direction.normalize());
      piston.quaternion.copy(tube.quaternion);
    };
    set();
    tube.scale.y = piston.scale.y * .82;
    const turn = parts.actions[key]!;
    parts.actions[key] = amount => { turn(amount); set(); };
  }
}

/** Rigid floors, sloped sides under the actual shut line and solid bulkheads.
 * The open panel looks into a well, including from wheel-arch height. */
function lineBay(
  body: VillaModelBuilder, hull: Hull, stock: THREE.Material, start: number, end: number,
  floor: number, half: number, front: boolean,
) {
  // The outer corners of a rectangular cargo floor would protrude through
  // the rounded bumper and intakes. Carry the same curved threshold under
  // the lining, with clearance for the pressed grille or tail recess.
  const threshold = (t: number, sign: number) => {
    const endZ = front ? hull.endZ : hull.startZ;
    const width = hull.fascia(endZ, 1, .29)[0];
    const inner = hull.fascia(endZ, sign * half / width, .29, -.098)[2];
    const run = front ? Math.min(end, inner) : Math.max(start, inner);
    return front ? coachMix(start, run, t) : coachMix(run, end, t);
  };
  const at = (t: number, sign: number, h: number): CoachPoint => {
    const z = coachMix(start, end, t);
    const p = hull.deck(sign * (front ? hull.split(z) + .006 : .85), z, -.032);
    return [coachMix(sign * half, p[0], h), coachMix(floor, p[1], h), coachMix(threshold(t, sign), p[2], h)];
  };
  coachPanel(body, (u, t) => at(t, 2 * u - 1, 0), stock, [0, 1, 0], [0, -.036, 0], 12, 1);
  for (const side of [-1, 1]) {
    body.geometry(coachSheet(16, 2, (u, v) => at(u, side, v), [-side, 0, 0]), stock);
    const t = side < 0 ? 0 : 1;
    body.geometry(coachSheet(12, 3, (u, v) => at(t, 2 * u - 1, v), [0, 0, -side]), stock);
  }
}

function travelCase(
  host: VillaModelBuilder, { dark, metal, insert }: RoadStocks, x: number, y: number, z: number,
  width: number, depth: number, h: number,
) {
  const loop = (rise: number, inset: number) => roundedLoop(width - inset, depth - inset, .044, 2)
    .map(([dx, dz]): CoachPoint => [x + dx, y + rise, z + dz]);
  host.geometry(sectionLoft([loop(0, .012), loop(.017, 0), loop(h - .019, 0), loop(h, .034)]), insert);
  host.geometry(sectionLoft([loop(.63 * h, -.004), loop(.63 * h + .014, -.004)], false, false), dark);
  for (const sign of [-1, 1]) {
    const xx = x + sign * width * .34;
    host.box(xx, y + h + .002, z, .029, .006, depth - .025, dark, 0);
    host.box(xx, y + h * .50, z + depth / 2, .037, h * .95, .007, dark, 0);
    host.box(xx, y + h + .007, z + .066, .041, .007, .033, metal, 0);
  }
  host.beam([x - .069, y + h + .026, z], [x + .069, y + h + .026, z], .014, dark, 7);
  for (const xx of [x - .069, x + .069]) host.box(xx, y + h + .012, z, .026, .028, .026, metal, 0);
}

function powerBay(
  host: VillaModelBuilder, { dark, metal, paint }: RoadStocks,
  center: number, y: number, truck: boolean,
) {
  // A ribbed manifold between two banks. The utility truck's cross-over
  // duct sits ahead of its V, the GT's paired feeds flank its engine cover.
  host.box(0, y - .147, center, .68, .232, .70, dark, .042);
  host.box(0, y, center, truck ? .30 : .388, .105, .566, dark, .031);
  host.box(0, y + .056, center, .084, .008, .422, metal, 0);
  host.box(0, y + .062, center, .056, .005, .384, dark, 0);
  for (const side of [-1, 1]) {
    const x = side * (truck ? .242 : .26);
    host.box(x, y - .037, center, .162, .114, .582, metal, .014);
    for (let j = 0; j < (truck ? 3 : 4); j++) {
      const z = center + (j - (truck ? 1 : 1.5)) * (truck ? .167 : .123);
      host.box(x, y + .028, z, .141, .024, .081, dark, 0);
      host.cylinder(x, y + .043, z, .012, .012, .009, metal, [0, 0, 0], 6);
    }
    const a: CoachPoint = [side * .13, y - .016, center + .258];
    const b: CoachPoint = [side * .34, y - .052, center + .373];
    host.beam(a, b, .048, dark, 10);
    host.beam(b, [side * .403, y - .12, center + (truck ? .49 : .24)], .046, dark, 9);
    host.cylinder(side * .411, y - .041, center - .37, .079, .11, .09, dark);
    host.cylinder(side * .411, y + .008, center - .37, .041, .049, .017, metal);
    host.cylinder(side * .411, y + .021, center - .37, .027, .026, .013, paint);
  }
  if (truck) host.box(0, y - .099, center + .48, .766, .1, .135, dark, .023);
  else for (const side of [-1, 1]) host.box(side * .28, y - .116, center + .491, .275, .104, .14, dark, .024);
}

export function fitRoadBonnet(parts: VillaRoadParts, body: VillaModelBuilder, hull: Hull, stocks: RoadStocks) {
  const { id } = parts, { paint, dark, metal } = stocks;
  const { frame, lid, finish } = hinged(parts, body, 'front');
  const start = frame.position.z, end = hull.endZ, length = end - start;
  hull.deckPanel(body, paint, start, end, dark, lid);
  coachPanel(lid, (u, v) => {
    const z = start + length * (.097 + .77 * v);
    return hull.deck((u * 2 - 1) * (hull.split(z) - .107) * (.91 + .09 * Math.sin(Math.PI * v)), z, -.032);
  }, dark, [0, -1, 0], [0, .018, 0], 9, 8);
  for (const side of [-1, 1]) {
    const z = start + .07;
    lid.beam([side * .365, frame.position.y - .045, z], [side * .315, frame.position.y - .038, start + .293], .014, metal, 6);
    body.cylinder(side * .363, frame.position.y - .041, start + .062, .021, .021, .06, dark, [0, 0, Math.PI / 2], 8);
  }
  const truck = id === 'pickup', gt = id === 'suv';
  const floor = truck ? .73 : gt ? .543 : id === 'car' ? .368 : .289;
  lineBay(body, hull, dark, start + .021, end - .062, floor, truck || gt ? .461 : .433, true);
  const middle = start + .475 * length;
  if (truck || gt) powerBay(body, stocks, middle, truck ? 1.063 : .89, truck);
  else {
    const height = id === 'car' ? .179 : .132;
    travelCase(body, stocks, .011, floor, middle + .089, .676, .363, height);
    body.box(0, floor + .091, start + .19, .79, .182, .22, dark, .023);
    for (const x of [-.287, .287]) body.cylinder(x, floor + .19, start + .195, .041, .044, .022, metal);
    for (const x of [-.20, 0, .20]) body.box(x, floor + .005, end - .254, .025, .01, .235, metal, 0);
  }
  finish();
  supports(parts, body, frame, 'front', [.44, frame.position.y - .225, start + .28],
    [.419, frame.position.y - .069, start + .661], stocks);
}

/** Glass rises with the rear lid. Side pillars, rear lamp pockets and fixed
 * outer shoulders stay on the body. The 911 instead lifts its vented service
 * panel and spoiler over the rear engine, independently of the fabric roof. */
export function fitRoadHatch(
  parts: VillaRoadParts, body: VillaModelBuilder, hull: Hull, canopy: Canopy, stocks: RoadStocks, headers = body, cargo = body,
) {
  const { id } = parts, { paint, dark, metal, glass } = stocks;
  const { frame, lid, finish } = hinged(parts, body, 'rear');
  const end = id === 'cabriolet' ? -1.22 : canopy.wind(false, .5, 0)[2];
  hull.deckPanel(body, paint, hull.startZ, end, undefined, lid);
  if (id === 'cabriolet') {
    for (let i = 0; i < 7; i++) {
      const z = -1.3 - i * .047, y = hull.deck(0, z)[1];
      lid.box(0, y + .014, z, 1.14, .025, .028, dark, .01);
    }
    lid.box(0, .886, -2.031, 1.569, .052, .212, paint, .022);
    for (const side of [-1, 1]) lid.box(side * .51, .836, -2.018, .065, .072, .109, dark, .01);
    lineBay(body, hull, dark, hull.startZ + .069, end - .031, .425, .579, false);
    for (const side of [-1, 1]) {
      const x = side * .244, z = -1.687;
      body.cylinder(x, .637, z, .20, .18, .14, dark, [0, 0, 0], 24);
      body.cylinder(x, .711, z, .19, .19, .012, metal, [0, 0, 0], 24);
      body.cylinder(x, .722, z, .176, .175, .014, dark, [0, 0, 0], 24);
      for (let i = 0; i < 10; i++) {
        const a = i * Math.PI / 5;
        body.beam([x, .733, z], [x + Math.cos(a) * .165, .731, z + Math.sin(a) * .165], .009, metal, 5);
      }
      body.cylinder(x, .753, z, .041, .046, .032, dark);
      body.cylinder(side * .50, .634, -1.483, .062, .071, .14, metal);
      body.cylinder(side * .50, .716, -1.483, .051, .051, .032, paint);
    }
  } else {
    canopy.frame(headers, paint, dark, body, lid);
    canopy.windPane(lid, glass, false, 9);
    for (const side of [-1, 1]) {
      coachLine(lid, t => canopy.wind(false, side > 0 ? .966 : .034, t), dark, .012, 12);
    }
    if (id === 'suv') {
      lid.box(0, 1.598, -1.483, 1.589, .035, .225, dark, .016);
      for (const side of [-1, 1]) lid.box(side * .707, 1.561, -1.474, .063, .097, .146, dark, .019);
    }
    deckLip(lid,hull,id,dark,paint);
    const gt = id === 'suv', low = id === 'roadster';
    const floor = gt ? .542 : low ? .303 : .424;
    const stop = gt ? -1.75 : low ? -1.368 : -1.528;
    lineBay(body, hull, dark, hull.startZ + .061, stop, floor, low ? .655 : .55, false);
    const z = (hull.startZ + stop) / 2 + .032;
    for (const side of [-1, 1]) {
      body.box(side * .482, floor + .006, z, .022, .012, stop - hull.startZ - .14, metal, 0);
      if (gt) body.box(side * .363, floor + .014, z, .051, .028, stop - hull.startZ - .182, dark, .007);
    }
    if (low) {
      // Low padded supports leave the upper luggage bay clear for the
      // removable roof. A compact charging lead sits in the well beneath.
      for (const x of [-.462, .462]) body.box(x, floor + .062, z, .112, .124, .664, dark, .023);
      for (const r of [.143, .17, .2]) body.geometry(new THREE.TorusGeometry(r, .014, 6, 26), metal, [0, floor + .022, z], [Math.PI / 2, 0, 0]);
      body.box(.213, floor + .054, z + .052, .075, .071, .17, dark, .02);
    } else travelCase(cargo, stocks, gt ? -.068 : .014, floor, z, gt ? .55 : .707, gt ? .352 : .408, gt ? .209 : .169);
  }
  finish();
  const at = id === 'cabriolet' ? -.555 : -.681;
  const lateral = id === 'roadster' ? .724 : .536;
  supports(parts, body, frame, 'rear', [lateral, frame.position.y - .449, frame.position.z - .369],
    [lateral + .004, frame.position.y - (id === 'cabriolet' ? .062 : .371), frame.position.z + at], stocks);
}

/** Split along real press lines. Keep the jambs, rear lights and lower sill
 * upright while the central pressing, pull and liner tip down to bed height. */
export function fitRoadGate(parts: VillaRoadParts, bed: VillaModelBuilder, hull: Hull, stocks: RoadStocks) {
  const { paint, dark, metal } = stocks;
  const { frame, lid, finish } = hinged(parts, bed, 'rear');
  const z = hull.startZ, xs = hull.acrossAt(z);
  const heights = [0, .09, .16, .23, .36, .48, .60, .69, .77, .83, .91, 1];
  const centre = [-.769, ...xs.filter(a => Math.abs(a) < .769), .769];
  const lamps = [-1, 1].map(side => {
    const col = [...xs.filter(a => side * a > .772), side * .772].sort((a, b) => a - b);
    const [lamp] = pressFascia(bed, paint, z, hull.fascia, coachSheet, col, heights, [
      { rect: [side * .778, side * .997, .523, .930], shape: 'press', depth: .023, stock: dark },
    ]);
    coachLine(bed, t => hull.fascia(z, side * .771, coachMix(.167, .994, t), .001), dark, .0035, 9);
    return lamp;
  });
  pressFascia(bed, paint, z, hull.fascia, coachSheet, centre, heights.slice(0, 3), []);
  const [, latch] = pressFascia(lid, paint, z, hull.fascia, coachSheet, centre, heights.slice(2), [
    { rect: [-.763, .763, .20, .735], shape: 'gate', depth: .068, stock: paint },
    { rect: [-.22, .22, .752, .949], shape: 'press', depth: .083, stock: dark },
  ]);
  coachPanel(lid, (u, v) => latch(.066 + .868 * u, .54 + .27 * v,
    .012 + .050 * Math.min(1, 5 * u, 5 * (1 - u)) + .004 * Math.sin(v * Math.PI)), metal,
  [0, 0, -1], [0, 0, .016], 12, 3);
  // Inner face in line with the corrugated bed. Leave the tip free of a
  // protruding lip so a loaded case can slide over the dropped gate.
  lid.box(0, .975, -2.702, 1.36, .485, .01, dark, 0);
  for (let i = -4; i <= 4; i++) lid.box(i * .146, .973, -2.695, .052, .432, .014, dark, 0);
  bed.box(0, .642, -2.686, 1.416, .254, .034, dark, 0);
  for (const sign of [-1, 1]) {
    bed.cylinder(sign * .66, .67, -2.752, .037, .037, .13, dark, [0, 0, Math.PI / 2], 10);
    lid.box(sign * .59, 1.145, -2.689, .069, .058, .019, metal, 0);
  }
  finish();
  supports(parts, bed, frame, 'rear', [.76, 1.092, -2.596], [.634, 1.157, -2.691], stocks);
  return lamps;
}
