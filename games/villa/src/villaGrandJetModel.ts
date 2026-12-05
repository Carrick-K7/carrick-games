import * as THREE from 'three';
import type { VillaFlightState } from './villaFlight.js';
import { createGrandJetCabin } from './villaGrandJetCabin.js';
import { VILLA_GRAND_JET as D } from './villaGrandJetModelDatums.js';
import { grandJetPressureStock } from './villaGrandJetModelShell.js';
import { grandJetFlyingSurfaces, grandJetPowerplants } from './villaGrandJetModelFlyingSurfaces.js';
import { grandJetGear, grandJetStair } from './villaGrandJetModelMechanics.js';
import { grandJetCollisions } from './villaGrandJetModelCollisions.js';
import { GrandJetRig, JetStock, clamp, ease } from './villaGrandJetModelStock.js';

/** Rendering budget for the Grand Jet. These are COUNTS of CPU triangles,
 * draws, materials and textures - never a performance figure.
 *
 * The Skylark in the same renderer is the measured reference: 33 546 exterior
 * triangles in three draws with six materials and no textures, and a 52 253
 * triangle interior in six draws with no lights and no textures.
 *
 * The hard ceiling is that reference scaled by the agreed limits (exterior
 * x 2.2, interior x 2.0). The derived target is what the drawing was
 * planned against, from the measured drivers below: the Grand Jet's pressure
 * body carries 1.956 times the Skylark's lateral area (218.50 m2 against
 * 111.73 m2), 2.420 times its wing planform (129.0 m2 against 53.3 m2), and
 * its cabin 2.335 times the interior surface (227.1 m2 against 97.2 m2) with
 * eight club seats instead of ten. Each part scales with its own driver and
 * the mechanisms (eight treads, forty-four fan blades, seventeen control
 * surfaces, eight bay doors) are counted as authored rather than scaled.
 *
 * shell: pressure shell 16 508 x 1.956 + wings/tail 2 508 x 2.420 +
 *        nacelles 2 868 x 1.09 + mechanisms ~12 400  = 53 900  ~ 55 000
 * cabin: lining and seats 33 653 x 1.73 + joinery 17 502 x 1.63 +
 *        light sources 144 x 1.25 + avionics 954 x 1.33 = 88 200  ~ 88 000
 *
 * Measured result: 39 536 exterior triangles (72% of the derived target, 54%
 * of the ceiling) and 63 655 cabin triangles (72% of the derived target, 61%
 * of the ceiling), with no texture and no lamp anywhere.
 */
export const VILLA_GRAND_JET_BUDGET = {
  /** The measured Skylark reference this budget is derived from. */
  reference: { shellTriangles: 33546, cabinTriangles: 52253, shellMeshes: 3, cabinMeshes: 6, shellMaterials: 6 },
  /** Hard ceiling: the reference scaled by the agreed limits. */
  shellTriangles: 73801,
  cabinTriangles: 104506,
  /** The derived target the drawing was planned against. */
  derivedShellTriangles: 55000,
  derivedCabinTriangles: 88000,
  /** Draw, material, texture and lamp ceilings for the whole model root. */
  shellMeshes: 9,
  cabinMeshes: 6,
  shellMaterials: 6,
  shellTextures: 0,
  cabinTextures: 0,
  cabinLights: 0,
} as const;

/** Grand Jet: a Gulfstream G650ER class large-cabin business jet. Call ONCE on
 * approaching the airport, not on entry to the estate. The caller owns
 * distance gating, registration of the stable collider refs and removal via
 * dispose(). No timers, loads, cameras, lights, environment maps or extra
 * render passes. Local -Z forward, tyres y=0.
 * doorOpen is physical travel 0=locked, 1=deployed; night is the host's 0..1.
 * The occupied interior stays real and visible through its openings.
 * The flight state is supplied by the caller: this module never creates one. */
