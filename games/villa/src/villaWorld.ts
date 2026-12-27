import { southRailContact } from './villaSouthRoads.js';
import { inSouth, southLocation } from './villaSouth.js';
import { VILLA_CAR, VILLA_RACING, VILLA_SCOOTER } from './villaActivities.js';
import { VILLA_ELEVATOR, villaElevatorShaftContains } from './villaElevator.js';
import { VILLA_EAST_WALL as EAST, VILLA_WEST_WALL as WEST, VILLA_NORTH_WALL as NORTH, VILLA_SOUTH_WALL as SOUTH } from './villaEstateLayout.js';
import { VILLA_AQUARIUM, VILLA_RELAX_SEATS, villaRelaxSeat, resolveVillaSeatPosition } from './villaSeating.js';
import {VILLA_BADMINTON, villaBadmintonContains} from './villaBadmintonLayout.js';
import {VILLA_TEA_ROOM_HOTSPOTS} from './villaTeaRoom.js';
import {VILLA_WEAPON_RACK_HOTSPOT} from './villaWeaponRack.js';
import { VILLA_LANDING_LIBRARY_HOTSPOTS, isLandingShelfId, landingShelfReachable, type LandingShelfId } from './villaLandingLibraryData.js';
import { BATH_DOOR_IDS, BATH_USE_REACH, VILLA_BATH_DOOR_DIMENSIONS, VILLA_BATH_OPENINGS } from './villaBathDoorLayout.js';
import { VILLA_TEA_BAR } from './villaLivingLayout.js';
import type { VillaPetId } from './villaPets.js';
import { VILLA_STREAM_BOUNDS, villaStreamContains } from './villaStream.js';
import { POOL, VILLA_ESTATE_BOUNDS, VILLA_GARAGE_EXTENT, VILLA_GARAGE_BAYS, VILLA_PICKUP, VILLA_SUV, villaPondContains, villaTerrainHeight } from './villaEstateLayout.js';
import { VILLA_AIRPORT_DROPOFF, villaAirportApproachContains } from './villaAirportApproachLayout.js';
import { VILLA_PRIVATE_APRON, VILLA_APRON_CAR_PARK, VILLA_APRON_CAR_PARK_MID, VILLA_APRON_CAR_PARK_NORTH, villaPrivateApronContains, villaPrivateFootContains } from './villaAirfieldLayout.js';
import { STAIR_JOINERY, STAIR_TURN, stairFootprintTouches, stairLowestOverhead, stairWalkingY } from './villaStairLayout.js';

/** Shared metre-scale architecture and walk surfaces: rendering and collision agree. */
export interface VillaCollider {
  minX: number; maxX: number; minZ: number; maxZ: number; minY: number; maxY: number;
}
const colliderNarrowPhases = new WeakMap<VillaCollider, (p: VillaPosition, height: number) => boolean>();
/** Optional precise geometry for moving/rotated props; keeps collider snapshots plain. */
export function setVillaColliderNarrowPhase(collider: VillaCollider, test: (p: VillaPosition, height: number) => boolean): void {
  colliderNarrowPhases.set(collider, test);
}
export type VillaMaterial = 'plaster' | 'oak' | 'stone' | 'glass' | 'bronze' | 'roof';
export interface VillaBlock {
  x: number; y: number; z: number; w: number; h: number; d: number;
  material: VillaMaterial; solid: boolean;
  /** The structural envelope remains the collision authority; the visible assembly has its own section. */
  assembly?: 'opening' | 'fascia' | 'fin' | 'canopy' | 'storey-slab' | 'ground-slab' | 'balcony-slab';
}
export interface VillaPosition { x: number; y: number; z: number }
export interface VillaRoom {
  id: string; name: string; zh: string; floor: number;
  minX: number; maxX: number; minZ: number; maxZ: number;
}
export interface VillaRamp {
  minX: number; maxX: number; startZ: number; endZ: number; bottom: number; top: number; base: number;
  /** Which end of the flight meets a half-landing: the landing's own level is
   *  the height at that end, so a branch flight may leave a landing northward
   *  and still bear on its 160 mm boxed ledge. */
  turn?: 'start' | 'end';
}
export const STOREY = 3.6;
export const EYE_HEIGHT = 1.65;
export const PLAYER_RADIUS = 0.23;
export const STAIR_TREAD_THICKNESS = 0.15;
export const VILLA_SPAWN: VillaPosition = { x: -17, y: 0, z: 19.5 };
export const VILLA_ENTRANCE: VillaPosition = { x: 0, y: 0, z: 11.5 };
/** The staircase and the lift swapped places: the stairwell now occupies the
 * former shaft footprint (shifted west, same 3.95 x 7.5 size) and the lift
 * shaft sits in the north end of the former stairwell. */
export const STAIR_HOLE = { minX: -0.85, maxX: 3.1, minZ: -12.9, maxZ: 0.5 };
export { POOL } from './villaEstateLayout.js';
export const VILLA_RAMPS: VillaRamp[] = [
  // The original two-module stair: up the west side, across the half-landing,
  // back down the east side.
  { minX: -0.7, maxX: 1.08, startZ: 0.5, endZ: -5.5, bottom: 0, top: 1.8, base: 0, turn: 'end' },
  { minX: 1.32, maxX: 3.1, startZ: -5.5, endZ: 0.5, bottom: 1.8, top: 3.6, base: 0, turn: 'start' },
  { minX: -0.7, maxX: 1.08, startZ: 0.5, endZ: -5.5, bottom: 3.6, top: 5.4, base: 3.6, turn: 'end' },
  { minX: 1.32, maxX: 3.1, startZ: -5.5, endZ: 0.5, bottom: 5.4, top: 7.2, base: 3.6, turn: 'start' },
];
/** The four-way branch: two more flights leave each half-landing to the north.
 *  The west one climbs to the storey above, the east one descends to the storey
 *  below, so every landing now opens north as well as south. They keep their
 *  own list so the original stair's continuous handrail is never broken. */
