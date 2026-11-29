import { VILLA_AIRFIELD } from './villaAirfieldLayout.js';
import { VILLA_SOUTH_GATE as GATE } from './villaSouthGateLayout.js';

type Point = { x: number; z: number };
type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };
export interface VillaApproachStation extends Point { s: number; nx: number; nz: number; half: number }
export const VILLA_AIRPORT_ROAD_WIDTH = 10.2;
export const VILLA_AIRPORT_SHOULDER = .68;
export const VILLA_AIRPORT_DROPOFF = { x: VILLA_AIRFIELD.terminal.x, z: 75, radius: 10.4, footway: 1.03 } as const;
export const VILLA_AIRPORT_MAP_BOUNDS = { minX: -45, maxX: 154, minZ: -75, maxZ: 206 } as const;
const HEAD = VILLA_AIRPORT_DROPOFF, HALF = VILLA_AIRPORT_ROAD_WIDTH / 2;
const start = { x: GATE.x, z: 150.77881 }, halfCircleSteps = 32;
const ease = (v: number) => { const t = Math.max(0, Math.min(1, v)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
function survey(): VillaApproachStation[] {
  const points: Point[] = [start];
  const line = (b: Point) => {
    const a = points[points.length - 1]!, steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 2);
    for (let i = 1; i <= steps; i++) points.push({ x: mix(a.x, b.x, i / steps), z: mix(a.z, b.z, i / steps) });
  };
  const bend = (b: Point, c: Point, d: Point, steps: number) => {
    const a = points[points.length - 1]!;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps, u = 1 - t;
      const cubic = (k: 'x' | 'z') => u ** 3 * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t ** 3 * d[k];
      points.push({ x: cubic('x'), z: cubic('z') });
    }
  };
  line({ x: GATE.x, z: 160 }); line(GATE); line({ x: GATE.x, z: 166 });
  bend({ x: 14, z: 184 }, { x: 30, z: 195 }, { x: 53, z: 195 }, 32);
  bend({ x: 86, z: 195 }, { x: 110, z: 172 }, { x: HEAD.x, z: 142 }, 48);
  line({ x: HEAD.x, z: 97 }); line(HEAD);
  let s = 0;
  return points.map((p, i) => {
    const a = points[Math.max(0, i - 1)]!, b = points[Math.min(points.length - 1, i + 1)]!;
    s += Math.hypot(p.x - a.x, p.z - a.z);
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
    return { ...p, s, nx: dz / len, nz: -dx / len, half: HALF + (HEAD.radius - HALF) * ease((97 - p.z) / (97 - HEAD.z)) };
  });
}
/** Shared, in order from the original south loop to the terminal. No Three.js
 * dependency, scene traversal, approximate screen-space spline or runtime tessellation. */
export const VILLA_AIRPORT_APPROACH_STATIONS: readonly VillaApproachStation[] = survey();
export function villaApproachOffset(p: VillaApproachStation, offset: number): Point {
  return { x: p.x + p.nx * offset, z: p.z + p.nz * offset };
}
export function villaApproachCapPoint(t: number, radius = HEAD.radius as number): Point {
  return { x: HEAD.x + radius * Math.cos(t * Math.PI), z: HEAD.z - radius * Math.sin(t * Math.PI) };
}
const spine = VILLA_AIRPORT_APPROACH_STATIONS;
export const VILLA_AIRPORT_CAP_STEPS = halfCircleSteps;
export const VILLA_AIRPORT_ASPHALT_OUTLINE: readonly Point[] = [
  ...spine.map(p => villaApproachOffset(p, -p.half)),
  ...Array.from({ length: halfCircleSteps - 1 }, (_, i) => villaApproachCapPoint((i + 1) / halfCircleSteps)),
  ...spine.map(p => villaApproachOffset(p, p.half)).reverse(),
];
/** Chainage lookup is for mesh construction and route planning, never collision. */
export function villaApproachStationAt(s: number): VillaApproachStation {
  let lo = 0, hi = spine.length - 1;
  while (lo + 1 < hi) { const mid = (lo + hi) >>> 1; if (spine[mid]!.s < s) lo = mid; else hi = mid; }
  const a = spine[lo]!, b = spine[hi]!, t = Math.max(0, Math.min(1, (s - a.s) / (b.s - a.s)));
  const nx = mix(a.nx, b.nx, t), nz = mix(a.nz, b.nz, t), len = Math.hypot(nx, nz);
  return { x: mix(a.x, b.x, t), z: mix(a.z, b.z, t), s: mix(a.s, b.s, t), nx: nx / len, nz: nz / len, half: mix(a.half, b.half, t) };
}

/** Two shallow summits/cuts have compact C2 falloff: a level public forecourt
 * sits above the existing airfield bench, without covering its runway. At the
 * gate the old hill, including its cross slope under BOTH posts, is exact. */