export function createVillaGrandJetModel(parent: THREE.Object3D, initial: VillaFlightState) {
  const root = new THREE.Group(); root.name = 'villa-grand-jet'; root.userData.displayName = '湾流级公务机 / Grand Jet';
  const finish = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .43, metalness: .15 });
  finish.name = 'Grand Jet / ivory lacquer, spruce, copper and machine stock';
  const tint = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xc5dbd9, transparent: true, opacity: .174,
    metalness: .11, roughness: .16, side: THREE.DoubleSide, depthWrite: false });
  tint.name = 'Grand Jet / laminated cabin and flight glazing'; tint.forceSinglePass = true;
  const fixed = new JetStock(), glass = new JetStock(), rig = new GrandJetRig(), sill = D.door.sill;
  const door = rig.hinge('entry-door', [sill.x, sill.y, sill.z]);
  grandJetPressureStock(fixed, glass, rig.stock(door)); fixed.mark('pressure-shell', 0, 0);
  const v0 = fixed.positions.length / 3, t0 = fixed.indices.length / 3;
  const controls = grandJetFlyingSurfaces(fixed, rig); fixed.mark('wings-and-tail', v0, t0);
  const fans = grandJetPowerplants(fixed, rig), gear = grandJetGear(fixed, rig), stair = grandJetStair(fixed, rig, door);
  const hull = new THREE.Mesh(fixed.finish(), finish); hull.name = 'grandjet-pressure-airframe'; hull.castShadow = hull.receiveShadow = true;
  const panes = new THREE.Mesh(glass.finish(), tint); panes.name = 'grandjet-clear-glazing';
  const moving = new THREE.SkinnedMesh(rig.moving.finish(), finish); moving.name = 'grandjet-mechanisms'; moving.receiveShadow = true;
  root.add(hull, panes, moving); moving.add(...rig.roots);
  const skeleton = new THREE.Skeleton(rig.bones); moving.bind(skeleton);
  // Includes the open tread carriage and displaced elevator/tip edges in any
  // pose. No per-frame skinned-vertex traverse to compute shadow/cull bounds.
  moving.boundingBox = moving.geometry.boundingBox!.clone().expandByScalar(.45);
  moving.boundingSphere = moving.boundingBox.getBoundingSphere(new THREE.Sphere());
  moving.geometry.addEventListener('dispose', () => skeleton.dispose());
  const cabin = createGrandJetCabin(); root.add(cabin.root); parent.add(root);
  const collisions = grandJetCollisions(root, hull, moving, door, gear.struts, stair.rails);
  let previousDoor = NaN, previousGear = NaN, lastSpeed = NaN, lastGround = NaN, lastNight = NaN, disposed = false;
  const update = (s: VillaFlightState, doorOpen = 0, night = 0, _occupied = false) => {
    if (disposed) return;
    const opening = clamp(Number.isFinite(doorOpen) ? doorOpen : 0), down = clamp(s.gearExtension);
    const place = !Number.isFinite(previousGear) || root.position.x !== s.x || root.position.y !== s.y || root.position.z !== s.z ||
      root.rotation.x !== s.pitch || root.rotation.y !== -s.heading || root.rotation.z !== -s.bank;
    if (place) { root.position.set(s.x, s.y, s.z); root.rotation.set(s.pitch, -s.heading, -s.bank, 'YXZ'); }
    const gearChanged = down !== previousGear, doorChanged = opening !== previousDoor;
    if (doorChanged) stair.update(opening);
    if (gearChanged) {
      const retract = 1 - down, fold = ease((retract - .06) / .88);
      gear.struts[0].rotation.x = fold * 1.41318;
      gear.struts[1].rotation.z = fold * 1.744; gear.struts[2].rotation.z = -fold * 1.744;
      for (const d of gear.bayDoors) d.bone.rotation.z = d.sign * (1 - ease((retract - .78) / .22)) * (.62 + .63 * ease(retract / .22));
      for (const h of gear.hatches) h.rotation.x = (1 - ease((retract - .78) / .22)) * .95;
    }
    gear.wheels[0].rotation.set(-s.noseWheelAngle, -s.steer * .48 * down, 0, 'YXZ');
    gear.wheels[1].rotation.x = gear.wheels[2].rotation.x = -s.wheelAngle;
    fans[0].rotation.z = s.fanAngle; fans[1].rotation.z = s.fanAngle + .19;
    for (const h of controls.ailerons) h.bone.quaternion.setFromAxisAngle(h.axis, -s.stickBank * .34);
    for (const h of controls.elevators) h.bone.quaternion.setFromAxisAngle(h.axis, -h.sign * s.stickPitch * .32);
    const flap = .51 * down * clamp(s.speed / 24);
    for (const h of controls.flaps) h.bone.quaternion.setFromAxisAngle(h.axis, h.sign * flap);
    controls.rudder.quaternion.setFromAxisAngle(controls.rudderAxis, s.stickBank * .27);
    if (place || gearChanged || doorChanged) {
      root.updateWorldMatrix(true, true); collisions.update(place, doorChanged, gearChanged, opening);
    }
    if (place || lastSpeed !== s.speed || lastGround !== s.groundY || night !== lastNight) cabin.update(s, night);
    lastSpeed = s.speed; lastGround = s.groundY; lastNight = night; previousGear = down; previousDoor = opening;
  };
  update(initial);
  const dispose = () => {
    if (disposed) return; disposed = true; root.removeFromParent(); cabin.dispose();
    hull.geometry.dispose(); moving.geometry.dispose(); panes.geometry.dispose(); finish.dispose(); tint.dispose(); root.clear();
  };
  return { root, colliders: collisions.colliders, collisionParts: collisions.parts, update, dispose };
}
