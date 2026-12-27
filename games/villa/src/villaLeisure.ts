import { POOL, VILLA_POND, villaTerrainHeight } from './villaEstateLayout.js';
import { villaStreamSectionAt } from './villaStream.js';
import { VILLA_HOTSPOTS, type VillaPosition } from './villaWorld.js';
import type { HolidayAction, HolidayBasket, HolidayInput, HolidaySpot, HolidayView } from './villaHolidayTypes.js';
import { POOL_SURFACE_Y } from './villaPoolCirculation.js';

export { leisureHud } from './villaLeisureHud.js';

const stream = villaStreamSectionAt(8)!;
const bank = (kind: 'pond' | 'stream' | 'meadow' | 'pool', x: number, z: number, pitch: number): HolidaySpot =>
  ({ kind, id: 0, x, z, y: villaTerrainHeight(x, z), yaw: 0, pitch });
export const GRILL_REACH = 1.1;
export const leisureSpots: HolidaySpot[] = [
  bank('stream', stream.x, stream.z + stream.halfWidth + .8, -.46),
  bank('pond', VILLA_POND.x, VILLA_POND.z + VILLA_POND.radiusZ + .9, -.32),
  ...['grill-west', 'grill-centre', 'grill-east'].map((name, id): HolidaySpot => {
    const { x, y, z } = VILLA_HOTSPOTS.find(h => h.id === name)!;
    return { kind: 'grill', id, x, y, z: z + GRILL_REACH, yaw: 0, pitch: -.51 };
  }),
  bank('meadow', VILLA_POND.x - 3, VILLA_POND.z + 18, -.31),
  bank('pool', (POOL.minX + POOL.maxX) / 2, POOL.maxZ + .95, -.38),
];

export function leisureTarget(p: VillaPosition): HolidaySpot | null {
  let found: HolidaySpot | null = null, best = Infinity;
  for (const spot of leisureSpots) {
    if (Math.abs(spot.y - p.y) > .4) continue;
    const distance = Math.hypot(p.x - spot.x, p.z - spot.z);
    const reach = spot.kind === 'grill' ? 1.39 : spot.kind === 'meadow' ? 3 : 2.05;
    if (distance <= reach && distance < best) {
      found = spot;
      best = distance;
    }
  }
  return found;
}

export type LeisureFood = 'bread' | keyof HolidayBasket;
export type PreparedMeal = Exclude<LeisureFood, 'meals'>;
type Phase = 'idle' | 'ready' | 'cast' | 'wait' | 'bite' | 'reel' | 'caught' | 'missed' | 'released' |
  'menu' | 'first' | 'second' | 'served' | 'picnic' | 'taste' | 'eaten' | 'float';

export interface VillaLeisureState {
  spot: HolidaySpot | null;
  phase: Phase;
  clock: number;
  age: number;
  raining: boolean;
  // A landed fish goes into the basket once. Pulls turn the handle while
  // line travel is continuous, even for queued taps on the phone.
  aim: number;
  casts: number;
  wait: number;
  pulls: number;
  reeled: number;
  // Preserve the independently hinged lids used by the walking interaction.
  lidWasOpen: boolean;
  food: LeisureFood | null;
  prepared: PreparedMeal[];
  tasting: PreparedMeal | null;
  relax: boolean;
  lean: number;
  raft: { x: number; z: number; vx: number; vz: number; yaw: number; heading: number; anchored: boolean; overview: boolean };
}

export function createVillaLeisure(): VillaLeisureState {
  return {
    spot: null, phase: 'idle', age: 0, clock: 0, raining: false,
    aim: 0, casts: 0, wait: 0, pulls: 0, reeled: 0, lidWasOpen: false, food: null, relax: false, lean: 0,
    prepared: [], tasting: null,
    raft: { x: (POOL.minX + POOL.maxX) / 2, z: POOL.maxZ - 2.32, vx: 0, vz: 0,
      yaw: 0, heading: 0, anchored: false, overview: false },
  };
}

