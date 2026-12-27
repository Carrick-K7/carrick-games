import { VILLA_GARAGE_EXTENT } from './villaEstateLayout.js';
import { isVillaVehicleCollider } from './villaDriving.js';
import { isVillaPickupCollider } from './villaPickup.js';
import { isVillaSuvCollider } from './villaSuv.js';
import { isVillaScooterCollider } from './villaScooter.js';
import { SPORT_PROFILES } from './villaSports.js';
import { villaRelaxSeat } from './villaSeating.js';
import { clearDailyRoute } from './villaPetDailyLife.js';
import type { VillaPet, VillaPetId, VillaPetsState } from './villaPets.js';
import type { VillaPosition } from './villaWorld.js';

type Point = readonly [number, number];
type Place = 'hearth' | 'sofa' | null;
export interface VillaCompanionOptions {
  yaw: number;
  fireplace: boolean;
  /** Floor-level seat anchor, only for the living-room sofa. */
  sofa?: VillaPosition | null;
  driving: boolean;
}
export interface VillaCompanionVisit {
  owner: VillaPosition | null;
  seen: number;
  heading: number;
  lastStep: number;
  away: boolean;
  driving: boolean;
  relax: Place;
  lastWelcome: number;
}
export interface VillaCompanion {
  phase: 'free' | 'greeting' | 'following' | 'settling' | 'resting' | 'returning';
  porch: boolean;
  place: Place;
  ready: number;
  until: number;
  stroke: number;
  curl: number;
  attention: number;
  pace: number;
  route: Point[];
  nextPlan: number;
  blocked: number;
}
interface Navigation {
  lawn(x: number, z: number): boolean;
  plan(pet: VillaPet, state: VillaPetsState, goal: Point): Point[];
  visible(state: VillaPetsState, x: number, z: number, owner: VillaPosition): boolean;
}

export const VILLA_STROKE_SECONDS = 2.1;
export function newVillaCompanion(): VillaCompanion {
  return { phase: 'free', porch: false, place: null, ready: 0, until: 0, stroke: 0, curl: 0,
    attention: 0, pace: 0, route: [], nextPlan: 0, blocked: 0 };
}
const visit = (s: VillaPetsState): VillaCompanionVisit => s.company ??= {
  owner: null, seen: -10, heading: Math.PI, lastStep: -10, away: false, driving: false, relax: null, lastWelcome: -60,
};

// Surveyed passages around the quilt headrest, coffee table and chaise. Keep these
// available for the ordinary journeys home, to the bowl or to bed after a visit.
export const VILLA_COMPANION_ROOM: readonly Point[] = [
  [-.74, 7.7], [.74, 7.7], [-2.8, 7.55], [-3.2, 4.85], [-3.2, 2.25],
  [-5.28, 4.67], [-5.8, 4.66], [-6.15, 4.66], [-5.83, 3.12], [-5.8, 2.12],
  [-7.9, 1.8], [-8.32, 1.34], [-9.34, 1.37], [-9.45, 2.28], [-9.23, 3.26], [-10.55, 1.35], [-10.72, 1.8], [-10.78, 3.42],
];
export const VILLA_COMPANION_PATHS: readonly Point[] = [
  ...VILLA_COMPANION_ROOM, [-.74, 10.25], [.74, 10.25], [-2.25, 11.52], [1.9, 11.6],
  [-3.75, 12.4], [-6.9, 11.6], [-9.85, 11.6], [-11.92, 12.4], [-.12, 14.65], [1.8, 14.3],
  [-12, 16.74], [-15.95, 16.5], [-12, 19.5], [-13.25, 19.72], [-15.85, 19.75],
];
const ground = (p: VillaPosition) => Number.isFinite(p.x) && Number.isFinite(p.z) && Math.abs(p.y) <= .25;
const inside = ({x, z}: VillaPosition) => x > -11.4 && x < -2.4 && z > .65 && z < 8.4;
const nearDoor = ({x, z}: VillaPosition) => Math.abs(x) < 5.7 && z > 8 && z < 14.75;
const aroundHome = ({x, z}: VillaPosition) => z >= 9
  ? x >= -21 && x <= 5.7 && z <= 22.5
  : x >= -11.4 && x <= 1.7 && z >= .75;