export const VILLA_NORTH_RAMPS: VillaRamp[] = [
  { minX: 1.32, maxX: 3.1, startZ: -12.9, endZ: -6.9, bottom: 0, top: 1.8, base: 0, turn: 'end' },
  { minX: -0.7, maxX: 1.08, startZ: -6.9, endZ: -12.9, bottom: 1.8, top: 3.6, base: 0, turn: 'start' },
  { minX: 1.32, maxX: 3.1, startZ: -12.9, endZ: -6.9, bottom: 3.6, top: 5.4, base: 3.6, turn: 'end' },
  { minX: -0.7, maxX: 1.08, startZ: -6.9, endZ: -12.9, bottom: 5.4, top: 7.2, base: 3.6, turn: 'start' },
];
/** Every flight the house owns, in walking order. */
export const VILLA_ALL_RAMPS: readonly VillaRamp[] = [...VILLA_RAMPS, ...VILLA_NORTH_RAMPS];
/** Riser and cap levels within one module. bodyBottom is the foot of the
 * riser, not head clearance under the entire flight (see stairSoffitY). */
export const STAIR_FINISH_THICKNESS = STAIR_JOINERY.oakThickness;
export function villaTreadLayers(top: number) {
  return { bodyBottom: top - STAIR_TREAD_THICKNESS, bodyTop: top - STAIR_FINISH_THICKNESS, finishBottom: top - STAIR_FINISH_THICKNESS, finishTop: top };
}
export const VILLA_ROOMS: VillaRoom[] = [
  { id: 'tea-room', name: 'Tea room', zh: '茶室', floor: 0, minX: WEST.inner, maxX: -13, minZ: NORTH.inner, maxZ: -9 },
  { id: 'utility', name: 'Laundry & utility', zh: '洗衣 · 杂物间', floor: 0, minX: -13, maxX: -2, minZ: NORTH.inner, maxZ: -9 },
  { id: 'kitchen', name: 'Kitchen & dining', zh: '厨房 · 餐厅', floor: 0, minX: WEST.inner, maxX: -2, minZ: -9, maxZ: 0 },
  { id: 'living', name: 'Living room', zh: '客厅 · 壁炉与茶', floor: 0, minX: WEST.inner, maxX: -2, minZ: 0, maxZ: SOUTH.inner },
  { id: 'snooker', name: 'Snooker lounge', zh: '斯诺克厅', floor: 0, minX: 5.65, maxX: 17, minZ: -9, maxZ: 1 },
  { id: 'gym', name: 'Gym & hobby room', zh: '健身 · 多功能房', floor: 0, minX: 5.65, maxX: 17, minZ: NORTH.inner, maxZ: -9 },
  { id: 'gaming', name: 'Gaming room', zh: '电竞房', floor: 0, minX: 2, maxX: 17, minZ: 3, maxZ: SOUTH.inner },
  { id: 'cinema', name: 'Home cinema', zh: '影音室', floor: 0, minX: 17, maxX: EAST.inner, minZ: NORTH.inner, maxZ: -9 },
  { id: 'east-lounge', name: 'Living & media lounge', zh: '起居厅', floor: 0, minX: 17, maxX: EAST.inner, minZ: -9, maxZ: SOUTH.inner },
  { id: 'garage', name: 'Garage & workshop', zh: '车库 · 工具间', floor: 0, ...VILLA_GARAGE_EXTENT },
  { id: 'study', name: 'Study & library', zh: '书房', floor: 1, minX: 8, maxX: 17, minZ: NORTH.inner, maxZ: -9 },
  { id: 'bath', name: 'Bath & laundry', zh: '浴室 · 洗衣间', floor: 1, minX: 8, maxX: 17, minZ: -9, maxZ: 1 },
  { id: 'massage', name: 'Massage room', zh: '按摩室', floor: 1, minX: 17, maxX: EAST.inner, minZ: NORTH.inner, maxZ: -9 },
  { id: 'reading-hall', name: 'Reading hall', zh: '阅读厅', floor: 1, minX: 17, maxX: EAST.inner, minZ: -9, maxZ: SOUTH.inner },
  { id: 'master', name: 'Primary bedroom', zh: '主卧', floor: 1, minX: WEST.inner, maxX: -4, minZ: 0, maxZ: SOUTH.inner },
  // After the swap the guest bedroom takes the whole north strip and the
  // dressing room + ensuite share the band between it and the master suite.
  { id: 'guest', name: 'Guest bedroom', zh: '次卧', floor: 1, minX: WEST.inner, maxX: -4, minZ: NORTH.inner, maxZ: -9 },
  { id: 'wardrobe', name: 'Dressing room', zh: '衣帽间', floor: 1, minX: WEST.inner, maxX: -13, minZ: -9, maxZ: 0 },
  { id: 'ensuite', name: 'Ensuite bath', zh: '主卫', floor: 1, minX: -13, maxX: -4, minZ: -9, maxZ: 0 },
  { id: 'balcony', name: 'Bedroom balcony', zh: '卧室阳台', floor: 1, minX: -11.5, maxX: 1.5, minZ: 9, maxZ: 11.5 },
  { id: 'terrace', name: 'Roof garden', zh: '天台 · 空中花园', floor: 2, minX: WEST.inner, maxX: EAST.inner, minZ: NORTH.inner, maxZ: SOUTH.inner },
];

