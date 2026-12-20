import { PLAYER_RADIUS, POOL, STAIR_HOLE, VILLA_WALL_COLLIDERS, VILLA_RAILS, type VillaCollider, type VillaPosition } from './villaWorld.js';
import { VILLA_ELEVATOR } from './villaElevator.js';
import { VILLA_ESTATE_BOUNDS, villaPondIntersectsPolygon, villaTerrainAnchor, villaTerrainBounds, villaTerrainHeight, villaTerrainOrientation, villaVehicleLandFits } from './villaEstateLayout.js';
import { villaVehicleGroundClear } from './villaDriving.js';
import { villaStreamIntersectsPolygon } from './villaStream.js';
import { VILLA_HANDLING, villaBrakeRate, villaManualSteering, villaManualSteerLimit, villaServiceBrake, type VillaDrivingInput } from './villaHandling.js';
import { southRailContact } from './villaSouthRoads.js';

/** Model front is +Z; yaw is the seated camera offset, as on the villa car. */
import { VILLA_SCOOTER } from './villaActivities.js';
export { VILLA_SCOOTER } from './villaActivities.js';
/** Keep the historical seat ID for the controls and save format. 820RR road
 * chassis, 120/70 and 190/55 on 17-inch rims. Backing up is at foot speed. */
export const VILLA_SCOOTER_LIMITS = {
  halfWidth: .48, halfLength: 1.055, height: 1.8, wheelbase: 1.42,
  wheelRadius: .30, rearRadius: .32, maxSpeed: 260 / 3.6, maxReverse: 1.45, maxSteer: 26 * Math.PI / 180,
};
export const VILLA_SCOOTER_BOUNDS = VILLA_ESTATE_BOUNDS;
export interface VillaScooterState {
  x: number; z: number; yaw: number; speed: number; steering: number;
  distance: number; contact: boolean; collisions: number; handbrake: boolean;
  /** Signed tyre travel; optional for compatibility with pre-reverse snapshots. */
  wheelTravel?: number;
  /** Actual roll, shared by the silhouette, collision check and rider's eye. */
  bank?: number;
  stoppingPedal?: number;
  braking?: boolean;
}
export type VillaScooterPose = Pick<VillaScooterState, 'x' | 'z' | 'yaw'> & Partial<Pick<VillaScooterState,'speed'|'steering'|'bank'>>;
export type VillaScooterInput = VillaDrivingInput;
const ownColliders = new WeakSet<VillaCollider>();
/** Separate ownership from the car: the two vehicles must collide with each other. */
export function registerVillaScooterColliders(colliders: readonly VillaCollider[]): void { colliders.forEach(c => ownColliders.add(c)); }
export function isVillaScooterCollider(collider: VillaCollider): boolean { return ownColliders.has(collider); }
export function createVillaScooter(): VillaScooterState {
  return { x: VILLA_SCOOTER.center.x, z: VILLA_SCOOTER.center.z, yaw: 0, speed: 0, steering: 0, distance: 0, contact: false, collisions: 0, handbrake: false };
}
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const finite = (n: number, fallback = 0) => Number.isFinite(n) ? n : fallback;
const validPose = (p: VillaScooterPose) => [p.x, p.z, p.yaw].every(Number.isFinite);
const transform = villaTerrainAnchor;

/** Low speeds are balanced upright. The chassis banks around the contact
 * line, so its inside mirror needs more clearance on a fast bend. */
function targetBank(speed: number, steering: number) {
  const accel = speed * speed * Math.tan(steering) / VILLA_SCOOTER_LIMITS.wheelbase;
  return clamp(.72 * Math.atan(accel / 9.81) * Math.min(1, speed / 6), -.62, .62);
}
export function villaMotorcycleLean(pose: VillaScooterPose): number {
  const speed = finite(pose.speed ?? 0);
  if (speed <= 0) return 0;
  return Number.isFinite(pose.bank) ? clamp(pose.bank!, -.62, .62) : targetBank(speed, finite(pose.steering ?? 0));
}
const width = (pose: VillaScooterPose) => VILLA_SCOOTER_LIMITS.halfWidth + .88 * Math.abs(Math.sin(villaMotorcycleLean(pose)));
export function villaScooterFootprint(pose: VillaScooterPose): VillaPosition[] {
  const w = width(pose), l = VILLA_SCOOTER_LIMITS.halfLength;
  return [transform(pose, -w, -l), transform(pose, w, -l), transform(pose, w, l), transform(pose, -w, l)];
}
/** Ground-level anchors: parent adds eyeHeight and pose.yaw + VILLA_SCOOTER.yaw.
 * Exits are candidates, not promises: select a fully clear side before dismounting.
 */
