import { VILLA_GARAGE_BAYS } from './villaEstateLayout.js';
import type { VillaCollider, VillaPosition } from './villaWorld.js';
import type { VillaLifeMoment } from './villaHouseClock.js';
import { VILLA_PET_REST_BOXES, VILLA_PET_REST_SPOTS, villaPetRestDestination, villaPetRestEntry, villaPetWantsRest } from './villaPetRoutine.js';
import { clearDailyRoute, inPetDock, newVillaPetLife, stepVillaPetLife, type VillaPetFeedingPort, type VillaPetLife } from './villaPetDailyLife.js';
import { newVillaCompanion, observeVillaCompanions, stepVillaCompanion, strokeCompanion, VILLA_COMPANION_PATHS,
  VILLA_COMPANION_ROOM, type VillaCompanion, type VillaCompanionOptions, type VillaCompanionVisit } from './villaCompanions.js';
export { callVillaCompanions, type VillaCompanionOptions } from './villaCompanions.js';
export { VILLA_PET_REST_SPOTS, villaPetRestLabel, villaPetRestHint } from './villaPetRoutine.js';
export type { VillaPetMealOffer, VillaPetFeedingPort, VillaPetRoutine } from './villaPetDailyLife.js';

export type VillaPetKind = 'dog' | 'cat' | 'parrot' | 'rabbit';
export type VillaPetId = VillaPetKind | 'parrot-blue' | 'rabbit-female' | 'dog-teddy';
export const VILLA_PET_IDS: readonly VillaPetId[] = ['dog', 'cat', 'parrot', 'rabbit', 'parrot-blue', 'rabbit-female', 'dog-teddy'];
export function villaPetKind(id: VillaPetId): VillaPetKind { return id === 'dog-teddy' ? 'dog' : id === 'parrot-blue' ? 'parrot' : id === 'rabbit-female' ? 'rabbit' : id; }
export type VillaPetMode = 'idle' | 'exploring' | 'approaching' | 'eating' | 'happy' | 'resting' | 'bowl-eating';
export const VILLA_PET_KINDS: readonly VillaPetKind[] = ['dog', 'cat', 'parrot', 'rabbit'];
/** Bounds contain the entire pet, including wings/tails, not only its centre. */
export const VILLA_PET_LAWN = { minX: -20.6, maxX: -3.4, minZ: 12.8, maxZ: 22 } as const;
export const VILLA_PET_RADIUS = 0.4;
const VILLA_PET_FEED_RANGE = 2.2;
export const VILLA_PET_FEED_COOLDOWN = 8;
export const VILLA_PET_FOOD: Readonly<Record<VillaPetKind, string>> = {
  dog: 'kibble', cat: 'kibble', parrot: 'seeds', rabbit: 'hay and greens',
};
/** Localized interaction copy; models contain no rendered text. */
export const VILLA_PET_LABELS = {
  'dog-teddy': { en: 'Teddy poodle', zh: '泰迪', foodEn: 'Dog kibble', foodZh: '狗粮' },
  dog: { en: 'Border collie', zh: '边牧', foodEn: 'Dog kibble', foodZh: '狗粮' },
  cat: { en: 'Cat', zh: '小猫', foodEn: 'Cat kibble', foodZh: '猫粮' },
  parrot: { en: 'Parrot', zh: '鹦鹉', foodEn: 'Seeds', foodZh: '种子' },
  rabbit: { en: 'Male rabbit', zh: '公兔', foodEn: 'Hay and greens', foodZh: '干草和青菜' },
  'rabbit-female': { en: 'Female rabbit', zh: '母兔', foodEn: 'Hay and greens', foodZh: '干草和青菜' },
  'parrot-blue': { en: 'Blue parrot', zh: '蓝鹦鹉', foodEn: 'Seeds', foodZh: '种子' },
} as const;
export function villaPetLabel(pet: Pick<VillaPet, 'id'>) { return VILLA_PET_LABELS[pet.id]; }
export interface VillaPet extends VillaPosition, VillaPetLife {
  id: VillaPetId; kind: VillaPetKind; yaw: number; mode: VillaPetMode;
  companion?: VillaCompanion;
  sex: 'male' | 'female' | null;
  /** Physical dry-roof status, not a promised/teleported destination. */
  sheltered: boolean; shelterSite: 'living' | 'garage' | null;
  shelterPhase: 'none' | 'seeking' | 'resting' | 'returning';
  shelterRoute: [number, number][]; shelterWaypoint: number; shelterReplan: number; shelterWait: number;
  /** Independent excursion clock and waypoint cursor; feeding pauses, not cancels, a visit. */
  visitTimer: number; visit: 'lawn' | 'outbound' | 'living' | 'returning'; waypoint: number;
  wingPhase: number; wingFold: number; verticalSpeed: number; bank: number;
  fed: boolean; feedCount: number; cooldown: number; food: string;
  speed: number; gait: number; timer: number; targetX: number; targetZ: number;
  flightHeight: number; seed: number;
}
export interface VillaPetsState {
  pets: VillaPet[];
  company?: VillaCompanionVisit;
  /** Ground-level visitor shared by first input and subsequent simulation steps. */
  visitor: VillaPosition | null;
  /** Live, read-only scene/car boxes. Never include this model's own drivingColliders. */
  colliders: readonly VillaCollider[];
  time: number;
  raining: boolean;
  /** Discrete cache invalidation token: increments only on successful feeding. */
  feedSequence: number;
}
const SPEED: Record<VillaPetKind, number> = { dog: 0.66, cat: 0.43, parrot: 0.52, rabbit: 0.58 };
const STARTS = [[-16, 18], [-15, 15], [-13, 14], [-18, 16], [-16.5, 13.5], [-18.7, 14], [-13.3, 19.10]] as const;
/** Front opening is x ±1.45 at z=9. The east living aisle avoids sofa, table and aquarium. */
export const VILLA_PET_VISIT_ROUTE = [[-13, 14.5], [-3, 14.5], [0, 11.5], [0, 6.5], [-4.6, 6.5], [-4.6, 4.5]] as const;
/** Only a NEW, as-yet-unseen house samples a settled starting pose. Advancing/resuming an existing
 * house never calls this initializer: even an explicit clock jump must walk the actual distance. */
