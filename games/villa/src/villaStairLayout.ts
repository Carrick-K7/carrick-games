import type { VillaRamp } from './villaWorld.js';

/** Metres; the tread noses and the existing smooth walking line do not move.
 * The taper joins the 200 mm storey slab at the mouth and a 160 mm boxed
 * half-landing at the turn. The entire flight has ONE straight lower face. */
export const STAIR_JOINERY = {
  steps: 12, atFloor: .200, atTurn: .160, sideOutset: .066, cheekThickness: .018,
  riserSetback: .028, riserSkin: .012, oakThickness: .040, turnBearing: .080, bearingBed: .096,
  insertFromNose: .075, insertWidth: .016, insertEndMargin: .060,
} as const;
export const STAIR_TURN = {
  walk: { minX: -.70, maxX: 3.10, minZ: -6.90, maxZ: -5.50 },
  // The folded rim carries the glass shoes, including the rear shoe. It is
  // not extra walkable floor on the outside of a balustrade.
  case: { minX: -.866, maxX: 3.266, minZ: -6.98, maxZ: -5.50 },
  hangers: [-.846, 3.246] as const, hangerZ: -6.77,
} as const;
export function stairWalkingY(r: VillaRamp, z: number) {
  return r.bottom + (r.top - r.bottom) * ((z - r.startZ) / (r.endZ - r.startZ));
}
/** Which end of a flight meets a half-landing. */
export function rampTurn(r: VillaRamp): 'start' | 'end' {
  return r.turn ?? (r.startZ < r.endZ ? 'start' : 'end');
}
export function stairSoffitY(r: VillaRamp, z: number) {
  const t = (z - r.startZ) / (r.endZ - r.startZ);
  // The half-landing is at one end: the flight bears on its 160 mm boxed ledge
  // there and on the 200 mm storey slab at the other.
  const fromTurn = rampTurn(r) === 'start' ? t : 1 - t;
  return stairWalkingY(r, z) - (STAIR_JOINERY.atTurn + fromTurn * (STAIR_JOINERY.atFloor - STAIR_JOINERY.atTurn));
}

type Bounds = { minX: number; maxX: number; minZ: number; maxZ: number };
/** Actual lowest point over a round head/shoulder footprint, not a square
 * 230 mm buffer at diagonal corners. Caller chooses the descending Z end. */
function discZ(x: number, z: number, radius: number, minX: number, maxX: number, minZ: number, maxZ: number, lowerAtMinZ: boolean) {
  const dx = Math.max(minX - x, x - maxX, 0);
  if (dx > radius) return null;
  const dz = Math.sqrt(radius * radius - dx * dx);
  const lo = Math.max(minZ, z - dz), hi = Math.min(maxZ, z + dz);
  return lo > hi ? null : lowerAtMinZ ? lo : hi;
}
export function stairLowestOverhead(r: VillaRamp, x: number, z: number, radius: number) {
  const inset = STAIR_JOINERY.sideOutset;
  const lowZ = discZ(x, z, radius, r.minX - inset, r.maxX + inset,
    Math.min(r.startZ, r.endZ), Math.max(r.startZ, r.endZ), r.endZ > r.startZ);
  return lowZ === null ? null : stairSoffitY(r, lowZ);
}
export function stairFootprintTouches(x: number, z: number, radius: number, box: Bounds) {
  const dx = Math.max(box.minX - x, x - box.maxX, 0), dz = Math.max(box.minZ - z, z - box.maxZ, 0);
  return dx * dx + dz * dz <= radius * radius;
}
