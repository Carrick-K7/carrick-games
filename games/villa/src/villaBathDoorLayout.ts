export type VillaBathDoorId = 'west' | 'east';
export const BATH_DOOR_IDS = ['west', 'east'] as const;
/** Authored clear jambs. +X is into the bath at west; -X at east. Both pairs telescope north. */
export const VILLA_BATH_OPENINGS = {
  west: { x: 8, z0: -6.2, z1: -3.4, swing: 1 },
  east: { x: 17, z0: -4, z1: 0, swing: -1 },
} as const;
export const VILLA_BATH_DOOR_DIMENSIONS = {
  floorY: 3.6, bottom: .03, height: 2.9, thickness: .064,
  nearTrackDepth: .235, farTrackDepth: .360, jambOverlap: .45, meetingOverlap: .30,
  parkingGap: .06, railOverhang: .12, railY: 3.065, seconds: 1.5,
} as const;
export const BATH_PULL_HEIGHT = 1.11, BATH_PULL_BACK = .003, BATH_USE_REACH = 1.35;
/** The leaves park behind the north return. A narrow thumb plate on the HALL
 * face operates the pair without reaching through plaster to a hidden pull. */
export function bathHallPlate(which: VillaBathDoorId) {
  const o = VILLA_BATH_OPENINGS[which];
  return { x: o.x - o.swing * .11, y: VILLA_BATH_DOOR_DIMENSIONS.floorY + BATH_PULL_HEIGHT,
    z: o.z0 - .43, outward: -o.swing, depth: .010 };
}