export function createVillaPets(initialClock?: VillaLifeMoment, initialRain = false): VillaPetsState {
  const state:VillaPetsState = { time: 0, raining: !!initialClock && initialRain, feedSequence: 0, visitor: null, colliders: [], pets: VILLA_PET_IDS.map((id, i) => {
    const kind = villaPetKind(id);
    return {
      ...newVillaPetLife(), id, kind, x: STARTS[i][0], y: 0, z: STARTS[i][1], yaw: i * 1.4,
      companion: kind === 'dog' || kind === 'cat' ? newVillaCompanion() : undefined,
      sex: kind === 'rabbit' ? id === 'rabbit-female' ? 'female' : 'male' : null,
      sheltered: false, shelterSite: null, shelterPhase: 'none', shelterRoute: [], shelterWaypoint: 0, shelterReplan: 0, shelterWait: 0,
      visitTimer: 18 + i * 23, visit: 'lawn', waypoint: 0,
      wingPhase: i * 1.7, wingFold: 0, verticalSpeed: 0, bank: 0,
      mode: 'idle', fed: false, feedCount: 0, cooldown: 0, food: VILLA_PET_FOOD[kind],
      speed: 0, gait: i, timer: 0.6 + i * 0.4, targetX: STARTS[i][0], targetZ: STARTS[i][1],
      flightHeight: 0, seed: 1709 + i * 7919,
    };
  }) };
  if (!initialClock) return state;
  for (const p of state.pets) {
    p.wantsRest=villaPetWantsRest(p.id,initialClock);
    if (p.wantsRest) {
      const id=villaPetRestDestination(p.id,state.raining), s=VILLA_PET_REST_SPOTS[id];
      p.restSpot=id; [p.launchX,p.launchZ]=villaPetRestEntry(s);
      p.x=s.x; p.y=s.y; p.z=s.z; p.yaw=s.yaw; p.restProgress=p.restBlend=1; p.mode='resting'; p.routine='asleep'; p.timer=1;
    } else if (state.raining) {
      const s=VILLA_PET_SHELTERS[p.id]; p.x=s.x; p.z=s.z;
    }
    p.shelterSite=drySite(p); p.sheltered=p.shelterSite!==null; p.shelterPhase=state.raining?'resting':'none';
    p.targetX=p.x; p.targetZ=p.z;
  }
  if (!state.raining) {
    // Leave the landing/run-out lane free if a neighbour was already asleep on arrival. Keep the
    // original lawn places whenever clear, including when everyone is awake. All alternatives on
    // this patch are surveyed against real estate and machine boxes by the CPU journey fixture.
    const alternatives=[[-15.7,14.7],[-18.25,15.2],[-19.7,13.5],[-16.45,16.1],[-14.5,19.1],[-12.35,13.3]];
    for (const p of state.pets) {
      if(p.routine!=='active')continue;
      const clear=(x:number,z:number)=>state.pets.every(q=>q===p || clearsCompanion(x,z,x,z,q));
      if(clear(p.x,p.z))continue;
      let best=Infinity;
      for(const [x,z] of alternatives) {
        const d=(x-p.targetX)**2+(z-p.targetZ)**2;
        if(d<best && clear(x,z)) { p.x=x; p.z=z; best=d; }
      }
      p.targetX=p.x; p.targetZ=p.z;
    }
  }
  return state;
}
function random(pet: VillaPet): number {
  pet.seed = (Math.imul(pet.seed, 1664525) + 1013904223) >>> 0;
  return pet.seed / 4294967296;
}
function inLawn(x: number, z: number): boolean {
  const b = VILLA_PET_LAWN, r = VILLA_PET_RADIUS;
  return x >= b.minX + r && x <= b.maxX - r && z >= b.minZ + r && z <= b.maxZ - r;
}
/** Slab intersection, including zero-length segments: no endpoint-only tunnelling. */
function hitsBox(ax: number, az: number, bx: number, bz: number, c: VillaCollider, pad: number): boolean {
  // Most supplied scene boxes are far from the lawn: reject without slab allocations.
  if (Math.max(ax, bx) < c.minX - pad || Math.min(ax, bx) > c.maxX + pad
    || Math.max(az, bz) < c.minZ - pad || Math.min(az, bz) > c.maxZ + pad) return false;
  let lo = 0, hi = 1;
  for (const [a, delta, min, max] of [
    [ax, bx - ax, c.minX - pad, c.maxX + pad],
    [az, bz - az, c.minZ - pad, c.maxZ + pad],
  ]) {
    if (Math.abs(delta) < 1e-10) { if (a < min || a > max) return false; }
    else {
      const t0 = (min - a) / delta, t1 = (max - a) / delta;
      lo = Math.max(lo, Math.min(t0, t1)); hi = Math.min(hi, Math.max(t0, t1));
      if (lo > hi) return false;
    }
  }
  return true;
}
function blocksLawn(c: VillaCollider): boolean {
  // Reserve the whole low flight corridor: birds cannot fly over a vegetable bed/car.
  return c.maxY > 0.025 && c.minY < 1.65;
}
function pathClear(ax: number, az: number, bx: number, bz: number, colliders: readonly VillaCollider[], pad: number, ignore?:VillaCollider): boolean {
  return !colliders.some(c => c !== ignore && blocksLawn(c) && hitsBox(ax, az, bx, bz, c, pad));
}
function reachablePet(pet: VillaPet, p: VillaPosition, colliders: readonly VillaCollider[]): boolean {
  if (![p.x, p.y, p.z].every(Number.isFinite) || Math.abs(p.y) > .25 || Math.hypot(p.x-pet.x,p.z-pet.z)>VILLA_PET_FEED_RANGE) return false;
  if (inPetDock(pet)) {
    if (pet.routine !== 'asleep' || !pet.restSpot) return false;
    const spot=VILLA_PET_REST_SPOTS[pet.restSpot];
    if (spot.type === 'hide') { // Approach an open END, not through the woven wall.
      const dx=p.x-pet.x, dz=p.z-pet.z;
      if (Math.abs(dx*Math.cos(spot.yaw)-dz*Math.sin(spot.yaw))>.55*Math.abs(dx*Math.sin(spot.yaw)+dz*Math.cos(spot.yaw)))return false;
    }
    return pathClear(p.x,p.z,pet.x,pet.z,colliders,.025,VILLA_PET_REST_BOXES[pet.restSpot]);
  }
  return pet.mode !== 'bowl-eating' && (pet.kind !== 'parrot' || pet.y <= .08) && pathClear(p.x,p.z,pet.x,pet.z,colliders,.025);
}
export function nearestVillaPet(state: VillaPetsState, p: VillaPosition, colliders: readonly VillaCollider[] = state.colliders, look?:{yaw:number;pitch:number}): VillaPet | null {
  let nearest: VillaPet | null = null, distance = Infinity;
  // A deliberate look down at a pet beats a different one standing at the
  // player's elbow. Keep the old proximity choice when no head is in focus.
  const aim=look&&look.pitch<-.16?look:null;
  let bestDot=.956, focus:VillaPet|null=null;
  for (const pet of state.pets) {
    const d = Math.hypot(p.x - pet.x, p.z - pet.z);
    if(!reachablePet(pet,p,colliders))continue;
    if(aim){
      const high=pet.y+(pet.id==='dog-teddy'?.27:pet.kind==='rabbit'?.30:.39)-p.y-1.65;
      const forward=(p.x-pet.x)*Math.sin(aim.yaw)+(p.z-pet.z)*Math.cos(aim.yaw);
      const dot=(forward*Math.cos(aim.pitch)+high*Math.sin(aim.pitch))/Math.hypot(high,d);
      if(forward>0 && dot>bestDot){bestDot=dot; focus=pet;}
    }
    if(d<distance){nearest=pet;distance=d;}
  }
  return focus??nearest;
}
/** Calling softly is an explicit visitor action, not eating; passing by or dispensing food never wakes a sleeper. */
export function wakeVillaPet(state: VillaPetsState, id: VillaPetId): boolean {
  const p=state.pets.find(p=>p.id===id);
  if (!p || p.routine!=='asleep' || !state.visitor || !reachablePet(p,state.visitor,state.colliders))return false;
  p.routine='waking'; p.wakeGrace=24; return true;
}
export function strokeVillaPet(state: VillaPetsState, id: VillaPetId): boolean {
  const pet = state.pets.find(p => p.id === id);
  return !!pet && !!state.visitor && reachablePet(pet, state.visitor, state.colliders) && strokeCompanion(state, pet);
}
/** Feed only a currently close, unobstructed awake pet; repeated input never resets its reaction. */
export function feedVillaPet(state: VillaPetsState, id: VillaPetId): boolean {
  const pet = state.pets.find(p => p.id === id);
  if (!pet || !state.visitor || inPetDock(pet) || pet.cooldown > 0 || !reachablePet(pet, state.visitor, state.colliders)) return false;
  if (pet.routine !== 'active') { clearDailyRoute(pet); pet.restSpot=null; pet.bowlOffer=null; pet.routine='returning'; pet.wakeGrace=18; }
  pet.fed = true; pet.feedCount++; state.feedSequence++; pet.cooldown = VILLA_PET_FEED_COOLDOWN;
  pet.mode = 'approaching'; pet.timer = 1.2; pet.flightHeight = 0;
  pet.targetX = state.visitor.x; pet.targetZ = state.visitor.z;
  return true;
}
function explore(pet: VillaPet, colliders: readonly VillaCollider[]): void {
  const b = VILLA_PET_LAWN, r = VILLA_PET_RADIUS + 0.15;
  // Bounded retries; enclosed animals simply rest rather than teleporting out.
  for (let i = 0; i < 12; i++) {
    const x = b.minX + r + random(pet) * (b.maxX - b.minX - 2 * r);
    const z = b.minZ + r + random(pet) * (b.maxZ - b.minZ - 2 * r);
    if (!pathClear(x, z, x, z, colliders, VILLA_PET_RADIUS)) continue;
    pet.targetX = x; pet.targetZ = z; pet.mode = 'exploring'; pet.timer = 4 + random(pet) * 5;
    pet.flightHeight = pet.kind === 'parrot' && random(pet) < 0.55 ? 0.65 : 0;
    return;
  }
  pet.mode = 'idle'; pet.timer = 1; pet.flightHeight = 0;
}
/** A tiny authored navigation graph, not a per-frame world search. Every edge is
 * validated against live furniture/doors/cars; a blocked animal waits in place. */
