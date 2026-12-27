import * as THREE from 'three';
import { rearValance, sideDuct } from './villaCoachDetails.js';
import { registerVillaFinish } from './villaCollectionBindings.js';
import { batchRoadPanels } from './villaRoadPanelsBatch.js';
import { fitRoadRearDoors } from './villaRoadPanelsDoors.js';
import { fitRoadBonnet, fitRoadHatch } from './villaRoadPanelsLids.js';
import { VillaRoadParts } from './villaRoadPanelsRig.js';
import { villaRoadDoorHinge } from './villaRoadPanels.js';
import { VILLA_CAR, type VillaActivityState } from './villaActivities.js';
import { VillaModelBuilder, villaMaterial } from './villaModel.js';
import { registerVillaVehicleColliders, type VillaDrivingState } from './villaDriving.js';
import { coachCanopy, coachCoolingFins, coachGlass, coachHull, coachHeadlamp, coachLine, coachMix, coachPanel, coachSheet, coachHatch, coachWheels } from './villaCoachwork.js';
import { finishCoachPaint, motorContact } from './villaMotorFinish.js';

import { cupConsole, doorMirror, trimDoor } from './villaVehicleTrim.js';
import { pearlBridge } from './villaCockpitArchitecture.js';
import { trimmedSeat, finishCabinStock } from './villaCockpitUpholstery.js';
import { steeringLeather, trimSteeringWheel } from './villaCabinWheel.js';
import { roundedLoop, sectionLoft, type P3 } from './villaVehicleSections.js';
import { bindVillaRoadVehicleRig, type VillaRoadModel } from './villaVehicleRig.js';
import { VILLA_ROAD_SIGHT } from './villaRoadSight.js';

/** Pearl electric fastback with a low prow, flowing shoulders and a fitted
 * dark canopy. Original local coachwork; no downloaded or branded assets. */
