import { villaRelaxSeat } from './villaSeating.js';
import type { VillaResidentNodeId } from './villaResidentRoutes.js';
import type { VillaPosition } from './villaWorld.js';

/** Where the two residents live: the places they can be, the seats they use and the
 *  house-clock schedule that moves them between those places. Seat surfaces and cushion
 *  fronts are measured against the real furniture; `villaResidents.test.ts` re-measures
 *  every one of them, so a refurnished room fails the gate instead of floating a body. */

export type VillaResidentId = 'huhu' | 'jiujiu';
export const VILLA_RESIDENT_IDS: readonly VillaResidentId[] = ['huhu', 'jiujiu'];
/** Interface names; the generated data carries the same two names. */
export const VILLA_RESIDENT_NAMES: Readonly<Record<VillaResidentId, { zh: string; en: string }>> = {
  huhu: { zh: '呼呼', en: 'Huhu' }, jiujiu: { zh: '啾啾', en: 'Jiujiu' },
};
export type VillaResidentActivity = 'idle' | 'tea' | 'read';
export type VillaResidentPlaceId = 'bedroom-sofa' | 'bedroom-chair' | 'kitchen' | 'dining' | 'tea-south' | 'tea-west'
  | 'library-west' | 'library-east' | 'pool-west' | 'pool-east' | 'living';

export interface VillaResidentPlace {
  id: VillaResidentPlaceId;
  /** Graph node the resident routes to before its last short hop. */
  node: VillaResidentNodeId;
  kind: 'stand' | 'seat';
  /** The seat anchor (or the standing spot) and the model yaw: the resident faces (sin yaw, cos yaw). */
  x: number; y: number; z: number; yaw: number;
  seatId: string | null;
  /** Seat height above the floor and distance from the anchor to the cushion front, in metres. */
  seatSurface: number; seatFront: number;
  /** Where a resident stands before it sits, in the seat's own lateral/forward axes. */
  standLateral: number; standForward: number;
}

const stand = (id: VillaResidentPlaceId, node: VillaResidentNodeId, x: number, z: number, yaw: number): VillaResidentPlace =>
  ({ id, node, kind: 'stand', x, y: 0, z, yaw, seatId: null, seatSurface: 0, seatFront: 0, standLateral: 0, standForward: 0 });
const seat = (id: VillaResidentPlaceId, node: VillaResidentNodeId, seatId: string, surface: number, front: number,
  standLateral: number, standForward: number): VillaResidentPlace => {
  const anchor = villaRelaxSeat(seatId);
  if (!anchor) throw new Error(`Resident place ${id}: no seat ${seatId}`);
  // The seat yaw is the visitor camera convention; the model faces the opposite way round.
  return { id, node, kind: 'seat', x: anchor.seat.x, y: anchor.seat.y, z: anchor.seat.z, yaw: anchor.yaw + Math.PI,
    seatId, seatSurface: surface, seatFront: front, standLateral, standForward };
};

export const VILLA_RESIDENT_PLACES: Readonly<Record<VillaResidentPlaceId, VillaResidentPlace>> = {
  'bedroom-sofa': seat('bedroom-sofa', 'masterFront', 'sofa-master', 0.453, 0.50, 0, 0.8),
  'bedroom-chair': seat('bedroom-chair', 'masterChair', 'chair-master-reading', 0.515, 0.28, -0.6, 0.4),
  kitchen: stand('kitchen', 'kitchen', -5.85, -3.7, Math.PI),
  dining: seat('dining', 'dining', 'chair-dining-3', 0.520, 0.28, 0.6, -0.3),
  'tea-south': seat('tea-south', 'tea', 'stool-tea-3', 0.251, 0.36, 0, -0.7),
  'tea-west': seat('tea-west', 'teaWest', 'stool-tea-1', 0.250, 0.36, 0, -0.7),
  'library-west': seat('library-west', 'libraryFront', 'sofa-library-west', 0.640, 0.50, 0, 0.8),
  'library-east': seat('library-east', 'libraryEast', 'sofa-library-east', 0.640, 0.50, 0, 0.91),
  // Sun loungers are sat on at the foot end, so the legs hang over the deck instead of through the cushion.
  'pool-west': seat('pool-west', 'poolWest', 'lounger-west', 0.399, 1.68, -0.8, 1.2),
  'pool-east': seat('pool-east', 'poolEast', 'lounger-east', 0.395, 1.68, 0.8, 1.3),
  living: seat('living', 'livingFront', 'sofa-living', 0.453, 0.50, 0, 0.8),
};