function visitStep(pet: VillaPet, state: VillaPetsState): boolean {
  if (pet.kind !== 'dog' && pet.kind !== 'cat') return false;
  const route = VILLA_PET_VISIT_ROUTE;
  if (pet.visit === 'lawn') {
    if (pet.visitTimer > 0) return false;
    // Single-file front-door etiquette prevents opposite-direction deadlocks.
    if (state.pets.some(other => other !== pet && other.visit !== 'lawn')) return false;
    pet.visitTimer = 8;
    if (!pathClear(pet.x, pet.z, route[0][0], route[0][1], state.colliders, VILLA_PET_RADIUS)) return false;
    for (let i = 1; i < route.length; i++) {
      const from = route[i - 1], to = route[i];
      if (!pathClear(from[0], from[1], to[0], to[1], state.colliders, VILLA_PET_RADIUS)) return false;
    }
    pet.visit = 'outbound'; pet.waypoint = 0;
  }
  if (pet.visit === 'living') {
    pet.mode = 'idle'; pet.timer = 1;
    if (pet.visitTimer > 0) return true;
    pet.visit = 'returning'; pet.waypoint = route.length - 2;
  }
  const [x, z] = route[pet.waypoint];
  if (Math.hypot(pet.x - x, pet.z - z) < 0.19) {
    pet.waypoint += pet.visit === 'outbound' ? 1 : -1;
    if (pet.waypoint === route.length) {
      pet.visit = 'living'; pet.visitTimer = 8 + random(pet) * 8; pet.mode = 'idle'; pet.timer = 1; return true;
    }
    if (pet.waypoint < 0) {
      pet.visit = 'lawn'; pet.visitTimer = 90 + random(pet) * 70; pet.mode = 'idle'; pet.timer = 2; return true;
    }
  }
  [pet.targetX, pet.targetZ] = route[pet.waypoint];
  pet.mode = 'exploring'; pet.timer = 2;
  return true;
}
/** Spaced rest sites leave the living/garage through-aisles unobstructed by sleeping pets. */
export const VILLA_PET_SHELTERS: Readonly<Record<VillaPetId, { site: 'living' | 'garage'; x: number; z: number }>> = {
  'dog-teddy': { site: 'living', x: -3.18, z: 5.56 },
  dog: { site: 'living', x: -4.6, z: 4.5 }, cat: { site: 'living', x: -4.6, z: 7.85 },
  // The garage moved east with the house; the birds rest in its reserved bay.
  parrot: { site: 'garage', x: 41.15, z: -5 }, rabbit: { site: 'garage', x: 43.3, z: -5 },
  'parrot-blue': { site: 'garage', x: 41.15, z: -3.4 }, 'rabbit-female': { site: 'garage', x: 43.3, z: -3.4 },
};
/** Stable visibility nodes, not a per-frame unbounded world search. Lawn nodes skirt
 * vegetable beds/pots; the two doorway corridors connect to real roofed interiors. */
