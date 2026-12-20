/** G700 Grand Suite. Game-scale tuning for the estate circuit. */
import { GRAND_JET_CABIN_LAYOUT } from './villaGrandJetCabinLayout.js';
import { VILLA_GRAND_JET as jet } from './villaGrandJetModelDatums.js';
import {
  VILLA_PRIVATE_AIRCRAFT, VILLA_PRIVATE_CONNECTOR_Z, VILLA_PRIVATE_G700, VILLA_PRIVATE_PIVOT,
  VILLA_PRIVATE_TAXI_BACK, VILLA_PRIVATE_TAXI_OUT, VILLA_TAXIWAY_CENTRE_X,
  villaAirfieldPavementContains, villaPrivateTaxiFits, villaPrivateWalkContains,
} from './villaAirfieldLayout.js';
import { flightPath } from './villaFlightPath.js';

const stand = VILLA_PRIVATE_G700;
const aircraft = VILLA_PRIVATE_AIRCRAFT.g700;

/** The published ground route of the Grand Jet, read from the private apron
 * layout: the same corridor every private aeroplane uses. */
export const GRAND_JET_TAXI_OUT = flightPath(VILLA_PRIVATE_TAXI_OUT.g700);
export const GRAND_JET_TAXI_HOME = flightPath(VILLA_PRIVATE_TAXI_BACK.g700);
/** The hand-back point: where the arriving jet begins its turn on the main gear. */
export const GRAND_JET_DOCK = {
  ...VILLA_PRIVATE_PIVOT.g700.entry,
  northS: GRAND_JET_TAXI_HOME[GRAND_JET_TAXI_HOME.length - 1].s,
  southS: GRAND_JET_TAXI_HOME[GRAND_JET_TAXI_HOME.length - 1].s,
} as const;

// Fictional recreational tuning (m/s); not certified aircraft numbers and not
// a statement about real jet performance on the estate runway.
export const VILLA_GRAND_JET_MAX_SPEED = 68;
export const GRAND_JET_FLIGHT_PROFILE = {
  id: 'g700', name: ['G700 Grand Suite', '湾流 G700 豪华套房'], stand,
  eye: GRAND_JET_CABIN_LAYOUT.driverEye, gear: jet.gear, board: jet.door.foot,
  walk: villaPrivateWalkContains, pavement: villaAirfieldPavementContains,
  taxiFits: (x: number, z: number, h: number) => villaPrivateTaxiFits(x, z, h, stand, aircraft),
  mainGearZ: aircraft.mainGearZ, pivot: VILLA_PRIVATE_PIVOT.g700,
  taxiZ: VILLA_PRIVATE_CONNECTOR_Z, taxiOut: GRAND_JET_TAXI_OUT,
  taxiNorth: GRAND_JET_TAXI_HOME, taxiSouth: GRAND_JET_TAXI_HOME,
  dock: GRAND_JET_DOCK,
  joinDock: (x: number, z: number) => Math.abs(z - stand.z) <= 4 && x <= VILLA_TAXIWAY_CENTRE_X && x >= stand.x - 8,
  maxSpeed: VILLA_GRAND_JET_MAX_SPEED, rotation: 43, taxiSpeed: 6, taxiCap: 7, turnRadius: 8,
  maxBank: .58, bankRate: .95, turnLift: 27, cruise: 52, returnSpeed: 38, airIdle: 18,
  settleSpeed: 36, approachSpeed: 26, spoolRate: .68, scenicCapture: 86, returnCapture: 54,
} as const;