export function villaScooterAnchors(pose: VillaScooterPose) {
  const exits = [transform(pose, 1, -.23), transform(pose, -1, -.23)];
  return { seat: transform(pose, 0, -.23), exit: exits[0]!, exits, interaction: exits[0]!,
    body: villaTerrainBounds(pose, width(pose), VILLA_SCOOTER_LIMITS.halfLength, 1.4) satisfies VillaCollider };
}
/** These ground hazards are blocked even when the caller omits decorative colliders. */
const VILLA_SCOOTER_FIXED_COLLIDERS: readonly VillaCollider[] = [POOL, STAIR_HOLE, VILLA_ELEVATOR].map(box => ({ minX: box.minX, maxX: box.maxX, minZ: box.minZ, maxZ: box.maxZ, minY: -2, maxY: 4 }));
/** OBB/AABB SAT; considers rider headroom, not just the low scooter shell. */
export function villaScooterOverlaps(pose: VillaScooterPose, box: VillaCollider): boolean {
  const radius = Math.hypot(1.1, VILLA_SCOOTER_LIMITS.halfLength) + VILLA_SCOOTER_LIMITS.height;
  if (isVillaScooterCollider(box) || pose.x + radius < box.minX || pose.x - radius > box.maxX || pose.z + radius < box.minZ || pose.z - radius > box.maxZ) return false;
  const bounds = villaTerrainBounds(pose, width(pose), VILLA_SCOOTER_LIMITS.halfLength, VILLA_SCOOTER_LIMITS.height);
  if (box.maxY <= bounds.minY + .025 || box.minY >= bounds.maxY) return false;
  const c = Math.cos(pose.yaw), s = Math.sin(pose.yaw);
  const dx = (box.minX + box.maxX) / 2 - pose.x, dz = (box.minZ + box.maxZ) / 2 - pose.z;
  const bx = (box.maxX - box.minX) / 2, bz = (box.maxZ - box.minZ) / 2;
  const terrain = villaTerrainOrientation(pose.x, pose.z, pose.yaw);
  const w = width(pose) + VILLA_SCOOTER_LIMITS.height * Math.abs(Math.sin(terrain.roll));
  const l = VILLA_SCOOTER_LIMITS.halfLength + VILLA_SCOOTER_LIMITS.height * Math.abs(Math.sin(terrain.pitch));
  return [[1, 0], [0, 1], [c, -s], [s, c]].every(([ax, az]) =>
    Math.abs(dx * ax! + dz * az!) <= w * Math.abs(c * ax! - s * az!) + l * Math.abs(s * ax! + c * az!) + bx * Math.abs(ax!) + bz * Math.abs(az!));
}
function groundClear(x: number, z: number, radius = 0): boolean {
  return villaVehicleGroundClear(x, z, VILLA_SCOOTER_LIMITS.height, radius);
}
export function villaScooterPoseBlocked(pose: VillaScooterPose, obstacles: readonly VillaCollider[]): boolean {
  if (!validPose(pose)) return true;
  const w=width(pose), l=VILLA_SCOOTER_LIMITS.halfLength;
  const footprint = villaScooterFootprint(pose), bounds = villaTerrainBounds(pose, w, l, VILLA_SCOOTER_LIMITS.height), b = VILLA_SCOOTER_BOUNDS;
  if (southRailContact(pose,pose.yaw,w,l) || !villaVehicleLandFits(pose,footprint,bounds,w,l,VILLA_SCOOTER_LIMITS.height)) return true;
  if (bounds.minX <= b.maxX && bounds.minZ <= b.maxZ && (villaPondIntersectsPolygon(footprint) || villaStreamIntersectsPolygon(footprint)
    || !groundClear(pose.x, pose.z) || footprint.some(p => !groundClear(p.x, p.z)))) return true;
  return [VILLA_SCOOTER_FIXED_COLLIDERS, VILLA_WALL_COLLIDERS, VILLA_RAILS, obstacles].some(list => list.some(box => villaScooterOverlaps(pose, box)));
}
/** Conservative capsule-route test: expanded AABB slabs also protect tight corners. */
function routeTouches(a: VillaPosition, b: VillaPosition, box: VillaCollider): boolean {
  let lo = 0, hi = 1;
  for (const [origin, delta, min, max] of [[a.x, b.x - a.x, box.minX - PLAYER_RADIUS, box.maxX + PLAYER_RADIUS], [a.z, b.z - a.z, box.minZ - PLAYER_RADIUS, box.maxZ + PLAYER_RADIUS]]) {
    if (Math.abs(delta!) < 1e-12) { if (origin! < min! || origin! > max!) return false; }
    else { const t1 = (min! - origin!) / delta!, t2 = (max! - origin!) / delta!; lo = Math.max(lo, Math.min(t1, t2)); hi = Math.min(hi, Math.max(t1, t2)); }
  }
  return lo <= hi;
}
/** side=+1 picks first/local +X candidate; -1 picks the other side. Full route,
 * standing headroom and support are checked, not merely a free endpoint.
 */
