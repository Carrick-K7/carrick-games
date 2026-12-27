import { VILLA_PRIVATE_TAXI_OUT, VILLA_PRIVATE_TAXI_BACK } from './villaAirfieldLayout.js';
import { villaFlightExit, type VillaFlightState } from './villaFlight.js';
import { VILLA_FLIGHT_RETURN, VILLA_FLIGHT_TOUCHDOWN, type FlightPoint } from './villaFlightRoute.js';
import { GRAND_TOURS, getGrandTour } from './villaGrandTourRoutes.js';

export { GRAND_TOURS, getGrandTour, type GrandTour } from './villaGrandTourRoutes.js';

/** Reuse the boarding/stand interlock. A tug in the hangar can be stopped
 * with phase 'parked' but is not on the apron and cannot start a trip. */
export function selectGrandTour(flight: VillaFlightState, id: string): boolean {
  if (flight.aircraft !== 'g700' || flight.tow || flight.returning || flight.pivot ||
      !villaFlightExit(flight) || !GRAND_TOURS.some(t => t.id === id)) return false;
  flight.tour = id;
  return true;
}

// The first inbound taxi point is the runway's eastern end. The G700
// touches down west of it, so avoid drawing a fictitious eastbound jog.
const charts = new Map(GRAND_TOURS.map(t => [t.id, [
  ...VILLA_PRIVATE_TAXI_OUT.g700, ...t.posts, ...VILLA_FLIGHT_RETURN,
  VILLA_FLIGHT_TOUCHDOWN, ...VILLA_PRIVATE_TAXI_BACK.g700.slice(1),
].map(({x,z}) => ({x,z}))]));

export function grandTourRoute(flight: {tour?: string}): readonly FlightPoint[] {
  return charts.get(getGrandTour(flight).id)!;
}