const SHELTER_NODES: readonly (readonly [number, number])[] = [
  ...[-20, -18, -16, -14, -12.3, -9, -6, -4].flatMap(x => [13.4, 14.8, 16.3, 19.5, 21.4].map(z => [x, z] as const)),
  ...STARTS, [-3, 14.5], [0, 11.5], [0, 6.5], [-4.6, 6.5],
  [12.5, 11.5], [28.6, 11.5], [42.2, 11.5], [42.2, 3.1], [42.2, -1.4], [42.2, -3.4], [42.2, -5],
];
// Extra approach and passing points only used by house-clock journeys. The old deterministic lawn tour keeps its graph.
const DAILY_NODES: readonly (readonly [number,number])[] = [...SHELTER_NODES,
  ...Object.values(VILLA_PET_REST_SPOTS).map(villaPetRestEntry), [-5.55,6.45], [-3.22,5.2], [-3.22,7.55],
  ...[-20,-18.75,-17.2,-15.9,-14.55,-13.15,-11.8].flatMap(x=>[14,16.1,18.7,20.15].map(z=>[x,z] as const)),
  ...[40.2,42.25,44.45].flatMap(x=>[-4.6,-6.45,-8.2,-9.4].map(z=>[x,z] as const)),
];
function drySite(pet: VillaPet): VillaPet['shelterSite'] {
  if (pet.x > -11.4 && pet.x < -2.4 && pet.z > 0.65 && pet.z < 8.4) return 'living';
  if (pet.x > 28.4 && pet.x < 51.2 && pet.z > -7.4 && pet.z < 1.4) return 'garage';
  return null;
}
/** Dijkstra on a tiny visibility graph. Every segment, including the initial
 * connector, is swept against live walls/furniture/vehicles AND other pets.
 * Replanning is bounded and happens only at weather changes or after yielding. */
