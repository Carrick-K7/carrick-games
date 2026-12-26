import { golfSolid } from './villaGolfCourse.js';
import { SOUTH_DRIVE, VILLA_CIRCUITS, type SurveyPoint } from './villaSouth.js';

export type RoadEdge = SurveyPoint & { nx: number; nz: number };
type Segment = { a: SurveyPoint; b: SurveyPoint };
export const away = (a: SurveyPoint, b: SurveyPoint) => Math.hypot(b.x - a.x, b.z - a.z);
export const offset = (a: RoadEdge, d: number) => ({ x: a.x + a.nx * d, z: a.z + a.nz * d });
const key = (i: number, j: number) => i * 4096 + j;
const cell = (x: number) => Math.floor(x / 24);
const rails = new Map<number, Segment[]>(),
  paving = new Map<number, (Segment & { radius: number; lift: number })[]>();

/** Pre-bin the swept margins. A driver searches one tile, independently
 * of how many tracks we add. Indices never contain scene objects. */
function index<T>(table: Map<number, T[]>, item: T, a: SurveyPoint, b: SurveyPoint, pad: number) {
  for (let i = cell(Math.min(a.x, b.x) - pad); i <= cell(Math.max(a.x, b.x) + pad); i++)
    for (let j = cell(Math.min(a.z, b.z) - pad); j <= cell(Math.max(a.z, b.z) + pad); j++) {
      const id = key(i, j),
        list = table.get(id);
      if (list) list.push(item);
      else table.set(id, [item]);
    }
}

function distanceSquared(x: number, z: number, { a, b }: Segment) {
  const dx = b.x - a.x,
    dz = b.z - a.z;
  const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return (x - a.x - dx * t) ** 2 + (z - a.z - dz * t) ** 2;
}

export function southRoadMargin(p: SurveyPoint) {
  return !paving.get(key(cell(p.x), cell(p.z)))?.some((s) => distanceSquared(p.x, p.z, s) < 13 * 13);
}

/** Keep the tyre/contact shadow on the higher deck where access roads join. */
export function southPaving(x: number, z: number) {
  let height: number | undefined;
  const tile = paving.get(key(cell(x), cell(z)));
  if (tile) for (const s of tile) if (distanceSquared(x, z, s) <= s.radius ** 2) height = Math.max(height ?? 0, s.lift);
  return height;
}

function road(line: SurveyPoint[], width: number, name: string, entry?: SurveyPoint) {
  const path = [line[0]];
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1],
      b = line[i],
      count = Math.ceil(away(a, b) / (entry ? 7 : 8));
    for (let j = 1; j <= count; j++)
      path.push({ x: a.x + ((b.x - a.x) * j) / count, z: a.z + ((b.z - a.z) * j) / count });
  }
  const lift = entry ? 0.055 : 0.026;
  const sections = path.map((p, i) => {
    const a = path[i - 1] ?? (entry ? path[path.length - 2] : p),
      b = path[i + 1] ?? (entry ? path[1] : p),
      l = away(a, b) || 1;
    if (i) index(paving, { a, b: p, radius: width / 2 + (entry ? 1.1 : 0.48), lift }, a, p, 13);
    return { x: p.x, z: p.z, nx: (a.z - b.z) / l, nz: (b.x - a.x) / l };
  });
  const rail = width / 2 + 4;
  const guarded = sections.map((p, i) => {
    const prev = sections[i - 1];
    if (!entry || !prev || Math.min(away(prev, entry), away(p, entry)) < 24) return false;
    for (const side of [-1, 1]) {
      const a = offset(prev, side * rail),
        b = offset(p, side * rail);
      index(rails, { a, b }, a, b, 5);
    }
    return true;
  });
  return { name, width, sections, lift, rail, guarded, closed: !!entry };
}
export const SOUTH_ROADS = [
  road(SOUTH_DRIVE, 11, 'south / avenue'),
  ...VILLA_CIRCUITS.flatMap((c) => [road(c.route, c.width, c.id, c.entry), road(c.approach, 10, c.id + ' / entrance')]),
];

/** Shared contact test for walking and driving. Check the southern
 * course lakes and trees, then the finite guardrails on the circuits. */
export function southRailContact(p: SurveyPoint, yaw: number, halfWidth: number, halfLength: number) {
  if (p.z < 224) return false;
  if (golfSolid(p,yaw,halfWidth,halfLength)) return true;
  const list = rails.get(key(cell(p.x), cell(p.z)));
  if (!list) return false;
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    w = halfWidth + 0.085,
    l = halfLength + 0.085;
  for (const { a, b } of list) {
    const dx = (a.x + b.x) * 0.5 - p.x,
      dz = (a.z + b.z) * 0.5 - p.z;
    const vx = (b.x - a.x) * 0.5,
      vz = (b.z - a.z) * 0.5;
    const x = c * dx - s * dz,
      z = s * dx + c * dz,
      u = c * vx - s * vz,
      v = s * vx + c * vz;
    if (
      Math.abs(x) <= w + Math.abs(u) &&
      Math.abs(z) <= l + Math.abs(v) &&
      Math.abs(x * v - z * u) <= w * Math.abs(v) + l * Math.abs(u)
    )
      return true;
  }
  return false;
}
