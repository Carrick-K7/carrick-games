import * as THREE from 'three';
import { createVillaFlight, type VillaFlightState } from './villaFlight.js';
import { createExecutiveCabin } from './villaExecutiveCabin.js';
import { VILLA_EXECUTIVE_JET as D } from './villaExecutiveJetModelDatums.js';
import { executiveJetPressureStock } from './villaExecutiveJetShell.js';
import { executiveJetFlyingSurfaces, executiveJetPowerplants } from './villaExecutiveJetShellFlyingSurfaces.js';
import { executiveJetGear, executiveJetStair } from './villaExecutiveJetModelMechanics.js';
import { executiveJetCollisions } from './villaExecutiveJetModelCollisions.js';
import { JetRig, JetStock, clamp, ease } from './villaExecutiveJetModelStock.js';

/** Original Skylark executive jet. Call ONCE on approaching the airport, not on
 * entry to the estate. The caller owns distance gating, registration of the
 * stable collider refs and removal via dispose(). No timers, loads, cameras,
 * lights, environment maps or extra render passes. Local -Z forward, tyres y=0.
 * doorOpen is physical travel 0=locked, 1=deployed; night is the host's 0..1.
 * The six-batch occupied interior stays real and visible through its openings. */
export function createVillaExecutiveJetModel(parent: THREE.Object3D) {
  const root = new THREE.Group(); root.name = 'villa-executive-jet'; root.userData.displayName = '云雀公务机 / Skylark';
  const finish = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .43, metalness: .15 });
  finish.name = 'Skylark / ivory lacquer, spruce, copper and machine stock';
  const tint = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xc5dbd9, transparent: true, opacity: .174,
    metalness: .11, roughness: .16, side: THREE.DoubleSide, depthWrite: false });
  tint.name = 'Skylark / laminated cabin and flight glazing'; tint.forceSinglePass = true;
  const fixed = new JetStock(), glass = new JetStock(), rig = new JetRig(), sill = D.door.sill;
  const door = rig.hinge('entry-door', [sill.x, sill.y, sill.z]);
  executiveJetPressureStock(fixed, glass, rig.stock(door)); fixed.mark('pressure-shell', 0, 0);
  const v0 = fixed.positions.length / 3, t0 = fixed.indices.length / 3;
  const controls = executiveJetFlyingSurfaces(fixed, rig); fixed.mark('wings-and-tail', v0, t0);
  const fans = executiveJetPowerplants(fixed, rig), gear = executiveJetGear(fixed, rig), stair = executiveJetStair(fixed, rig, door);
  const hull = new THREE.Mesh(fixed.finish(), finish); hull.name = 'skylark-pressure-airframe'; hull.castShadow = hull.receiveShadow = true;
  const panes = new THREE.Mesh(glass.finish(), tint); panes.name = 'skylark-clear-glazing';
  const moving = new THREE.SkinnedMesh(rig.moving.finish(), finish); moving.name = 'skylark-mechanisms'; moving.receiveShadow = true;
  root.add(hull, panes, moving); moving.add(...rig.roots);
  const skeleton = new THREE.Skeleton(rig.bones); moving.bind(skeleton);
  // Includes the open tread carriage and displaced elevator/tip edges in any
  // pose. No per-frame skinned-vertex traverse to compute shadow/cull bounds.
  moving.boundingBox = moving.geometry.boundingBox!.clone().expandByScalar(.45);
  moving.boundingSphere = moving.boundingBox.getBoundingSphere(new THREE.Sphere());
  moving.geometry.addEventListener('dispose', () => skeleton.dispose());
  const cabin = createExecutiveCabin(); root.add(cabin.root); parent.add(root);
  const collisions = executiveJetCollisions(root, hull, moving, door, gear.struts, stair.rails);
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
      gear.struts[0].rotation.x = fold * 1.94;
      gear.struts[1].rotation.z = fold * 1.71; gear.struts[2].rotation.z = -fold * 1.71;
      for (const d of gear.bayDoors) d.bone.rotation.z = d.sign * (1 - ease((retract - .78) / .22)) * (.62 + .63 * ease(retract / .22));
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
  update(createVillaFlight('skylark'));
  const dispose = () => {
    if (disposed) return; disposed = true; root.removeFromParent(); cabin.dispose();
    hull.geometry.dispose(); moving.geometry.dispose(); panes.geometry.dispose(); finish.dispose(); tint.dispose(); root.clear();
  };
  return { root, colliders: collisions.colliders, collisionParts: collisions.parts, update, dispose };
}