function shelterPlan(pet: VillaPet, state: VillaPetsState, target: readonly [number, number], company = false): [number, number][] {
  if (company && !pathClear(target[0], target[1], target[0], target[1], state.colliders, VILLA_PET_RADIUS)) return [];
  const obstacles = state.colliders.filter(c => blocksLawn(c) && c.minX < 52 && c.maxX > -26 && c.minZ < 23 && c.maxZ > -11);
  const clear = (ax: number, az: number, bx: number, bz: number) => {
    if (company && !clearsVisitor(state.visitor, ax, az, bx, bz)) return false;
    // Use the reserved bay, not a shortcut through a parked vehicle's working bay.
    if ((az - 2) * (bz - 2) < 0) {
      const sillX = ax + (bx - ax) * (2 - az) / (bz - az);
      // Crossing the garage's front wall is only legal inside the reserved bay,
      // never through a bay a parked vehicle is working in.
      const reserved = VILLA_GARAGE_BAYS[2];
      if (sillX > 28.4 && !(sillX > reserved.doorMinX + .25 && sillX < reserved.doorMaxX - .25)) return false;
    }
    return pathClear(ax, az, bx, bz, obstacles, VILLA_PET_RADIUS)
      && state.pets.every(other => other === pet || clearsCompanion(ax,az,bx,bz,other));
  };
  if (clear(pet.x,pet.z,target[0],target[1])) return [[target[0],target[1]]];
  const nodes: (readonly [number, number])[] = [[pet.x, pet.z], target];
  if (company) {
    if (state.raining) nodes.push(...VILLA_COMPANION_ROOM.filter(([x, z]) => x < -2.4 && z < 8.4));
    else nodes.push(...SHELTER_NODES.filter(([x]) => x <= 0), ...VILLA_COMPANION_PATHS);
    // A sibling may be standing between the sparse landmarks. Give the moving
    // animal a local way around it instead of backing up to the previous aisle.
    for (const other of state.pets) {
      if (other === pet || segmentDistance(pet.x, pet.z, target[0], target[1], other.x, other.z) > 1.4) continue;
      for (let i = 0; i < 8; ++i) {
        const x = other.x + Math.sin(i * Math.PI / 4) * 1.16, z = other.z + Math.cos(i * Math.PI / 4) * 1.16;
        if (x < -20.2 || x > 2 || z < 1.25 || z > 21.6 || (state.raining && (x >= -2.4 || z >= 8.4))) continue;
        nodes.push([x, z]);
      }
    }
  } else {
    nodes.push(...(pet.dailyRoute ? DAILY_NODES : SHELTER_NODES));
    if (pet.x < -5.45 && pet.z < 5) nodes.push(...VILLA_COMPANION_ROOM);
    // The third house companion may already occupy the short route
    // in front of the two dog mats. Use the clear approach from the hall.
    if(!pet.dailyRoute && pet.companion)nodes.push([-2.85,7.37],[-4.70,6.15],[-3.98,6.89],[-1.8,6.66]);
  }
  // Only a pet ALREADY in the narrow strip between the patio pots and tomato bed needs this
  // measured exit. At radius .40 the clear Z interval is (16.650,16.825); turn after x < -11.70.
  // Do not route other traffic through the strip on its way to an unrelated bowl or doorway.
  if(pet.x>-11.90 && pet.x< -10.25 && pet.z>16.650 && pet.z<16.825)nodes.push([-11.90,16.74]);
  const valid = nodes.map(([x, z]) => clear(x, z, x, z));
  if (!valid[0] || !valid[1]) return [];
  const distance = nodes.map(() => Infinity), previous = nodes.map(() => -1), used = nodes.map(() => false);
  // For frequently changing walking destinations, use straight-line distance as an admissible A* estimate.
  const estimate = nodes.map(([x, z]) => company ? Math.hypot(x-target[0], z-target[1]) : 0);
  distance[0] = 0;
  for (let pass = 0; pass < nodes.length; pass++) {
    let index = -1;
    for (let i = 0; i < nodes.length; i++) if (valid[i] && !used[i] && Number.isFinite(distance[i]) && (index < 0 || distance[i]+estimate[i] < distance[index]+estimate[index])) index = i;
    if (index < 0) return [];
    if (index === 1) break;
    used[index] = true; const [ax, az] = nodes[index];
    for (let j = 1; j < nodes.length; j++) {
      if (!valid[j] || used[j]) continue;
      const [bx, bz] = nodes[j], next = distance[index] + Math.hypot(bx - ax, bz - az);
      if (next >= distance[j] || !clear(ax, az, bx, bz)) continue;
      distance[j] = next; previous[j] = index;
    }
  }
  if (previous[1] < 0) return [];
  const route: [number, number][] = [];
  for (let i = 1; i > 0; i = previous[i]) { route.push([nodes[i][0], nodes[i][1]]); if (route.length > nodes.length) return []; }
  return route.reverse();
}
/** Navigation shared by the storm route, nap seekers and BOTH sources of food in the machine. No timer ever substitutes for arrival. */
function followPetPath(pet:VillaPet,state:VillaPetsState,target:readonly [number,number],precise:boolean):boolean {
  if (!pet.shelterRoute.length && pet.shelterReplan===0) {
    pet.shelterRoute=shelterPlan(pet,state,target); pet.shelterWaypoint=0; pet.shelterReplan=1.1;
  }
  if(!pet.shelterRoute.length) { pet.mode='idle'; pet.timer=1; return false; }
  let point=pet.shelterRoute[pet.shelterWaypoint];
  // A sparse visibility edge may graze a perch entry. Cutting an intermediate corner by the old
  // 18 cm amble tolerance can invalidate its very next edge even when the true waypoint is clear.
  if(Math.hypot(pet.x-point[0],pet.z-point[1]) < (precise ? .009 : .19)) {
    if(++pet.shelterWaypoint===pet.shelterRoute.length) { pet.shelterRoute=[]; pet.shelterReplan=0; return true; }
    point=pet.shelterRoute[pet.shelterWaypoint];
  }
  [pet.targetX,pet.targetZ]=point; pet.mode='exploring'; pet.timer=2; return false;
}
function routeTo(pet:VillaPet,state:VillaPetsState,dt:number,target:readonly [number,number],key:string):boolean {
  if(pet.dailyRoute!==key) { clearDailyRoute(pet); pet.dailyRoute=key; }
  pet.shelterReplan=Math.max(0,pet.shelterReplan-dt);
  const nearGoal=Math.hypot(pet.x-target[0],pet.z-target[1])<1.15;
  const walk=nearGoal || drySite(pet)!==null || (pet.x>27.6 && pet.z<4.8);
  pet.flightHeight=pet.kind==='parrot' && !walk?.55:0;
  if(walk && pet.kind==='parrot' && (pet.y>.002 || pet.wingFold>.015)) { pet.mode='idle'; pet.timer=1; return false; }
  return followPetPath(pet,state,target,true);
}
const lifeRoutes = { route:routeTo, clear:pathClear, onLawn:inLawn, start:(id:VillaPetId)=>STARTS[VILLA_PET_IDS.indexOf(id)],
  sweep:(p:VillaPet,s:VillaPetsState,x:number,y:number,z:number,own?:VillaCollider) =>
    !s.colliders.some(c=>c!==own && c.maxY>Math.min(y,p.y)+.025 && c.minY<Math.max(y,p.y)+.61 && hitsBox(p.x,p.z,x,z,c,VILLA_PET_RADIUS)) &&
    s.pets.every(other=>p===other || clearsCompanion(p.x,p.z,x,z,other)),
};
const companionRoutes = {
  lawn: inLawn,
  plan: (p: VillaPet, s: VillaPetsState, goal: readonly [number, number]) => shelterPlan(p, s, goal, true),
  visible: (s: VillaPetsState, x: number, z: number, owner: VillaPosition) => pathClear(x, z, owner.x, owner.z, s.colliders, .025),
};
function shelterStep(pet: VillaPet, state: VillaPetsState, dt: number): boolean {
  if (pet.shelterPhase === 'none') return false;
  pet.shelterReplan = Math.max(0, pet.shelterReplan - dt);
  // Birds travel low over the collision-reserved forecourt, then stop/land/fold
  // several metres BEFORE the garage sill. They walk while under either roof.
  const walk = drySite(pet) !== null || (pet.x > 27.6 && pet.z < 4.8) || pet.shelterPhase === 'resting';
  pet.flightHeight = pet.kind === 'parrot' && !walk ? 0.55 : 0;
  if (pet.kind === 'parrot' && walk && (pet.y > 0.002 || pet.wingFold > 0.015)) { pet.mode = 'idle'; pet.timer = 1; return true; }
  if (pet.shelterPhase === 'resting') {
    const rest = VILLA_PET_SHELTERS[pet.id];
    if (Math.hypot(pet.x - rest.x, pet.z - rest.z) <= 0.25) { pet.mode = 'idle'; pet.timer = 1; return true; }
    // Feeding may have invited a sheltered pet a little closer. After its own
    // reaction finishes, walk back to the dry rest site rather than freezing there.
    pet.shelterPhase = 'seeking'; pet.shelterRoute = []; pet.shelterWaypoint = 0; pet.shelterReplan = 0;
  }
  const destination = pet.shelterPhase === 'seeking' ? VILLA_PET_SHELTERS[pet.id] : null;
  const target = destination ? [destination.x, destination.z] as const : STARTS[VILLA_PET_IDS.indexOf(pet.id)];
  if (followPetPath(pet,state,target,true)) {
    pet.shelterPhase = destination ? 'resting' : 'none'; pet.visit = 'lawn';
    pet.visitTimer = 70 + random(pet) * 50; pet.mode = 'idle'; pet.timer = 1.2;
  }
  return true;
}
function segmentDistance(ax: number, az: number, bx: number, bz: number, x: number, z: number): number {
  const dx = bx - ax, dz = bz - az, squared = dx * dx + dz * dz;
  const t = squared ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / squared)) : 0;
  return Math.hypot(ax + dx * t - x, az + dz * t - z);
}
function clearsVisitor(visitor: VillaPosition | null, ax: number, az: number, bx: number, bz: number) {
  if (!visitor || Math.abs(visitor.y) > .25) return true;
  // A walker can step right up to a companion. In that case it may back away.
  const {x, z} = visitor;
  return segmentDistance(ax, az, bx, bz, x, z) >= Math.min(.65, Math.hypot(x - ax, z - az)) - 1e-8;
}
/** A sleeper keeps a way OFF its perch / out of its hide. Reserving only the current airborne centre
 * let a second bird step under a half-finished landing and deadlock both when the weather reversed. */
