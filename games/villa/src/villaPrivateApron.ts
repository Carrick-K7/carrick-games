/** The private apron east of the public apron: the civil survey grid, the
 * reserved player stands and their doors, the straight promenade and its
 * boarding branches, the apron service road, the car park and the declared
 * taxi-out channels. A leaf module (no imports) so the airfield layout can
 * build on it without an import cycle.
 *
 * Layout, in world metres (+X east, +Z south), chosen so that EVERY player
 * stand can taxi out east to the parallel taxiway without touching another
 * stand, the car park, the promenade or a building:
 *
 *   - The three stands are stacked NORTH to SOUTH, all of them nose east, so
 *     each taxi-out channel is a clear east-west lane at its own z.
 *   - The promenade is a single straight NORTH-SOUTH six metre run on the
 *     apron's west side; the boarding branches leave it eastwards.
 *   - The Willow keeps its starboard door (south side) and the two jets keep
 *     their port doors (north side), so every door faces its own lane.
 *   - A branch never passes under a wing that hangs below 2.2 m. The Willow's
 *     high wing allows a flank branch; the two jets' low wings do not, so
 *     their branches run north of the wing tip and come down in front of the
 *     nose, the way a real airstair is reached.
 */

/** Civil survey in world metres, +X east, +Z south. Original airport stock was
 * drawn on this local grid; the terminal, standing fleet and apron move together. */
export const VILLA_AIRFIELD_OFFSET_X = 900;
export const villaAirfieldX = (localX: number) => VILLA_AIRFIELD_OFFSET_X + localX;

/** The paved rectangle east of the public apron, the terminal and the forecourt.
 * Its east edge is the west edge of the parallel taxiway. */
export const VILLA_PRIVATE_APRON = {
  minX: villaAirfieldX(125.1), maxX: villaAirfieldX(214), minZ: -44.2, maxZ: 190,
} as const;

/** The parallel taxiway is NOT moved by this layout: it spans 1114...1129, so
 * its painted centre line is x 1121.5 and every taxi-out channel ends there.
 * The field brief also names 1111.5; every channel runs through that line as
 * well, ten metres short of the painted centre. */
export const VILLA_PRIVATE_TAXI_CENTRE_X = 1121.5;

/** Clearance kept either side of the FULL wingspan in every taxi-out channel:
 * a channel is the aircraft's wingspan plus twice this margin. */
export const VILLA_PRIVATE_TAXI_CLEARANCE = 1.5;

/** A wing may only overhang a walkway where its underside clears this
 * headroom. The executive jets hang at 1.16 m over the pavement, the Willow's
 * high wing at 2.33 m, so only the Willow's wing may pass over a path. */
export const VILLA_PRIVATE_WING_HEADROOM = 2.2;

/** The drop-off's kerb circle ends 10.4 m east of its centre at x 1010, so the
 * drop-off's east edge is x 1020.4. The promenade's west edge stands further
 * east than that: the kerb link is the piece that joins the two. */
export const VILLA_PRIVATE_DROPOFF_EDGE_X = 1020.4;

/** The airfield pavement datum, in world metres. This module is a leaf, so the
 * datum is declared here and the airfield layout re-uses it: the drawn service
 * road and the reported ground height can never drift apart. */
export const VILLA_AIRFIELD_PAVEMENT_Y = 0.84;
/** The apron service road, its east arm and the car park are drawn a few
 * millimetres ABOVE the pavement datum. Their ground height must read this
 * number, or the sheets float above the turf bench they are drawn over. */
export const VILLA_APRON_SERVICE_Y = VILLA_AIRFIELD_PAVEMENT_Y + 0.004;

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
  readonly id: 'willow' | 'skylark' | 'g650';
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

/** The grand tourer. Its model lives on the grand-jet branch, so the stations
 * below are TRANSCRIBED ROW FOR ROW from GRAND_JET_WING in
 * villaGrandJetModelFlyingSurfaces.ts, in that table's own column order
 * [semi-span, waterline, leading edge, trailing edge, camber scale]. The
 * integration that puts both branches in one build must keep the two tables
 * equal. The underside runs 0.99 m at the root to 1.70 m at the raked tip, so
 * the WHOLE wing hangs below head height and no path may pass under it.
 * The door is on the PORT side at local z -7.60 with the standing place
 * 3.78961 m outboard (sill.x -1.11961, cabin floor 1.54 m). The field brief
 * reserved "at most 8 m forward, at most 3.5 m outboard": the measured door is
 * 7.60 m forward (inside the reservation) and 0.29 m further outboard, which
 * only widens the boarding branch - the stand does not have to move. */
