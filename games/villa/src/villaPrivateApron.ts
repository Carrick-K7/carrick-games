import { HANGAR_FOOTPATH } from './villaHangar.js';
import { VILLA_GRAND_JET as jet } from './villaGrandJetModelDatums.js';
import { GRAND_JET_WING } from './villaG700Wings.js';

/** Estate survey in world metres. All three aircraft face north. */
export const VILLA_AIRFIELD_OFFSET_X = 0;
export const villaAirfieldX = (x:number) => x;
export const VILLA_PRIVATE_APRON={minX:82,maxX:185,minZ:35,maxZ:104};
export const VILLA_PRIVATE_TAXI_CENTRE_X=260;
export const VILLA_PRIVATE_TAXI_CLEARANCE=1.5;
export const VILLA_PRIVATE_WING_HEADROOM=2.2;
export const VILLA_PRIVATE_DROPOFF_EDGE_X=126;
export const VILLA_AIRFIELD_PAVEMENT_Y=.04;
export const VILLA_APRON_SERVICE_Y=VILLA_AIRFIELD_PAVEMENT_Y+.004;

export type VillaPrivateDoorSide = 'port' | 'starboard';

/** One door per airframe. forward is measured along the nose direction from
 * the stand reference point (the wheel-contact origin), outboard is measured
 * from the centre line to the passenger's standing place. */
export interface VillaPrivateDoor {
  readonly forward: number;
  readonly outboard: number;
  readonly side: VillaPrivateDoorSide;
}

/** One wing row: |x| from the centre line, the waterline height above the
 * pavement, and the leading/trailing edges in the airframe's own z axis
 * (negative z is forward of the stand reference point). */
export interface VillaPrivateWingRow {
  readonly span: number;
  readonly y: number;
  readonly leading: number;
  readonly trailing: number;
  readonly thickness: number;
}

/** The horizontal tail, when it is a surface a walkway could meet. */
export interface VillaPrivateTailplane {
  readonly span: number;
  readonly y: number;
  readonly leading: number;
  readonly trailing: number;
  readonly thickness: number;
}

/** One tyre contact point of the real airframe, in the airframe's own
 * frame: x outboard of the centre line, z aft of the reference point. */
export interface VillaPrivateGearPoint {
  readonly x: number;
  readonly z: number;
  readonly r: number;
}

export interface VillaPrivateAircraft {
  readonly id: 'willow' | 'skylark' | 'g700';
  readonly halfSpan: number;
  /** Airframe z of the NOSE wheel: how far forward of the wheel-contact
   * reference point the front wheel sits (negative = forward). The taxi-out
   * lane is declared for the REFERENCE point, so the front wheel reaches the
   * taxiway's painted centre line this far ahead of it. */
  readonly noseWheelZ: number;
  /** Airframe z of the MAIN gear: the pivot an arriving aeroplane turns on.
   * It is aft of the reference point, so its world x is stand.x - mainGearZ. */
  readonly mainGearZ: number;
  /** The three tyre contacts, transcribed from the real gear tables. */
  readonly gear: readonly VillaPrivateGearPoint[];
  /** The smallest ground turn radius this airframe can hold on its own
   * wheels, in metres. The declared taxi-out route never turns tighter. */
  readonly turnRadius: number;
  /** Airframe z of the nose (negative = forward of the stand reference). */
  readonly noseZ: number;
  /** Airframe z of the tail. */
  readonly tailZ: number;
  /** Widest measured half beam of the fuselage. */
  readonly fuselageHalf: number;
  readonly door: VillaPrivateDoor;
  readonly wing: readonly VillaPrivateWingRow[];
  readonly tailplane: VillaPrivateTailplane | null;
}

/** The underside of a wing panel above the pavement: the waterline less 0.40
 * of the camber scale, exactly as the executive jet's collision hull measures
 * it. A path under a panel is only safe where this clears the headroom. */
export function villaPrivateWingUnderside(row: { readonly y: number; readonly thickness: number }): number {
  return row.y - 0.4 * row.thickness;
}

