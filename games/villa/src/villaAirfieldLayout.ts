/** Civil survey in world metres, +X east, +Z south. Original airport stock was
 * drawn on this local grid; the terminal, standing fleet and apron move together.
 * The private apron, its stands, the promenade, the service road and the car park
 * live in villaPrivateApron.ts and are re-exported here for the whole estate. */
import {
  VILLA_AIRFIELD_OFFSET_X, villaAirfieldX, VILLA_PRIVATE_APRON, VILLA_PRIVATE_PROMENADE, VILLA_PRIVATE_STANDS, VILLA_PRIVATE_WILLOW,
  VILLA_PRIVATE_SKYLARK, VILLA_PRIVATE_G650, VILLA_PRIVATE_WALK, VILLA_PRIVATE_WALK_HALF, VILLA_PRIVATE_WALK_PANELS,
  VILLA_PRIVATE_BRANCHES, VILLA_PRIVATE_BOARDING_ROUTES, VILLA_PRIVATE_TAXI_CENTRE_X,
  VILLA_PRIVATE_TAXI_CLEARANCE, VILLA_PRIVATE_AIRCRAFT, VILLA_PRIVATE_DROPOFF_EDGE_X, VILLA_PRIVATE_WING_HEADROOM, villaPrivateWalkContains, villaPrivateWingUnderside,
  VILLA_APRON_SERVICE_ROAD, VILLA_APRON_SERVICE_ROAD_EAST, VILLA_APRON_CAR_PARK, VILLA_APRON_NORTH_LINK, VILLA_APRON_NORTH_ALLEY,
  VILLA_APRON_CAR_PARK_NORTH, VILLA_APRON_CAR_PARK_MID, villaPrivateApronContains,
  VILLA_AIRFIELD_PAVEMENT_Y, VILLA_APRON_SERVICE_Y, VILLA_PRIVATE_FOOT_PANELS, VILLA_APRON_FOOT_PANELS, villaPrivateApronFootprintFits, villaPrivateFootContains,
  villaPrivatePivotRadius, type VillaPrivateAircraft, type VillaPrivateStand,
} from './villaPrivateApron.js';
import { flightArc } from './villaFlightPath.js';
export {
  VILLA_AIRFIELD_OFFSET_X, villaAirfieldX, VILLA_PRIVATE_APRON, VILLA_PRIVATE_PROMENADE, VILLA_PRIVATE_STANDS, VILLA_PRIVATE_WILLOW,
  VILLA_PRIVATE_SKYLARK, VILLA_PRIVATE_G650, VILLA_PRIVATE_WALK, VILLA_PRIVATE_WALK_HALF, VILLA_PRIVATE_WALK_PANELS,
  VILLA_PRIVATE_BRANCHES, VILLA_PRIVATE_BOARDING_ROUTES, VILLA_PRIVATE_TAXI_CENTRE_X,
  VILLA_PRIVATE_TAXI_CLEARANCE, VILLA_PRIVATE_AIRCRAFT, VILLA_PRIVATE_DROPOFF_EDGE_X, VILLA_PRIVATE_WING_HEADROOM, villaPrivateWalkContains, villaPrivateWingUnderside,
  VILLA_APRON_SERVICE_ROAD, VILLA_APRON_SERVICE_ROAD_EAST, VILLA_APRON_CAR_PARK, VILLA_APRON_NORTH_LINK, VILLA_APRON_NORTH_ALLEY,
  VILLA_APRON_CAR_PARK_NORTH, VILLA_APRON_CAR_PARK_MID, villaPrivateApronContains,
  VILLA_AIRFIELD_PAVEMENT_Y, VILLA_APRON_SERVICE_Y, VILLA_PRIVATE_FOOT_PANELS, VILLA_APRON_FOOT_PANELS, villaPrivateApronFootprintFits, villaPrivateFootContains,
  villaPrivatePivotRadius,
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

/** The parallel taxiway's painted centre line, and the runway's. */
export const VILLA_TAXIWAY_CENTRE_X = (VILLA_AIRFIELD.taxiway.minX + VILLA_AIRFIELD.taxiway.maxX) / 2;
export const VILLA_RUNWAY_CENTRE_X = (VILLA_AIRFIELD.runway.minX + VILLA_AIRFIELD.runway.maxX) / 2;
/** The one connector every private aeroplane uses, on the way out and home. */
export const VILLA_PRIVATE_CONNECTOR_Z = 35;
/** Where an arrival touches down, on the runway centre line. */
export const VILLA_AIRFIELD_TOUCHDOWN_Z = -160;
/** The tightest ground radius the track follower can hold at taxi speed. */
const VILLA_ROUTE_RADIUS = 6;

/** The main gear an arriving aeroplane turns on, and the swing it sweeps. */
export interface VillaPrivatePivot {
  /** The main gear, in world metres. */
  readonly x: number;
  readonly z: number;
  /** The radius of the swing: the largest distance from that gear to any point
   * of the airframe. */
  readonly radius: number;
  /** Where the wheel-contact reference point stands when the turn begins. */
  readonly entry: { x: number; z: number };
}

export interface VillaPrivateTaxiRoute {
  /** The wheel-contact reference point, from the parked stand to the runway. */
  readonly out: readonly { x: number; z: number }[];
  /** The same corridor in reverse, ending where the turn on the main gear
   * begins. */
  readonly back: readonly { x: number; z: number }[];
  readonly pivot: VillaPrivatePivot;
}

/** The published ground route of one stand. The reference point leaves the
 * stand on a STRAIGHT lead-in lane, turns onto the parallel taxiway, runs
 * north to the connector, crosses east and turns onto the runway centre line.
 * Coming home it runs the same corridor backwards and finishes on the main
 * gear, where the aeroplane turns on the spot to face east again.
 *
 * The turn radius is the aeroplane's own minimum, or the six metres the track
 * follower can hold on the ground, whichever is larger. */
function privateTaxiRoute(stand: VillaPrivateStand, aircraft: VillaPrivateAircraft): VillaPrivateTaxiRoute {
  const r = Math.max(aircraft.turnRadius, VILLA_ROUTE_RADIUS);
  const tx = VILLA_TAXIWAY_CENTRE_X, rx = VILLA_RUNWAY_CENTRE_X, cz = VILLA_PRIVATE_CONNECTOR_Z;
  const laneZ = stand.z;
  const p = (x: number, z: number) => ({ x, z });
  const entry = p(stand.x - 2 * aircraft.mainGearZ, laneZ);
  return {
    out: [
      p(stand.x, laneZ),
      p(tx - r, laneZ),
      ...flightArc(tx - r, laneZ - r, r, Math.PI / 2, 0, 10),
      p(tx, cz + r),
      ...flightArc(tx + r, cz + r, r, Math.PI, Math.PI * 1.5, 10),
      p(rx - r, cz),
      ...flightArc(rx - r, cz - r, r, Math.PI / 2, 0, 10),
      p(rx, cz - r),
    ],
    back: [
      p(rx, VILLA_AIRFIELD_TOUCHDOWN_Z),
      p(rx, cz - r),
      ...flightArc(rx - r, cz - r, r, 0, Math.PI / 2, 10),
      p(tx + r, cz),
      ...flightArc(tx + r, cz + r, r, -Math.PI / 2, -Math.PI, 10),
      p(tx, laneZ - r),
      ...flightArc(tx - r, laneZ - r, r, 0, Math.PI / 2, 10),
      p(tx - r, laneZ),
      p(entry.x, laneZ),
    ],
    pivot: { x: stand.x - aircraft.mainGearZ, z: laneZ, radius: villaPrivatePivotRadius(aircraft), entry },
  };
}

export const VILLA_PRIVATE_TAXI_ROUTES: Readonly<Record<'willow' | 'skylark' | 'g650', VillaPrivateTaxiRoute>> = {
  willow: privateTaxiRoute(VILLA_PRIVATE_WILLOW, VILLA_PRIVATE_AIRCRAFT.willow),
  skylark: privateTaxiRoute(VILLA_PRIVATE_SKYLARK, VILLA_PRIVATE_AIRCRAFT.skylark),
  g650: privateTaxiRoute(VILLA_PRIVATE_G650, VILLA_PRIVATE_AIRCRAFT.g650),
};

/** The declared taxi-out path of every player stand: the wheel-contact
 * reference point, from the parked stand, along the straight lead-in lane,
 * onto the parallel taxiway, through the connector and onto the runway. */
export const VILLA_PRIVATE_TAXI_OUT: Readonly<Record<'willow' | 'skylark' | 'g650', readonly { x: number; z: number }[]>> = {
  willow: VILLA_PRIVATE_TAXI_ROUTES.willow.out,
  skylark: VILLA_PRIVATE_TAXI_ROUTES.skylark.out,
  g650: VILLA_PRIVATE_TAXI_ROUTES.g650.out,
};

/** The way home: the same corridor in reverse, ending where the arriving
 * aeroplane begins its turn on the main gear. */
export const VILLA_PRIVATE_TAXI_BACK: Readonly<Record<'willow' | 'skylark' | 'g650', readonly { x: number; z: number }[]>> = {
  willow: VILLA_PRIVATE_TAXI_ROUTES.willow.back,
  skylark: VILLA_PRIVATE_TAXI_ROUTES.skylark.back,
  g650: VILLA_PRIVATE_TAXI_ROUTES.g650.back,
};

/** The main gear each arriving aeroplane turns on, and the swing it sweeps. */
export const VILLA_PRIVATE_PIVOT: Readonly<Record<'willow' | 'skylark' | 'g650', VillaPrivatePivot>> = {
  willow: VILLA_PRIVATE_TAXI_ROUTES.willow.pivot,
  skylark: VILLA_PRIVATE_TAXI_ROUTES.skylark.pivot,
  g650: VILLA_PRIVATE_TAXI_ROUTES.g650.pivot,
};

/** The ground one private aeroplane may legally occupy: its own lead-in
 * lane, the parallel taxiway, the one connector it uses and the runway. The
 * public apron, the terminal and the landside are NOT on it. */
export function villaPrivateTaxiCorridor(x: number, z: number, stand: VillaPrivateStand): boolean {
  const field = VILLA_AIRFIELD;
  if (x >= field.taxiway.minX && x <= field.taxiway.maxX && z >= field.taxiway.minZ && z <= field.taxiway.maxZ) return true;
  if (x >= field.runway.minX && x <= field.runway.maxX && z >= field.runway.minZ && z <= field.runway.maxZ) return true;
  const connector = field.connectors.find(c => c.minZ <= VILLA_PRIVATE_CONNECTOR_Z && VILLA_PRIVATE_CONNECTOR_Z <= c.maxZ)!;
  if (x >= connector.minX && x <= connector.maxX && z >= connector.minZ && z <= connector.maxZ) return true;
  // The lead-in lane. Beside its own stand the lane opens out, so the
  // aeroplane can swing round on the pavement if a pilot wants to face the
  // other way; further out it is the painted lane and nothing else.
  const half = x <= stand.x + 12 ? 14 : 4;
  return Math.abs(z - stand.z) <= half && x >= stand.x - 14 && x <= field.taxiway.maxX;
}

/** A wheel must stand on pavement, and the aeroplane must stay inside its own
 * corridor. The reference point is the wheel-contact origin; the wheels are
 * carried with it. */
export function villaPrivateTaxiFits(x: number, z: number, heading: number,
  stand: VillaPrivateStand, aircraft: VillaPrivateAircraft): boolean {
  if (!villaPrivateTaxiCorridor(x, z, stand)) return false;
  const c = Math.cos(heading), s = Math.sin(heading);
  for (const g of aircraft.gear) {
    if (!villaAirfieldPavementContains(x + c * g.x - s * g.z, z + s * g.x + c * g.z, .10)) return false;
  }
  return true;
}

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
 * Test individual wheel contacts so a chassis may straddle adjacent surfaces.
 * The inset is measured from the edge of the PAVED SURFACE, not from the edge of
 * each slab: where two slabs meet, a wheel may stand on the seam without hanging
 * over the turf, so the whole inset ring has to lie on pavement. */
export function villaAirfieldPavementContains(x: number, z: number, inset = 0): boolean {
  if (!(inset >= 0)) return false;
  const on = (px: number, pz: number) => VILLA_AIRFIELD_PAVED.some(
    r => px >= r.minX && px <= r.maxX && pz >= r.minZ && pz <= r.maxZ);
  if (inset === 0) return on(x, z);
  const d = inset / Math.SQRT2;
  for (const [dx, dz] of [[inset, 0], [-inset, 0], [0, inset], [0, -inset],
    [d, d], [d, -d], [-d, d], [-d, -d]] as const) if (!on(x + dx, z + dz)) return false;
  return true;
}
