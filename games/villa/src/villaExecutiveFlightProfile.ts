import { VILLA_AIRFIELD as field } from './villaAirfieldLayout.js';
import { EXECUTIVE_CABIN_LAYOUT } from './villaExecutiveCabinLayout.js';
import { VILLA_EXECUTIVE_JET as jet } from './villaExecutiveJetModelDatums.js';
import { VILLA_EXECUTIVE_APRON as apron, villaExecutiveWalkContains, villaExecutivePavementContains, villaExecutiveTaxiFits } from './villaExecutiveApron.js';
import { VILLA_FLIGHT_RUNWAY_X as cx, flightArc, flightPath } from './villaFlightRoute.js';

const { stand, pad } = apron, rw = field.runway, z = stand.z;
const p = (x: number, z: number) => ({ x, z });
// Through stand, not a pushback animation. Roll east, steer through the curved
// throat, then cross the EXISTING south threshold heading north. The inbound
// line continues past it on the same heading, loops on concrete and rolls east
// to the stairs. Chainage only steers; it never sets the aircraft position.
const outR = 10, approachR = 7, loopR = 5.5, loopX = stand.x - 4;
export const EXECUTIVE_TAXI_OUT = flightPath([stand, ...flightArc(cx-outR, z-outR, outR, Math.PI/2, 0, 14), p(cx, rw.maxZ-9)]);
const dockEntry = p(loopX, z+loopR*2);
export const EXECUTIVE_TAXI_HOME = flightPath([p(cx, rw.minZ + 2),
  ...flightArc(cx-approachR, dockEntry.z-approachR, approachR, 0, Math.PI/2, 14),
  ...flightArc(loopX, z+loopR, loopR, Math.PI/2, Math.PI*1.5, 24), stand]);
const entryS = EXECUTIVE_TAXI_HOME.find(v => Math.abs(v.x - dockEntry.x) < .001 && Math.abs(v.z-dockEntry.z) < .001)!.s;

// Fictional recreational tuning (m/s); not certified aircraft numbers or a
// statement about real jet performance on this valley's 450 m runway.
export const VILLA_EXECUTIVE_MAX_SPEED = 56;
export const EXECUTIVE_FLIGHT_PROFILE = {
  id: 'skylark', name: ['Skylark Executive', '云雀公务机'], stand, eye: EXECUTIVE_CABIN_LAYOUT.driverEye, gear: jet.gear, board: jet.door.foot,
  walk: villaExecutiveWalkContains, pavement: villaExecutivePavementContains, taxiFits: villaExecutiveTaxiFits,
  mainGearZ: jet.gear[1].z, pivot: null,
  taxiZ: z, taxiOut: EXECUTIVE_TAXI_OUT, taxiNorth: EXECUTIVE_TAXI_HOME, taxiSouth: EXECUTIVE_TAXI_HOME,
  dock: { ...dockEntry, northS: entryS, southS: entryS },
  joinDock: (x: number, z: number) => z > pad.minZ && x < cx - 5,
  maxSpeed: VILLA_EXECUTIVE_MAX_SPEED, rotation: 24, taxiSpeed: 3.3, taxiCap: 4.8, turnRadius: 5.2,
  maxBank: .62, bankRate: 1.10, turnLift: 24.5, cruise: 41.5, returnSpeed: 31, airIdle: 16,
  settleSpeed: 31, approachSpeed: 22, spoolRate: .72, scenicCapture: 78, returnCapture: 48,
} as const;