/** The radius an arriving aeroplane sweeps while it turns on its MAIN GEAR.
 * It is the largest distance from that gear to any point of the airframe: the
 * nose tip, the tail tip, every wing tip and the tailplane tips all count and
 * the largest one wins. The gear is the pivot, so this circle is the region the
 * manoeuvre may never touch. */
export function villaPrivatePivotRadius(aircraft: VillaPrivateAircraft): number {
  const mg = aircraft.mainGearZ;
  let radius = Math.max(Math.abs(aircraft.noseZ - mg), Math.abs(aircraft.tailZ - mg));
  for (const row of aircraft.wing) {
    radius = Math.max(radius, Math.hypot(row.span, Math.abs(row.leading - mg)), Math.hypot(row.span, Math.abs(row.trailing - mg)));
  }
  const tail = aircraft.tailplane;
  if (tail) radius = Math.max(radius, Math.hypot(tail.span, Math.abs(tail.leading - mg)), Math.hypot(tail.span, Math.abs(tail.trailing - mg)));
  return radius;
}

/** The Willow tourer, read off villaPrivatePlaneCraft.ts and
 * villaPrivatePlane.ts: cabin door seam local z -1.13...0.535, fuselage half
 * beam 0.797 m, main wing underside 2.33 m, horizontal tail 1.56 m high with
 * its tip 1.74 m outboard. The lift struts stand at local z 0.19...0.91 and
 * stay below 2.2 m within 3.07 m of the centre line, so the boarding place is
 * taken at the FORWARD edge of the door seam, 1.13 m ahead of the main-gear
 * reference, clear of the struts and of the tail. */
export const VILLA_PRIVATE_WILLOW_AIRCRAFT: VillaPrivateAircraft = {
  id: 'willow', halfSpan: 5.335, noseWheelZ: -1.52, mainGearZ: 0.48, turnRadius: 2.20, noseZ: -2.53, tailZ: 4.65, fuselageHalf: 0.797,
  gear: [{ x: 0, z: -1.52, r: .205 }, { x: -1.06, z: 0.48, r: .245 }, { x: 1.06, z: 0.48, r: .245 }],
  door: { forward: 1.13, outboard: 2.2, side: 'starboard' },
  wing: [
    { span: 0.570, y: 2.393, leading: -0.720, trailing: 0.989, thickness: 0.157 },
    { span: 0.960, y: 2.398, leading: -0.740, trailing: 1.012, thickness: 0.162 },
    { span: 2.205, y: 2.437, leading: -0.660, trailing: 0.984, thickness: 0.142 },
    { span: 3.630, y: 2.471, leading: -0.553, trailing: 0.594, thickness: 0.111 },
    { span: 4.190, y: 2.489, leading: -0.507, trailing: 0.594, thickness: 0.086 },
    { span: 4.320, y: 2.492, leading: -0.491, trailing: 0.594, thickness: 0.083 },
    { span: 4.430, y: 2.494, leading: -0.476, trailing: 0.594, thickness: 0.081 },
    { span: 4.985, y: 2.507, leading: -0.410, trailing: 0.821, thickness: 0.069 },
    { span: 5.130, y: 2.508, leading: -0.360, trailing: 0.797, thickness: 0.066 },
    { span: 5.270, y: 2.510, leading: -0.220, trailing: 0.684, thickness: 0.057 },
    { span: 5.335, y: 2.510, leading: 0.076, trailing: 0.480, thickness: 0.045 },
  ],
  tailplane: { span: 1.740, y: 1.595, leading: 3.540, trailing: 4.381, thickness: 0.099 },
};

/** The executive jet, read off villaExecutiveJetModelDatums.ts and the
 * EXECUTIVE_WING stations: the entry door sits at local z -3.75 with the
 * standing place 3.05 m outboard on the PORT side, the fuselage half beam is
 * 1.220 m, and the wing waterline runs 1.31 m at the root up to 2.64 m at the
 * tip. Its underside is 1.16 m at the root, so the wing hangs far below head
 * height and no walkway may pass under it. */