function enter(s: VillaLeisureState, phase: Phase, age = 0) {
  s.phase = phase;
  s.age = age;
  return true;
}

export function leaveLeisure(s: VillaLeisureState, grillLids: boolean[]) {
  if (s.spot?.kind === 'grill') grillLids[s.spot.id] = s.lidWasOpen;
  s.spot = null;
  enter(s, 'idle');
}

export function startLeisure(s: VillaLeisureState, target: HolidaySpot, grillLids: boolean[]) {
  const spot = leisureSpots.find(p => p.kind === target.kind && p.id === target.id);
  if (!spot) return false;
  leaveLeisure(s, grillLids);
  Object.assign(s, createVillaLeisure(), { prepared: s.prepared });
  s.spot = spot;
  if (spot.kind === 'grill') {
    s.lidWasOpen = grillLids[spot.id];
    grillLids[spot.id] = true;
    return enter(s, 'menu');
  }
  return enter(s, spot.kind === 'meadow' ? 'picnic' : spot.kind === 'pool' ? 'float' : 'ready');
}

export const BITE_WINDOW = 2.15, CAST_SECONDS = .78, REEL_SECONDS = 9, GRILL_SECONDS = 2.3;
const grillFoods: LeisureFood[] = ['fish', 'vegetables', 'fruit', 'bread'];
const picnicFoods: LeisureFood[] = ['meals', 'fruit', 'vegetables', 'bread'];

function available(s: VillaLeisureState, basket: HolidayBasket) {
  const foods = s.spot?.kind === 'grill' ? grillFoods : picnicFoods;
  return foods.filter(key => key === 'bread' || basket[key] >= 1);
}

export function selectedFood(s: VillaLeisureState, basket: HolidayBasket): LeisureFood {
  return s.food ?? available(s, basket)[0];
}

/** Unitless heat indicator for the selected burner. Recover from the phase
 * clock on resume and let the needle fall while plating the cooked portion. */
export function grillHeat(s?: VillaLeisureState) {
  if (s?.spot?.kind !== 'grill') return;
  let level = 0;
  if (s.phase === 'first') level = .72*Math.min(1,Math.max(0,Math.min(s.age,s.clock-.71)/1.45));
  if (s.phase === 'second') level = .72+.17*Math.min(1,s.age/GRILL_SECONDS);
  if (s.phase === 'served') level = .89*Math.exp(-s.age/3);
  return { id:s.spot.id, level };
}

/** Plates are stacked as they are cooked. A count without a recipe, as
 * on an earlier save, remains a usable mixed plate on the picnic cloth. */
export function leisureDish(s: VillaLeisureState, food: LeisureFood): LeisureFood {
  if (food !== 'meals') return food;
  const plate = s.phase === 'taste' || s.phase === 'eaten' ? s.tasting : s.prepared[s.prepared.length - 1];
  return plate ?? food;
}

function consume(s: VillaLeisureState, basket: HolidayBasket) {
  const food = selectedFood(s, basket);
  if (food !== 'bread') {
    if (!(basket[food] >= 1)) return false;
    basket[food]--;
    if (food === 'meals') s.tasting = s.prepared.pop() ?? null;
  }
  s.food = food;
  return true;
}