export function villaAirportRoadbedHeight(x: number, z: number, estateGround: (x: number, z: number) => number): number {
  if (x <= 30 && z <= GATE.z) return estateGround(x, z);
  const bump = (cx: number, cz: number, rx: number, rz: number) => {
    const u = (x - cx) / rx, v = (z - cz) / rz, k = Math.max(0, 1 - u * u - v * v);
    return k * k * k;
  };
  const design = VILLA_AIRFIELD.pavementY + 1.05 * bump(56, 195, 52, 40) - .58 * bump(19, 177, 35, 30) - .57 * bump(102, 151, 37, 39);
  if (x >= 55 || z >= GATE.z + 16) return design;
  const original = (1 - ease((x - 30) / 25)) * (1 - ease((z - GATE.z) / 16));
  return mix(design, estateGround(x, z), original);
}

// Indexed signed distance to the actual mesh outline, including the flared
// concourse and round end, not the bounding rectangle nor a line with a giant
// airport radius. Only the tile's ray crossings / near edges are ever touched
// by ordinary support probes. Even their arrays are never allocated per pose.
const polygon = VILLA_AIRPORT_ASPHALT_OUTLINE, cell = 8, indexedReach = 20;
interface Edge { a: Point; dx: number; dz: number; invLength2: number; xmin: number; xmax: number; zmin: number; zmax: number }
const edges: Edge[] = polygon.map((a, i) => {
  const b = polygon[(i + 1) % polygon.length]!, dx = b.x - a.x, dz = b.z - a.z;
  return { a, dx, dz, invLength2: 1 / (dx * dx + dz * dz), xmin: Math.min(a.x,b.x), xmax: Math.max(a.x,b.x), zmin: Math.min(a.z,b.z), zmax: Math.max(a.z,b.z) };
});
const bounds: Rect = { minX: Math.min(...polygon.map(p => p.x)), maxX: Math.max(...polygon.map(p => p.x)), minZ: Math.min(...polygon.map(p => p.z)), maxZ: Math.max(...polygon.map(p => p.z)) };
const minCol = Math.floor((bounds.minX - indexedReach) / cell), minRow = Math.floor((bounds.minZ - indexedReach) / cell);
const cols = Math.floor((bounds.maxX + indexedReach) / cell) - minCol + 1, rows = Math.floor((bounds.maxZ + indexedReach) / cell) - minRow + 1;
interface Tile { crossings: Edge[]; nearby: Edge[]; rim: Edge[] }
const tiles: Tile[] = Array.from({ length: rows * cols }, () => ({ crossings: [], nearby: [], rim: [] }));
for (const edge of edges) {
  const add = (fromX: number, toX: number, fromZ: number, toZ: number, list: keyof Tile) => {
    for (let r = Math.floor(fromZ / cell) - minRow; r <= Math.floor(toZ / cell) - minRow; r++)
      for (let c = Math.floor(fromX / cell) - minCol; c <= Math.floor(toX / cell) - minCol; c++) tiles[r * cols + c]![list].push(edge);
  };
  if (edge.dz) add(minCol * cell, edge.xmax, edge.zmin, edge.zmax, 'crossings');
  add(edge.xmin - indexedReach, edge.xmax + indexedReach, edge.zmin - indexedReach, edge.zmax + indexedReach, 'nearby');
  add(edge.xmin - 5, edge.xmax + 5, edge.zmin - 5, edge.zmax + 5, 'rim');
}
function tileAt(x: number, z: number) {
  const c = Math.floor(x / cell) - minCol, r = Math.floor(z / cell) - minRow;
  return c >= 0 && c < cols && r >= 0 && r < rows ? tiles[r * cols + c] : undefined;
}
function inside(tile: Tile | undefined, x: number, z: number): boolean {
  let odd = false;
  if (tile) for (const e of tile.crossings) if (z >= e.zmin && z < e.zmax && x < e.a.x + (z - e.a.z) * e.dx / e.dz) odd = !odd;
  return odd;
}
function distance2(e: Edge, x: number, z: number): number {
  const dx = x - e.a.x, dz = z - e.a.z, t = Math.max(0, Math.min(1, (dx * e.dx + dz * e.dz) * e.invLength2));
  const rx = dx - t * e.dx, rz = dz - t * e.dz; return rx * rx + rz * rz;
}
function beyond(x: number, z: number, reach: number): boolean {
  return x < bounds.minX - reach || x > bounds.maxX + reach || z < bounds.minZ - reach || z > bounds.maxZ + reach;
}
/** Signed metres from asphalt, +Infinity outside the requested survey horizon.
 * Larger horizons are available to static landscape builders only. */
