import type { VillaRide } from './villaSuspension.js';
import { Euler, Quaternion, Vector3 } from 'three';
import { villaTerrainOrientation } from './villaEstateLayout.js';
import type { VillaDrivingPose } from './villaDriving.js';
import type { VillaRoadVehicle } from './villaFleet.js';
import { VILLA_SCOOTER, villaMotorcycleLean, type VillaScooterState } from './villaScooter.js';

/** Optical points inside the real trimmed seats. These are NOT the ground-level interaction/exit anchors. */
export const VILLA_ROAD_SIGHT = {
  car:    { x: .43, y: 1.225, z: -.012, pitch: -.090 },
  pickup: { x: .52, y: 1.660, z:  .155, pitch: -.163 },
  roadster:{x:.41,y:1.065,z:-.15,pitch:-.081},
  cabriolet:{x:.41,y:1.093,z:-.15,pitch:-.093},
  suv:    { x: .52, y: 1.495, z: -.195, pitch: -.134 },
} as const;

/** Automatic drive has no separately selectable neutral. At rest it remains in D unless parked with the brake.
 * A handbrake application at speed is a brake, not a shift to P in a moving car. */
export function villaRoadGear(speed:number, handbrake=false):'D'|'R'|'P' {
  return handbrake && Math.abs(speed)<=.05 ? 'P' : speed<-.05 ? 'R' : 'D';
}

const angles=new Euler(0,0,0,'YXZ'),chassis=new Quaternion(),head=new Quaternion(),eye=new Vector3();
/** Free look is relative to the chassis, including on banked roads. In particular eyeHeight cannot be added
 * to world Y: it would put the driver's head on the downhill side of the seat, behind a different spoke. */
export function villaRoadView(id:VillaRoadVehicle, pose:VillaDrivingPose, yaw:number, pitch:number,ride?:VillaRide) {
  const s=VILLA_ROAD_SIGHT[id], road=villaTerrainOrientation(pose.x,pose.z,pose.yaw);
  chassis.setFromEuler(angles.set(road.pitch,pose.yaw,road.roll,'YXZ'));
  eye.set(s.x,s.y,s.z);
  if(ride){
    // The seat is rigidly mounted to the sprung cabin. Head stabilization
    // damps body motion without rolling the horizon over a bank twice.
    eye.applyEuler(angles.set(ride.pitch.angle,0,ride.roll.angle,'YXZ'));
    eye.y+=ride.heave.angle;
  }
  eye.applyQuaternion(chassis);
  if(ride)chassis.multiply(head.setFromEuler(angles.set(ride.pitch.angle*.53,0,ride.roll.angle*.38,'YXZ')));
  head.setFromEuler(angles.set(pitch,yaw-pose.yaw,0,'YXZ')).premultiply(chassis);
  angles.setFromQuaternion(head,'YXZ');
  return {x:pose.x+eye.x,y:road.y+eye.y,z:pose.z+eye.z,eyeHeight:0,yaw:angles.y,pitch:angles.x,roll:angles.z,fov:64};
}

/** The rider moves with the bike but keeps their head closer to level than
 * the fairing. Compose with the road slope before applying free look. */
export function villaMotorcycleView(pose: VillaScooterState, yaw: number, pitch: number) {
  const road = villaTerrainOrientation(pose.x, pose.z, pose.yaw);
  const bank = villaMotorcycleLean(pose);
  chassis.setFromEuler(angles.set(road.pitch, pose.yaw, road.roll, 'YXZ'));
  eye.set(-.91 * Math.sin(bank), VILLA_SCOOTER.eyeHeight - .91 * (1 - Math.cos(bank)), -.104).applyQuaternion(chassis);
  chassis.setFromEuler(angles.set(road.pitch, pose.yaw, road.roll + bank * .24, 'YXZ'));
  head.setFromEuler(angles.set(pitch, yaw - pose.yaw, 0, 'YXZ')).premultiply(chassis);
  angles.setFromQuaternion(head, 'YXZ');
  return { x: pose.x + eye.x, y: road.y + eye.y, z: pose.z + eye.z, eyeHeight: 0,
    yaw: angles.y, pitch: angles.x, roll: angles.z, fov: 72 };
}