export const VILLA_PRIVATE_G650_AIRCRAFT: VillaPrivateAircraft = {
  id: 'g650', halfSpan: 15.18, noseWheelZ: -8.33, mainGearZ: 3.60, turnRadius: 8.00, noseZ: -15.205, tailZ: 15.205, fuselageHalf: 1.120,
  gear: [{ x: 0, z: -8.33, r: .250 }, { x: -1.93, z: 3.60, r: .425 }, { x: 1.93, z: 3.60, r: .425 }],
  door: { forward: 7.60, outboard: 3.78961, side: 'port' },
  wing: [
    { span: 0.940, y: 1.140, leading: -0.600, trailing: 6.600, thickness: 0.380 },
    { span: 2.900, y: 1.190, leading: 0.811, trailing: 7.330, thickness: 0.355 },
    { span: 5.000, y: 1.270, leading: 2.336, trailing: 8.049, thickness: 0.315 },
    { span: 7.300, y: 1.360, leading: 4.007, trailing: 8.837, thickness: 0.265 },
    { span: 9.600, y: 1.450, leading: 5.678, trailing: 9.625, thickness: 0.215 },
    { span: 11.700, y: 1.530, leading: 7.203, trailing: 10.344, thickness: 0.165 },
    { span: 13.400, y: 1.600, leading: 8.439, trailing: 10.927, thickness: 0.120 },
    { span: 14.500, y: 1.660, leading: 9.239, trailing: 11.301, thickness: 0.082 },
    { span: 15.180, y: 1.720, leading: 9.950, trailing: 11.600, thickness: 0.058 },
  ],
  tailplane: null,
};

export const VILLA_PRIVATE_AIRCRAFT: Readonly<Record<'willow' | 'skylark' | 'g650', VillaPrivateAircraft>> = {
  willow: VILLA_PRIVATE_WILLOW_AIRCRAFT, skylark: VILLA_PRIVATE_SKYLARK_AIRCRAFT, g650: VILLA_PRIVATE_G650_AIRCRAFT,
};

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
  /** Where a passenger stands to board. Derived from the door table. */
  readonly boarding: { x: number; z: number };
}

/** Heading pi/2 puts the nose east: the port door is then on the NORTH side
 * and the starboard door on the SOUTH side. */
const HEADING_EAST = Math.PI / 2;

/** The boarding point is derived, never typed in: forward along the nose from
 * the stand reference, outboard to the side the door is on. */
function standWithDoor(id: VillaPrivateStandKind, aircraft: VillaPrivateAircraft, x: number, z: number,
  minX: number, maxX: number, minZ: number, maxZ: number): VillaPrivateStand {
  const door = aircraft.door;
  return {
    id, kind: id, x, z, heading: HEADING_EAST, minX, maxX, minZ, maxZ,
    boarding: { x: x + door.forward, z: z + (door.side === 'port' ? -door.outboard : door.outboard) },
  };
}

/** The three player stands and the two spare marked stands.
 *
 * The reserved envelopes are 16x16 m (Willow), 28x28 m (Skylark) and 44x44 m
 * (G650). The stands are stacked north to south, each far enough from the
 * next that the southern stand's swept wingspan corridor clears the northern
 * stand's envelope: 36 m between the G650 and the Skylark, 22 m between the
 * Skylark and the Willow. The two spare stands are MOVED north of the G650's
 * envelope, clear of every taxi-out channel. */
export const VILLA_PRIVATE_STANDS: readonly VillaPrivateStand[] = [
  standWithDoor('g650', VILLA_PRIVATE_G650_AIRCRAFT, 1059, 72, 1037, 1081, 50, 94),
  standWithDoor('skylark', VILLA_PRIVATE_SKYLARK_AIRCRAFT, 1051, 108, 1037, 1065, 94, 122),
  standWithDoor('willow', VILLA_PRIVATE_WILLOW_AIRCRAFT, 1045, 130, 1037, 1053, 122, 138),
  { id: 'mark-a', kind: 'mark', x: 1054, z: 14, heading: HEADING_EAST, minX: 1038, maxX: 1070, minZ: 6, maxZ: 22, boarding: { x: 1054, z: 14 } },
  { id: 'mark-b', kind: 'mark', x: 1054, z: 34, heading: HEADING_EAST, minX: 1038, maxX: 1070, minZ: 26, maxZ: 42, boarding: { x: 1054, z: 34 } },
] as const;