function cookOrPicnic(s: VillaLeisureState, a: HolidayAction, basket: HolidayBasket) {
  const cooking = s.spot!.kind === 'grill';
  if (s.phase === 'taste') return false;
  if (s.phase === 'first' || s.phase === 'second') {
    if (a === 'secondary') return enter(s, 'menu');
    if (a !== 'primary' || s.age < GRILL_SECONDS) return false;
    if (s.phase === 'first') return enter(s, 'second');
    // Ingredients are reserved only by the preview. Leaving a session, even
    // during the flip, must never silently eat the player's harvest.
    if (basket.meals < 99 && consume(s, basket)) {
      if (s.food && s.food !== 'meals') s.prepared.push(s.food);
      basket.meals++;
      return enter(s, 'served');
    }
    s.food = null;
    return enter(s, 'menu');
  }
  if (a === 'secondary' && !cooking) {
    s.relax = !s.relax;
    return true;
  }
  if (a === 'prev' || a === 'next') {
    const choices = available(s, basket);
    const i = choices.indexOf(selectedFood(s, basket));
    s.food = choices[(i + (a === 'prev' ? -1 : 1) + choices.length) % choices.length];
    s.relax = false;
    return enter(s, cooking ? 'menu' : 'picnic');
  }
  if (a !== 'primary') return false;
  if (s.phase === 'served' || s.phase === 'eaten') {
    s.food = null;
    s.relax = false;
    return enter(s, cooking ? 'menu' : 'picnic');
  }
  s.relax = false;
  if (cooking) {
    if (basket.meals >= 99) return false;
    s.food = selectedFood(s, basket);
    return enter(s, 'first');
  }
  if (!consume(s, basket)) return false;
  return enter(s, 'taste');
}

function fish(s: VillaLeisureState, a: HolidayAction, basket: HolidayBasket) {
  switch (s.phase) {
    case 'cast': case 'wait':
      if (a === 'secondary') return enter(s, 'ready');
      return a === 'primary' && enter(s, 'missed');
    case 'bite':
      if (a === 'secondary') return enter(s, 'ready');
      return a === 'primary' && enter(s, 'reel');
    case 'reel':
      if (a === 'secondary') return enter(s, 'released');
      if (a !== 'primary' || s.pulls === 3) return false;
      s.pulls++;
      return true;
    case 'caught':
      if (a === 'secondary' && basket.fish > 0) {
        basket.fish--;
        return enter(s, 'released');
      }
  }
  if (a === 'prev' || a === 'next') {
    s.aim = Math.max(-2, Math.min(2, s.aim + (a === 'next' ? 1 : -1)));
    return true;
  }
  if (a !== 'primary') return false;
  s.pulls = s.reeled = 0;
  s.casts++;
  s.wait = 1.62 + (s.casts - 1) * .739 % 1.39 + (s.spot!.kind === 'pond' ? .19 : 0) - (s.raining ? .32 : 0);
  return enter(s, 'cast');
}

export function leisureAction(s: VillaLeisureState, a: HolidayAction, basket: HolidayBasket, _grillLids: boolean[]) {
  if (!s.spot) return false;
  if (s.spot.kind === 'grill' || s.spot.kind === 'meadow') return cookOrPicnic(s, a, basket);
  if (s.spot.kind !== 'pool') return fish(s, a, basket);
  const r = s.raft;
  if (a === 'prev' || a === 'next') r.heading += (a === 'prev' ? 1 : -1) * Math.PI / 6;
  if (a === 'extra') r.overview = !r.overview;
  if (a === 'secondary') {
    r.anchored = !r.anchored;
    r.vx = r.vz = 0;
  }
  if (a === 'primary') {
    r.anchored = false;
    r.vx -= Math.sin(r.yaw) * 1.17;
    r.vz -= Math.cos(r.yaw) * 1.17;
    const limit = Math.max(1, Math.hypot(r.vx, r.vz) / 1.85);
    r.vx /= limit;
    r.vz /= limit;
  }
  return true;
}

// The full raft including the curved ends fits inside this circle at any
// heading. Keep the steps and rails on the dry-deck side clear as well.
export const RAFT_CLEARANCE = 1.21;
function float(s: VillaLeisureState, dt: number, input: HolidayInput) {
  const r = s.raft;
  r.yaw += (r.heading - r.yaw) * (1 - Math.exp(-6 * dt));
  if (r.anchored) return;
  const sin = Math.sin(r.yaw), cos = Math.cos(r.yaw);
  const scale = 1.31 / Math.max(1, Math.hypot(input.side, input.forward));
  const k = 1 - Math.exp(-1.86 * dt), breeze = input.rain ? .17 : .098;
  r.vx += ((input.side * cos - input.forward * sin) * scale + Math.sin(s.clock * .7) * breeze - r.vx) * k;
  r.vz += ((-input.forward * cos - input.side * sin) * scale - Math.cos(s.clock * .52) * breeze - r.vz) * k;
  r.x += dt * r.vx;
  r.z += dt * r.vz;
  const x = Math.max(POOL.minX + RAFT_CLEARANCE, Math.min(POOL.maxX - RAFT_CLEARANCE, r.x));
  const z = Math.max(POOL.minZ + RAFT_CLEARANCE, Math.min(POOL.maxZ - RAFT_CLEARANCE - .63, r.z));
  if (x !== r.x) r.vx = 0;
  if (z !== r.z) r.vz = 0;
  r.x = x;
  r.z = z;
}