const blocks: VillaBlock[] = [];
function add(x: number, y: number, z: number, w: number, h: number, d: number, material: VillaMaterial = 'plaster', solid = true, assembly?: VillaBlock['assembly']) {
  blocks.push({ x, y, z, w, h, d, material, solid, assembly });
}
interface Opening { from: number; to: number; door?: boolean }
export interface VillaWallSpan extends Opening { axis: 'x' | 'z'; fixed: number; base: number }
const openingsForFinish: VillaWallSpan[] = [], skirting: VillaWallSpan[] = [];
export const VILLA_OPENING_SCHEDULE: readonly VillaWallSpan[] = openingsForFinish;
export const VILLA_SKIRTING_SPANS: readonly VillaWallSpan[] = skirting;
/** Window openings have real transparent glazing; door openings remain walkable. */
function wall(axis: 'x' | 'z', fixed: number, from: number, to: number, base: number, openings: Opening[] = []) {
  const piece = (a: number, b: number, bottom: number, h: number, material: VillaMaterial = 'plaster', depth = 0.22) => {
    if (b - a < 0.001 || h < 0.001) return;
    const assembly = material === 'plaster' ? undefined : 'opening';
    if (axis === 'x') add((a + b) / 2, base + bottom + h / 2, fixed, b - a, h, depth, material, true, assembly);
    else add(fixed, base + bottom + h / 2, (a + b) / 2, depth, h, b - a, material, true, assembly);
    if (material === 'plaster' && bottom === 0) skirting.push({ axis, fixed, from: a, to: b, base });
  };
  let cursor = from;
  for (const opening of [...openings].sort((a, b) => a.from - b.from)) {
    openingsForFinish.push({ axis, fixed, base, ...opening });
    // Cut an actual rebate for each timber jamb. Previously plaster and oak
    // ended on the SAME exposed inner face, producing door-edge z-fighting.
    const trim = opening.door ? .05 : 0, lintelY = opening.door ? 3.04 : 3;
    piece(cursor, opening.from - trim, 0, 3.4);
    piece(opening.from - trim, opening.to + trim, lintelY, 3.4 - lintelY);
    if (!opening.door) {
      piece(opening.from, opening.to, 0, 0.32);
      piece(opening.from, opening.to, 0.32, 2.68, 'glass', 0.045);
      const panes = Math.ceil((opening.to - opening.from) / 1.65);
      for (let i = 0; i <= panes; i++) {
        const p = opening.from + (opening.to - opening.from) * i / panes;
        piece(p - 0.025, p + 0.025, 0.32, 2.68, 'bronze', 0.095);
      }
      piece(opening.from, opening.to, 0.29, 0.055, 'bronze', 0.095);
      piece(opening.from, opening.to, 2.96, 0.055, 'bronze', 0.095);
    } else {
      piece(opening.from - .05, opening.from, 0, 3.04, 'oak', .27);
      piece(opening.to, opening.to + .05, 0, 3.04, 'oak', .27);
      piece(opening.from, opening.to, 2.96, .08, 'oak', .27);
    }
    cursor = opening.to + trim;
  }
  piece(cursor, to, 0, 3.4);
}

// Ground floor facade, with four actual entrances, not painted-on doors. The
// envelope doubled west, east and north; the openings keep their old x/z so
// every window and door stays where the rooms already expect it.
wall('x', SOUTH.inner, WEST.inner, EAST.inner, 0, [
  { from: -23.2, to: -14.2 }, { from: -12, to: -4.5 },
  { from: -1.45, to: 1.45, door: true },
  { from: 3.5, to: 11 }, { from: 18.5, to: 27 }]);
wall('x', NORTH.inner, WEST.inner, EAST.inner, 0, [
  { from: -23.2, to: -15 }, { from: -12.5, to: -4 },
  { from: -1.45, to: 1.45, door: true },
  { from: 6.5, to: 12 }, { from: 19, to: 27 }]);
wall('z', WEST.inner, NORTH.inner, SOUTH.inner, 0, [
  { from: -17, to: -10 }, { from: -8.5, to: -4.6 },
  // Back door: the kitchen opens straight onto the west path and the pool deck,
  // instead of the only exit being the hall door behind the stair core.
  { from: -4.3, to: -1.9, door: true },
  { from: -1.6, to: 2.3 }, { from: 2.5, to: 5.2, door: true }, { from: 5.5, to: 8 }]);
wall('z', EAST.inner, NORTH.inner, SOUTH.inner, 0, [
  // No glass into the garage: the cinema's east pane (z -16..-12) looked into
  // the workshop corner under the garage roof, so that opening is gone and the
  // wall is solid there. The only way through to the cars is the real door.
  { from: -0.8, to: 1.8, door: true }, { from: 4, to: 8 }]);
// The west wing is one deep open-plan volume now, split into three bands.
wall('x', -9, WEST.inner, -2, 0, [{ from: -20.5, to: -15, door: true }]);
// A cased opening, not a door: the studio still reads as part of the wing.
wall('z', -2, NORTH.inner, -9, 0, [{ from: -16, to: -10.5, door: true }]);
// The west north band is 22 m deep; a single room that long is not a study.
// A divider makes a real study and a utility room, each with its own door.
wall('z', -13, NORTH.inner, -9, 0, [{ from: -15.5, to: -12.5, door: true }]);
// East rooms: the snooker band now flows into the lounge without a wall, so the
// x=17 line only keeps the cinema's west wall and the gaming-room divider.
wall('z', 17, NORTH.inner, -9, 0);
// The retained segment starts where the gaming room starts, so the old arch's
// reach into the hall strip survives as open plan.
wall('z', 17, 3, SOUTH.inner, 0, [{ from: 4.5, to: 7.5, door: true }]);
wall('x', 3, 2, 17, 0, [{ from: 3, to: 5.5, door: true }]);
wall('z', 2, 3, 9, 0);
// The gym/snooker divider is gone: gym, snooker lounge and east lounge read as
// one continuous east band on the ground floor (item: open plan).
// The east wing was a 27 m run; the same z=-9 line divides it on both storeys.
wall('x', -9, 17, EAST.inner, 0, [{ from: 20, to: 23, door: true }]);
// Two private bedrooms, a bathroom and a library off the upstairs gallery.
wall('x', SOUTH.inner, WEST.inner, EAST.inner, STOREY, [
  { from: -23.2, to: -14.2 }, { from: -12, to: -8.8 },
  // The bedroom balcony's own door: rewriting this facade without it sealed the
  // balcony off behind glass.
  { from: -8.5, to: -6.2, door: true },
  { from: -5.9, to: -1.8 }, { from: -1.3, to: 1.3 }, { from: 3, to: 15 }, { from: 19.5, to: 27 }]);