export const VILLA_PRIVATE_WILLOW = VILLA_PRIVATE_STANDS.find(s => s.kind === 'willow')!;
export const VILLA_PRIVATE_SKYLARK = VILLA_PRIVATE_STANDS.find(s => s.kind === 'skylark')!;
export const VILLA_PRIVATE_G650 = VILLA_PRIVATE_STANDS.find(s => s.kind === 'g650')!;

/** The promenade: ONE straight six metre run, north to south. It never bends
 * and it never meets a taxi-out channel: every channel starts east of the
 * stands, which stand east of the promenade.
 *
 * The RETIRED executive footpath ran 506 m north to south on x 1027.75 and
 * claimed the drop-off kerb. This layout leaves it
 * alone: the whole private walk lies EAST of that line, and the only piece
 * that crosses x 1027.75 is the kerb link, which runs at z 72.8...73.8, north
 * of the old footpath's own kerb leg at z 75. */
export const VILLA_PRIVATE_WALK_HALF = 3;

/** The promenade's EAST edge. An arriving aeroplane turns on its main gear on
 * the stand, and the grand tourer's swing reaches 1036.595 m west, so the
 * promenade is pulled back to keep a full metre of daylight behind that swing.
 * The stands themselves do not move: the promenade stays one straight six metre
 * run, north to south, and simply sits half a metre further west. */
const VILLA_PRIVATE_PROMENADE_EAST = Math.floor(
  (VILLA_PRIVATE_G650.x - VILLA_PRIVATE_G650_AIRCRAFT.mainGearZ
    - villaPrivatePivotRadius(VILLA_PRIVATE_G650_AIRCRAFT) - 1) * 10) / 10;
export const VILLA_PRIVATE_PROMENADE_CENTRE_X = VILLA_PRIVATE_PROMENADE_EAST - VILLA_PRIVATE_WALK_HALF;

export const VILLA_PRIVATE_PROMENADE = {
  minX: VILLA_PRIVATE_PROMENADE_EAST - VILLA_PRIVATE_WALK_HALF * 2, maxX: VILLA_PRIVATE_PROMENADE_EAST, minZ: 52, maxZ: 138,
} as const;

/** The boarding branches. Each leaves the promenade eastwards, perpendicular
 * to it, and reaches its own stand's door WITHOUT passing under a wing.
 *
 * The Willow's high wing rides 2.33 m above the pavement and its lift struts
 * stay below 2.2 m only within 3.07 m of the centre line, so its branch runs
 * east along the starboard flank at 3.7...5.4 m outboard, under the wing and
 * past the struts, then turns north into the doorway.
 *
 * The two executive jets have LOW wings: the underside is 1.16 m at the root
 * and only the outermost 0.42 m of the tip clears 2.2 m. A path alongside the
 * fuselage would walk into the wing, so both jet branches run north of the
 * wing tip, turn in front of the wing's leading edge and come down to the
 * door - the way a real airstair is reached from the apron. */
export const VILLA_PRIVATE_BRANCHES = {
  /** The link from the drop-off's east edge to the promenade's north-west side. */
  kerb: { minX: 1019, maxX: VILLA_PRIVATE_PROMENADE.minX, minZ: 72.8, maxZ: 73.8 },
  /** North of the G650's wing tip, then down in front of its nose. */
  g650Run: { minX: VILLA_PRIVATE_PROMENADE.maxX, maxX: 1067.8, minZ: 52, maxZ: 54 },
  g650Approach: { minX: 1065.4, maxX: 1067.8, minZ: 54, maxZ: 68.9 },
  /** North of the executive jet's wing tip, then down in front of its nose. */
  skylarkRun: { minX: VILLA_PRIVATE_PROMENADE.maxX, maxX: 1055.95, minZ: 95, maxZ: 97 },
  skylarkApproach: { minX: 1053.55, maxX: 1055.95, minZ: 97, maxZ: 105.7 },
  /** Along the Willow's starboard flank, under its high wing. */
  willowRun: { minX: VILLA_PRIVATE_PROMENADE.maxX, maxX: 1047.4, minZ: 133.7, maxZ: 135.4 },
  /** The boarding pocket in front of the Willow's door seam. It reaches back to
   * the main-gear reference as well as forward to the door's leading edge, so
   * the door datum and the legacy flight board point both stand on paint. */
  willowApproach: { minX: 1044.7, maxX: 1047.4, minZ: 131.6, maxZ: 133.7 },
} as const;