function nearDrive({x, z}: VillaPosition) {
  return (z > 9 && z < 30 && x > -23 && x < VILLA_GARAGE_EXTENT.maxX + 2)
    || (x > VILLA_GARAGE_EXTENT.minX - 1 && x < VILLA_GARAGE_EXTENT.maxX + 2 && z > VILLA_GARAGE_EXTENT.minZ - 1 && z <= 9);
}
function willing(p: VillaPet, s: VillaPetsState, owner: VillaPosition) {
  return p.companion && (p.routine === 'active' || (p.routine === 'returning' && p.wakeGrace > 0))
    && !(p.wantsRest && p.wakeGrace === 0) && !p.bowlOffer
    && (p.mode === 'idle' || p.mode === 'exploring' || p.mode === 'resting')
    && (!s.raining || (p.shelterSite === 'living' && inside(owner)));
}
function begin(p: VillaPet, s: VillaPetsState, porch: boolean) {
  const c = p.companion!, dog = p.kind === 'dog';
  clearDailyRoute(p);
  p.routine = 'active';
  p.visitTimer = 65;
  if (!s.raining) p.shelterPhase = 'none';
  c.ready = s.time + (p.id==='dog-teddy' ? 1.08 : dog ? .12 : porch ? 1.65 : .87);
  c.until = s.time + (dog ? 65 : 49);
  c.porch = porch;
  c.place = null;
  c.phase = 'greeting';
  c.pace = c.nextPlan = c.blocked = 0;
  c.route = [];
}

/** A dismount invites the companions to wait on the porch, even for a car in the far
 * garage. Only a walker in the garden, foyer or living room can call them closer. */
export function callVillaCompanions(s: VillaPetsState, owner: VillaPosition, reason: 'call' | 'arrival' = 'call'): VillaPetId[] {
  const porch = reason === 'arrival';
  if (!ground(owner) || (porch ? !nearDrive(owner) : s.company?.driving || !aroundHome(owner))) return [];
  const v = visit(s), ids: VillaPetId[] = [];
  for (const p of s.pets) {
    if (!willing(p, s, owner)) continue;
    const c = p.companion!;
    const joining = !porch && c.place && c.place === v.relax;
    if (!joining && (c.phase !== 'greeting' || c.porch !== porch)) begin(p, s, porch);
    ids.push(p.id);
  }
  if (ids.length) {
    v.owner = { ...owner };
    v.seen = s.time;
    v.driving = v.away = false;
    v.lastWelcome = s.time;
  }
  return ids;
}

/** The controller offers this secondary gesture only for a visible pet hotspot.
 * strokeVillaPet checks the live sightline again when the player actually presses it. */
export function canStrokeCompanion(p: VillaPet, s: VillaPetsState, owner: VillaPosition): boolean {
  return p.companion?.stroke === 0 && !s.company?.driving && ground(owner) && !!willing(p, s, owner);
}
export function strokeCompanion(s: VillaPetsState, p: VillaPet) {
  if (!s.visitor || !canStrokeCompanion(p, s, s.visitor)) return false;
  const c = p.companion!;
  if (c.phase !== 'resting') {
    begin(p, s, false);
    c.phase = 'following';
    c.ready = s.time;
  }
  c.stroke = VILLA_STROKE_SECONDS;
  c.until = s.time + (p.kind === 'dog' ? 65 : 36);
  p.speed = 0;
  p.mode = 'idle';
  p.timer = 1;
  const v = visit(s);
  v.owner = { ...s.visitor };
  v.seen = s.time;
  return true;
}

/** Sample real walking displacement once per outer update, not once per swept substep.
 * Looking around while standing still must not send the animals orbiting the camera. */