wall('x', NORTH.inner, WEST.inner, EAST.inner, STOREY, [
  { from: -23.2, to: -14 }, { from: -11, to: -3 },
  { from: 10, to: 15.5 }, { from: 20, to: 27 }]);
wall('z', WEST.inner, NORTH.inner, SOUTH.inner, STOREY, [{ from: -17, to: -10 }, { from: -8, to: -1 }, { from: 1, to: 8 }]);
wall('z', EAST.inner, NORTH.inner, SOUTH.inner, STOREY, [{ from: -8, to: -2 }, { from: 4, to: 8 }, { from: -16, to: -11.5 }]);
// Gallery wall moved west to x=-4 (item: more breathing room by the stairs):
// one door per west room, and a wide opening onto the stair hall.
wall('z', -4, NORTH.inner, SOUTH.inner, STOREY, [
  { from: -16.5, to: -13.5, door: true }, { from: -4.8, to: -2.5, door: true }, { from: 1.5, to: 3.8, door: true }]);
// The primary suite is one room again: the master bedroom opens straight
// into the ensuite through a real 1.5 m cased doorway. The opening sits in the
// only clear band of the ensuite's south wall (x=-10.6..-9.1, between the WC
// and the towel console), so both sides keep a full 1.2 m approach depth.
wall('x', 0, WEST.inner, -4, STOREY, [{ from: -10.6, to: -9.1, door: true }]);
// After the room swap this z=-9 wall joins the guest bedroom (north) with the
// dressing room (south-west): guests reach the wardrobe directly.
wall('x', -9, WEST.inner, -4, STOREY, [{ from: -19, to: -15, door: true }]);
// Same 22 m band upstairs, now split between the dressing room and the ensuite.
wall('z', -13, -9, 0, STOREY, [{ from: -5.5, to: -4.3, door: true }]);
const { west: westBath, east: eastBath } = VILLA_BATH_OPENINGS;
wall('z', eastBath.x, NORTH.inner, SOUTH.inner, STOREY, [{ from: eastBath.z0, to: eastBath.z1, door: true }, { from: 4, to: 7.5, door: true }]);
// The family room's west and north walls are demolished: its floor is open hall
// now and its furniture moved to the reading hall.
// Wet rooms sit behind the lift lobby; the study takes the new north band.
// Bath keeps exactly two closable frosted-glass doors (west + east); the north
// and south openings are walled up.
wall('z', westBath.x, NORTH.inner, 1, STOREY, [{ from: westBath.z0, to: westBath.z1, door: true }, { from: -15, to: -12, door: true }]);
wall('x', -9, 8, 17, STOREY);
wall('x', -9, 17, EAST.inner, STOREY, [{ from: 20, to: 23, door: true }]);
wall('x', 1, 8, 17, STOREY);
// Four south-facing bays: sedan, pickup, and two genuinely empty spare spaces.
const garage = VILLA_GARAGE_EXTENT;
wall('z', garage.maxX, garage.minZ, garage.maxZ, 0, [{ from: -6.5, to: -3 }]);
wall('x', garage.minZ, garage.minX, garage.maxX, 0);
wall('x', garage.maxZ, garage.minX, garage.maxX, 0, VILLA_GARAGE_BAYS.map(bay => ({ from: bay.doorMinX, to: bay.doorMaxX, door: true })));
add((garage.minX + garage.maxX) / 2, garage.roofY, (garage.minZ + garage.maxZ) / 2,
  garage.maxX - garage.minX + .4, .22, garage.maxZ - garage.minZ + .4, 'roof', false);