function clearsCompanion(ax:number,az:number,bx:number,bz:number,other:VillaPet) {
  const gap=2*VILLA_PET_RADIUS+.05-1e-8;
  if(segmentDistance(ax,az,bx,bz,other.x,other.z)<gap)return false;
  if(!other.restSpot || !inPetDock(other))return true;
  const spot=VILLA_PET_REST_SPOTS[other.restSpot], cx=other.launchX,cz=other.launchZ,dx=spot.x,dz=spot.z;
  if(Math.max(ax,bx)+gap<Math.min(cx,dx) || Math.max(cx,dx)+gap<Math.min(ax,bx) ||
    Math.max(az,bz)+gap<Math.min(cz,dz) || Math.max(cz,dz)+gap<Math.min(az,bz))return true;
  if(segmentDistance(ax,az,bx,bz,cx,cz)<gap || segmentDistance(ax,az,bx,bz,dx,dz)<gap ||
    segmentDistance(cx,cz,dx,dz,ax,az)<gap || segmentDistance(cx,cz,dx,dz,bx,bz)<gap)return false;
  const ux=bx-ax,uz=bz-az,vx=dx-cx,vz=dz-cz,den=ux*vz-uz*vx;
  if(Math.abs(den)<1e-10)return true; // parallel; endpoint distances above are sufficient
  const t=((cx-ax)*vz-(cz-az)*vx)/den, u=((cx-ax)*uz-(cz-az)*ux)/den;
  return t<0 || t>1 || u<0 || u>1;
}
function move(pet: VillaPet, state: VillaPetsState, dt: number, pace?: number): void {
  const dx = pet.targetX - pet.x, dz = pet.targetZ - pet.z, distance = Math.hypot(dx, dz);
  const stop = pet.mode === 'approaching' ? 0.7 : pace !== undefined ? .00025 : pet.dailyRoute || pet.shelterPhase!=='none' ? .003 : 0.18;
  if (distance <= stop) {
    pet.timer = 0; return;
  }
  const angle = Math.atan2(dx, dz);
  // Birds steer along their heading, rather than sliding sideways while turning.
  const bird = pet.kind === 'parrot';
  const turn = Math.atan2(Math.sin(angle - pet.yaw), Math.cos(angle - pet.yaw));
  if (bird) pet.yaw += Math.max(-dt * 2.4, Math.min(dt * 2.4, turn));
  if (pace !== undefined && Math.abs(turn) > .48) {
    const max = dt * (pet.kind === 'dog' ? 7 : 5);
    pet.yaw += Math.max(-max, Math.min(max, turn));
    // Turning on the spot is neither acceleration nor a blocked route.
    if (pet.companion) pet.companion.pace = 0;
    return;
  }
  pet.bank += ((bird && pet.y > 0.08 ? -turn * 0.18 : 0) - pet.bank) * Math.min(1, dt * 5);
  const cruise = bird ? (pet.y > 0.15 ? 0.66 : 0.3) * Math.max(0.15, Math.cos(turn)) : SPEED[pet.kind];
  if (bird && pet.dailyRoute && distance < 1 && Math.abs(turn) > .38) return;
  const step = Math.min(distance - stop, (pace ?? cruise) * dt);
  const side = pet.kind === 'cat' || pet.kind === 'rabbit' ? -1 : 1;
  const visiting = pace !== undefined || pet.visit !== 'lawn' || pet.shelterPhase !== 'none' || pet.routine !== 'active';
  const singleFile = pace !== undefined || !!pet.dailyRoute || pet.shelterPhase!=='none' || visiting && (!inLawn(pet.x, pet.z) || !inLawn(pet.targetX, pet.targetZ));
  for (const offset of bird || singleFile ? [0] : [0, 0.45, -0.45, 0.95, -0.95, 1.5, -1.5, 2.3, -2.3, Math.PI]) {
    const heading = (bird ? pet.yaw : angle) + offset * side;
    const x = pet.x + Math.sin(heading) * step, z = pet.z + Math.cos(heading) * step;
    if (pace !== undefined && !clearsVisitor(state.visitor, pet.x, pet.z, x, z)) continue;
    if ((!visiting && !inLawn(x, z)) || !pathClear(pet.x, pet.z, x, z, state.colliders, VILLA_PET_RADIUS)) continue;
    if (state.pets.some(other => other !== pet && !clearsCompanion(pet.x,pet.z,x,z,other))) continue;
    pet.x = x; pet.z = z; pet.speed = step / dt;
    const turn = Math.atan2(Math.sin(heading - pet.yaw), Math.cos(heading - pet.yaw));
    pet.yaw += Math.max(-dt * 5, Math.min(dt * 5, turn));
    return;
  }
  // Yield without pushing, chasing or clipping through another animal/obstacle.
  if (pet.mode === 'exploring') {
    pet.flightHeight = 0;
    // A bird can finish turning on its toes while blocked, not restart the turn
    // after every tiny failed step (which would permanently trap facing birds).
    if (!bird && !visiting) { pet.mode = 'idle'; pet.timer = 0.5 + random(pet) * 0.7; }
  }
}
export interface VillaPetWeather { raining: boolean }
export function locateVillaPetVisitor(state:VillaPetsState,colliders:readonly VillaCollider[],
  visitor?:VillaPosition,driving=false){
  state.colliders = colliders;
  state.visitor = visitor && !driving && [visitor.x, visitor.y, visitor.z].every(Number.isFinite) ? { ...visitor } : null;
}

