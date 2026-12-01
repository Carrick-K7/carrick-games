import * as THREE from 'three';
import { addVillaAlpineRange } from './villaAlpineRetreatRange.js';
import { addVillaPineGroves } from './villaAlpineRetreatPines.js';
import { addVillaPineSquirrels } from './villaAlpineRetreatSquirrels.js';
import { addVillaStreamFish } from './villaStreamFish.js';
import { villaTerrainGroundHeight } from './villaEstateLayout.js';
import type { VillaHomeState } from './villaHome.js';
import type { VillaPosition } from './villaWorld.js';

function view(x:number,y:number,z:number,eyeHeight:number,tx:number,ty:number,tz:number){
  return {x,y,z,eyeHeight,yaw:Math.atan2(x-tx,z-tz),pitch:Math.atan2(ty-y-eyeHeight,Math.hypot(tx-x,tz-z))};
}
/** Ordinary cameras, in public walking coordinates (y is support, not eye).
 * The crouched frames use Villa's real 90cm stance, no telephoto FOV. */
export const VILLA_ALPINE_VIEWS={
  terrace:view(-9.8,7.2,-15.8,1.65,-99,82,-505),
  scenicFlight:view(82,84,20,0,-112,122,-512),
  brookPines:view(-4.6,0,-44.2,1.65,-20.4,3.15,-50.5),
  squirrel:view(-13.52,0,-45.16,.90,-12.05,.51,-47.25),
  bridgeFish:view(1.86,.08,-40.12,1.65,4.59,-.29,-36.86),
  downstreamFish:view(19.62,villaTerrainGroundHeight(19.62,-33),-33,.90,19.50,-.29,-35.15),
} as const;

/** One controller per live Villa (including the security/render preparation
 * path). No async work, timers, lights, readbacks or texture uploads per frame.
 * Scene teardown owns the meshes, materials and local pine atlas. */
export function createVillaAlpineRetreat(parent:THREE.Object3D){
  const root=new THREE.Group();root.name='villa-alpine-retreat';parent.add(root);
  const fixed=new THREE.Group();fixed.name='villa-alpine-static';root.add(fixed);
  const wildlife=new THREE.Group();wildlife.name='villa-alpine-wildlife';wildlife.userData.animated=true;root.add(wildlife);
  const range=addVillaAlpineRange(fixed),colliders=addVillaPineGroves(fixed);
  const squirrels=addVillaPineSquirrels(wildlife),fish=addVillaStreamFish(wildlife);
  return {root,colliders,update(time:number,home:Pick<VillaHomeState,'rain'|'darkness'>,eye?:VillaPosition){
    range.update(home);squirrels.update(time,eye);fish.update(time,eye);
  }};
}