// Slabs are cut around BOTH new openings: the shifted stairwell and the lift
// shaft that now occupies the former stairwell. Explicit rectangles keep every
// piece on a real edge instead of relying on one centred helper.
// Storeys 1 and 2 stop at the stairwell; the ground floor only needs the shaft.
for (const y of [STOREY, STOREY * 2]) {
  const finish: VillaMaterial = y === STOREY ? 'oak' : 'stone', cy = y - 0.1;
  // The west slab must meet the stair opening exactly: cutting it at x=-1.0
  // while STAIR_HOLE.minX is -0.85 left a 15 cm slit down the full depth of the
  // upper storeys, which read as a seam in the floor.
  add(-12.6, cy, -4.6, 23.6, 0.2, 27.6, finish, false, 'storey-slab');
  add(1.15, cy, -15.65, 3.9, 0.2, 5.5, finish, false, 'storey-slab');
  add(1.15, cy, 4.85, 3.9, 0.2, 8.7, finish, false, 'storey-slab');
  add(3.275, cy, -4.6, 0.35, 0.2, 27.6, finish, false, 'storey-slab');
  add(4.95, cy, -12.7, 3.0, 0.2, 11.4, finish, false, 'storey-slab');
  add(4.95, cy, 2.3, 3.0, 0.2, 13.8, finish, false, 'storey-slab');
  add(17.425, cy, -4.6, 21.95, 0.2, 27.6, finish, false, 'storey-slab');
}
add(-10.475, -0.13, -4.6, 27.85, 0.26, 27.6, 'oak', false, 'ground-slab');
add(17.425, -0.13, -4.6, 21.95, 0.26, 27.6, 'oak', false, 'ground-slab');
add(4.95, -0.13, -12.7, 3.0, 0.26, 11.4, 'oak', false, 'ground-slab');
add(4.95, -0.13, 2.3, 3.0, 0.26, 13.8, 'oak', false, 'ground-slab');
add(-5, STOREY - 0.1, 10.25, 13, 0.2, 2.5, 'stone', false, 'balcony-slab');
// Layered fascia and timber accent fins make a composed modern exterior.
for (const y of [3.42, 7.02]) {
  add(2, y, SOUTH.outer, 52.8, 0.19, 0.48, 'stone', false, 'fascia');
  add(2, y, NORTH.outer, 52.8, 0.19, 0.48, 'stone', false, 'fascia');
  add(WEST.outer, y, -4.6, 0.48, 0.19, 27.6, 'stone', false, 'fascia');
  add(EAST.outer, y, -4.6, 0.48, 0.19, 27.6, 'stone', false, 'fascia');
}
for (let x = -2.65; x <= -1.65; x += 0.16) add(x, 3.5, 9.17, 0.07, 6.9, 0.14, 'oak', false, 'fin');
add(0, 2.94, 10, 3.8, 0.14, 2.2, 'oak', false, 'canopy');
// Third-storey glazed stair pavilion; both stairs open onto the terrace at the front.
wall('z', -1.15, -14.3, 1.25, 7.2, [{ from: -12.7, to: 0.9 }]);
wall('z', 3.27, -14.3, 1.25, 7.2, [{ from: -12.7, to: 0.9 }]);
// The north wall stands 1.29 m clear of the north branch's top landing, so the
// climber steps onto a real platform instead of a 0.19 m slot, and the opening
// aligned with that flight (x=-0.70..1.08) is a door, not a pane of glass.
wall('x', -14.3, -1.15, 3.27, 7.2, [{ from: -0.7, to: 1.08, door: true }, { from: 1.28, to: 2.92 }]);
// The stair hole's NON-walkable half (over the descending flight) keeps its open
// south edge guarded by a frosted glass balustrade: see through, never step through.
add(0.165, 7.75, 0.5, 2.07, 1.06, 0.05, 'glass', true);
add(0.165, 8.315, 0.5, 2.11, 0.05, 0.08, 'bronze', true);
add(1.06, 10.6, -6.525, 4.82, 0.2, 16.05, 'roof', false);

/** Rail collision matches the visible handrails and glass guards. */
export const VILLA_RAILS: VillaCollider[] = [];
function rail(x: number, z: number, w: number, d: number, y: number, height = 1.05) {
  VILLA_RAILS.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, minY: y, maxY: y + height });
}
// Stair guards run along the rising surfaces, including the central divider.
for (const ramp of VILLA_ALL_RAMPS) {
  for (let i = 0; i < 12; i++) {
    const z = ramp.startZ + (ramp.endZ - ramp.startZ) * (i + 0.5) / 12;
    const y = ramp.bottom + (ramp.top - ramp.bottom) * i / 12;
    rail(ramp.minX - 0.045, z, 0.09, 0.5, y, 1.1);
    rail(ramp.maxX + 0.045, z, 0.09, 0.5, y, 1.1);
  }
}
for (const base of [0, STOREY]) {
  rail(-0.81, -6.2, 0.09, 1.4, base + 1.8);
  rail(3.21, -6.2, 0.09, 1.4, base + 1.8);
  // The north edge now carries the branch flights: only the divider slot is
  // left open, and the flights guard their own sides.
  rail(1.2, -6.93, 0.24, 0.09, base + 1.8);
}
// Floor-level guards stop a player stepping sideways into the open stairwell.
for (const y of [3.6, 7.2]) {
  rail(-0.87, -6.2, 0.08, 13.4, y);
  rail(3.27, -6.2, 0.08, 13.4, y);
  rail(1.2, -12.93, 0.24, 0.08, y);
  rail(1.2, 0.51, 0.16, 0.12, y);
}
// Rooftop and bedroom balcony glass balustrades.
rail(2, 8.95, 52.4, 0.12, 7.2, 1.1);
rail(2, -18.15, 52.4, 0.12, 7.2, 1.1);
rail(-24.15, -4.6, 0.12, 27.4, 7.2, 1.1);
rail(28.15, -4.6, 0.12, 27.4, 7.2, 1.1);
rail(-5, 11.45, 13, 0.12, 3.6, 1.1);
rail(-11.45, 10.2, 0.12, 2.5, 3.6, 1.1);
rail(1.45, 10.2, 0.12, 2.5, 3.6, 1.1);

export const VILLA_BLOCKS: readonly VillaBlock[] = blocks;
export const VILLA_WALL_COLLIDERS: readonly VillaCollider[] = blocks.filter(b => b.solid).map(b => ({
  minX: b.x - b.w / 2, maxX: b.x + b.w / 2, minZ: b.z - b.d / 2, maxZ: b.z + b.d / 2,
  minY: b.y - b.h / 2, maxY: b.y + b.h / 2,
}));

