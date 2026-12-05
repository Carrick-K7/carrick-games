import { createVillaFlight } from './villaFlight.js';
export { VILLA_GRAND_JET_MAX_SPEED } from './villaGrandJetFlightProfile.js';

/** A third persistent aircraft. The same controller/telemetry/view API operates
 * on either state. Only the occupied cockpit should ever receive a step or V. */
export const createVillaGrandJetFlight = () => createVillaFlight('g650');
