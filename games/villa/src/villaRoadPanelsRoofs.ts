import * as THREE from 'three';
import { coachLine, coachMix, coachPanel, coachSheet, type CoachPoint, type coachCanopy } from './villaCoachwork.js';
import { VillaModelBuilder } from './villaModel.js';
import type { VillaRoadParts } from './villaRoadPanelsRig.js';
import type { RoadStocks } from './villaRoadPanelsDoors.js';

type Canopy = ReturnType<typeof coachCanopy>;
const step = (t: number, a: number, b: number) => {
  const k = THREE.MathUtils.clamp((t - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};

function hinge(body: VillaModelBuilder, name: string, pivot: CoachPoint) {
  const root = new THREE.Group();
  root.name = name;
  root.position.set(...pivot);
  root.userData = { animated: true, panel: 'roof', hinge: pivot };
  body.root.parent!.add(root);
  const skin = new VillaModelBuilder(root, name + '-panel');
  skin.root.position.copy(root.position).negate();
  return { root, skin };
}

/** Two flush solar-control panes with a transverse frame. The leading panel
 * vents first, rises clear of the seal and runs back over the fixed pane. */
export function fitPickupRoof(parts: VillaRoadParts, body: VillaModelBuilder, canopy: Canopy, { paint, dark }: RoadStocks) {
  const tint = new THREE.MeshPhysicalMaterial({
    color: 0x203039, roughness: .188, metalness: .31, clearcoat: 1, clearcoatRoughness: .096,
  });
  tint.name = 'pickup/panoramic-solar-glazing';
  const pivot = canopy.roof(.5, .916);
  const front = hinge(body, 'pickup-front-sunroof', pivot);
  const section = (host: VillaModelBuilder, material: THREE.Material, a: number, b: number, z0: number, z1: number, d: number) =>
    coachPanel(host, (u, v) => canopy.roof(coachMix(a, b, u), coachMix(z0, z1, v)),
      material, [0, 1, 0], [0, -d, 0], Math.max(2, Math.round((b - a) * 28)), z1 - z0 < .1 ? 1 : 3);
  for (const [u, v] of [[0, .125], [.875, 1]]) section(body, paint, u, v, 0, 1, .044);
  for (const [a, b] of [[0, .085], [.92, 1]]) section(body, paint, .125, .875, a, b, .044);
  for (const [u, v] of [[.125, .138], [.862, .875]]) section(body, dark, u, v, .085, .92, .032);
  for (const [a, b] of [[.085, .096], [.496, .516], [.909, .92]]) section(body, dark, .138, .862, a, b, .038);
  section(body, tint, .138, .862, .096, .496, .022);
  section(front.skin, tint, .138, .862, .516, .909, .022);
  front.skin.finish();
  parts.sliding.push(front.root);
  parts.actions.roof = amount => {
    const vent = step(amount, 0, .22), lift = step(amount, .16, .39);
    front.root.rotation.x = .061 * vent * (1 - lift);
    front.root.position.y = pivot[1] + .038 * lift;
    front.root.position.z = pivot[2] - .504 * step(amount, .32, 1);
  };
}

/** The glass lifts clear of the head restraints before its transfer over
 * the closed hatch. Once clear of the moving liftback the carrier lowers
 * to the sill, slides forward and deposits the panel on the rear pads.
 * The same rigid pane can be viewed in the open luggage compartment. */
export function fitRoadsterRoof(
  parts: VillaRoadParts, body: VillaModelBuilder, canopy: Canopy, glass: THREE.Material, dark: THREE.Material,
) {
  const pivot = canopy.roof(.5, .5);
  const panel = hinge(body, 'roadster-removable-glass', pivot);
  // A fixed cross-member at each end keeps the lifted glass clear of the
  // windshield seal and short enough for the gap between the headrests
  // and the pressed return on the rear fascia.
  const sample = (u: number, v: number) => canopy.roof(.08 + .84 * u, .084 + .832 * v);
  for (const start of [0, .919]) {
    coachPanel(body, (u, v) => canopy.roof(.071 + .858 * u, start + .081 * v), dark,
      [0, 1, 0], [0, -.023, 0], 24, 2);
  }
  for (const start of [0, .929]) {
    coachPanel(body, (u, v) => canopy.roof(start + .071 * u, v), dark, [0, 1, 0], [0, -.023, 0], 4, 10);
  }
  panel.skin.geometry(coachSheet(24, 10, sample, [0, 1, 0]), glass);
  for (const u of [0, 1]) {
    coachLine(panel.skin, v => sample(u, v), dark, .01, 8);
    for (const v of [.082, .905]) {
      const point = sample(u, v);
      panel.skin.box(point[0] * .967, point[1] - .011, point[2], .041, .026, .069, dark, .006);
    }
  }
  panel.skin.finish();
  parts.carrier(panel.root);
  parts.actions.roof = amount => {
    const unlock = step(amount, 0, .10), retreat = step(amount, .065, .36);
    const lower = step(amount, .36, .51), slide = step(amount, .51, .721), park = step(amount, .721, .85);
    const y = coachMix(pivot[1], 1.467, unlock);
    panel.root.position.set(0, coachMix(coachMix(y, 1.094, lower), .466, park),
      coachMix(coachMix(pivot[2], -2.998, retreat), -1.732, slide));
  };
}

/** A separate glazed rear bow folds into the compartment first. The forward
 * half rolls back around the central bow as the carrier moves down behind
 * the roll hoops. The reverse path unfolds the same rigid pieces. */
export function fitCabrioletRoof(
  parts: VillaRoadParts, body: VillaModelBuilder, canopy: Canopy, { dark, glass, metal }: RoadStocks,
) {
  const cloth = new THREE.MeshStandardMaterial({ color: 0x242933, roughness: .927, metalness: .015 });
  cloth.name = 'cabriolet/three-bow-canvas';
  const pivot = canopy.roof(.5, .5);
  const front = hinge(body, 'cabriolet-front-bow', pivot), centre = hinge(body, 'cabriolet-centre-bow', pivot);
  const bowPivot = canopy.wind(false, .5, 0);
  const rear = hinge(body, 'cabriolet-glazed-bow', bowPivot);
  const quarters = new VillaModelBuilder(body.root.parent!, 'cabriolet-quarter-folds');
  for (const bow of [centre, front]) {
    const back = bow === centre;
    const surface = (u: number, v: number) => {
      const p = canopy.roof(u, (back ? 0 : .5) + .5 * v);
      p[1] += .009 * Math.sin(v * Math.PI) * Math.sin(u * Math.PI);
      return p;
    };
    coachPanel(bow.skin, surface, cloth, [0, 1, 0], [0, -.022, 0], 24, 9);
    for (const u of [0, 1]) coachLine(bow.skin, t => surface(u, t), dark, .015, 10);
    coachLine(bow.skin, t => surface(t, back ? 0 : 1), dark, .014, 19);
    if (back) for (const side of [-1, 1]) {
      const x = side * .69;
      bow.skin.cylinder(x, pivot[1] - .043, pivot[2], .018, .018, .039, metal, [0, 0, Math.PI / 2], 12);
    }
    bow.skin.finish();
  }
  // The rear light is cut into the cloth instead of covering a second roof
  // surface. The slightly flared surround terminates at the rear deck line.
  const at = (a: number, b: number, u: number, v: number) => canopy.wind(false, coachMix(a, b, u), v);
  for (const [a, b] of [[0, .149], [.851, 1]]) {
    coachPanel(quarters, (u, v) => at(a, b, u, v), cloth, [0, 1, -1], [0, -.014, .008], 5, 7);
  }
  for (const [a, b] of [[0, .135], [.874, 1]]) {
    coachPanel(rear.skin, (u, v) => at(.149, .851, u, coachMix(a, b, v)), cloth, [0, 1, -1], [0, -.014, .008], 18, 3);
  }
  rear.skin.geometry(coachSheet(18, 7, (u, v) => at(.149, .851, u, coachMix(.135, .874, v)), [0, 1, -1]), glass);
  for (const side of [-1, 1]) {
    const end = side > 0 ? 1 : 0;
    coachLine(quarters, t => canopy.wind(false, end, t), cloth, .019, 9);
    coachPanel(quarters, (u, v) => canopy.window(side, coachMix(-1.216, -.68, u), v),
      cloth, [side, 0, 0], [-side * .013, 0, 0], 12, 5);
    coachLine(quarters, t => canopy.window(side, -.68, t), cloth, .017, 5);
  }
  rear.skin.finish();
  // Only the textile quarters gather. Their lower seams first move
  // inboard, then the pleats descend beside the rigid glass cassette.
  const gusset = quarters.finish().children[0] as THREE.Mesh<THREE.BufferGeometry>;
  const geometry = gusset.geometry;
  geometry.userData.animated = true;
  delete geometry.userData.villaRigidBatch;
  const pos = geometry.getAttribute('position') as THREE.BufferAttribute;
  const normal = geometry.getAttribute('normal') as THREE.BufferAttribute;
  const rest = new Float32Array(pos.array), flat = new Float32Array(normal.array);
  pos.setUsage(THREE.DynamicDrawUsage);
  normal.setUsage(THREE.DynamicDrawUsage);
  parts.actions.roof = amount => {
    const glassFold = step(amount, .076, .53), pleat = step(amount, 0, .32);
    const raise = step(amount, 0, .29), back = step(amount, .18, .763), down = step(amount, .605, 1);
    const fold = step(amount, .084, .765);
    rear.root.rotation.x = -.163 * glassFold;
    rear.root.position.set(0, coachMix(bowPivot[1], .386, glassFold), coachMix(bowPivot[2], -1.181, glassFold));
    centre.root.position.set(0, pivot[1] + .088 * raise - .456 * down, pivot[2] - .443 * back);
    centre.root.rotation.x = -.09 * down;
    front.root.position.copy(centre.root.position);
    front.root.position.y += .052 * fold;
    front.root.rotation.x = -Math.PI * fold - .09 * down;
    if (!amount) {
      pos.array.set(rest);
      normal.array.set(flat);
    } else {
      for (let i = 0; i < rest.length; i += 3) {
        const x = rest[i], y = rest[i + 1], z = rest[i + 2];
        const ripple = .017 * Math.cos((z + 1.22) * 41);
        pos.array[i] = coachMix(x, Math.sign(x) * (.717 + .166 * (Math.abs(x) - .65) + ripple), pleat);
        pos.array[i + 1] = coachMix(y, .527 + .316 * (y - .9) + ripple, glassFold);
        pos.array[i + 2] = coachMix(z, -1.157 + .612 * (z + 1.219), pleat);
      }
      geometry.computeVertexNormals();
    }
    pos.needsUpdate = normal.needsUpdate = true;
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
  };
}
