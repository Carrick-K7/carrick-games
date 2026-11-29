/** Existing civil airfield survey, metres. The passenger terminal's +Z wall
 * faces the public drop-off; apron/taxiways/stands on its -Z side are airside. */
export const VILLA_AIRFIELD = {
  benchY: .755, pavementY: .84,
  terminal: { x: 110, z: 59, width: 25, depth: 8.4 },
  runway: { minX: 133.1, maxX: 148.5, minZ: -70, maxZ: 87 },
} as const;