export const VILLA_PRIVATE_SKYLARK_AIRCRAFT: VillaPrivateAircraft = {
  id: 'skylark', halfSpan: 10.70, noseWheelZ: -6.23, mainGearZ: 1.70, turnRadius: 5.20, noseZ: -9.35, tailZ: 9.35, fuselageHalf: 1.220,
  gear: [{ x: 0, z: -6.23, r: .305 }, { x: -1.70, z: 1.70, r: .390 }, { x: 1.70, z: 1.70, r: .390 }],
  door: { forward: 3.75, outboard: 3.05, side: 'port' },
  wing: [
    { span: 0.830, y: 1.310, leading: -1.800, trailing: 2.600, thickness: 0.385 },
    { span: 1.700, y: 1.325, leading: -1.580, trailing: 2.770, thickness: 0.350 },
    { span: 3.050, y: 1.395, leading: -0.930, trailing: 2.910, thickness: 0.290 },
    { span: 5.400, y: 1.520, leading: 0.240, trailing: 3.080, thickness: 0.210 },
    { span: 7.150, y: 1.664, leading: 1.020, trailing: 3.180, thickness: 0.155 },
    { span: 9.550, y: 1.815, leading: 2.080, trailing: 3.280, thickness: 0.103 },
    { span: 9.960, y: 1.890, leading: 2.250, trailing: 3.290, thickness: 0.096 },
    { span: 10.280, y: 2.010, leading: 2.460, trailing: 3.310, thickness: 0.072 },
    { span: 10.550, y: 2.310, leading: 2.660, trailing: 3.340, thickness: 0.058 },
    { span: 10.700, y: 2.640, leading: 2.850, trailing: 3.380, thickness: 0.045 },
  ],
  tailplane: null,
};

export const VILLA_PRIVATE_G700_AIRCRAFT: VillaPrivateAircraft = {
  id:'g700', halfSpan:jet.halfSpan, noseWheelZ:jet.gear[0].z, mainGearZ:jet.gear[1].z, turnRadius:8,
  noseZ:jet.noseZ,tailZ:jet.tailZ, fuselageHalf:1.38, gear:jet.gear,
  door:{forward:-jet.door.z, outboard:-jet.door.foot.x, side:'port'},
  wing:GRAND_JET_WING.map(([span,y,leading,trailing,thickness])=>({span,y,leading,trailing,thickness})),
  tailplane:{span:4.85,y:7.56,leading:14.085,trailing:16.635,thickness:.19},
};

export const VILLA_PRIVATE_AIRCRAFT: Readonly<Record<'willow' | 'skylark' | 'g700', VillaPrivateAircraft>> = {
  willow: VILLA_PRIVATE_WILLOW_AIRCRAFT, skylark: VILLA_PRIVATE_SKYLARK_AIRCRAFT, g700: VILLA_PRIVATE_G700_AIRCRAFT,
};

export type VillaPrivateStandKind = 'willow' | 'skylark' | 'g700' | 'mark';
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
  /** Where a passenger stands to board. Derived from the door table. */
  readonly boarding: { x: number; z: number };
}