function inRect(x: number, z: number, r: { minX: number; maxX: number; minZ: number; maxZ: number }, padding = 0) {
  return x >= r.minX - padding && x <= r.maxX + padding && z >= r.minZ - padding && z <= r.maxZ + padding;
}
export function villaFloor(y: number): number { return Math.max(0, Math.min(2, Math.floor((y + 0.15) / STOREY))); }
export function villaRoomAt(p: VillaPosition): { id: string; name: string; zh: string } {
  const floor = villaFloor(p.y);
  if (p.x>282 && p.x<348 && p.z>=-16 && p.z<=46) return {id:'hangar',name:'Private hangar',zh:'私人机库'};
  if(p.z>180 && inSouth(p.x,p.z))return southLocation(p.x,p.z);
  if(p.y<3.4 && villaBadmintonContains(p.x,p.z)) return {id:'badminton-hall',name:'Indoor badminton court',zh:'室内羽毛球馆'};
  if (floor === 0 && p.z < VILLA_STREAM_BOUNDS.maxZ + 5) return { id: 'stream', name: 'North stream & woodland bridge', zh: '北侧小溪 · 林间木桥' };
  if (inRect(p.x, p.z, VILLA_APRON_CAR_PARK) || inRect(p.x, p.z, VILLA_APRON_CAR_PARK_NORTH) || inRect(p.x, p.z, VILLA_APRON_CAR_PARK_MID))
    return { id: 'private-stand', name: 'Private aircraft stand', zh: '私人飞机停机位' };
  if (villaPrivateFootContains(p.x,p.z)) return { id: 'private-stand', name: 'Private aircraft stand', zh: '私人飞机停机位' };
  if (inRect(p.x,p.z,VILLA_PRIVATE_APRON)) return { id:'private-stand', name:'Private apron', zh:'私人停机坪' };
  if ((p.z > VILLA_ESTATE_BOUNDS.maxZ || p.x > VILLA_ESTATE_BOUNDS.maxX) && villaAirportApproachContains(p.x,p.z,0,true)) {
    return p.x > VILLA_AIRPORT_DROPOFF.x - 14 ? { id: 'airport-terminal', name: 'Private apron · drop-off', zh: '私人机坪 · 落客区' }
      : { id: 'airport-road', name: 'Estate drive', zh: '庄园内路' };
  }
  if (p.z >= 24) {
    if (p.x < -3.4) return p.z >= 64
      ? { id: 'pond', name: 'South pond & meadow', zh: '南侧池塘 · 草甸' }
      : { id: 'fields', name: 'South fields', zh: '南侧田地' };
    return { id: 'driving-course', name: 'South scenic road', zh: '南侧景观道路' };
  }
  if (floor === 0 && p.x < -3.4 && p.x > -22.8 && p.z >= 12.8 && p.z < 24) {
    return p.x > -11.6 && p.z >= 17 ? { id: 'garden', name: 'Vegetable garden', zh: '花园 · 菜地' }
      : { id: 'garden', name: 'Orchard & pets', zh: '果园 · 小伙伴' };
  }
  if (villaElevatorShaftContains(p.x, p.z)) return { id: 'elevator', name: 'Elevator', zh: '电梯' };
  if (inRect(p.x, p.z, STAIR_HOLE)) return { id: 'stairs', name: 'Oak staircase', zh: '橡木楼梯' };
  const room = VILLA_ROOMS.find(r => r.floor === floor && inRect(p.x, p.z, r));
  if (room) return room;
  if (floor === 0 && !inRect(p.x, p.z, { minX: WEST.outer, maxX: EAST.outer, minZ: NORTH.outer, maxZ: SOUTH.outer })) {
    return p.x < WEST.outer ? { id: 'garden', name: 'Pool garden', zh: '花园 · 泳池' } : { id: 'garden', name: 'Welcome home', zh: '庭院 · 欢迎回家' };
  }
  return { id: 'gallery', name: 'Sunlit gallery', zh: '采光走廊' };
}

/**
 * The walking line stays continuous over the oak steps. Test the round player
 * footprint below the actual folded soffit, not one point beneath an ideal
 * ramp, and never turn the stacked flights into columns down to the ground.
 */
export function villaSupportAt(x: number, z: number, previousY: number, headHeight = EYE_HEIGHT + 0.1): number | null {
  if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(previousY)) return null;
  const bounds = VILLA_ESTATE_BOUNDS;
  if (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ) {
    const service = villaPrivateApronContains(x,z,PLAYER_RADIUS);
    if (!service && !inSouth(x,z,PLAYER_RADIUS) && !villaAirportApproachContains(x,z,PLAYER_RADIUS,true) && !villaPrivateFootContains(x,z,PLAYER_RADIUS)) return null;
    const y = villaTerrainHeight(x,z);
    return y <= previousY + .24 && y >= previousY - .30 ? y : null;
  }
  if (inRect(x, z, POOL, PLAYER_RADIUS) || villaPondContains(x, z, PLAYER_RADIUS) || villaStreamContains(x, z, PLAYER_RADIUS) || villaElevatorShaftContains(x, z)) return null;
  const heights: number[] = [villaTerrainHeight(x, z)];
  const overhead: { top: number; underside: number }[] = [];
  for (const y of [STOREY, STOREY * 2]) {
    // Interior envelope of the upper storeys, inset a hair inside the walls.
    if (inRect(x, z, { minX: WEST.inner + .1, maxX: EAST.outer, minZ: NORTH.inner + .1, maxZ: SOUTH.outer }) && !inRect(x, z, STAIR_HOLE)) {
      heights.push(y); overhead.push({ top: y, underside: y - .2 });
    }
  }
  if (inRect(x, z, { minX: -11.5, maxX: 1.5, minZ: 9, maxZ: 11.5 })) heights.push(STOREY);
  for (const ramp of VILLA_ALL_RAMPS) {
    const z0 = Math.min(ramp.startZ,ramp.endZ), z1 = Math.max(ramp.startZ,ramp.endZ);
    if (x >= ramp.minX && x <= ramp.maxX && z >= z0 && z <= z1) heights.push(stairWalkingY(ramp,z));
    const underside = stairLowestOverhead(ramp,x,z,PLAYER_RADIUS);
    if (underside !== null) overhead.push({ top: stairWalkingY(ramp,Math.max(z0,Math.min(z,z1))), underside });
  }
  for (const base of [0, STOREY]) {
    const top = base + STOREY/2;
    if (inRect(x,z,STAIR_TURN.walk)) heights.push(top);
    if (stairFootprintTouches(x,z,PLAYER_RADIUS,STAIR_TURN.case)) overhead.push({ top, underside: top-STAIR_JOINERY.atTurn });
  }
  const candidates = heights.filter(h => h <= previousY + 0.24 && h >= previousY - 0.3);
  if (!candidates.length) return null;
  const support = Math.max(...candidates);
  // Walking under a tall flight is fine, but one's head cannot pass through its
  // low end. The supported tread itself is excluded from the headroom test.
  if (overhead.some(surface => surface.top > support + 0.24 && surface.underside < support + headHeight)) return null;
  return support;
}
export function villaCollides(p: VillaPosition, colliders: readonly VillaCollider[], height = 1.55): boolean {
  if (southRailContact(p,0,PLAYER_RADIUS,PLAYER_RADIUS)) return true;
  return colliders.some(c => {
    if (p.y + height <= c.minY + 0.02 || p.y >= c.maxY - 0.025) return false;
    const narrow = colliderNarrowPhases.get(c);
    if (narrow) return narrow(p, height);
    const x = Math.max(c.minX, Math.min(p.x, c.maxX));
    const z = Math.max(c.minZ, Math.min(p.z, c.maxZ));
    return (p.x - x) ** 2 + (p.z - z) ** 2 < PLAYER_RADIUS ** 2;
  });
}
/** Substeps prevent tunnelling; split axes slide naturally along walls and furniture. */
export function moveVillaPlayer(position: VillaPosition, dx: number, dz: number, colliders: readonly VillaCollider[], supportAt = villaSupportAt, height = 1.55): VillaPosition {
  const p = { ...position };
  if (!Number.isFinite(dx) || !Number.isFinite(dz)) return p;
  const distance = Math.hypot(dx, dz);
  const steps = Math.max(1, Math.ceil(distance / 0.09));
  if (steps > 2048) return p;
  for (let i = 0; i < steps; i++) {
    for (const axis of ['x', 'z'] as const) {
      const next = { ...p, [axis]: p[axis] + (axis === 'x' ? dx : dz) / steps };
      const support = supportAt(next.x, next.z, p.y);
      if (support == null) continue;
      next.y = support;
      if (!villaCollides(next, colliders, height)) Object.assign(p, next);
    }
  }
  return p;
}

