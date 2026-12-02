/** Civil survey in world metres, +X east, +Z south. Original airport stock was
 * drawn on this local grid; the terminal, standing fleet and apron move together. */
export const VILLA_AIRFIELD_OFFSET_X = 900;
export const villaAirfieldX = (localX: number) => VILLA_AIRFIELD_OFFSET_X + localX;
const tx = villaAirfieldX(110), rz = 35;
export const VILLA_AIRFIELD = {
  benchY: .755, pavementY: .84,
  terminal: { x: tx, z: 59, width: 25, depth: 8.4 },
  apron: { minX: villaAirfieldX(82.1), maxX: villaAirfieldX(125.1), minZ: -44.2, maxZ: 48.8 },
  runway: { minX: villaAirfieldX(133.1), maxX: villaAirfieldX(148.5), minZ: -315, maxZ: 135 },
  privateStand: { x: tx + 7, z: rz, heading: Math.PI / 2 }, // +X, wheel contact at pavementY
  boarding: { x: tx + 7, z: rz + 2.2 }, taxiZ: rz,
} as const;
export const VILLA_AIRPORT_DROPOFF = { x: tx, z: 75, radius: 10.4, footway: 1.03 } as const;
export const VILLA_TAXIWAYS = [-29, rz] as const;
export const villaTaxiHalfWidth = (u: number) => (6.8 + 3.3*u*u + 2*(1-u)**3)/2;
/** Wheel-point parcel, not a licence for vehicles or walkers to roam airside.
 * Test individual wheel contacts so a chassis may straddle adjacent surfaces. */
export function villaAirfieldPavementContains(x: number, z: number, inset = 0): boolean {
  const { apron, runway } = VILLA_AIRFIELD;
  const inside = (r: typeof apron | typeof runway) => x >= r.minX + inset && x <= r.maxX - inset && z >= r.minZ + inset && z <= r.maxZ - inset;
  if (inside(apron) || inside(runway)) return true;
  const u = (x - villaAirfieldX(124.5))/10;
  return u >= 0 && u <= 1 && VILLA_TAXIWAYS.some(s => Math.abs(z-s) <= villaTaxiHalfWidth(u)-inset);
}
/** The first metre overlaps the public court; it does not cut through the
 * terminal, tower or decorative aircraft. Only the last leg is painted apron. */
export const VILLA_PRIVATE_WALK = [
  {x:tx+8,z:69}, {x:tx+18,z:69}, {x:tx+18,z:48}, {x:tx+7,z:48}, VILLA_AIRFIELD.boarding,
] as const;
export const VILLA_PRIVATE_WALK_HALF = 1.1;
const [a,b,c,d,e] = VILLA_PRIVATE_WALK, w = VILLA_PRIVATE_WALK_HALF;
// Butt-jointed pavement panels (no overlapping coplanar strips at bends).
export const VILLA_PRIVATE_WALK_PANELS = [
  {minX:a.x-w,maxX:b.x+w,minZ:a.z-w,maxZ:a.z+w},
  {minX:b.x-w,maxX:b.x+w,minZ:c.z+w,maxZ:b.z-w},
  {minX:d.x-w,maxX:c.x+w,minZ:c.z-w,maxZ:c.z+w},
  {minX:e.x-w,maxX:d.x+w,minZ:e.z-w,maxZ:d.z-w},
] as const;
const perimeter = [[a.x-w,a.z+w],[b.x+w,b.z+w],[c.x+w,c.z-w],[d.x+w,d.z-w],[e.x+w,e.z-w],
  [e.x-w,e.z-w],[d.x-w,d.z+w],[c.x-w,c.z+w],[b.x-w,b.z-w],[a.x-w,a.z-w]];
export function villaPrivateWalkContains(x:number,z:number,radius=0):boolean {
  if (!(radius>=0 && x>=e.x-w && x<=b.x+w && z>=e.z-w && z<=a.z+w)) return false;
  if (!VILLA_PRIVATE_WALK_PANELS.some(r=>x>=r.minX && x<=r.maxX && z>=r.minZ && z<=r.maxZ)) return false;
  if (!radius) return true;
  // Distance to the actual outline, not panel erosion (which would seal every joint).
  return perimeter.every(([ax,az],i)=>{
    const [bx,bz]=perimeter[(i+1)%perimeter.length]!,cx=Math.min(Math.max(x,Math.min(ax,bx)),Math.max(ax,bx)),cz=Math.min(Math.max(z,Math.min(az,bz)),Math.max(az,bz));
    return (x-cx)**2+(z-cz)**2>=radius*radius;
  });
}