/** Butt-jointed pavement panels (no overlapping coplanar strips at bends). */
export const VILLA_PRIVATE_WALK_PANELS = [
  { minX: VILLA_PRIVATE_PROMENADE.minX, maxX: VILLA_PRIVATE_PROMENADE.maxX, minZ: VILLA_PRIVATE_PROMENADE.minZ, maxZ: VILLA_PRIVATE_PROMENADE.maxZ },
  { minX: VILLA_PRIVATE_BRANCHES.kerb.minX, maxX: VILLA_PRIVATE_BRANCHES.kerb.maxX, minZ: VILLA_PRIVATE_BRANCHES.kerb.minZ, maxZ: VILLA_PRIVATE_BRANCHES.kerb.maxZ },
  { minX: VILLA_PRIVATE_BRANCHES.g650Run.minX, maxX: VILLA_PRIVATE_BRANCHES.g650Run.maxX, minZ: VILLA_PRIVATE_BRANCHES.g650Run.minZ, maxZ: VILLA_PRIVATE_BRANCHES.g650Run.maxZ },
  { minX: VILLA_PRIVATE_BRANCHES.g650Approach.minX, maxX: VILLA_PRIVATE_BRANCHES.g650Approach.maxX, minZ: VILLA_PRIVATE_BRANCHES.g650Approach.minZ, maxZ: VILLA_PRIVATE_BRANCHES.g650Approach.maxZ },
  { minX: VILLA_PRIVATE_BRANCHES.skylarkRun.minX, maxX: VILLA_PRIVATE_BRANCHES.skylarkRun.maxX, minZ: VILLA_PRIVATE_BRANCHES.skylarkRun.minZ, maxZ: VILLA_PRIVATE_BRANCHES.skylarkRun.maxZ },
  { minX: VILLA_PRIVATE_BRANCHES.skylarkApproach.minX, maxX: VILLA_PRIVATE_BRANCHES.skylarkApproach.maxX, minZ: VILLA_PRIVATE_BRANCHES.skylarkApproach.minZ, maxZ: VILLA_PRIVATE_BRANCHES.skylarkApproach.maxZ },
  { minX: VILLA_PRIVATE_BRANCHES.willowRun.minX, maxX: VILLA_PRIVATE_BRANCHES.willowRun.maxX, minZ: VILLA_PRIVATE_BRANCHES.willowRun.minZ, maxZ: VILLA_PRIVATE_BRANCHES.willowRun.maxZ },
  { minX: VILLA_PRIVATE_BRANCHES.willowApproach.minX, maxX: VILLA_PRIVATE_BRANCHES.willowApproach.maxX, minZ: VILLA_PRIVATE_BRANCHES.willowApproach.minZ, maxZ: VILLA_PRIVATE_BRANCHES.willowApproach.maxZ },
] as const;

/** The walking route to the Willow's door, from the drop-off's east edge. */
export const VILLA_PRIVATE_WALK = [
  { x: 1019.5, z: 73.3 },
  { x: VILLA_PRIVATE_PROMENADE_CENTRE_X, z: 73.3 },
  { x: VILLA_PRIVATE_PROMENADE_CENTRE_X, z: 134.55 },
  { x: 1046.3, z: 134.55 },
  { x: VILLA_PRIVATE_WILLOW.boarding.x, z: VILLA_PRIVATE_WILLOW.boarding.z },
] as const;

/** The walking route to every player stand's door, for phase 2. */
export const VILLA_PRIVATE_BOARDING_ROUTES: Readonly<Record<'willow' | 'skylark' | 'g650', readonly { x: number; z: number }[]>> = {
  willow: VILLA_PRIVATE_WALK,
  skylark: [
    { x: 1019.5, z: 73.3 },
    { x: VILLA_PRIVATE_PROMENADE_CENTRE_X, z: 73.3 },
    { x: VILLA_PRIVATE_PROMENADE_CENTRE_X, z: 96 },
    { x: VILLA_PRIVATE_SKYLARK.boarding.x, z: 96 },
    { x: VILLA_PRIVATE_SKYLARK.boarding.x, z: VILLA_PRIVATE_SKYLARK.boarding.z },
  ],
  g650: [
    { x: 1019.5, z: 73.3 },
    { x: VILLA_PRIVATE_PROMENADE_CENTRE_X, z: 73.3 },
    { x: VILLA_PRIVATE_PROMENADE_CENTRE_X, z: 53 },
    { x: VILLA_PRIVATE_G650.boarding.x, z: 53 },
    { x: VILLA_PRIVATE_G650.boarding.x, z: VILLA_PRIVATE_G650.boarding.z },
  ],
};