export function advanceLeisure(
  s: VillaLeisureState, dt: number, input: HolidayInput, basket: HolidayBasket, grillLids: boolean[],
) {
  if (!s.spot || !Number.isFinite(dt) || dt <= 0) return;
  s.raining = input.rain;
  s.clock += dt;
  s.age += dt;
  if (s.spot.kind === 'grill' || s.spot.kind === 'meadow') {
    if (s.spot.kind === 'grill') grillLids[s.spot.id] = true;
    if (!s.food) s.food = selectedFood(s, basket);
    s.lean += (Number(s.relax) - s.lean) * (1 - Math.exp(-4 * dt));
    if (s.phase === 'taste' && s.age >= 1.35) enter(s, 'eaten', s.age - 1.35);
  } else if (s.spot.kind === 'pool') {
    float(s, dt, input);
  } else {
    // Carry time across phase boundaries. A slow frame may span both the
    // splash and the nibble, but a paused frame never consumes the window.
    if (s.phase === 'cast' && s.age >= CAST_SECONDS) enter(s, 'wait', s.age - CAST_SECONDS);
    if (s.phase === 'wait' && s.age >= s.wait) enter(s, 'bite', s.age - s.wait);
    if (s.phase === 'bite' && s.age >= BITE_WINDOW) enter(s, 'missed', s.age - BITE_WINDOW);
    if (s.phase === 'reel') {
      s.reeled = Math.min(s.pulls / 3, s.reeled + dt * .95);
      if (s.reeled === 1) {
        if (basket.fish < 99) {
          basket.fish++;
          enter(s, 'caught');
        } else enter(s, 'released');
      } else if (s.age >= REEL_SECONDS && s.pulls < 3) enter(s, 'missed');
    }
  }
}

export function floatHeight(s: VillaLeisureState) {
  return POOL_SURFACE_Y + (s.raining ? .015 : .010) * Math.sin(s.clock * 1.68);
}

export function leisureView(s: VillaLeisureState): HolidayView | null {
  const spot = s.spot;
  if (!spot) return null;
  if (spot.kind === 'pool') {
    const r = s.raft;
    const eye = r.overview ? 2.62 : .648, back = r.overview ? 1.1 : .54;
    return {
      x: r.x + Math.sin(r.yaw) * back, y: floatHeight(s), z: r.z + Math.cos(r.yaw) * back,
      eyeHeight: eye, yaw: r.yaw, pitch: r.overview ? -1.151 : -.34 + .011 * Math.sin(1.68 * s.clock),
      roll: .009 * Math.sin(s.clock * 1.47), fov: 64,
    };
  }
  if (spot.kind === 'grill') return { ...spot, eyeHeight: 1.638, yaw: 0, pitch: -.555, fov: 56 };
  if (spot.kind === 'meadow') {
    return { ...spot, eyeHeight: .982 - .22 * s.lean, yaw: -.08 * s.lean, pitch: -.612 + .73 * s.lean, fov: 62 };
  }
  const pond = spot.kind === 'pond';
  const track = s.phase === 'caught' ? 1 : s.phase === 'reel' ? s.reeled : 0;
  return { ...spot, eyeHeight: 1.396, yaw: -s.aim * .064 * (1 - track),
    pitch: (pond ? -.298 : -.461) + (pond ? .016 : .14) * track, fov: 57 };
}
