import * as THREE from 'three';
import { registerVillaFinish } from './villaCollectionBindings.js';
import { batchRoadPanels } from './villaRoadPanelsBatch.js';
import { fitRoadRearDoors, fitRoadSash } from './villaRoadPanelsDoors.js';
import { fitRoadBonnet, fitRoadHatch } from './villaRoadPanelsLids.js';
import { VillaRoadParts } from './villaRoadPanelsRig.js';
import { villaRoadDoorHinge } from './villaRoadPanels.js';
import { VillaModelBuilder, villaMaterial } from './villaModel.js';
import { createVillaSuv, registerVillaSuvColliders, VILLA_SUV, VILLA_SUV_LIMITS, type VillaSuvState } from './villaSuv.js';
import { coachCanopy, coachCoolingFins, coachFasciaPatch, coachGlass, coachHull, coachHeadlamp, coachLine, coachMix, coachPanel, coachSheet, coachHatch, coachWheels } from './villaCoachwork.js';
import { finishCoachPaint, motorContact } from './villaMotorFinish.js';

import { cupConsole, doorMirror, trimDoor } from './villaVehicleTrim.js';
import { saddleCascade, stowedShade } from './villaCockpitArchitecture.js';
import { steeringLeather, trimSteeringWheel } from './villaCabinWheel.js';
import { trimmedSeat, finishCabinStock } from './villaCockpitUpholstery.js';
import { bindVillaRoadVehicleRig, type VillaRoadModel, type VillaRoadVehicleDoorNode } from './villaVehicleRig.js';

/** Original grand-touring SUV: broad shoulders, substantial glazed cabin and a
 * gently falling tail. All panels are lofted skins, never a solid cabin block. */