export function villaAirportApproachEdgeDistance(x: number, z: number, searchMetres = indexedReach): number {
  if (!Number.isFinite(x) || !Number.isFinite(z) || beyond(x, z, searchMetres)) return Infinity;
  const tile = tileAt(x, z), candidates = searchMetres > indexedReach ? edges : tile?.nearby;
  if (!candidates) return Infinity;
  let min = Infinity; for (const edge of candidates) min = Math.min(min, distance2(edge, x, z));
  const d = Math.sqrt(min); return inside(tile, x, z) ? -d : d <= searchMetres ? d : Infinity;
}
/** Walking has a gravel/paved shoulder. Cars stay on the asphalt. A circular
 * footprint must fit in its entirety. Most point probes do not need a single
 * distance evaluation because the tile's crossings already settle the answer. */
export function villaAirportApproachContains(x: number, z: number, radius = 0, walking = false): boolean {
  const shoulder = walking ? mix(VILLA_AIRPORT_SHOULDER, HEAD.footway, x > 80 ? ease((97 - z) / 18) : 0) : 0;
  return radius >= 0 && radius <= HEAD.radius + HEAD.footway && withinEdge(x,z,shoulder-radius);
}
/** A standing circle on the estate may project just a circular cap beyond
 * its south edge. The gate is exactly straight/constant-width for this metre. */
export function villaAirportGateStandingCapFits(x:number,z:number,radius:number,estateEnd:number) {
  const inset=estateEnd-z;
  return radius>0 && radius<=1 && inset>0 && inset<radius
    && Math.abs(x-GATE.x)+Math.sqrt(radius*radius-inset*inset)<=HALF+VILLA_AIRPORT_SHOULDER;
}
/** Height is also defined just under the batters: finite-difference normals of
 * a last legal tyre/contact point must not jump to unrelated ground. This is
 * NOT permission to walk or drive on that extra 2.5 m. */
export function villaAirportRoadbedNear(x: number, z: number): boolean { return withinEdge(x,z,2.5); }
function withinEdge(x: number, z: number, slack: number): boolean {
  if (beyond(x, z, Math.max(0,slack))) return false;
  const tile = tileAt(x, z); if (!tile) return false;
  const contained = inside(tile, x, z);
  if (contained && slack >= 0) return true;
  if (!contained && slack < 0) return false;
  const list = Math.abs(slack) <= 5 ? tile.rim : tile.nearby, threshold = slack * slack;
  for (const edge of list) if (distance2(edge, x, z) <= threshold) return slack >= 0;
  return contained;
}
/** Slow path only for a chassis near the road rim: form its actual projected
 * hull (tyres plus roof), clip away the part over the estate, then certify the
 * remainder against the pavement. Requiring each edge/disc to fit in either
 * parcel separately creates a false diagonal barrier at the open gate. Input
 * is private, caller-owned scratch; the largest road vehicle has 12 points. */
export function villaAirportFootprintFits(points: Point[], estateEnd?: number): boolean {
  points.sort((a,b)=>a.x-b.x||a.z-b.z);
  const chain=(reverse:boolean)=>{
    const half:Point[]=[];
    for(let j=0;j<points.length;j++) {
      const p=points[reverse?points.length-1-j:j]!;
      while(half.length>=2){const a=half[half.length-2]!,b=half[half.length-1]!;
        if((b.x-a.x)*(p.z-a.z)-(b.z-a.z)*(p.x-a.x)>1e-12)break;half.pop();}
      half.push(p);
    }
    half.pop();return half;
  };
  let body=[...chain(false),...chain(true)];
  if(estateEnd!==undefined){
    const outside:Point[]=[];
    for(let i=0,j=body.length-1;i<body.length;j=i++){
      const a=body[j]!,b=body[i]!,above=a.z>=estateEnd;
      if(above!==(b.z>=estateEnd)) outside.push({x:mix(a.x,b.x,(estateEnd-a.z)/(b.z-a.z)),z:estateEnd});
      if(b.z>=estateEnd)outside.push(b);
    }
    body=outside;
  }
  for(const p of body)if(!villaAirportApproachContains(p.x,p.z))return false;
  // A long chord may still cross the inside of a bend although both ends
  // are supported. The longest chassis diagonal is <7m: its midpoint tile's
  // 5m edge list covers the entire chord without scanning the full alignment.
  for(let i=0,j=body.length-1;i<body.length;j=i++){
    const a=body[j]!,b=body[i]!,dx=b.x-a.x,dz=b.z-a.z;
    const tile=tileAt((a.x+b.x)/2,(a.z+b.z)/2);if(!tile)return false;
    for(const e of tile.rim){const den=dx*e.dz-dz*e.dx;if(Math.abs(den)<1e-12)continue;
      const rx=e.a.x-a.x,rz=e.a.z-a.z,t=(rx*e.dz-rz*e.dx)/den,u=(rx*dz-rz*dx)/den;
      if(t>1e-9&&t<1-1e-9&&u>=0&&u<1)return false;}
  }
  return true;
}
