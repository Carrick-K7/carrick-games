/** The private apron east of the public apron: the civil survey grid, the
 * reserved player stands, the straight promenade, the apron service road and
 * the car park. A leaf module (no imports) so the airfield layout can build on
 * it without an import cycle. */

/** Civil survey in world metres, +X east, +Z south. Original airport stock was
 * drawn on this local grid; the terminal, standing fleet and apron move together. */
export const VILLA_AIRFIELD_OFFSET_X = 900;
export const villaAirfieldX = (localX: number) => VILLA_AIRFIELD_OFFSET_X + localX;

/** The paved rectangle east of the public apron, the terminal and the forecourt.
 * Wide enough for the three reserved player stands side by side. */
export const VILLA_PRIVATE_APRON = {
  minX: villaAirfieldX(125.1), maxX: villaAirfieldX(214), minZ: -44.2, maxZ: 190,
} as const;

/** One straight six metre promenade, from the forecourt's east edge into the
 * private apron. It stops short of the parallel taxiway and never bends.
 * It runs NORTH of the executive stand's footpath, which leaves the same
 * forecourt edge and turns south: the two routes never share pavement. */
export const VILLA_PRIVATE_PROMENADE = { minX: 1016.4, maxX: 1100, minZ: 67, maxZ: 73 } as const;
export const VILLA_PRIVATE_WALK_HALF = 3;

/** The walking route: out of the forecourt, along the promenade, to the Willow's
 * door. Every point lies on the painted promenade. */
export const VILLA_PRIVATE_WALK = [
  { x: 1016.4, z: 70 },
  { x: 1034, z: 67.6 },
] as const;

/** Butt-jointed pavement panels (no overlapping coplanar strips at bends). */
export const VILLA_PRIVATE_WALK_PANELS = [
  { minX: VILLA_PRIVATE_PROMENADE.minX, maxX: VILLA_PRIVATE_PROMENADE.maxX, minZ: VILLA_PRIVATE_PROMENADE.minZ, maxZ: VILLA_PRIVATE_PROMENADE.maxZ },
] as const;

export type VillaPrivateStandKind = 'willow' | 'skylark' | 'g650' | 'mark';
export interface VillaPrivateStand {
  readonly id: string;
  readonly kind: VillaPrivateStandKind;
  /** Wheel contact of the parked aircraft. Heading 0 = -Z (north), +pi/2 = +X. */
  readonly x: number;
  readonly z: number;
  readonly heading: number;
  /** The reserved stand rectangle; the painted envelope sits inside it. */
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  /** Where a passenger stands to board. Always on the promenade. */
  readonly boarding: { x: number; z: number };
}

/** The three player stands and two spare marked stands. The Willow keeps its
 * starboard door on the promenade's north side; both jets face east with their
 * port doors on the promenade's south side, so they taxi straight out to the
 * parallel taxiway. The jets are clear of the promenade: only their wings
 * reach over it, at cabin-roof height. */
export const VILLA_PRIVATE_STANDS: readonly VillaPrivateStand[] = [
  {
    id: 'willow', kind: 'willow', x: 1034, z: 65.4, heading: Math.PI / 2,
    minX: 1026, maxX: 1042, minZ: 57.4, maxZ: 73.4, boarding: { x: 1034, z: 67.6 },
  },
  {
    id: 'skylark', kind: 'skylark', x: 1056, z: 75.5, heading: Math.PI / 2,
    minX: 1042, maxX: 1070, minZ: 61.5, maxZ: 89.5, boarding: { x: 1059.75, z: 72.45 },
  },
  {
    id: 'g650', kind: 'g650', x: 1092, z: 75.5, heading: Math.PI / 2,
    minX: 1070, maxX: 1114, minZ: 53.5, maxZ: 97.5, boarding: { x: 1095.75, z: 72.45 },
  },
  {
    id: 'mark-a', kind: 'mark', x: 1040, z: 120, heading: Math.PI / 2,
    minX: 1027, maxX: 1053, minZ: 107, maxZ: 133, boarding: { x: 1040, z: 120 },
  },
  {
    id: 'mark-b', kind: 'mark', x: 1090, z: 125, heading: -Math.PI / 2,
    minX: 1076, maxX: 1104, minZ: 111, maxZ: 139, boarding: { x: 1090, z: 125 },
  },
] as const;

export const VILLA_PRIVATE_WILLOW = VILLA_PRIVATE_STANDS[0]!;
export const VILLA_PRIVATE_SKYLARK = VILLA_PRIVATE_STANDS[1]!;
export const VILLA_PRIVATE_G650 = VILLA_PRIVATE_STANDS[2]!;

/** The apron service road: a drivable strip out of the forecourt, down the
 * promenade's west side, along the car park's near edge. */
export const VILLA_APRON_SERVICE_ROAD = { minX: 1017, maxX: 1025, minZ: 78, maxZ: 96 } as const;

/** Eight marked bays, four across and two deep, on pavement. */
export const VILLA_APRON_CAR_PARK = {
  minX: 1025, maxX: 1042, minZ: 78, maxZ: 94,
  bays: [
    { minX: 1025, maxX: 1029.25, minZ: 78, maxZ: 86 }, { minX: 1029.25, maxX: 1033.5, minZ: 78, maxZ: 86 },
    { minX: 1033.5, maxX: 1037.75, minZ: 78, maxZ: 86 }, { minX: 1037.75, maxX: 1042, minZ: 78, maxZ: 86 },
    { minX: 1025, maxX: 1029.25, minZ: 86, maxZ: 94 }, { minX: 1029.25, maxX: 1033.5, minZ: 86, maxZ: 94 },
    { minX: 1033.5, maxX: 1037.75, minZ: 86, maxZ: 94 }, { minX: 1037.75, maxX: 1042, minZ: 86, maxZ: 94 },
  ],
} as const;

/** A standing circle must fit in its entirety. The promenade is one straight
 * band; the erosion is measured from the painted edge, not from a panel. */
export function villaPrivateWalkContains(x: number, z: number, radius = 0): boolean {
  if (!(radius >= 0)) return false;
  const half = VILLA_PRIVATE_WALK_HALF - radius;
  if (half <= 0) return false;
  const { minX, maxX, minZ, maxZ } = VILLA_PRIVATE_PROMENADE;
  if (x < minX || x > maxX || z < minZ || z > maxZ) return false;
  const edge = Math.min(x - minX, maxX - x, z - minZ, maxZ - z);
  return edge >= radius;
}

/** The apron service road and the car park are drivable pavement. */
export function villaPrivateApronContains(x: number, z: number, inset = 0): boolean {
  if (!(inset >= 0)) return false;
  const road = VILLA_APRON_SERVICE_ROAD, park = VILLA_APRON_CAR_PARK;
  const inRoad = x >= road.minX + inset && x <= road.maxX - inset && z >= road.minZ + inset && z <= road.maxZ - inset;
  if (inRoad) return true;
  return x >= park.minX + inset && x <= park.maxX - inset && z >= park.minZ + inset && z <= park.maxZ - inset;
}