function stand(aircraft:VillaPrivateAircraft,x:number,z:number,r:number):VillaPrivateStand {
  const {id,door}=aircraft;
  return {id,kind:id,x,z,heading:0,minX:x-r,maxX:x+r,minZ:z-r,maxZ:z+r,
    boarding:{x:x+(door.side==='port'?-1:1)*door.outboard,z:z-door.forward}};
}
export const VILLA_PRIVATE_G700=stand(VILLA_PRIVATE_G700_AIRCRAFT,160,60,25);
export const VILLA_PRIVATE_SKYLARK=stand(VILLA_PRIVATE_SKYLARK_AIRCRAFT,118,90,14);
export const VILLA_PRIVATE_WILLOW=stand(VILLA_PRIVATE_WILLOW_AIRCRAFT,90,90,8);
export const VILLA_PRIVATE_STANDS=[VILLA_PRIVATE_G700,VILLA_PRIVATE_SKYLARK,VILLA_PRIVATE_WILLOW] as const;
export const VILLA_PRIVATE_WALK_HALF=1.5, VILLA_PRIVATE_PROMENADE_CENTRE_X=130;
const panel=(minX:number,maxX:number,minZ:number,maxZ:number)=>({minX,maxX,minZ,maxZ});
export const VILLA_PRIVATE_PROMENADE=panel(128.5,131.5,20.5,70.5);
const g=VILLA_PRIVATE_G700.boarding, s=VILLA_PRIVATE_SKYLARK.boarding, w=VILLA_PRIVATE_WILLOW.boarding;
export const VILLA_PRIVATE_BRANCHES={
  kerb:panel(122,128.5,20.5,23.5),
  g700Run:panel(131.5,g.x+1.3,41.5,44.5), g700Approach:panel(g.x-1.3,g.x+1.3,44.5,g.z+1.3),
  skylarkRun:panel(s.x-1.3,128.5,67.5,70.5), skylarkApproach:panel(s.x-1.3,s.x+1.3,70.5,s.z+1.3),
  willowRun:panel(w.x-1.2,s.x-1.3,67.5,70.5), willowApproach:panel(w.x-1.2,w.x+1.2,70.5,w.z+1.1)
};
export const VILLA_PRIVATE_WALK_PANELS=[VILLA_PRIVATE_PROMENADE,...Object.values(VILLA_PRIVATE_BRANCHES),...HANGAR_FOOTPATH];
const route=(end:{x:number;z:number},cross:number)=>[{x:123,z:22},{x:130,z:22},{x:130,z:cross},{x:end.x,z:cross},end];
export const VILLA_PRIVATE_BOARDING_ROUTES={willow:route(w,69),skylark:route(s,69),g700:route(g,43)};
export const VILLA_PRIVATE_WALK=VILLA_PRIVATE_BOARDING_ROUTES.willow;
const parking=(x:number)=>({...panel(x,x+8,3,10.6),bays:[panel(x,x+4,3,9),panel(x+4,x+8,3,9)]});
export const VILLA_APRON_CAR_PARK=parking(92),VILLA_APRON_CAR_PARK_MID=parking(100),VILLA_APRON_CAR_PARK_NORTH=parking(108);
export const VILLA_APRON_SERVICE_ROAD=panel(90,116,9,16),VILLA_APRON_SERVICE_ROAD_EAST=panel(116,126,15,26);
export const VILLA_APRON_NORTH_LINK=panel(90,92,3,9),VILLA_APRON_NORTH_ALLEY=panel(116,118,3,15);
export const VILLA_APRON_FOOT_PANELS: readonly { minX: number; maxX: number; minZ: number; maxZ: number }[] = [
  { minX: VILLA_APRON_CAR_PARK_NORTH.minX, maxX: VILLA_APRON_CAR_PARK_NORTH.maxX, minZ: VILLA_APRON_CAR_PARK_NORTH.minZ, maxZ: VILLA_APRON_CAR_PARK_NORTH.maxZ },
  { minX: VILLA_APRON_CAR_PARK_MID.minX, maxX: VILLA_APRON_CAR_PARK_MID.maxX, minZ: VILLA_APRON_CAR_PARK_MID.minZ, maxZ: VILLA_APRON_CAR_PARK_MID.maxZ },
  { minX: VILLA_APRON_NORTH_LINK.minX, maxX: VILLA_APRON_NORTH_LINK.maxX, minZ: VILLA_APRON_NORTH_LINK.minZ, maxZ: VILLA_APRON_NORTH_LINK.maxZ },
  { minX: VILLA_APRON_NORTH_ALLEY.minX, maxX: VILLA_APRON_NORTH_ALLEY.maxX, minZ: VILLA_APRON_NORTH_ALLEY.minZ, maxZ: VILLA_APRON_NORTH_ALLEY.maxZ },
];