/** The apron service road: out of the drop-off, south along the promenade's
 * west side, then east along the south end of the stands to the car park. The
 * east arm starts at the MAIN road's west edge, so the two slabs share a full
 * edge instead of a corner, and it runs the car park's full width, so every
 * marked bay is reachable without ever standing on grass.
 *
 * Its north end stops at the terminal's south face (z 63.2), because that
 * building stands across the strip. The north apron link leaves the road
 * there and runs east to the alley between the terminal and the promenade. */
export const VILLA_APRON_SERVICE_ROAD = { minX: 1012, maxX: 1018, minZ: 63.2, maxZ: 138 } as const;
export const VILLA_APRON_SERVICE_ROAD_EAST = { minX: 1012, maxX: 1027, minZ: 138, maxZ: 145 } as const;

/** The north apron link: the service road's north end opens east into the
 * strip between the terminal and the promenade. It shares a full edge with the
 * road, so a car reaches the north car park without standing on grass and
 * without ever crossing the promenade. */
export const VILLA_APRON_NORTH_LINK = { minX: 1018, maxX: 1029.5, minZ: 63.2, maxZ: 70 } as const;

/** The north alley: the run between the terminal (east face x 1022.5) and the
 * promenade (west edge x 1029.5). The control tower's east face is x 1024.17,
 * so the drivable band is x 1024.5...1029.5 and nothing else. */
export const VILLA_APRON_NORTH_ALLEY = { minX: 1024.5, maxX: 1029.5, minZ: 52, maxZ: 63.2 } as const;

/** Eight marked bays, four across and two deep, on pavement south of the
 * Willow's stand. The car park's own apron abuts that stand; the nearest
 * marked bay is 15.0 m from the stand's wheel contact, and no bay lies in a
 * taxi-out channel. */
export const VILLA_APRON_CAR_PARK = {
  minX: 1027, maxX: 1044, minZ: 138, maxZ: 157,
  bays: [
    { minX: 1027, maxX: 1031.25, minZ: 145, maxZ: 151 }, { minX: 1031.25, maxX: 1035.5, minZ: 145, maxZ: 151 },
    { minX: 1035.5, maxX: 1039.75, minZ: 145, maxZ: 151 }, { minX: 1039.75, maxX: 1044, minZ: 145, maxZ: 151 },
    { minX: 1027, maxX: 1031.25, minZ: 151, maxZ: 157 }, { minX: 1031.25, maxX: 1035.5, minZ: 151, maxZ: 157 },
    { minX: 1035.5, maxX: 1039.75, minZ: 151, maxZ: 157 }, { minX: 1039.75, maxX: 1044, minZ: 151, maxZ: 157 },
  ],
} as const;

/** The north car park: two marked bays west of the promenade's head, on the
 * pocket between the terminal and the tower. The pocket is reached by the
 * alley, and its eastern bay stands against the promenade's own west edge, so
 * the walk from that bay to the grand tourer's door is the shortest this
 * geometry allows. */
export const VILLA_APRON_CAR_PARK_NORTH = {
  minX: 1020.25, maxX: 1029.5, minZ: 45, maxZ: 52,
  bays: [
    { minX: 1025.25, maxX: 1029.5, minZ: 46, maxZ: 52 },
    { minX: 1020.25, maxX: 1024.5, minZ: 45, maxZ: 51 },
  ],
} as const;

/** The middle car park: two marked bays beside the promenade at the executive
 * jet's own boarding branch, reached straight off the service road. */
export const VILLA_APRON_CAR_PARK_MID = {
  minX: 1018, maxX: 1029.5, minZ: 82, maxZ: 90.5,
  bays: [
    { minX: 1018, maxX: 1022.25, minZ: 82, maxZ: 88 },
    { minX: 1022.25, maxX: 1026.5, minZ: 82, maxZ: 88 },
  ],
} as const;

/** The legal foot surface of the private apron: the warm promenade and its
 * boarding branches, PLUS the car parks, which are asphalt the visitor walks
 * out to a parked car on, and the link and the alley that join the north car
 * park to the promenade. The southern car park's north strip closes the one
 * metre gap that used to separate the promenade's south end from the bays. */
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