export interface VillaHotspot { id: LandingShelfId | 'holiday' | 'pet-feeders' | 'private-plane' | 'executive-jet' | 'grand-jet' | 'tea-cabinet' | 'tea-service' | 'badminton' | 'fireplace' | 'aquarium' | 'gaming' | 'tea' | 'roof' | 'car' | 'racing' | 'scooter' | 'media' | 'figures' | 'replicas' | 'elevator' | 'elevator-open' | 'elevator-close' | `elevator-floor-${number}` | 'snooker' | 'faucet' | 'tea-bar' | 'pickup' | 'suv' | 'roadster' | 'cabriolet' | 'swing' | 'camping-chair' | 'wardrobe-master' | 'fridge-freezer' | 'bath-door-west' | 'bath-door-east' | 'grill-west' | 'grill-centre' | 'grill-east' | `sofa-${string}` | `lounger-${string}` | `chair-${string}` | `stool-${string}` | `bed-${string}` | `pet-${VillaPetId}`; x: number; y: number; z: number; name: string; zh: string; radius?: number }
export const VILLA_HOTSPOTS: readonly VillaHotspot[] = [
  ...VILLA_ELEVATOR.floors.map(y => ({ id: 'elevator' as const, x: VILLA_ELEVATOR.centerX, y, z: VILLA_ELEVATOR.frontZ + 0.72, radius: 1.05, name: 'Call the elevator', zh: '呼叫电梯' })),
  ...VILLA_TEA_ROOM_HOTSPOTS,
  ...VILLA_LANDING_LIBRARY_HOTSPOTS,
  {id:'badminton',...VILLA_BADMINTON.approach,radius:.85,name:'Take a racquet and shuttle',zh:'取球拍和羽毛球'},
  { id: 'fireplace', x: -10, y: 0, z: 1.7, name: 'Light / extinguish the fireplace', zh: '点燃 / 熄灭壁炉' },
  { id: 'aquarium', ...VILLA_AQUARIUM.approach, name: 'Feed the fish', zh: '喂喂小鱼' },
  ...VILLA_RELAX_SEATS.map(seat => ({ id: seat.id as VillaHotspot['id'], ...seat.seat, radius: seat.kind === 'sofa' ? 1.7 : 1.35,
    name: seat.kind === 'bed' ? 'Lie on the bed' : seat.kind === 'sofa' ? 'Sit on the sofa' : seat.kind === 'lounger' ? 'Relax by the pool' : 'Sit on the chair',
    zh: seat.kind === 'bed' ? '躺在床上' : seat.kind === 'sofa' ? '坐在沙发上' : seat.kind === 'lounger' ? '躺在池畔休息' : '坐下休息' })),
  { id: 'scooter', x: VILLA_SCOOTER.center.x + 1, y: 0, z: VILLA_SCOOTER.center.z - .23, radius: 1.15, name: 'Ride the ZXMOTO 820RR', zh: '骑上张雪 820RR' },
  { id: 'faucet', x: -5.67, y: 0, z: -7.2, radius: 1.05, name: 'Kitchen tap on / off', zh: '开关厨房水龙头' },
  { id: 'tea-bar', ...VILLA_TEA_BAR.approach, radius: 1.1, name: 'Brew a pot of tea', zh: '冲一壶茶' },
  { id: 'gaming', x: 6.65, y: 0, z: 4.3, radius: .75, name: 'Switch the gaming setup on / off', zh: '开关电竞设备' },
  { id: 'car', ...VILLA_CAR.door, radius: 1.75, name:'Drive the Model S Plaid',zh:'驾驶 Model S Plaid' },
  { id: 'pickup', ...VILLA_PICKUP.door, radius: 2.15, name: 'Drive the F-150 Platinum Plus', zh: '驾驶 F-150 Platinum Plus' },
  { id: 'suv', ...VILLA_SUV.door, radius: 2.1, name: 'Drive the Cayenne Turbo GT', zh: '驾驶 Cayenne Turbo GT' },
  { id: 'racing', ...VILLA_RACING.exit, radius: 1.2, name: 'Sit in the simulator', zh: '坐进驾驶模拟器' },
  { id: 'media', ...VILLA_RACING.media, radius: 1.25, name: 'Screen input: PC / PlayStation / Switch', zh: '大屏信号源：PC / PlayStation / Switch' },
  { id: 'figures', x: 3.1, y: 0, z: 6.45, radius: 1.25, name: 'Original anime figure collection · display lights', zh: '原创动漫美少女手办 · 开关柜灯' },
  { id: 'snooker', x: 9.15, y: 0, z: -.95, radius: 1.1, name: 'Play snooker practice', zh: '开始斯诺克练习' },
  // The wall-mounted weapon display replaced the old glass replica cabinet,
  // so the trigger point follows the rack's own stand-off line.
  { ...VILLA_WEAPON_RACK_HOTSPOT },
  { id: 'tea', x: -8, y: 0, z: 3.6, name: 'A moment for warm tea', zh: '喝一杯热茶' },
  { id: 'roof', x: -7, y: 7.2, z: 3.4, name: 'Enjoy the rooftop evening', zh: '享受天台晚风' },
  ...BATH_DOOR_IDS.map(which => { const o = VILLA_BATH_OPENINGS[which];
    return { id: `bath-door-${which}` as const, x: o.x, y: VILLA_BATH_DOOR_DIMENSIONS.floorY, z: (o.z0+o.z1)/2,
      radius: BATH_USE_REACH, name: `Open / close the ${which} bath door`, zh: `开关浴室${which==='west'?'西':'东'}门` }; }),
  { id: 'grill-west', x: 10.4, y: 7.2, z: -6.4, radius: 1.5, name: 'Open / close the west grill', zh: '开合西侧烤炉' },
  { id: 'grill-centre', x: 13.4, y: 7.2, z: -6.4, radius: 1.5, name: 'Open / close the centre grill', zh: '开合中间烤炉' },
  { id: 'grill-east', x: 11.9, y: 7.2, z: -9.2, radius: 1.5, name: 'Open / close the north grill', zh: '开合北侧烤炉' },
];
export function villaWallOccludes(from: VillaPosition, to: VillaPosition, walls: readonly VillaCollider[] = VILLA_WALL_COLLIDERS): boolean {
  const dx = to.x - from.x, dz = to.z - from.z;
  if (Math.hypot(dx, dz) < 0.05) return false;
  const ox = from.x, oy = from.y + 1.0, oz = from.z;
  const tx = to.x, ty = to.y + 1.0, tz = to.z, dy = ty - oy;
  for (const c of walls) {
    if (tx >= c.minX && tx <= c.maxX && ty >= c.minY && ty <= c.maxY && tz >= c.minZ && tz <= c.maxZ) continue;
    let lo = 0.04, hi = 0.94;
    for (const [o, d, min, max] of [
      [ox, dx, c.minX, c.maxX],
      [oy, dy, c.minY, c.maxY],
      [oz, dz, c.minZ, c.maxZ],
    ] as const) {
      if (Math.abs(d) < 1e-7) {
        if (o < min || o > max) { lo = 1; break; }
      } else {
        const a = (min - o) / d, b = (max - o) / d;
        lo = Math.max(lo, Math.min(a, b));
        hi = Math.min(hi, Math.max(a, b));
      }
    }
    if (lo <= hi) return true;
  }
  return false;
}

