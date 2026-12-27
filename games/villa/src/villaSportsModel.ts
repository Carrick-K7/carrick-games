import * as THREE from 'three';
import { bentRail } from './villaVehicleSections.js';
import { buildVillaDials } from './villaCollectionDials.js';
import { registerVillaFinish } from './villaCollectionBindings.js';
import { fitCabrioletRoof, fitRoadsterRoof } from './villaRoadPanelsRoofs.js';
import { fitRoadBonnet, fitRoadHatch } from './villaRoadPanelsLids.js';
import { batchRoadPanels } from './villaRoadPanelsBatch.js';
import { VillaRoadParts } from './villaRoadPanelsRig.js';
import { villaRoadDoorHinge } from './villaRoadPanels.js';
import { VillaModelBuilder, villaMaterial } from './villaModel.js';
import {
  coachCanopy,
  coachGlass,
  coachFasciaPatch,
  coachHatch,
  coachHeadlamp,
  coachHull,
  coachLine,
  coachWheels,
} from './villaCoachwork.js';
import { leatherPanel, steeringLeather, trimSteeringWheel } from './villaCabinWheel.js';
import { trimmedSeat, finishCabinStock } from './villaCockpitUpholstery.js';
import { doorMirror, trimDoor } from './villaVehicleTrim.js';
import { motorContact, finishCoachPaint } from './villaMotorFinish.js';
import { SPORT_PROFILES, type SportId } from './villaSports.js';
import { registerVillaVehicleColliders, villaCarAnchors, type VillaDrivingState } from './villaDriving.js';
import { bindVillaRoadVehicleRig } from './villaVehicleRig.js';
import type { VillaActivityState } from './villaActivities.js';
import { villaRoadGear } from './villaRoadSight.js';
import { gaugeDigits } from './villaCockpitArchitecture.js';
import { villaRoadGearInk, villaRoadInkSheet } from './villaRoadSightInk.js';