export function observeVillaCompanions(s: VillaPetsState, options?: VillaCompanionOptions) {
  if (!options && !s.company) return;
  const v = visit(s), previous = v.owner;
  v.driving = !!options?.driving;
  v.relax = null;
  if (v.driving) { v.owner = null; v.away = false; return; }
  const owner = options?.sofa ?? s.visitor;
  // The camera blends for 450 ms after a real dismount or standing up. Keep
  // looking at the exit during that interval. Never retain interaction rights.
  if (!owner && previous && s.time - v.seen < .7) return;
  v.owner = owner && ground(owner) ? owner : null;
  if (!v.owner) return;
  v.seen = s.time;
  const {x, z} = v.owner;
  if (previous && (Math.abs(x - previous.x) + Math.abs(z - previous.z)) > .002) {
    v.heading = Math.atan2(x - previous.x, z - previous.z);
    v.lastStep = s.time;
  } else if (s.time - v.lastStep > .55 && options && Number.isFinite(options.yaw)) v.heading = Math.PI + options.yaw;
  if (!options) return;
  if (options.sofa && inside(v.owner)) v.relax = options.fireplace ? 'hearth' : 'sofa';
  else if (options.fireplace && Math.hypot(x + 10, z - 2.12) < 2.45 && s.time - v.lastStep > 1.3) v.relax = 'hearth';
  // Arm on a real outing, never on initial spawn, a turn at the door or walking out of the house.
  if (z > 17 || (z > 9 && Math.abs(x) > 8.5)) v.away = true;
  if (v.away && nearDoor(v.owner)) {
    v.away = false;
    if (s.time - v.lastWelcome > 15) callVillaCompanions(s, v.owner, 'arrival');
  }
}

function clearIntent(c: VillaCompanion) {
  c.route.length = 0;
  c.nextPlan = c.pace = c.blocked = 0;
}
function release(p: VillaPet) {
  Object.assign(p.companion!, newVillaCompanion());
  p.visit = 'lawn';
  p.visitTimer = 65;
}
function wait(p: VillaPet, owner: VillaPosition | null, dt: number) {
  const c = p.companion!;
  p.mode = c.curl > .8 ? 'resting' : 'idle';
  p.timer = 1;
  c.pace = 0;
  if (!owner || c.curl > .1) return;
  const delta = Math.atan2(owner.x - p.x, owner.z - p.z) - p.yaw;
  const max = (p.kind === 'dog' ? 5 : 3.1) * dt;
  p.yaw += Math.max(-max, Math.min(max, Math.atan2(Math.sin(delta), Math.cos(delta))));
}

function destinations(p: VillaPet, v: VillaCompanionVisit, walking: boolean): readonly Point[] {
  const c = p.companion!, dog = p.kind === 'dog';
  if(p.id==='dog-teddy') {
    if(c.phase==='returning')return [[-13.2,14.34],[-12.32,15.47]];
    if(c.place==='hearth')return [[-10.85,1.92],[-10.01,1.76],[-10.95,2.63]];
    if(c.place==='sofa')return [[-5.53,3.28],[-7.86,2.18],[-5.11,3.66]];
    if(c.porch)return [[-2.72,11.79],[-2.63,12.76],[-1.54,13.86]];
  }
  if (c.phase === 'returning') return dog ? [[-12, 14.6], [-12.2, 13.4]] : [[-12, 13.4], [-11.9, 15.25]];
  if (c.place === 'hearth') return dog
    ? [[-10.03, 3.08], [-10.32, 3.35], [-9.62, 2.1], [-7.26, 2.02]]
    : [[-8.94, 2.34], [-8.46, 2.21], [-9.31, 3.23], [-7.15, 2.06]];
  // Only 0.175 m to spare between the sofa and coffee table once both sides
  // have the 0.40 m sweep. Whoever arrives first takes the inside place.
  if (c.place === 'sofa') return [[-8.05, 4.66], [-7.02, 4.66]];
  if (c.porch) return dog
    ? [[-1.28, 11.66], [-1.64, 12.24], [-3.92, 11.8]]
    : [[1.34, 11.16], [1.72, 12.12], [-2.83, 11.78]];
  const { x, z } = v.owner!, forward = Math.sin(v.heading), across = Math.cos(v.heading);
  const side = dog ? 1 : -1;
  const offset = (right: number, ahead: number): Point =>
    [x + across * side * right + forward * ahead, z - forward * side * right + across * ahead];
  if(p.id==='dog-teddy')return [offset(.12,-1.4),offset(-1.03,-1.4),offset(1.59,-1.18),offset(.15,1.62)];
  const lag = walking ? (dog ? -.36 : -1.08) : (dog ? 1.12 : 1.28);
  return [offset(.83, lag), offset(1.25, 0), offset(-.92, lag), offset(-1.24, 0), offset(.36, -1.17), offset(-.34, 1.22)];
}
const sofaExits = villaRelaxSeat('sofa-living')!.exits;
function suitable(s: VillaPetsState, x: number, z: number) {
  // Never choose a place to *stop* in the doorway, on the drive, or in a
  // live mounting arc. Movement itself still uses the exact vehicle boxes.
  if (Math.abs(x) < .68 && z > 7.94 && z < 10.52) return false;
  if (z > 9 && (x > 2.45 || x < -20.2 || z > 21.5 || (z > 15.65 && x > -3.8))) return false;
  if (z < 9 && (x < -11.35 || x > 1.35 || z < 1.35)) return false;
  if (z < 9 && sofaExits.some(p => Math.hypot(x - p.x, z - p.z) < .76)) return false;
  if (s.raining && !inside({x, y: 0, z})) return false;
  return !s.colliders.some(b => x + 1.9 >= b.minX && x - 1.9 <= b.maxX && z + 1.9 >= b.minZ && z - 1.9 <= b.maxZ
    && (isVillaScooterCollider(b) || isVillaVehicleCollider(b) || isVillaPickupCollider(b) || isVillaSuvCollider(b)
      || isVillaVehicleCollider(b, SPORT_PROFILES.roadster) || isVillaVehicleCollider(b, SPORT_PROFILES.cabriolet)));
}

