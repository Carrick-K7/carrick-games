/** Civil survey in world metres, +X east, +Z south. Original airport stock was
 * drawn on this local grid; the terminal, standing fleet and apron move together.
 * The private apron, its stands, the promenade, the service road and the car park
 * live in villaPrivateApron.ts and are re-exported here for the whole estate. */
import {
  VILLA_AIRFIELD_OFFSET_X, villaAirfieldX, VILLA_PRIVATE_APRON, VILLA_PRIVATE_PROMENADE, VILLA_PRIVATE_STANDS, VILLA_PRIVATE_WILLOW,
  VILLA_PRIVATE_SKYLARK, VILLA_PRIVATE_G650, VILLA_PRIVATE_WALK, VILLA_PRIVATE_WALK_HALF, VILLA_PRIVATE_WALK_PANELS,
  VILLA_PRIVATE_BRANCHES, VILLA_PRIVATE_BOARDING_ROUTES, VILLA_PRIVATE_TAXI_OUT, VILLA_PRIVATE_TAXI_CENTRE_X,
  VILLA_PRIVATE_TAXI_CLEARANCE, VILLA_PRIVATE_AIRCRAFT, VILLA_PRIVATE_DROPOFF_EDGE_X, VILLA_PRIVATE_WING_HEADROOM, villaPrivateWalkContains, villaPrivateWingUnderside,
  VILLA_APRON_SERVICE_ROAD, VILLA_APRON_SERVICE_ROAD_EAST, VILLA_APRON_CAR_PARK, villaPrivateApronContains,
  VILLA_AIRFIELD_PAVEMENT_Y, VILLA_APRON_SERVICE_Y, VILLA_PRIVATE_FOOT_PANELS, villaPrivateApronFootprintFits, villaPrivateFootContains,
} from './villaPrivateApron.js';
export {
  VILLA_AIRFIELD_OFFSET_X, villaAirfieldX, VILLA_PRIVATE_APRON, VILLA_PRIVATE_PROMENADE, VILLA_PRIVATE_STANDS, VILLA_PRIVATE_WILLOW,
  VILLA_PRIVATE_SKYLARK, VILLA_PRIVATE_G650, VILLA_PRIVATE_WALK, VILLA_PRIVATE_WALK_HALF, VILLA_PRIVATE_WALK_PANELS,
  VILLA_PRIVATE_BRANCHES, VILLA_PRIVATE_BOARDING_ROUTES, VILLA_PRIVATE_TAXI_OUT, VILLA_PRIVATE_TAXI_CENTRE_X,
  VILLA_PRIVATE_TAXI_CLEARANCE, VILLA_PRIVATE_AIRCRAFT, VILLA_PRIVATE_DROPOFF_EDGE_X, VILLA_PRIVATE_WING_HEADROOM, villaPrivateWalkContains, villaPrivateWingUnderside,
  VILLA_APRON_SERVICE_ROAD, VILLA_APRON_SERVICE_ROAD_EAST, VILLA_APRON_CAR_PARK, villaPrivateApronContains,
  VILLA_AIRFIELD_PAVEMENT_Y, VILLA_APRON_SERVICE_Y, VILLA_PRIVATE_FOOT_PANELS, villaPrivateApronFootprintFits, villaPrivateFootContains,
} from './villaPrivateApron.js';
export type { VillaPrivateAircraft, VillaPrivateDoor, VillaPrivateStand, VillaPrivateWingRow } from './villaPrivateApron.js';

const tx = villaAirfieldX(110), rz = 35;
/** The five taxiway-to-runway connectors, as world z centre lines. */
export const VILLA_TAXIWAYS = [-325, -29, 35, 130, 545] as const;
/** Every connector is fifteen metres wide. */
export const VILLA_CONNECTOR_HALF_WIDTH = 7.5;
/** The painted runway markings, shared by the geometry and its tests. */
export const VILLA_RUNWAY_MARKINGS = {
  edgeInset: .62, edgeWidth: .2, dashWidth: .42, dashLength: 6.3, dashPitch: 12,
} as const;

export const VILLA_AIRPORT_DROPOFF = { x: tx, z: 75, radius: 10.4, footway: 1.03 } as const;

export const VILLA_AIRFIELD = {
  benchY: .755, pavementY: VILLA_AIRFIELD_PAVEMENT_Y,
  terminal: { x: tx, z: 59, width: 25, depth: 8.4 },
  apron: { minX: villaAirfieldX(82.1), maxX: villaAirfieldX(125.1), minZ: -44.2, maxZ: 48.8 },
  privateApron: VILLA_PRIVATE_APRON,
  taxiway: { minX: villaAirfieldX(214), maxX: villaAirfieldX(229), minZ: -340, maxZ: 560 },
  runway: { minX: villaAirfieldX(256.5), maxX: villaAirfieldX(286.5), minZ: -340, maxZ: 560 },
  connectors: VILLA_TAXIWAYS.map(z => ({
    minX: villaAirfieldX(229), maxX: villaAirfieldX(256.5), minZ: z - VILLA_CONNECTOR_HALF_WIDTH, maxZ: z + VILLA_CONNECTOR_HALF_WIDTH,
  })),
  // The Willow is the flyable tourer, so it keeps the field's own stand and
  // boarding datum. The two jets are read from VILLA_PRIVATE_STANDS.
  privateStand: { x: VILLA_PRIVATE_WILLOW.x, z: VILLA_PRIVATE_WILLOW.z, heading: VILLA_PRIVATE_WILLOW.heading },
  boarding: { x: VILLA_PRIVATE_WILLOW.boarding.x, z: VILLA_PRIVATE_WILLOW.boarding.z },
  taxiZ: rz,
} as const;

export type VillaAirfieldRect = { minX: number; maxX: number; minZ: number; maxZ: number };
/** Every paved rectangle of the field, in one list. */
export const VILLA_AIRFIELD_PAVED: readonly VillaAirfieldRect[] = [
  VILLA_AIRFIELD.apron, VILLA_AIRFIELD.privateApron, VILLA_AIRFIELD.taxiway, VILLA_AIRFIELD.runway,
  ...VILLA_AIRFIELD.connectors,
];

/** The turf bench that carries the whole field. Derived from the union of the
 * paved rectangles, so the drawn plinth and the reported ground height can never
 * drift apart. */
export const VILLA_AIRFIELD_BENCH = {
  minX: Math.min(...VILLA_AIRFIELD_PAVED.map(r => r.minX)) - 1.3,
  maxX: Math.max(...VILLA_AIRFIELD_PAVED.map(r => r.maxX)) + 5.3,
  minZ: Math.min(...VILLA_AIRFIELD_PAVED.map(r => r.minZ)) - 8,
  maxZ: Math.max(...VILLA_AIRFIELD_PAVED.map(r => r.maxZ)) + 8,
} as const;

/** Wheel-point parcel, not a licence for vehicles or walkers to roam airside.
 * Test individual wheel contacts so a chassis may straddle adjacent surfaces. */
export function villaAirfieldPavementContains(x: number, z: number, inset = 0): boolean {
  if (!(inset >= 0)) return false;
  const inside = (r: VillaAirfieldRect) => x >= r.minX + inset && x <= r.maxX - inset && z >= r.minZ + inset && z <= r.maxZ - inset;
  return VILLA_AIRFIELD_PAVED.some(inside);
}