export function villaScooterExitClear(pose: VillaScooterPose, obstacles: readonly VillaCollider[], side: 1 | -1 = 1): boolean {
  if (!validPose(pose)) return false;
  const anchors = villaScooterAnchors(pose), exit = anchors.exits[side === 1 ? 0 : 1]!;
  let previous = anchors.seat;
  for (let i = 0; i <= 40; i++) {
    const x = anchors.seat.x + (exit.x - anchors.seat.x) * i / 40, z = anchors.seat.z + (exit.z - anchors.seat.z) * i / 40;
    const point = { x, y: villaTerrainHeight(x, z), z };
    if (!groundClear(x, z, PLAYER_RADIUS)) return false;
    for (const list of [VILLA_SCOOTER_FIXED_COLLIDERS, VILLA_WALL_COLLIDERS, VILLA_RAILS, obstacles]) for (const box of list) {
      if (!isVillaScooterCollider(box) && box.maxY > Math.min(point.y, previous.y) + .025 && box.minY < Math.max(point.y, previous.y) + 1.8 && routeTouches(previous, point, box)) return false;
    }
    previous = point;
  }
  return true;
}
/** Controller entry point: safe support plus a swept standing-person route;
 * only scooter-owned collider identities are excluded, never car/pet objects.
 */
export function villaScooterSafeExit(pose: VillaScooterPose, obstacles: readonly VillaCollider[]): VillaPosition | null {
  const anchors = villaScooterAnchors(pose);
  return villaScooterExitClear(pose, obstacles, 1) ? anchors.exits[0]! : villaScooterExitClear(pose, obstacles, -1) ? anchors.exits[1]! : null;
}
/** W opens the throttle. S brakes to a stop, release and press again to back
 * the motorcycle up on foot. Space always stops the motorcycle.
 * Positive D/right DECREASES world yaw forwards and INCREASES it in reverse.
 * Caller supplies live obstacles (including pets, car, doors and fences); only
 * scooter-registered objects are ignored. Units metres/seconds, dt capped .25s.
 */