type SportState = Partial<VillaActivityState & Record<SportId, VillaDrivingState>>;
export function createSport(parent: THREE.Object3D, id: SportId) {
  const p = SPORT_PROFILES[id],
    convertible = id === 'cabriolet',
    l = p.limits,
    tail = l.halfLength - 0.025;
  const root = new THREE.Group();
  parent.add(root);
  root.name = 'villa-' + id;
  root.userData = {
    kind: 'vehicle',
    forward: '+Z',
    hollowCabin: true,
    driverSide: '+X',
    style: convertible ? '911 Turbo S Cabriolet' : 'Tesla Roadster',
  };
  const body = new VillaModelBuilder(root, id + '-body'),
    inside = new VillaModelBuilder(root, id + '-cabin'),
    glasswork = new VillaModelBuilder(root, id + '-glass');
  const parts = new VillaRoadParts(id);
  const paint = new THREE.MeshPhysicalMaterial({
    color: convertible ? 0x688fa4 : 0xaf1729,
    metalness: 0.39,
    roughness: 0.21,
    clearcoat: 1,
    clearcoatRoughness: 0.11,
  });
  const black = villaMaterial(0x161c22, 0.42),
    rubber = villaMaterial(0x151618, 0.86),
    metal = villaMaterial(0xcac5b8, 0.24, 0.68);
  const skin = villaMaterial(convertible ? 0xc98f5e : 0xeee9de, 0.65),
    insert = villaMaterial(convertible ? 0x78442b : 0xa49a88, 0.72);
  const glass = coachGlass(0x619097, 0.56),
    roof = coachGlass(0x172830, 0.85),
    tailLamp = new THREE.MeshStandardMaterial({ color: 0xae101a, roughness: 0.21, emissive: 0xd31417, emissiveIntensity: .22 });
  const light = new THREE.MeshStandardMaterial({ color: 0xf6fbff, emissive: 0xcbeafa, emissiveIntensity: 0.6 });
  const axles = [-l.wheelbase / 2, l.wheelbase / 2],
    y = 0.346,
    belt = 0.79,
    front = 0.79,
    rear = convertible ? -1.22 : -1.8;
  const hull = coachHull(
    [
      [-tail, 0.74, 0.7],
      [-1.95, 0.906, 0.83],
      [axles[0], 0.958, 0.91],
      [-0.67, 0.919, 0.838],
      [0.28, 0.898, 0.819],
      [front, 0.929, 0.822],
      [axles[1], 0.95, convertible ? 0.887 : 0.824],
      [1.98, 0.878, convertible ? 0.745 : 0.604],
      [tail, 0.688, convertible ? 0.568 : 0.495],
    ],
    axles,
    y,
    0.375,
    0.202,
    0.03,
    { style: 'fastback', hoodBase: front, rearGlass: rear, front: 0.226, rear: 0.13 },
  );
  const canopy = coachCanopy(hull, {
    frontBase: front,
    rearBase: rear,
    front: [0.078, 0.708, convertible ? 1.267 : 1.218],
    rear: [-0.75, 0.71, 1.192],
    crown: 0.048,
  });
  const stocks = { paint, dark: black, metal, skin, insert, glass };
  fitRoadBonnet(parts, body, hull, stocks);
  fitRoadHatch(parts, body, hull, canopy, stocks);
  const [mouth, a, b] = hull.endPanel(
    body,
    paint,
    tail,
    convertible
      ? [
          { rect: [-0.48, 0.48, 0.08, 0.48], shape: 'duct', depth: 0.054, stock: black },
          { rect: [-0.56, -0.96, 0.12, 0.58], shape: 'duct', depth: 0.032, stock: black },
          { rect: [0.56, 0.96, 0.12, 0.58], shape: 'duct', depth: 0.032, stock: black },
        ]
      : [
          { rect: [-0.93, 0.93, 0.09, 0.49], shape: 'duct', depth: 0.063, stock: black },
          { rect: [-0.39, -0.96, 0.65, 0.93], shape: 'wing', depth: 0.026, stock: black },
          { rect: [0.39, 0.96, 0.65, 0.93], shape: 'wing', depth: 0.026, stock: black },
        ],
  );
  coachLine(body, (t) => mouth(t, 0.2, 0.014), metal, 0.005);
  if (convertible) {
    for (const duct of [a, b]) {
      for (const u of [0.23, 0.51, 0.79]) coachLine(body, (t) => duct(u, t, 0.013), rubber, 0.008);
      coachLine(body, (t) => duct(t, 0.79, 0.032), light, 0.009);
    }
    coachFasciaPatch(body, hull, tail, -0.89, 0.89, 0.014, 0.072, black, 0.014);
  } else {
    for (const lamp of [a, b]) coachHeadlamp(body, lamp, metal, light, 'fastback');
  }
  coachHatch(body, hull, -tail, paint, black, metal, tailLamp, light);
  hull.arches(body, paint, black);
  const tyres = coachWheels(
    body,
    {
      axles,
      x: 0.86,
      y,
      radius: 0.342,
      width: 0.202,
      spokes: convertible ? 10 : 6,
      design: convertible ? 'split' : 'aero',
    },
    rubber,
    black,
    metal,
    black,
  );
  body.box(0, 0.191, 0, 1.63, 0.056, 3.9, black, 0.02);
  canopy.windPane(glasswork, glass, true, 24);
  coachLine(body, (t) => canopy.wind(true, t, 1), black, 0.027);
  for (const side of [-1, 1]) {
    hull.sides(body, paint, side, -tail, -0.68);
    hull.sides(body, paint, side, front, tail);
    body.box(side * 0.899, 0.22, 0.04, 0.083, 0.075, 1.65, black, 0.022);
    coachLine(body, (t) => canopy.wind(true, side === 1 ? 1 : 0, t), black, 0.032);
    if (convertible) {
      // Sculpted rear haunches, round LED optics, roll hoops and twin exhausts.
      // A raised painted pod grows out of each arch around the tilted optics.
      const x = side * 0.719;
      body.ellipsoid(x, 0.625, 1.86, 0.165, 0.188, 0.225, paint);
      for (const r of [0.134, 0.112])
        coachLine(
          body,
          (t) => [
            x + r * Math.cos(t * 6.283),
            0.669 + r * 0.78 * Math.sin(t * 6.283),
            2.109 - r * 0.55 * Math.sin(t * 6.283),
          ],
          r > 0.12 ? black : light,
          0.016,
          36,
        );
      // The painted bezel follows the same tilt as the recessed projector.
      body.cylinder(x, 0.619, 2.037, 0.149, 0.169, 0.153, paint, [0.962, 0, 0], 40);
      body.cylinder(x, 0.665, 2.095, 0.133, 0.134, 0.021, black, [0.962, 0, 0], 40);
      for (const dx of [-0.045, 0.045])
        for (const dy of [-0.034, 0.034])
          body.box(x + dx, 0.668 + dy, 2.121 - 0.69 * dy, 0.037, 0.022, 0.018, light, 0.006);
      for (const r of [0.072, 0.058])
        body.cylinder(
          side * 0.566,
          0.274,
          -tail + 0.038,
          r,
          r,
          r > 0.07 ? 0.108 : 0.119,
          r > 0.07 ? metal : black,
          [Math.PI / 2, 0, 0],
          24,
        );
      coachLine(
        body,
        (t) => [side * 0.41 + 0.204 * Math.cos(Math.PI * t), 0.789 + 0.285 * Math.sin(Math.PI * t), -0.696],
        metal,
        0.035,
      );
    } else canopy.pane(glasswork, glass, side, rear, -0.68);
  }
  if (convertible) {
    fitCabrioletRoof(parts, body, canopy, stocks);
    // A real lined pocket behind the roll hoops. Keep the floor below
    // the retracted rear light and clear of the engine-cover catches.
    inside.box(0, .311, -.944, 1.74, .072, .531, black, .014);
    inside.box(0, .598, -.663, 1.65, .51, .032, black, .007);
    inside.box(0, .626, -1.214, 1.651, .58, .022, black, .004);
    for (const sign of [-1, 1]) {
      inside.box(sign * .851, .594, -.928, .081, .51, .556, black, .016);
      inside.box(sign * .849, .839, -.937, .108, .049, .546, skin, .019);
    }
  } else {
    // The removable tinted glass roof is fitted on the electric car.
    fitRoadsterRoof(parts, body, canopy, roof, black);
    for (const side of [-1, 1])
      trimmedSeat(inside, 'pearl', side * 0.399, 0.301, -0.912, 0.48, 0.415, skin, insert, black, skin);
  }
  inside.box(0, 0.252, -0.222, 1.74, 0.064, 2.13, black, 0.02);
  inside.box(0, 0.507, 0.84, 1.77, 0.498, 0.15, black, 0.04);
  inside.box(0, 0.734, 0.733, 1.665, 0.134, 0.294, black, 0.047);
  inside.box(0, 0.691, 0.563, 1.631, 0.052, 0.019, skin, 0.012);
  inside.box(0, 0.445, -0.11, 0.231, 0.298, 1.35, black, 0.047);
  inside.box(0, 0.573, -0.19, 0.24, 0.071, 0.4, skin, 0.033);
  const screen = new THREE.MeshBasicMaterial({ color: 0x122631 });
  const displayW = convertible ? 0.33 : 0.282,
    displayH = convertible ? 0.156 : 0.336;
  inside.box(0, 0.691, 0.549, displayW + 0.022, displayH + 0.021, 0.042, black, 0.016);
  inside.box(0, 0.691, 0.526, displayW, displayH, 0.01, screen, 0.004);
  const speed = gaugeDigits((x, y) => [(convertible ? -.023 : -.052) + x, 0.695 + y, 0.516], 0.03);
  const gear = villaRoadGearInk((x, y) => [(convertible ? .071 : .012) + x, 0.695 + y, 0.516], 0.029);
  const sync = villaRoadInkSheet(root, { speed: speed.geometry, gear: gear.geometry });
  if (convertible) buildVillaDials(inside, black, metal, light);
  const rotor = new VillaModelBuilder(root, id + '-steering');
  rotor.root.position.set(0.41, convertible ? .685 : .733, .387);
  rotor.root.rotation.x = 0.24;
  const grip = steeringLeather(convertible ? 0x3d322d : 0x30363e);
  if (convertible) trimSteeringWheel(rotor, 'touring', 0.163, grip, black, metal, skin);
  else {
    for (const side of [-1, 1]) {
      const rail = bentRail(Array.from({length: 29}, (_, i) =>
        [side * (.131 + .038 * Math.sin(Math.PI * i / 28)), .112 - .225 * i / 28, 0]), .022);
      rotor.geometry(leatherPanel(rail), grip);
      rotor.beam([side * 0.144, 0, 0], [0, -0.027, 0], 0.021, metal);
    }
    rotor.box(0, -0.022, 0, 0.139, 0.095, 0.054, black, 0.024);
  }
  const doors = [];
  for (const side of [1, -1]) {
    trimmedSeat(inside, 'pearl', side * 0.41, 0.359, -0.15, 0.531, 0.469, skin, insert, black, skin);
    const pivot = new THREE.Group();
    root.add(pivot);
    pivot.position.set(side * 0.943, 0, front);
    pivot.name = id + (side === 1 ? '-driver-door' : '-passenger-door');
    const door = new VillaModelBuilder(pivot, id + '-door');
    door.at(-side * 0.943, 0, -front, 0, () => {
      hull.sides(door, paint, side, -0.68, front);
      trimDoor(door, hull, side, 'fastback', -0.64, front - 0.016, 0.28, belt, skin, insert, black, metal, metal);
      doorMirror(
        door,
        side,
        [0.89, 0.841, 0.596],
        [0.941, 0.89, 0.644],
        0.081,
        0.07,
        0.14,
        'fastback',
        paint,
        black,
        metal,
      );
      coachLine(door, (t) => canopy.window(side, -0.68 + t * 1.47, 0), metal, 0.009);
      canopy.pane(door, glass, side, -0.68, front);
    });
    door.finish();
    parts.door(pivot, glass, canopy, side);
    doors.push({
      root: pivot,
      driver: side === 1,
      bounds: new THREE.Box3(
        new THREE.Vector3(side === 1 ? -0.242 : -0.05, 0.195, -1.47),
        new THREE.Vector3(side === 1 ? 0.05 : 0.242, convertible ? 1.29 : 1.24, 0.028),
      ),
    });
  }
  for (const b of [body, inside, rotor, glasswork]) b.finish();
  finishCoachPaint(root, paint, axles, y, grip);
  finishCabinStock(root, 'pearl', metal, insert);
  batchRoadPanels(parts, body.root, inside.root, glasswork.root);
  registerVillaFinish(root, { paint, skin, insert, tyres, spokes: black, light });
  const fallbackPose = { ...p.spawn, yaw: 0, speed: 0, steering: 0 };
  const initialBody = villaCarAnchors(fallbackPose, p).body;
  return bindVillaRoadVehicleRig<SportState, VillaDrivingState | typeof fallbackPose>({
    root,
    parts,
    wheelRotor: rotor.root,
    localBody: new THREE.Box3(
      new THREE.Vector3(-l.halfWidth, 0, -l.halfLength),
      new THREE.Vector3(l.halfWidth, l.height, l.halfLength),
    ),
    seedState: {},
    initialBody,
    doors,
    openAngle: -villaRoadDoorHinge(parts.id, false).angle,
    maxSteer: l.maxSteer,
    brakeLight: tailLamp,
    fallbackPose,
    selectPose: (s) => s[id],
    isDoorOpen: (s) => !!s[id === 'roadster' ? 'roadsterDoorOpen' : 'cabrioletDoorOpen'],
    registerColliders: (c) => registerVillaVehicleColliders(c, p),
    updateContact: motorContact(root, tyres, 0.86, axles[1], tail),
    updateCockpit: (s) => {
      const moved = speed.set(Math.abs(s.speed) * 3.6);
      const changed = gear.set(villaRoadGear(s.speed, 'handbrake' in s && s.handbrake)) || moved;
      if (changed) sync();
      return changed;
    },
  });
}