function travel(p: VillaPet, s: VillaPetsState, dt: number, nav: Navigation, walking: boolean, previousSpeed: number) {
  const c = p.companion!, v = s.company!, dog = p.kind === 'dog';
  const owner = c.phase === 'returning' ? null : v.owner;
  const dynamic = !c.porch && !c.place && !!owner;
  c.blocked = c.pace > .01 && previousSpeed === 0 ? c.blocked + dt : 0;
  if (c.blocked > .48) clearIntent(c);
  if (s.time >= c.nextPlan && (!c.route.length || (dynamic && walking))) {
    c.route = [];
    for (const goal of destinations(p, v, walking)) {
      const [x, z] = goal;
      if (!suitable(s, x, z) || (owner && Math.hypot(owner.x - x, owner.z - z) < .78)) continue;
      if (dynamic && !nav.visible(s, x, z, owner!)) continue;
      c.route = nav.plan(p, s, goal);
      if (c.route.length) break;
    }
    c.nextPlan = s.time + (c.route.length ? dog ? .22 : .36 : .96);
  }
  if (!c.route.length) { wait(p, owner, dt); return; }
  let [x, z] = c.route[0];
  // A diagonal through the vestibule can have only millimetres to spare at
  // the inner jamb. Finish the bend before picking up the next segment.
  if (Math.hypot(x - p.x, z - p.z) < (c.route.length > 1 ? .0007 : .045)) {
    if (c.route.length === 1) {
      wait(p, owner, dt);
      if (c.place && (c.curl > 0 || !owner || Math.cos(Math.atan2(owner.x - p.x, owner.z - p.z) - p.yaw) > .98)) {
        c.phase = 'resting';
        c.curl = Math.min(1, c.curl + dt * (dog ? .78 : .59));
      }
      return;
    }
    c.route.shift();
    [x, z] = c.route[0];
  }
  p.targetX = x; p.targetZ = z;
  p.mode = 'exploring'; p.timer = 2;
  const remaining = Math.hypot(x - p.x, z - p.z);
  const fast = p.id==='dog-teddy'?2.89:dog ? 3.68 : 2.46;
  const top = c.phase === 'returning' ? 1.07 : p.sheltered ? (dog ? 2.22 : 1.64) : fast;
  const acceleration = dog ? 6.4 : 4.1;
  // Slow for a tight turn or a final stop, carry speed through a gentle bend.
  const next = c.route[1];
  const turn = next ? Math.atan2(next[0] - x, next[1] - z) - Math.atan2(x - p.x, z - p.z) : Math.PI;
  const through = top * Math.max(0, Math.cos(turn)) ** 3;
  c.pace = Math.min(top, c.pace + dt * acceleration, Math.sqrt(2 * acceleration * remaining + through * through));
}

