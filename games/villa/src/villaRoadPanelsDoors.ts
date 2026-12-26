import * as THREE from 'three';
import { coachLine, coachMix, coachPanel, type coachCanopy, type coachHull, type CoachPoint } from './villaCoachwork.js';
import { VillaModelBuilder } from './villaModel.js';
import { villaRoadDoorHinge } from './villaRoadPanels.js';
import type { VillaRoadParts } from './villaRoadPanelsRig.js';

export interface RoadStocks {
  paint: THREE.MeshPhysicalMaterial;
  dark: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  glass: THREE.Material;
  skin: THREE.MeshStandardMaterial;
  insert: THREE.MeshStandardMaterial;
}

type Hull = ReturnType<typeof coachHull>;
type Canopy = ReturnType<typeof coachCanopy>;

/** The framed truck and GT retain the rubber weatherstrip when the
 * regulator is down. Stop just below the body header and follow its rake. */
export function fitRoadSash(
  leaf: VillaModelBuilder, canopy: Canopy, sign: number, start: number, end: number,
  stock: THREE.Material, rear = false,
) {
  const rail = (z: number, v: number) => {
    const point = canopy.window(sign, z, v);
    point[1] -= .026 * v;
    return point;
  };
  coachLine(leaf, t => rail(coachMix(start + .019, end - .017, t), 1), stock, .015, 12);
  coachLine(leaf, t => rail(start + .019, t), stock, .016, 4);
  if (rear) coachLine(leaf, t => rail(end - .017, t), stock, .015, 4);
}

/** A separate pair of stamped rear leaves. The quarter light beyond their
 * trailing edge stays in the car. Inner cards rise over the fixed wheel box. */
export function fitRoadRearDoors(
  parts: VillaRoadParts, body: VillaModelBuilder, cabin: VillaModelBuilder, glazing: VillaModelBuilder,
  hull: Hull, canopy: Canopy, { paint, dark, metal, glass, skin, insert }: RoadStocks,
) {
  const { id } = parts;
  const utility = id === 'pickup', suv = id === 'suv', prefix = id === 'car' ? 'vehicle' : id;
  const hinge = villaRoadDoorHinge(id, true);
  const { edge, z: joint } = hinge;
  const quarter = utility ? -.73 : suv ? -2.08 : -1.84;
  const sill = utility ? .645 : suv ? .405 : .325;
  const trim = utility ? dark : metal;
  for (const sign of [-1, 1]) {
    hull.sides(body, paint, sign, hull.startZ, edge);
    const postX = sign * (hull.section(joint).width - .086), postTop = hull.section(joint).belt;
    body.box(postX, (postTop + sill) / 2, joint, .078, postTop - sill, .059, dark, 0);
    body.beam([postX, postTop, joint], canopy.window(sign, joint, .10), .024, dark, 6);
    canopy.pane(glazing, glass, sign, quarter, edge, utility ? 3 : 18, 7);
    coachLine(body, t => canopy.window(sign, coachMix(quarter, edge, t), 0), trim, .007, 10);
    if (utility) {
      // Compact access doors in the space ahead of the existing load box.
      // Jump-seat backs fold up against the rear bulkhead over a stowage bin.
      cabin.box(sign * .49, .956, -.605, .654, .54, .133, skin, .036);
      cabin.box(sign * .49, .953, -.528, .562, .436, .044, insert, .019);
      for (const x of [-.177, 0, .177]) cabin.box(sign * .49 + x, .95, -.50, .009, .386, .012, skin, 0);
      cabin.box(sign * .49, .657, -.446, .62, .073, .401, dark, .015);
      cabin.box(sign * .49, .702, -.444, .547, .022, .322, insert, .011);
      coachLine(body, t => canopy.window(sign, edge, t), paint, .022, 8);
    } else {
      // An upholstered inner wing remains over the fixed tyre with the door
      // fully out. It must stop at the return of the moving door card.
      coachPanel(cabin, (u, v) => {
        const z = coachMix(quarter + .14, suv ? -.96 : -1.05, u);
        const top = z < edge ? hull.section(z).belt - .025 : hull.lower(z) + .011;
        return [sign * (hull.section(z).width - .137 - .026 * (1 - v)), coachMix(sill - .067, Math.max(sill, top), v), z];
      }, skin, [-sign, 0, 0], [sign * .017, 0, 0], 14, 3);
    }
    const pivot = new THREE.Group();
    pivot.name = prefix + (sign > 0 ? '-rear-driver-door' : '-rear-passenger-door');
    pivot.position.set(sign * hinge.x, 0, joint);
    pivot.userData = { kind: 'door', animated: true, hinge: pivot.position.toArray(), openAngle: -sign * hinge.angle, carriesGlazing: true };
    body.root.parent!.add(pivot);
    const leaf = new VillaModelBuilder(pivot, pivot.name + '-panel');
    leaf.at(-sign * hinge.x, 0, -joint, 0, () => {
      hull.sides(leaf, paint, sign, edge, joint);
      canopy.pane(leaf, glass, sign, edge, joint, 24, 7);
      if (utility || suv) fitRoadSash(leaf, canopy, sign, edge, joint, dark, true);
      coachLine(leaf, t => canopy.window(sign, coachMix(edge, joint, t), 0), trim, .009, 12);
      coachLine(leaf, t => hull.side(sign, edge, t), dark, .003, 9);
      const at = (u: number, v: number, pad = 0): CoachPoint => {
        const z = coachMix(edge + .016, joint - .014, u);
        const bottom = utility ? sill : Math.max(hull.lower(z) + .028, sill);
        const top = hull.section(z).belt - .023;
        const y = coachMix(bottom, top, v);
        const s = hull.side(sign, z, (y - hull.lower(z)) / (hull.section(z).belt - hull.lower(z)));
        return [s[0] - sign * (.064 + pad + .018 * Math.sin(v * Math.PI)), y, z];
      };
      coachPanel(leaf, (u, v) => at(u, v), skin, [-sign, 0, 0], [sign * .032, 0, 0], 17, 6);
      coachPanel(leaf, (u, v) => at(.055 + .90 * u, .734 + .134 * v, .006 + .009 * Math.sin(v * Math.PI)),
        insert, [-sign, 0, 0], [sign * .008, 0, 0], 11, 3);
      const pull = at(.80, .771, .032);
      leaf.box(...pull, .022, .021, utility ? .081 : .124, metal, .006);
      const rest = at(.634, .525, .031);
      leaf.box(...rest, .106, .058, utility ? .196 : .31, insert, .018);
      leaf.box(rest[0] - sign * .011, rest[1] + .033, rest[2] + .042, .031, .01, .049, dark, 0);
      const latchZ = edge + (utility ? .155 : suv ? .313 : .273);
      const y = hull.section(latchZ).belt - (utility ? .094 : .084);
      const out = hull.side(sign, latchZ, (y - hull.lower(latchZ)) / (hull.section(latchZ).belt - hull.lower(latchZ)));
      leaf.box(out[0] + sign * .002, y, latchZ, .016, utility ? .031 : .021, utility ? .128 : .146, suv ? metal : dark, .005);
    });
    leaf.finish();
    parts.door(pivot, glass, canopy, sign, true);
  }
}
