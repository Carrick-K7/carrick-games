/** The Grand Jet: the third player aeroplane. A Gulfstream G650ER class
 * large-cabin business jet that stands on its OWN reserved stand in the private
 * apron, nose east, and flies the same published ground corridor as the other
 * two private aeroplanes: a straight lead-in lane east onto the parallel
 * taxiway, the one connector, the runway centre line, and home again along
 * the same corridor, where it turns on its MAIN GEAR to face east and park
 * beside its own door.
 *
 * Every ground number below is read from the private apron layout, never typed
 * in. The performance numbers are FICTIONAL, GAME-SCALE tuning for this
 * valley's 900 m runway; they are not a statement about the real G650ER, and
 * no figure here should be quoted as certified aircraft performance.
 *
 * Game-scale derivation, on this field's own survey numbers:
 *   - The runway is 900 m long (z -340...560) and the touchdown point is at
 *     z -160, so the aeroplane has 820 m of runway ahead of it when it
 *     touches down and 340 m behind it.
 *   - Take-off roll: the controller accelerates at 4.0 m/s2 (the jet figure)
 *     while the engines spool at 0.68/s, so the wheels stop turning at
 *     30 m/s about 90 m after the roll begins - far inside the 900 m.
 *   - Landing roll: the approach holds 26 m/s down to the flare and the
 *     aeroplane brakes at 5.8 m/s2, so it is down to walking pace well
 *     before the connector at z 35 and the whole rollout stays on the
 *     paved runway between z -160 and z 27.
 *   - Cruise 52 m/s and a 27 m/s turn lift give a ~150 m turn radius, which
 *     is wider than the Skylark's but still inside the surveyed valley, so
 *     the shared scenic posts are captured with a wider (86 m) gate.
 */
import { GRAND_JET_CABIN_LAYOUT } from './villaGrandJetCabinLayout.js';
import { VILLA_GRAND_JET as jet } from './villaGrandJetModelDatums.js';
import {
  VILLA_PRIVATE_AIRCRAFT, VILLA_PRIVATE_CONNECTOR_Z, VILLA_PRIVATE_G650, VILLA_PRIVATE_PIVOT,
  VILLA_PRIVATE_TAXI_BACK, VILLA_PRIVATE_TAXI_OUT, VILLA_TAXIWAY_CENTRE_X,
  villaAirfieldPavementContains, villaPrivateTaxiFits, villaPrivateWalkContains,
} from './villaAirfieldLayout.js';
import { flightPath } from './villaFlightPath.js';

const stand = VILLA_PRIVATE_G650;
const aircraft = VILLA_PRIVATE_AIRCRAFT.g650;

/** The published ground route of the Grand Jet, read from the private apron
 * layout: the same corridor every private aeroplane uses. */
export const GRAND_JET_TAXI_OUT = flightPath(VILLA_PRIVATE_TAXI_OUT.g650);
export const GRAND_JET_TAXI_HOME = flightPath(VILLA_PRIVATE_TAXI_BACK.g650);
/** The hand-back point: where the arriving jet begins its turn on the main gear. */
export const GRAND_JET_DOCK = {
  ...VILLA_PRIVATE_PIVOT.g650.entry,
  northS: GRAND_JET_TAXI_HOME[GRAND_JET_TAXI_HOME.length - 1].s,
  southS: GRAND_JET_TAXI_HOME[GRAND_JET_TAXI_HOME.length - 1].s,
} as const;

// Fictional recreational tuning (m/s); not certified aircraft numbers and not
// a statement about real jet performance on this valley's 900 m runway.
export const VILLA_GRAND_JET_MAX_SPEED = 68;
export const GRAND_JET_FLIGHT_PROFILE = {
  id: 'g650', name: ['G650 Grand Jet', '湾流 G650 公务机'], stand,
  eye: GRAND_JET_CABIN_LAYOUT.driverEye, gear: jet.gear, board: jet.door.foot,
  walk: villaPrivateWalkContains, pavement: villaAirfieldPavementContains,
  taxiFits: (x: number, z: number, h: number) => villaPrivateTaxiFits(x, z, h, stand, aircraft),
  mainGearZ: aircraft.mainGearZ, pivot: VILLA_PRIVATE_PIVOT.g650,
  taxiZ: VILLA_PRIVATE_CONNECTOR_Z, taxiOut: GRAND_JET_TAXI_OUT,
  taxiNorth: GRAND_JET_TAXI_HOME, taxiSouth: GRAND_JET_TAXI_HOME,
  dock: GRAND_JET_DOCK,
  joinDock: (x: number, z: number) => Math.abs(z - stand.z) <= 4 && x <= VILLA_TAXIWAY_CENTRE_X && x >= stand.x - 8,
  maxSpeed: VILLA_GRAND_JET_MAX_SPEED, rotation: 30, taxiSpeed: 4, taxiCap: 5, turnRadius: 8,
  maxBank: .58, bankRate: .95, turnLift: 27, cruise: 52, returnSpeed: 38, airIdle: 18,
  settleSpeed: 36, approachSpeed: 26, spoolRate: .68, scenicCapture: 86, returnCapture: 54,
} as const;