export function createVillaVehicle(parent: THREE.Object3D): VillaRoadModel<VillaActivityState & { driving?: VillaDrivingState }> {
  const car = new THREE.Group(); car.name = 'villa-vehicle';
  car.position.set(VILLA_CAR.center.x, VILLA_CAR.center.y, VILLA_CAR.center.z);
  car.userData = { kind: 'vehicle', style: 'electric-fastback-sedan', forward: '+Z', driverSide: '+X', hollowCabin: true }; parent.add(car);
  const parts = new VillaRoadParts('car');
  const paint = new THREE.MeshPhysicalMaterial({ color: 0xf0f0ed, roughness: .222, metalness: .28, clearcoat: 1, clearcoatRoughness: .10 });
  const dark = villaMaterial(0x20292d, .64), rubber = villaMaterial(0x151719, .91), silver = villaMaterial(0xc2cdcf, .35, .28);
  const upholstery = villaMaterial(0xe2dfd1, .86), insert = villaMaterial(0xc4bba8, .72), seam = villaMaterial(0x88948e, .78), wood = villaMaterial(0x50362c, .51);
  const glass = coachGlass(0x526974, .65);
  const roofGlass = new THREE.MeshPhysicalMaterial({ color: 0x243238, roughness: .23, metalness: .23, clearcoat: 1, clearcoatRoughness: .16 });
  const headlight = new THREE.MeshPhysicalMaterial({ color: 0xc9dfea, emissive: 0xb8d9e8, emissiveIntensity: .55, roughness: .24, clearcoat: .94, clearcoatRoughness: .10 });
  const taillight = new THREE.MeshPhysicalMaterial({ color: 0x982031, emissive: 0xa81924, emissiveIntensity: .22, roughness: .31, clearcoat: .96, clearcoatRoughness: .12 });
  const display = new THREE.MeshBasicMaterial({ color: 0x182d38 }), displayAccent = new THREE.MeshBasicMaterial({ color: 0x8fc3cd });
  paint.name = 'pearl-clearcoat'; glass.name = 'clear-cabin-glazing'; roofGlass.name = 'panoramic-roof-glazing';
  const body = new VillaModelBuilder(car, 'vehicle-body'), cabin = new VillaModelBuilder(car, 'vehicle-cabin'), glazing = new VillaModelBuilder(car, 'vehicle-glazing');
  cabin.root.userData = { kind: 'cabin', hollow: true, eyeHeight: VILLA_ROAD_SIGHT.car.y, inspiration: 'refreshed-Model-S', landscapeDisplay: true, driverInstrumentCluster: true, dualPhoneChargers: true };
  glazing.root.userData.kind = 'glazing';
  const stocks = { paint, dark, metal: silver, glass, skin: upholstery, insert };
  const axles = [-1.46, 1.46];
  const hull = coachHull([
    [-2.34, .735, .742], [-2.09, .878, .856], [-1.46, .941, .943], [-.3, .928, .935],
    [.43, .921, .93], [.9, .910, .912], [1.46, .936, .871], [2.09, .855, .721], [2.34, .710, .661],
  ], axles, .355, .383, .249, .045, { style: 'fastback', hoodBase: .9, rearGlass: -1.84, front: .21, rear: .13 });
  const canopy = coachCanopy(hull, { frontBase: .9, rearBase: -1.84, front: [.17, .750, 1.407], rear: [-.95, .751, 1.40], crown: .060, bow: .069 });
  for (const side of [-1, 1]) {
    hull.sides(body, paint, side, .9, 2.34);
    body.box(side * .852, .234, .01, .12, .046, 1.84, dark, .013);
  }
  fitRoadBonnet(parts, body, hull, stocks);
  fitRoadHatch(parts, body, hull, canopy, stocks);
  const [intake, left, right] = hull.endPanel(body, paint, 2.34, [
    { rect: [-.91, .91, .13, .41], shape: 'duct', depth: .073, stock: dark },
    { rect: [-.36, -.996, .62, .976], shape: 'wing', depth: .032, stock: dark },
    { rect: [.36, .996, .62, .976], shape: 'wing', depth: .032, stock: dark },
  ]);
  coachHatch(body, hull, -2.34, paint, dark, silver, taillight, headlight);
  hull.arches(body, paint, dark);
  const tyres = coachWheels(body, { axles, x: .875, y: .355, radius: .347, width: .15, spokes: 5, design: 'aero' }, rubber, dark, silver, dark);
  // Tucked aerodynamic closeout under the sill; no visible road through the rear valance.
  body.box(0,.222,-.10,1.60,.048,3.97,dark,.018);
  // A wrapped, swept-back nose with actual front-facing lamp recesses. The
  // bonnet is clean; optics no longer read as black stickers laid on its top.
  coachCoolingFins(body, intake, true, 13, dark);
  coachLine(body, t => intake(t, .10, .022), silver, .004, 24);
  for (const lamp of [left, right]) coachHeadlamp(body, lamp, silver, headlight, 'fastback');
  // Slim front camera surround below the hood joint and dark forged wheels.
  body.geometry(coachSheet(16,3,(u,v)=>hull.fascia(2.34,(u-.5)*.743,.806+.047*v+.041*(2*u-1)**2,.004),[0,0,1]),dark);
  rearValance(body,hull,-2.34,'car',dark,silver,taillight);
  for (const side of [-1,1]) sideDuct(body,hull,2.34,side,dark,silver);
  coachPanel(glazing, canopy.roof, roofGlass, [0, 1, 0], [0, -.033, 0], 28, 30);
  cabin.geometry(coachSheet(24, 24, (u, v) => { const p = canopy.roof(u, v); p[1] -= .037; return p; }, [0, -1, 0]), dark);
  for (const side of [-1, 1]) cabin.box(side * .42, 1.365, .125, .35, .024, .14, insert, .010);
  canopy.windPane(glazing, glass, true, 10);
  for (const side of [-1, 1]) {
    coachLine(body, t => canopy.window(side, -.3, t), dark, .020, 14);
    coachLine(body, t => canopy.window(side, -1.24, t), paint, .020, 12);
  }
  for (const side of [-1, 1]) coachLine(body, t => { const p = canopy.wind(true, coachMix(side > 0 ? .54 : .07, side > 0 ? .93 : .46, t), .032); p[1] += .006; return p; }, dark, .006, 12);
  // A low, sealed floor and front bulkhead occlude the front tyres from inside the cabin.
  cabin.box(0, .257, -.31, 1.72, .055, 2.61, dark, .025);
  const footwell = new VillaModelBuilder(car, 'vehicle-front-footwell');
  footwell.box(0, .546, .94, 1.72, .578, .08, dark, .012);
  for (const side of [-1, 1]) footwell.box(side * .845, .51, .69, .045, .48, .50, dark, .012);
  footwell.root.userData = { kind: 'opaque-front-footwell', joinsFloor: true, joinsDashboard: true }; footwell.finish();
  for (const side of [-1, 1]) {
    cabin.box(side * .43, .295, .41, .56, .012, .53, rubber, .020);
    trimmedSeat(cabin, 'pearl', side * .43, .453, -.02, .525, .515, upholstery, insert, dark, seam);
    cabin.beam([side * .80, 1.10, -.33], [side * .74, .45, -.42], .010, dark, 6);
    trimmedSeat(cabin, 'pearl', side * .45, .447, -1.10, .53, .43, upholstery, insert, dark, seam, true);
  }
  cabin.box(0, .452, -1.14, .39, .12, .46, upholstery, .037);
  cabin.box(0, .706, -1.375, .38, .40, .12, upholstery, .035);
  cabin.box(0, .992, -1.441, .22, .14, .11, upholstery, .028);
  for (const [x, w] of [[.38, .11], [.53, .085]] as const) {
    cabin.box(x, .40, .86, w, .135, .022, silver, .004); cabin.box(x, .41, .845, w - .032, .105, .012, rubber, .003);
  }
  const stock = { skin: upholstery, insert, dark, rubber, metal: silver, thread: seam, wood, glass: displayAccent, ink: display };
  cupConsole(cabin,.086,.96,.265,.287,.628,[-.005,.147],dark,wood,rubber,silver);
  cabin.box(0, .650, -.254, .26, .078, .30, upholstery, .025);
  const chargers = new VillaModelBuilder(car, 'vehicle-dual-phone-chargers');
  chargers.root.userData = { kind: 'inductive-phone-chargers', count: 2, consoleMounted: true };
  for (const x of [-.067, .067]) {
    const pocket=(w:number,d:number,h:number)=>roundedLoop(w,d,.013).map(([a,c]):P3=>[x+a,.670+.40*c+h,.442+c]);
    chargers.geometry(sectionLoft([pocket(.127,.208,0).map(([a,,c]):P3=>[a,.625,c]),pocket(.133,.216,.011),pocket(.131,.214,.017),
      pocket(.112,.191,.016),pocket(.105,.185,.001)],true,false),dark);
    chargers.geometry(sectionLoft([pocket(.105,.185,.001),pocket(.096,.174,-.004)],false,true,[0,1,0]),rubber);
    coachLine(chargers,t=>[x+(t-.5)*.087,.652-.024*(t-.5)**2,.342],silver,.006,10);
    for(const k of [-1,0,1]) coachLine(chargers,t=>[x+(t-.5)*.057,.664+k*.007+.0015*Math.sin(t*Math.PI),.433+k*.0175],display,.0018,6);
  }
  chargers.finish();
  const instruments = new VillaModelBuilder(car, 'vehicle-driver-instruments');
  instruments.root.userData = { kind: 'driver-instrument-cluster', behindSteeringWheel: true, driverX: .43 };
  const bridge = pearlBridge(cabin, instruments, stock); instruments.finish();
  bridge.moveMap(VILLA_CAR.center.x, VILLA_CAR.center.z, 0);
  cabin.beam([0, 1.439, .19], [0, 1.304, .30], .010, dark);
  cabin.box(0, 1.286, .309, .235, .066, .03, dark, .011); cabin.box(0, 1.286, .291, .208, .047, .004, silver, .003);
  // Fixed tilted column; only the centred wheel rotor turns.
  const steering = new VillaModelBuilder(car, 'vehicle-steering');
  steering.root.position.set(.43, .832, .527); steering.root.rotation.x = .30;
  steering.root.userData = { kind: 'steering', driverSide: '+X', shaftTilt: .30, animated: true };
  // Fixed column enters the underside of the bridge; the entire rim, web and horn pad turn on this axis.
  steering.beam([0, 0, .30], [0, 0, .023], .033, dark);
  const wheel = new VillaModelBuilder(steering.root, 'vehicle-steering-wheel');
  const grip = steeringLeather(0x383737);
  trimSteeringWheel(wheel,'fastback',.174,grip,dark,silver,upholstery);
  const wheelMarker = new THREE.Object3D(); wheelMarker.name = 'vehicle-wheel-top-marker'; wheelMarker.position.set(0, .174, 0); wheel.root.add(wheelMarker);
  wheel.root.userData = { localAxis: 'z', steeringRatio: 4.5, rightInputClockwiseFromSeat: true };
  const doorPivot = new THREE.Group(); doorPivot.name = 'vehicle-driver-door'; doorPivot.position.set(.96, 0, .9);
  doorPivot.userData = { kind: 'door', animated: true, hinge: [.96, 0, .9], openAngle: -1.1, carriesGlazing: true }; car.add(doorPivot);
  const passengerPivot = new THREE.Group(); passengerPivot.name = 'vehicle-passenger-door'; passengerPivot.position.set(-.96, 0, .9);
  passengerPivot.userData = { kind: 'door', animated: true, hinge: [-.96, 0, .9], openAngle: 1.1, carriesGlazing: true }; car.add(passengerPivot);
  for (const [side, pivot, name] of [[1, doorPivot, 'driver'], [-1, passengerPivot, 'passenger']] as const) {
    const door = new VillaModelBuilder(pivot, side > 0 ? 'driver-door-panel' : 'passenger-door-details');
    const windows = new VillaModelBuilder(pivot, `${name}-door-glazing`); windows.root.userData.kind = 'glazing';
    windows.at(-side * .96, 0, -.9, 0, () => canopy.pane(windows, glass, side, -.3, .9));
    door.at(-side * .96, 0, -.9, 0, () => {
      hull.sides(door, paint, side, -.3, .9);
      coachLine(door, t => canopy.window(side, coachMix(-.3, .9, t), 0), silver, .007);
      for (const z of [-.3, .9]) coachLine(door, t => hull.side(side, z, t), dark, .0025, 12);
      trimDoor(door,hull,side,'fastback',-.285,.884,.35,.898,upholstery,insert,dark,silver,wood);
      door.box(side * .931, .847, -.17, .011, .019, .143, dark, .005);
      doorMirror(door,side,[.884,1.001,.73],[.925,1.038,.791],.061,.071,.155,'fastback',paint,dark,silver);
    });
    door.finish(); windows.finish();
    parts.door(pivot, glass, canopy, side);
  }
  fitRoadRearDoors(parts, body, cabin, glazing, hull, canopy, stocks);
  for (const builder of [body, cabin, glazing, steering, wheel]) builder.finish();
  finishCabinStock(car, 'pearl', wood, insert);
  finishCoachPaint(car,paint,axles,.355,grip);
  batchRoadPanels(parts, body.root, cabin.root, glazing.root);
  registerVillaFinish(car, { paint, skin: upholstery, insert, tyres, spokes: dark });
  const updateContact = motorContact(car, tyres, .875, 1.46, 2.34);
  car.traverse(node => {
    if (node instanceof THREE.Mesh) {
      const material = node.material as THREE.Material;
      node.name = `${node.parent?.name}/${material.name || material.type}`;
      if (material === glass || material === roofGlass) node.userData.kind = 'glazing';
    }
  });
  // Stable identities are registered once. Expanded local door bounds contain
  // its actual tapered window, while keeping the declared footprint unchanged.
  return bindVillaRoadVehicleRig<VillaActivityState & { driving?: VillaDrivingState }, { x: number; z: number; yaw: number; steering?: number; speed?: number; handbrake?: boolean }>({
    root: car,
    parts,
    wheelRotor: wheel.root,
    localBody: new THREE.Box3(new THREE.Vector3(-.96, 0, -2.36), new THREE.Vector3(.96, 1.48, 2.36)),
    initialBody: VILLA_CAR.body,
    homeBodyOverride: { x: VILLA_CAR.center.x, z: VILLA_CAR.center.z, body: VILLA_CAR.body },
    doors: [
      { root: doorPivot, bounds: new THREE.Box3(new THREE.Vector3(-.23, .245, -1.205), new THREE.Vector3(.011, 1.455, .013)), driver: true },
      { root: passengerPivot, bounds: new THREE.Box3(new THREE.Vector3(-.011, .245, -1.205), new THREE.Vector3(.23, 1.455, .013)), driver: false },
    ],
    openAngle: -villaRoadDoorHinge(parts.id, false).angle,
    maxSteer: .56,
    brakeLight: taillight,
    fallbackPose: { x: VILLA_CAR.center.x, z: VILLA_CAR.center.z, yaw: 0, steering: 0, speed: 0 },
    selectPose: state => state.driving,
    isDoorOpen: state => state.carDoorOpen,
    registerColliders: registerVillaVehicleColliders,
    updateContact,
    updateCockpit: pose => {
      bridge.moveMap(pose.x, pose.z, pose.yaw);
      return bridge.readSpeed(pose.speed ?? 0,pose.handbrake);
    },
  });
}