export function advanceVillaScooter(state: VillaScooterState, input: VillaScooterInput, dt: number, obstacles: readonly VillaCollider[]): void {
  if (!Number.isFinite(dt) || dt <= 0) return;
  if (!validPose(state)) { Object.assign(state, createVillaScooter()); return; }
  const duration = Math.min(dt, .25), tune = VILLA_HANDLING.motorcycle;
  const throttle = clamp(finite(input.throttle), -1, 1), steer = clamp(finite(input.steer), -1, 1);
  state.speed = clamp(finite(state.speed), -VILLA_SCOOTER_LIMITS.maxReverse, VILLA_SCOOTER_LIMITS.maxSpeed);
  state.steering = clamp(finite(state.steering), -VILLA_SCOOTER_LIMITS.maxSteer, VILLA_SCOOTER_LIMITS.maxSteer);
  state.distance = Math.max(0, finite(state.distance));
  state.wheelTravel = finite(state.wheelTravel ?? state.distance);
  state.bank = villaMotorcycleLean(state);
  state.handbrake = !!input.handbrake;
  state.braking = villaServiceBrake(state, Math.sign(throttle), input) || state.handbrake;
  // At 260 km/h a 120 Hz tick spans 60 cm. Sweep the mirrors and forks
  // through the same small increments as the other road vehicles.
  const speedBound = Math.abs(state.speed) + 10 * duration;
  const count = Math.ceil(duration * Math.max(120, (speedBound + 4) / .09)), h = duration / count;
  const wasContact = state.contact; state.contact = false;
  for (let i = 0; i < count; i++) {
    const limit = villaManualSteerLimit(state.speed, VILLA_SCOOTER_LIMITS, tune);
    state.steering = villaManualSteering(state.steering, steer, limit, tune, h);
    const stop = (amount: number) => state.speed + clamp(-state.speed, -amount, amount);
    if (state.braking) state.speed = stop(h * villaBrakeRate(state.speed, tune, state.handbrake));
    else if (throttle === 0) state.speed = stop(h * (state.speed < 0 ? 3 : .72 + state.speed * .085));
    else if (throttle < 0) state.speed += throttle * h * 1.35;
    else {
      const launch = Math.min(9.6, 4.1 + state.speed * .84);
      state.speed += throttle * h * launch * (1 - .75 * (state.speed / VILLA_SCOOTER_LIMITS.maxSpeed) ** 2);
    }
    state.speed = clamp(state.speed, -VILLA_SCOOTER_LIMITS.maxReverse, VILLA_SCOOTER_LIMITS.maxSpeed);
    // Quick steering corrections should change direction immediately without
    // snapping the camera across the bike on the way back through centre.
    const bank = state.speed <= 0 ? 0 : state.bank + clamp(targetBank(state.speed,state.steering)-state.bank,-3.6*h,3.6*h);
    // Symmetric kinematic steering: backing up reverses the turn, not the input.
    const angle = -state.speed / VILLA_SCOOTER_LIMITS.wheelbase * Math.tan(state.steering) * h;
    const next = { x: state.x + Math.sin(state.yaw + angle / 2) * state.speed * h, z: state.z + Math.cos(state.yaw + angle / 2) * state.speed * h, yaw: state.yaw + angle, steering:state.steering, speed:state.speed, bank };
    if (villaScooterPoseBlocked(next, obstacles)) {
      let lo = 0, hi = 1;
      for (let j = 0; j < 14; j++) {
        const t = (lo + hi) / 2;
        const probe = { ...next, x: state.x + (next.x - state.x) * t, z: state.z + (next.z - state.z) * t,
          yaw: state.yaw + angle * t, bank: state.bank + (bank - state.bank) * t };
        if (villaScooterPoseBlocked(probe, obstacles)) hi = t; else lo = t;
      }
      const dx = (next.x - state.x) * lo, dz = (next.z - state.z) * lo;
      state.x += dx; state.z += dz; state.yaw += angle * lo; state.distance += Math.hypot(dx, dz); state.wheelTravel += Math.sign(state.speed) * Math.hypot(dx, dz);
      state.speed = state.bank = 0; state.contact = true; break;
    }
    const travelled = Math.hypot(next.x - state.x, next.z - state.z);
    state.distance += travelled; state.wheelTravel += Math.sign(state.speed) * travelled; Object.assign(state, next);
  }
  state.yaw = Math.atan2(Math.sin(state.yaw), Math.cos(state.yaw));
  if (state.contact && !wasContact) state.collisions++;
}