/**
 * Seconds, deterministic for identical calls. Invalid/nonpositive dt is ignored.
 * At most two seconds are simulated per call (suspended tabs discard backlog),
 * in <=1/30s swept steps. Cars must stop before overlapping pets: a collider
 * inserted on top of a pet causes it to wait, never an arbitrary escape teleport.
 */
export function advanceVillaPets(state: VillaPetsState, dt: number, colliders: readonly VillaCollider[], visitor?: VillaPosition, weather?: VillaPetWeather,
  clock?: VillaLifeMoment, feeder?: VillaPetFeedingPort, company?: VillaCompanionOptions): void {
  if (!Number.isFinite(dt) || dt <= 0) return;
  locateVillaPetVisitor(state,colliders,visitor,company?.driving);
  const raining = !!weather?.raining;
  if (raining !== state.raining) {
    state.raining = raining;
    for (const pet of state.pets) {
      pet.shelterPhase = raining ? 'seeking' : 'returning'; pet.shelterRoute = []; pet.shelterWaypoint = 0;
      pet.shelterReplan = 0; pet.shelterWait = 0; pet.flightHeight = 0; pet.visit = 'lawn';
    }
  }
  for(const pet of state.pets)pet.wantsRest=!!clock && villaPetWantsRest(pet.id,clock);
  observeVillaCompanions(state, company);
  const elapsed = Math.min(dt, 2), steps = Math.ceil(elapsed * 30), h = elapsed / steps;
  for (let i = 0; i < steps; i++) {
    state.time += h;
    for (const pet of state.pets) {
      const previousSpeed = pet.speed;
      pet.cooldown = Math.max(0, pet.cooldown - h); pet.timer -= h; pet.speed = 0;
      pet.visitTimer -= h;
      const reacting = pet.mode === 'approaching' || pet.mode === 'eating' || pet.mode === 'happy';
      pet.wakeGrace=Math.max(0,pet.wakeGrace-h);
      const life = !reacting && (clock || feeder || pet.routine!=='active') ? stepVillaPetLife(pet,state,h,clock,feeder,lifeRoutes) : 'ordinary';
      const companyWalk = stepVillaCompanion(pet, state, h, companionRoutes, previousSpeed, life !== 'ordinary', reacting);
      const journey = life!=='ordinary' || companyWalk || !reacting && shelterStep(pet, state, h);
      if (!reacting && !journey) visitStep(pet, state);
      const visitor = state.visitor;
      // A nearby visitor gets a calm greeting, not a moving target. Airborne birds
      // also notice the visitor and gently land; no following/chasing is required.
      if (!journey && (pet.mode === 'idle' || pet.mode === 'exploring') && visitor && Math.abs(visitor.y) <= 0.25
        && Math.hypot(visitor.x - pet.x, visitor.z - pet.z) <= VILLA_PET_FEED_RANGE
        && pathClear(pet.x, pet.z, visitor.x, visitor.z, colliders, 0.025)) {
        pet.mode = 'idle'; pet.timer = 0.75; pet.flightHeight = 0;
        const heading = Math.atan2(visitor.x - pet.x, visitor.z - pet.z);
        const turn = Math.atan2(Math.sin(heading - pet.yaw), Math.cos(heading - pet.yaw));
        pet.yaw += Math.max(-h * 1.4, Math.min(h * 1.4, turn));
      }
      if (pet.timer <= 0) {
        if (pet.mode === 'approaching') { pet.mode = 'eating'; pet.timer = 1.8; }
        else if (pet.mode === 'eating') { pet.mode = 'happy'; pet.timer = 1.5; }
        else if (pet.mode === 'idle' && !journey) explore(pet, colliders);
        else { pet.mode = 'idle'; pet.timer = 0.9 + random(pet) * 2.2; pet.flightHeight = 0; }
      }
      if (pet.mode === 'exploring' || pet.mode === 'approaching') move(pet, state, h, companyWalk ? pet.companion?.pace : undefined);
      if (!companyWalk && journey && pet.mode === 'exploring') {
        pet.shelterWait = pet.speed > 0.001 ? 0 : pet.shelterWait + h;
        if (pet.shelterWait > 1.2) { pet.shelterRoute = []; pet.shelterReplan = 0; pet.shelterWait = 0; }
      }
      pet.shelterSite = drySite(pet); pet.sheltered = pet.shelterSite !== null;
      pet.gait += h * (pet.speed > 0 ? pet.kind === 'parrot' ? pet.speed * 24 : companyWalk ? 6 + pet.speed * 5.6 : 9 : 2);
      if (life==='contact')continue;
      if (pet.kind === 'parrot') {
        const remaining = Math.hypot(pet.targetX - pet.x, pet.targetZ - pet.z);
        const target = pet.mode === 'exploring' ? pet.flightHeight * Math.min(1, remaining / 0.9, Math.max(0, pet.timer) / 1.4) : 0;
        const desired = Math.max(-0.48, Math.min(0.48, (target - pet.y) * 3));
        pet.verticalSpeed += Math.max(-h * 1.4, Math.min(h * 1.4, desired - pet.verticalSpeed));
        pet.y = Math.max(0, Math.min(0.72, pet.y + pet.verticalSpeed * h));
        if (target === 0 && pet.y < 0.002) { pet.y = 0; pet.verticalSpeed = 0; }
        const spread = target > 0.03 || pet.y > 0.015 ? 1 : 0;
        pet.wingFold += Math.max(-h * 2.5, Math.min(h * 4, spread - pet.wingFold));
        pet.wingPhase += h * (pet.verticalSpeed > 0.03 ? 17 : pet.verticalSpeed < -0.03 ? 11 : 13);
        pet.bank *= Math.max(0, 1 - h * (pet.speed === 0 ? 5 : 0.5));
      } else pet.y = pet.kind === 'rabbit' && pet.speed > 0 ? Math.max(0, Math.sin(pet.gait)) * 0.11 : 0;
    }
  }
}