export const VILLA_PRIVATE_FOOT_PANELS: readonly { minX: number; maxX: number; minZ: number; maxZ: number }[] = [
  ...VILLA_PRIVATE_WALK_PANELS,
  { minX: VILLA_APRON_CAR_PARK.minX, maxX: VILLA_APRON_CAR_PARK.maxX, minZ: VILLA_APRON_CAR_PARK.minZ, maxZ: VILLA_APRON_CAR_PARK.maxZ },
  ...VILLA_APRON_FOOT_PANELS,
];

/** A standing circle must fit in its entirety. The erosion is measured from
 * the painted edge of the UNION of the panels, so a walker rolls past the
 * promenade's corners without finding an invisible wall between two slabs. */
export function villaPrivateWalkContains(x: number, z: number, radius = 0): boolean {
  if (!(radius >= 0)) return false;
  const inside = (r: { minX: number; maxX: number; minZ: number; maxZ: number }, dx = 0, dz = 0) =>
    x + dx >= r.minX && x + dx <= r.maxX && z + dz >= r.minZ && z + dz <= r.maxZ;
  if (!VILLA_PRIVATE_WALK_PANELS.some(r => inside(r))) return false;
  if (radius === 0) return true;
  const d = radius / Math.SQRT2;
  for (const [dx, dz] of [[radius, 0], [-radius, 0], [0, radius], [0, -radius], [d, d], [d, -d], [-d, d], [-d, -d]] as const) {
    if (!VILLA_PRIVATE_WALK_PANELS.some(r => inside(r, dx, dz))) return false;
  }
  return true;
}

/** The legal foot surface: the drawn promenade and its boarding branches,
 * PLUS the car park, which is asphalt the visitor walks out to a parked car
 * on. The car park is NOT part of the drawn walk, so the legacy footpath's
 * own strip stays outside it. */
export function villaPrivateFootContains(x: number, z: number, radius = 0): boolean {
  if (!(radius >= 0)) return false;
  const inside = (r: { minX: number; maxX: number; minZ: number; maxZ: number }, dx = 0, dz = 0) =>
    x + dx >= r.minX && x + dx <= r.maxX && z + dz >= r.minZ && z + dz <= r.maxZ;
  if (!VILLA_PRIVATE_FOOT_PANELS.some(r => inside(r))) return false;
  if (radius === 0) return true;
  const d = radius / Math.SQRT2;
  for (const [dx, dz] of [[radius, 0], [-radius, 0], [0, radius], [0, -radius], [d, d], [d, -d], [-d, d], [-d, -d]] as const) {
    if (!VILLA_PRIVATE_FOOT_PANELS.some(r => inside(r, dx, dz))) return false;
  }
  return true;
}

/** The apron service road and the car park are drivable pavement. */
export function villaPrivateApronContains(x: number, z: number, inset = 0): boolean {
  if (!(inset >= 0)) return false;
  const road = VILLA_APRON_SERVICE_ROAD, east = VILLA_APRON_SERVICE_ROAD_EAST, park = VILLA_APRON_CAR_PARK,
    link = VILLA_APRON_NORTH_LINK, alley = VILLA_APRON_NORTH_ALLEY,
    north = VILLA_APRON_CAR_PARK_NORTH, mid = VILLA_APRON_CAR_PARK_MID;
  const inRect = (r: { minX: number; maxX: number; minZ: number; maxZ: number }) =>
    x >= r.minX + inset && x <= r.maxX - inset && z >= r.minZ + inset && z <= r.maxZ - inset;
  return inRect(road) || inRect(east) || inRect(park) || inRect(link) || inRect(alley) || inRect(north) || inRect(mid);
}

/** Every part of a vehicle footprint must stand on the service pavement: the
 * corners, the edge midpoints and the centre. A footprint that only clips
 * a corner of the slab is NOT on the pavement. */
export function villaPrivateApronFootprintFits(points: readonly { x: number; z: number }[]): boolean {
  if (!points.length) return false;
  const probe = (x: number, z: number) => villaPrivateApronContains(x, z, 0);
  for (const p of points) if (!probe(p.x, p.z)) return false;
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!, b = points[(i + 1) % points.length]!;
    if (!probe((a.x + b.x) / 2, (a.z + b.z) / 2)) return false;
  }
  return true;
}
