/** The Skylark: the second player aeroplane. It keeps the same airframe, cabin
 * and eye, but it now stands on its OWN reserved stand in the private apron,
 * nose east, and it flies the private apron's published ground corridor: a
 * straight lead-in lane east onto the parallel taxiway, the one connector, the
 * runway centre line, and home again along the same corridor, where it turns
 * on its MAIN GEAR to face east and park beside its own door.
 *
 * The old standalone executive apron south of the runway is retired: the jet
 * shares the private apron with the tourer and the grand tourer, so every
 * ground number below is read from the private apron layout, never typed in. */
import { EXECUTIVE_CABIN_LAYOUT } from './villaExecutiveCabinLayout.js';
import { VILLA_EXECUTIVE_JET as jet } from './villaExecutiveJetModelDatums.js';
import {
  VILLA_PRIVATE_AIRCRAFT, VILLA_PRIVATE_CONNECTOR_Z, VILLA_PRIVATE_PIVOT, VILLA_PRIVATE_SKYLARK,
  VILLA_PRIVATE_TAXI_BACK, VILLA_PRIVATE_TAXI_OUT, VILLA_TAXIWAY_CENTRE_X,
  villaAirfieldPavementContains, villaPrivateTaxiFits, villaPrivateWalkContains,
} from './villaAirfieldLayout.js';
import { flightPath } from './villaFlightPath.js';

const stand = VILLA_PRIVATE_SKYLARK;
const aircraft = VILLA_PRIVATE_AIRCRAFT.skylark;

/** The published ground route of the Skylark, read from the private apron
 * layout: the same corridor every private aeroplane uses. */
export const EXECUTIVE_TAXI_OUT = flightPath(VILLA_PRIVATE_TAXI_OUT.skylark);
export const EXECUTIVE_TAXI_HOME = flightPath(VILLA_PRIVATE_TAXI_BACK.skylark);
/** The hand-back point: where the arriving jet begins its turn on the main gear. */
export const EXECUTIVE_DOCK = {
  ...VILLA_PRIVATE_PIVOT.skylark.entry,
  northS: EXECUTIVE_TAXI_HOME[EXECUTIVE_TAXI_HOME.length - 1].s,
  southS: EXECUTIVE_TAXI_HOME[EXECUTIVE_TAXI_HOME.length - 1].s,
} as const;

// Fictional recreational tuning (m/s); not certified aircraft numbers or a
// statement about real jet performance on this valley's 900 m runway.
export const VILLA_EXECUTIVE_MAX_SPEED = 56;
export const EXECUTIVE_FLIGHT_PROFILE = {
  id: 'skylark', name: ['Skylark Executive', '云雀公务机'], stand, eye: EXECUTIVE_CABIN_LAYOUT.driverEye, gear: jet.gear, board: jet.door.foot,
  walk: villaPrivateWalkContains, pavement: villaAirfieldPavementContains,
  taxiFits: (x: number, z: number, h: number) => villaPrivateTaxiFits(x, z, h, stand, aircraft),
  mainGearZ: aircraft.mainGearZ, pivot: VILLA_PRIVATE_PIVOT.skylark,
  taxiZ: VILLA_PRIVATE_CONNECTOR_Z, taxiOut: EXECUTIVE_TAXI_OUT, taxiNorth: EXECUTIVE_TAXI_HOME, taxiSouth: EXECUTIVE_TAXI_HOME,
  dock: EXECUTIVE_DOCK,
  joinDock: (x: number, z: number) => Math.abs(z - stand.z) <= 4 && x <= VILLA_TAXIWAY_CENTRE_X && x >= stand.x - 8,
  maxSpeed: VILLA_EXECUTIVE_MAX_SPEED, rotation: 24, taxiSpeed: 4, taxiCap: 5, turnRadius: 5.2,
  maxBank: .62, bankRate: 1.10, turnLift: 24.5, cruise: 41.5, returnSpeed: 31, airIdle: 16,
  settleSpeed: 31, approachSpeed: 22, spoolRate: .72, scenicCapture: 78, returnCapture: 48,
} as const;