export function createVillaSuvModel(parent: THREE.Object3D): VillaRoadModel<{ suv?: VillaSuvState; suvDoorOpen?: boolean }> {
  const root = new THREE.Group(); root.name = 'villa-suv'; root.userData = { kind: 'vehicle', style: 'coupe-suv', forward: '+Z', driverSide: '+X', hollowCabin: true }; parent.add(root);
  const parts = new VillaRoadParts('suv');
  const paint = new THREE.MeshPhysicalMaterial({ color: 0x344d67, metalness: .43, roughness: .205, clearcoat: 1, clearcoatRoughness: .104 });
  const dark = villaMaterial(0x1d262a, .63), rubber = villaMaterial(0x191d20, .91), metal = villaMaterial(0xc7d0d3, .35, .30);
  const leather = villaMaterial(0x42362e, .63), insert = villaMaterial(0x85705d, .72), stitch = villaMaterial(0xd6ac68, .8), wood = villaMaterial(0x82563c, .60);
  const glass = coachGlass(0x465e6c, .68);
  const headlight = new THREE.MeshPhysicalMaterial({ color: 0xcfdfdf, emissive: 0xb1cbce, emissiveIntensity: .50, roughness: .22, clearcoat: .94, clearcoatRoughness: .10 });
  const taillight = new THREE.MeshPhysicalMaterial({ color: 0x8e1c30, emissive: 0xa71e30, emissiveIntensity: .21, roughness: .28, clearcoat: .96, clearcoatRoughness: .11 });
  const screen = new THREE.MeshBasicMaterial({ color: 0x142a33 }), graphic = new THREE.MeshBasicMaterial({ color: 0x92c5cc });
  paint.name = 'gentian-clearcoat'; glass.name = 'coupe-suv-glazing'; leather.name = 'suv-saddle-leather';
  const body = new VillaModelBuilder(root, 'suv-body'), cabin = new VillaModelBuilder(root, 'suv-cabin'), glazing = new VillaModelBuilder(root, 'suv-glazing');
  const roofHeaders = new VillaModelBuilder(root, 'suv-roof-headers');
  const bronze=villaMaterial(0xb89969,.28,.55);
  for(const side of [-1,1]) {
    body.box(side*.925,.307,.06,.038,.034,1.89,metal,.009);
    for(const r of [.068,.054])body.cylinder(side*.128,.341,-2.406,r,r,r>.06?.088:.097,r>.06?metal:dark,[Math.PI/2,0,0],26);
  }
  const stocks = { paint, dark, metal, glass, skin: leather, insert };
  const axles = [-1.45, 1.45];
  const hull = coachHull([
    [-2.44, .79, .97], [-2.20, .91, 1.055], [-1.45, .955, 1.105], [-.65, .941, 1.10],
    [.4, .935, 1.105], [.92, .948, 1.10], [1.45, .955, 1.075], [2.13, .902, .985], [2.44, .76, .88],
  ], axles, .42, .437, .32, .046, { style: 'touring', hoodBase: .92, rearGlass: -2.08, front: .22, rear: .13 });
  const canopy = coachCanopy(hull, { frontBase: .92, rearBase: -2.08, front: [.13, .787, 1.661], rear: [-1.35, .799, 1.61], crown: .047 });
  for (const side of [-1, 1]) {
    hull.sides(body, paint, side, .92, 2.44);
    body.box(side * .869, .30, .01, .105, .085, 1.94, dark, .025);
  }
  fitRoadBonnet(parts, body, hull, stocks);
  fitRoadHatch(parts, body, hull, canopy, stocks, roofHeaders, cabin);
  const [grille, leftDuct, rightDuct, leftLamp, rightLamp] = hull.endPanel(body, paint, 2.44, [
    { rect: [-.58, .58, .19, .71], shape: 'grille', depth: .077, stock: dark },
    { rect: [-.61, -.975, .17, .52], shape: 'duct', depth: .105, stock: dark },
    { rect: [.61, .975, .17, .52], shape: 'duct', depth: .105, stock: dark },
    { rect: [-.39, -.996, .732, .992], shape: 'wing', depth: .034, stock: dark },
    { rect: [.39, .996, .732, .992], shape: 'wing', depth: .034, stock: dark },
  ]);
  coachHatch(body, hull, -2.44, paint, dark, metal, taillight, headlight, true);
  hull.arches(body, dark, dark);
  const tyres = coachWheels(body, { axles, x: .858, y: .42, radius: .407, width: .164, spokes: 5, design: 'split' }, rubber, dark, metal, bronze);
  body.box(0,.296,-.10,1.60,.064,4.08,dark,.020);
  // A compact shield grille, separated corner intakes and wraparound optical
  // housings articulate the nose. Every recess follows the sculpted bumper.
  coachCoolingFins(body, grille, false, 5, dark);
  // Broad horizontal blades and black outboard air curtains, with the
  // painted bumper tucked tightly against the lower lip.
  for(const v of [.19,.45,.71]){
    body.geometry(coachSheet(17,3,(u,w)=>grille(u,v+w*.082,.034+.025*Math.sin(w*Math.PI)),[0,0,1]),dark);
    coachLine(body,t=>grille(t,v+.055,.055),dark,.0075,14);
  }
  for(const side of [-1,1])coachLine(body,t=>grille(side<0?.04:.96,.015+.969*t,.061),dark,.013,6);
  const skid = coachFasciaPatch(body, hull, 2.44, -.61, .61, .08, .17, metal, .006);
  coachLine(body, t => skid(t, .02, .002), dark, .005, 20);
  for (const side of [-1, 1]) {
    const duct = side < 0 ? leftDuct : rightDuct;
    // A stiff turned vane bridges each real air curtain, ahead of the back wall.
    body.geometry(coachSheet(9, 3, (u, v) => duct(u, .37 + .11 * u + .065 * v, .042 + .013 * Math.sin(v * Math.PI)), [0, 0, 1]), metal);
    coachHeadlamp(body, side < 0 ? leftLamp : rightLamp, metal, headlight, 'touring');
  }
  coachFasciaPatch(body, hull, -2.44, -.93, .93, .09, .27, dark, .007);
  coachFasciaPatch(body, hull, -2.44, -.54, .54, .09, .15, metal, .011);
  // The same coloured lacquer over a darker fixed carbon substrate. Its
  // separate shell lets the roof keep the clearcoat of every selected finish.
  const carbon = new VillaModelBuilder(root, 'suv-fixed-carbon-roof');
  coachPanel(carbon, canopy.roof, paint, [0, 1, 0], [0, -.038, 0], 28, 15);
  carbon.finish();
  cabin.geometry(coachSheet(24, 12, (u, v) => { const p = canopy.roof(u, v); p[1] -= .042; return p; }, [0, -1, 0]), stitch);
  for (const side of [-1, 1]) stowedShade(cabin, canopy.roof, side, stitch, insert);
  canopy.windPane(glazing, glass, true, 9);
  for (const side of [-1, 1]) {
    coachLine(body, t => canopy.window(side, -.62, t), dark, .028, 12);
    coachLine(roofHeaders, t => canopy.window(side, -1.48, t), paint, .033, 12);
    // Roof rails sit inside the declared 1.72m envelope, not on spacers above it.
    coachLine(body, t => { const p = canopy.roof(side > 0 ? .92 : .08, coachMix(.12, .82, t)); p[1] += .010; return p; }, metal, .009);
  }
  // Entire lower cabin is enclosed: wheel/road triangles cannot leak into the
  // first-person footwell. The shell above the belt remains genuinely hollow.
  cabin.box(0, .367, -.43, 1.75, .06, 2.86, dark, .018);
  cabin.box(0, .715, .897, 1.76, .69, .065, dark, .014);
  cabin.box(0, .67, -1.72, 1.68, .57, .06, dark, .014);
  for (const side of [-1, 1]) {
    // Leave clearance behind the stamped waist even with the driver leaf shut.
    cabin.box(side * .844, .655, .68, .05, .54, .43, dark, .012);
    cabin.box(side * .52, .407, .39, .53, .016, .63, rubber, .016);
    trimmedSeat(cabin, 'saddle', side * .52, .662, -.26, .575, .55, leather, insert, dark, stitch);
    cabin.beam([side * .84, 1.41, -.66], [side * .79, .66, -.72], .011, dark, 6);
    trimmedSeat(cabin, 'saddle', side * .47, .638, -1.24, .57, .46, leather, insert, dark, stitch, true);
  }
  cabin.box(0, .64, -1.28, .39, .13, .47, leather, .035);
  cabin.box(0, .925, -1.54, .38, .44, .10, leather, .035);
  const updateInstruments=saddleCascade(cabin,{skin:leather,insert,dark,rubber,metal,wood,thread:stitch,glass:screen,ink:graphic});
  cupConsole(cabin,-.055,.95,.29,.40,1.011,[-.07,.085],dark,wood,rubber,metal);
  for (const [x, w] of [[.44, .11], [.61, .08]] as const) cabin.box(x, .58, .827, w, .13, .024, metal, .006);
  cabin.beam([0, 1.674, .12], [0, 1.51, .37], .010, dark);
  cabin.box(0, 1.492, .375, .25, .07, .031, dark, .011);
  cabin.box(0, 1.492, .357, .222, .052, .004, metal, .004);
  // Only the local rotor turns. The tilted shaft and saddle-wrapped wheel remain full-size.
  const shaftTilt = Math.atan2(.22, .26), shaftLength = Math.hypot(.22, .26);
  const steering = new VillaModelBuilder(root, 'suv-steering-column');
  steering.root.position.set(.52, 1.024, .385); steering.root.rotation.x = shaftTilt;
  steering.root.userData = { kind: 'steering', driverSide: '+X', shaftTilt };
  steering.beam([0, 0, shaftLength], [0, 0, .025], .033, dark);
  cabin.beam([.52,.804,.645],[.52,.71,.89],.030,dark); // lower universal joint into the firewall
  const wheel = new VillaModelBuilder(steering.root, 'suv-steering-wheel');
  const grip = steeringLeather(leather.color);
  trimSteeringWheel(wheel,'touring',.19,grip,dark,metal);
  for (const x of [-.12, .12]) wheel.box(x, .04, .04, .03, .06, .01, metal, .002);
  const wheelMarker = new THREE.Object3D(); wheelMarker.name = 'suv-wheel-top-marker'; wheelMarker.position.set(0, .19, 0); wheel.root.add(wheelMarker);
  wheel.root.userData = { localAxis: 'z', steeringRatio: 4.5, rightInputClockwiseFromSeat: true }; steering.finish(); wheel.finish();
  const doors: VillaRoadVehicleDoorNode[] = [];
  for (const side of [1, -1]) {
    const pivot = new THREE.Group(); pivot.name = side === 1 ? 'suv-driver-door' : 'suv-passenger-door'; pivot.position.set(side * .99, 0, 1.05); pivot.userData = { animated: true, side, hinge: [side * .99, 0, 1.05] }; root.add(pivot);
    const door = new VillaModelBuilder(pivot, `suv-door-${side}`);
    door.at(-side * .99, 0, -1.05, 0, () => {
      hull.sides(door, paint, side, -.62, .92); canopy.pane(door, glass, side, -.62, .92);
      fitRoadSash(door, canopy, side, -.62, .92, dark);
      coachLine(door, t => canopy.window(side, coachMix(-.62, .92, t), 0), metal, .008);
      for (const z of [-.62, .92]) coachLine(door, t => hull.side(side, z, t), dark, .003, 12);
      trimDoor(door,hull,side,'touring',-.597,.893,.485,1.077,leather,insert,dark,metal,wood);
      door.box(side * .945, 1.005, -.43, .017, .025, .158, metal, .005);
      doorMirror(door,side,[.887,1.24,.70],[.950,1.30,.78],.076,.089,.170,'touring',paint,dark,metal);
    });
    door.finish();
    parts.door(pivot, glass, canopy, side);
    // Expanded upward with the refitted cabin. Same collider objects/hinges and
    // driver-only operation; bounds now contain the actual complete door leaf.
    doors.push({ root: pivot, bounds: new THREE.Box3(new THREE.Vector3(side === 1 ? -.23 : -.012, .28, -1.69), new THREE.Vector3(side === 1 ? .012 : .23, 1.70, .015)), driver: side === 1 });
  }
  fitRoadRearDoors(parts, body, cabin, glazing, hull, canopy, stocks);
  for (const builder of [body, cabin, glazing, roofHeaders]) builder.finish();
  finishCabinStock(root, 'saddle', wood, insert);
  finishCoachPaint(root, paint, axles, .42, grip);
  for (const mesh of carbon.root.children) if (mesh instanceof THREE.Mesh) {
    const tint = mesh.geometry.getAttribute('color');
    for (let i = 0; i < tint.count; i++) tint.setXYZ(i, .185, .198, .206);
  }
  batchRoadPanels(parts, body.root, cabin.root, glazing.root);
  registerVillaFinish(root, { paint, skin: leather, insert, tyres, spokes: bronze });
  return bindVillaRoadVehicleRig<{ suv?: VillaSuvState; suvDoorOpen?: boolean }, VillaSuvState>({
    root,
    parts,
    wheelRotor: wheel.root,
    localBody: new THREE.Box3(new THREE.Vector3(-VILLA_SUV_LIMITS.halfWidth, 0, -VILLA_SUV_LIMITS.halfLength), new THREE.Vector3(VILLA_SUV_LIMITS.halfWidth, VILLA_SUV_LIMITS.height, VILLA_SUV_LIMITS.halfLength)),
    initialBody: VILLA_SUV.body,
    doors,
    openAngle: -villaRoadDoorHinge(parts.id, false).angle,
    maxSteer: .55,
    brakeLight: taillight,
    fallbackPose: createVillaSuv(),
    selectPose: state => state.suv,
    isDoorOpen: state => Boolean(state.suvDoorOpen),
    registerColliders: registerVillaSuvColliders,
    updateContact: motorContact(root, tyres, .858, 1.45, 2.44),
    updateCockpit: updateInstruments,
    seedState: {},
  });
}