/** Two people never share one cushion: this slides a sitter along the sofa's own lateral axis. */
export const VILLA_RESIDENT_SEAT_SHIFT: Readonly<Partial<Record<VillaResidentPlaceId, Partial<Record<VillaResidentId, number>>>>> = {
  living: { huhu: 0.45, jiujiu: -0.45 },
};

export interface VillaResidentSlot { from: number; to: number; place: VillaResidentPlaceId; activity: VillaResidentActivity }

/** House-clock minutes, end exclusive. The last slot wraps past midnight. */
export const VILLA_RESIDENT_SCHEDULE: Readonly<Record<VillaResidentId, readonly VillaResidentSlot[]>> = {
  huhu: [
    { from: 390, to: 480, place: 'bedroom-sofa', activity: 'idle' },
    { from: 480, to: 555, place: 'dining', activity: 'tea' },
    { from: 555, to: 690, place: 'pool-west', activity: 'idle' },
    { from: 690, to: 810, place: 'tea-south', activity: 'tea' },
    { from: 810, to: 1020, place: 'library-west', activity: 'read' },
    { from: 1020, to: 1140, place: 'pool-west', activity: 'idle' },
    { from: 1140, to: 1320, place: 'living', activity: 'tea' },
    { from: 1320, to: 390, place: 'bedroom-sofa', activity: 'idle' },
  ],
  jiujiu: [
    { from: 420, to: 510, place: 'bedroom-chair', activity: 'idle' },
    { from: 510, to: 585, place: 'kitchen', activity: 'idle' },
    { from: 585, to: 690, place: 'library-east', activity: 'read' },
    { from: 690, to: 810, place: 'tea-west', activity: 'tea' },
    { from: 810, to: 990, place: 'pool-east', activity: 'idle' },
    { from: 990, to: 1140, place: 'living', activity: 'read' },
    { from: 1140, to: 1290, place: 'library-east', activity: 'read' },
    { from: 1290, to: 420, place: 'bedroom-chair', activity: 'idle' },
  ],
};

export function villaResidentSlotIndex(id: VillaResidentId, minute: number): number {
  const slots = VILLA_RESIDENT_SCHEDULE[id];
  const m = Number.isFinite(minute) ? ((Math.floor(minute) % 1440) + 1440) % 1440 : 0;
  const index = slots.findIndex(slot => slot.from <= slot.to ? m >= slot.from && m < slot.to : m >= slot.from || m < slot.to);
  return index < 0 ? 0 : index;
}

/** Where the hips rest and where the resident stands to sit, for one thigh length. */
export function villaResidentSeatPoints(place: VillaResidentPlace, thigh: number, shift = 0): { hip: VillaPosition; stand: VillaPosition } {
  const anchor = villaRelaxSeat(place.seatId ?? '');
  if (!anchor) throw new Error(`Resident place ${place.id}: no seat`);
  const forwardX = -Math.sin(anchor.yaw), forwardZ = -Math.cos(anchor.yaw), lateralX = Math.cos(anchor.yaw), lateralZ = -Math.sin(anchor.yaw);
  // Keep the knees just past the cushion front; a stool or chair is too shallow for that, so its anchor is used.
  const hipForward = Math.max(0, place.seatFront - thigh - 0.05), lateral = shift + place.standLateral;
  return {
    hip: { x: place.x + lateralX * shift + forwardX * hipForward, y: place.y, z: place.z + lateralZ * shift + forwardZ * hipForward },
    stand: { x: place.x + lateralX * lateral + forwardX * place.standForward, y: place.y, z: place.z + lateralZ * lateral + forwardZ * place.standForward },
  };
}

/** A higher seat lifts the whole rig (the feet dangle); a lower one folds the legs instead. */
export function villaResidentSeatFit(seatSurface: number, seatHeight: number): { lift: number; fold: number } {
  const delta = seatSurface - seatHeight;
  return { lift: Math.max(0, delta), fold: Math.max(0, -delta) };
}
