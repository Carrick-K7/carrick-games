import { VILLA_ROAD_SPECS, VILLA_ROAD_VEHICLES, type VillaRoadVehicle } from './villaFleet.js';
import { createVillaScooter, villaScooterPoseBlocked, villaScooterSafeExit } from './villaScooter.js';
import { PLAYER_RADIUS, VILLA_ENTRANCE, VILLA_SPAWN, type VillaPosition } from './villaWorld.js';
import type { VillaScene, VillaSceneState } from './villaScene.js';
import type { VillaDrivingPose } from './villaDriving.js';

type ParkingState = VillaSceneState & Required<Pick<VillaSceneState, 'pickup'|'suv'|'roadster'|'cabriolet'>>;
type Id = VillaRoadVehicle | 'scooter';
const ids = [...VILLA_ROAD_VEHICLES, 'scooter'] as const;
export const parkingKey = (id: Id) => 'carrick:villa:park:v1:' + id;
const origin = (id: Id) => id === 'scooter' ? createVillaScooter() : VILLA_ROAD_SPECS[id].create();
const vehicle = (state: ParkingState, id: Id) => id === 'scooter' ? state.scooter : VILLA_ROAD_SPECS[id].getState(state);
const nearBay = (a: VillaDrivingPose, b: VillaDrivingPose) =>
  Math.hypot(a.x - b.x, a.z - b.z) < .03 && Math.cos(a.yaw - b.yaw) > .9999;

export function readParkingPose(data: string | null): VillaDrivingPose | null {
  if (!data || data.length > 200) return null;
  try {
    const { x, z, yaw } = JSON.parse(data);
    if (![x,z,yaw].every(Number.isFinite) || Math.max(Math.abs(x), Math.abs(z)) > 20000 || Math.abs(yaw) > Math.PI + .001) return null;
    return {x,z,yaw};
  } catch { return null; }
}

/** Save one vehicle on the successful stop event. A background tab, a menu
 * pause or a blocked exit must never overwrite the last real parking spot. */
export function rememberParking(state: ParkingState, id: Id): boolean {
  const pose = vehicle(state,id);
  if (Math.abs(pose.speed) > .12) return false;
  const {x,z} = pose, yaw = Math.atan2(Math.sin(pose.yaw),Math.cos(pose.yaw));
  if (![x,z,yaw].every(Number.isFinite)) return false;
  try {
    if (nearBay(pose,origin(id))) window.localStorage.removeItem(parkingKey(id));
    else window.localStorage.setItem(parkingKey(id),JSON.stringify({x,z,yaw}));
    return true;
  } catch { return false; }
}

export function awayFromBays(state: ParkingState): boolean {
  return ids.some(id => id !== state.seated && !nearBay(vehicle(state,id), origin(id)));
}

/** Recheck at the current terrain and all live colliders. Resolve dependencies
 * in passes, e.g. when the pickup has moved out of the sedan's destination. */
export function placeParkedVehicles(scene: VillaScene, state: ParkingState, time: number, returnToBays?: VillaPosition) {
  const pending = new Map<Id,VillaDrivingPose>();
  for (const id of ids) {
    if (state.seated === id || Math.abs(vehicle(state,id).speed) > .12) continue;
    try {
      const target = returnToBays ? origin(id) : readParkingPose(window.localStorage.getItem(parkingKey(id)));
      if (target && !nearBay(vehicle(state,id),target)) pending.set(id,target);
    } catch { /* Preferences are optional. */ }
  }
  const avoid = [VILLA_ENTRANCE, VILLA_SPAWN, ...(returnToBays ? [returnToBays] : [])].map(p => ({
    minX:p.x-PLAYER_RADIUS,maxX:p.x+PLAYER_RADIUS,minZ:p.z-PLAYER_RADIUS,maxZ:p.z+PLAYER_RADIUS,minY:p.y,maxY:p.y+1.8,
  }));
  let progress = true;
  while (pending.size && progress) {
    progress = false;
    for (const [id,pose] of pending) {
      const fresh = { ...origin(id), x:pose.x, z:pose.z, yaw:pose.yaw };
      if (id === 'scooter') {
        const obstacles = [...scene.scooterObstacles,...avoid];
        if (villaScooterPoseBlocked(fresh,obstacles) || !villaScooterSafeExit(fresh,obstacles)) continue;
        state.scooter = fresh;
      } else {
        const spec = VILLA_ROAD_SPECS[id], obstacles = [...spec.getObstacles(scene),...avoid];
        if (spec.blocked(fresh,obstacles) || !spec.safeExit(fresh,obstacles)) continue;
        spec.setDoorOpen(state,false);
        spec.setState(state,fresh);
      }
      scene.updateActivities(time,state);
      pending.delete(id);
      progress = true;
      if (returnToBays) rememberParking(state,id);
    }
  }
  return pending.size;
}