/** The daily routine and feeding have priority. A lounge pose is a reversible,
 * awake animation, independent of the animal's actual sleep/dock trajectory. */
export function stepVillaCompanion(p: VillaPet, s: VillaPetsState, dt: number, nav: Navigation,
  previousSpeed: number, daily: boolean, reacting: boolean): boolean {
  const c = p.companion, v = s.company;
  if (!c || !v) return false;
  if (daily || (s.raining && (p.shelterSite !== 'living' || !v.owner || !inside(v.owner)))) {
    if (!reacting && c.curl > 0) {
      c.curl = Math.max(0, c.curl - dt * 1.56);
      wait(p, v.owner, dt); return true;
    }
    if (c.phase !== 'free') release(p);
    return false;
  }
  if (reacting) {
    if (c.phase !== 'free') { c.stroke = c.curl = c.attention = 0; clearIntent(c); }
    return false;
  }
  if (v.relax && v.owner && c.place !== v.relax && willing(p, s, v.owner)) {
    if (c.phase === 'free') begin(p, s, false);
    // Leave enough time for the two larger companions to clear the
    // vestibule and the narrow route between the coffee table and sofa.
    if (p.id==='dog-teddy') c.ready=Math.max(c.ready,s.time+(c.place?7.2:3.74));
    // The cat takes a moment to watch her companion cross the room first.
    if (p.kind === 'cat' && !c.place && s.pets.some(q => q.kind === 'dog' && q.companion?.phase === 'settling')) {
      c.ready = Math.max(c.ready, s.time + 2.15);
    }
    c.porch = false;
    c.phase = 'settling';
    c.place = v.relax;
    clearIntent(c);
  }
  if (c.phase === 'free') return false;
  const owner = v.owner;
  const walking = s.time - v.lastStep < .45;
  if (!v.relax && c.place) {
    c.place = null; c.phase = 'following'; c.until = s.time + 32;
    clearIntent(c);
  }
  if (c.porch && owner && ((owner.z < 9 && aroundHome(owner)) || (nearDoor(owner) && Math.abs(owner.x) < 2.7 && owner.z < 12.7))) {
    c.porch = false;
    clearIntent(c);
  }
  if (c.phase !== 'returning' && (v.driving || !owner || (c.porch ? !nearDrive(owner) : !aroundHome(owner))
      || (!c.place && s.time > c.until))) {
    c.phase = 'returning'; c.place = null; c.porch = false; c.stroke = 0;
    clearIntent(c);
  }
  if (c.phase === 'returning' && (s.raining || nav.lawn(p.x, p.z))) {
    release(p);
    p.mode = 'idle'; p.timer = 1;
    return false;
  }
  p.visit = c.phase === 'returning' ? 'returning' : p.shelterSite === 'living' ? 'living' : nav.lawn(p.x, p.z) ? 'lawn' : 'outbound';
  p.shelterPhase = s.raining ? 'resting' : 'none';
  c.stroke = Math.max(0, c.stroke - dt);
  const distance = owner ? Math.hypot(p.x - owner.x, p.z - owner.z) : Infinity;
  const interested = c.phase !== 'returning' && (distance < 2.35 || c.phase === 'greeting');
  c.attention = Math.max(0, Math.min(1, c.attention + dt * (interested ? 2.7 : -1.6)));
  if (c.phase !== 'resting' && c.curl > 0) {
    c.curl = Math.max(0, c.curl - dt * 1.56);
    wait(p, owner, dt); return true;
  }
  if (s.time < c.ready || c.stroke > 0) { wait(p, owner, dt); return true; }
  if (owner && !c.porch && !c.place && c.phase !== 'returning') {
    if (walking) c.until = Math.max(c.until, s.time + (p.kind === 'dog' ? 30 : 18));
    if (distance < 1.72 && distance > .65 && nav.visible(s, p.x, p.z, owner)) {
      if (c.phase === 'greeting') c.phase = 'following';
      if ((!walking || distance < .85) && suitable(s, p.x, p.z)) {
        clearIntent(c); wait(p, owner, dt); return true;
      }
    }
  }
  travel(p, s, dt, nav, walking, previousSpeed);
  return true;
}