export function nearestVillaHotspot(p: VillaPosition, car?: { door: VillaPosition; driverSide: boolean }, scooter?: VillaPosition, pickup?: { door: VillaPosition; driverSide: boolean }, suv?: { door: VillaPosition; driverSide: boolean }): VillaHotspot | null {
  let nearest: VillaHotspot | null = null;
  let distance = Infinity;
  for (const original of VILLA_HOTSPOTS) {
    let h = original.id === 'car' && car ? { ...original, ...car.door }
      : original.id === 'pickup' && pickup ? { ...original, ...pickup.door }
        : original.id === 'suv' && suv ? { ...original, ...suv.door }
          : original.id === 'scooter' && scooter ? { ...original, ...scooter } : original;
    const seat = villaRelaxSeat(h.id);
    if (seat) {
      let point = resolveVillaSeatPosition(seat, p);
      if (seat.kind === 'bed') {
        const dx = p.x - seat.origin.x, dz = p.z - seat.origin.z, c = Math.cos(seat.yaw), s = Math.sin(seat.yaw);
        const x = Math.max(-seat.width / 2, Math.min(seat.width / 2, dx * c - dz * s));
        const z = Math.max(-seat.depth / 2, Math.min(seat.depth / 2, dx * s + dz * c));
        point = { x: seat.origin.x + c * x + s * z, y: seat.origin.y, z: seat.origin.z - s * x + c * z };
      }
      h = { ...h, ...point };
    }
    if (Math.abs(h.y - p.y) > 0.4) continue;
    if (isLandingShelfId(h.id) && !landingShelfReachable(h.id,p)) continue;
    if (h.id === 'car' && (car ? !car.driverSide : p.x < VILLA_CAR.body.maxX)) continue;
    if (h.id === 'pickup' && (pickup ? !pickup.driverSide : p.x < VILLA_PICKUP.body.maxX)) continue;
    if (h.id === 'suv' && (suv ? !suv.driverSide : p.x < VILLA_SUV.body.maxX)) continue;
    if (h.id === 'elevator' && (p.z < VILLA_ELEVATOR.frontZ + 0.12 || Math.abs(p.x - VILLA_ELEVATOR.centerX) > 0.85)) continue;
    const d = Math.hypot(h.x - p.x, h.z - p.z);
    if (d < (h.radius ?? 2.4) && d < distance && !villaWallOccludes(p, h)) { nearest = h; distance = d; }
  }
  return nearest;
}
