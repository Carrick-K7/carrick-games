/** Private aircraft storage, independent of the passenger boarding stand.
 * The main door looks west. Coordinates are in metres, +Z is south. */
export const VILLA_HANGAR = { x: 318, z: 18, width: 44, depth: 46, height: 13.76 };
const h = VILLA_HANGAR;
export const HANGAR_FOOTPATH = [
  { minX: 128.5, maxX: 131.5, minZ: -16, maxZ: 20.5 },
  { minX: 131.5, maxX: h.x + 1.5, minZ: -16, maxZ: -13 },
  { minX: h.x - 1.5, maxX: h.x + 1.5, minZ: -13, maxZ: -10 },
  { minX: h.x - 20, maxX: h.x + 17, minZ: -10, maxZ: h.z - h.width / 2 - 1 },
];
export const TOW_SECONDS = 53;
const radius = 34,
  turn = (radius * Math.PI) / 2;
/** Tangent arc joins the stand and the straight tow-in line. The steering
 * reverses along the very same track when the tug backs out of the door. */
export function hangarTow(start: { x: number; z: number }, progress: number) {
  const cx = start.x + radius,
    cz = h.z + radius,
    lead = start.z - cz;
  const total = lead + turn + h.x - cx;
  const s =
    total *
    (progress < 0.1 ? progress ** 2 / 0.18 : progress > 0.9 ? 1 - (1 - progress) ** 2 / 0.18 : (progress - 0.05) / 0.9);
  if (s < lead) return { x: start.x, z: start.z - s, heading: 0, s };
  if (s >= lead + turn) return { x: h.x - (total - s), z: h.z, heading: Math.PI / 2, s };
  const heading = (s - lead) / radius;
  return { x: cx - radius * Math.cos(heading), z: cz - radius * Math.sin(heading), heading, s };
}
