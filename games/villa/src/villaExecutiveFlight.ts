import { createVillaFlight } from './villaFlight.js';
export { VILLA_EXECUTIVE_MAX_SPEED } from './villaExecutiveFlightProfile.js';

/** A second persistent aircraft. The same controller/telemetry/view API operates
 * on either state. Only the occupied cockpit should ever receive a step or V. */
export const createVillaExecutiveFlight = () => createVillaFlight('skylark');
