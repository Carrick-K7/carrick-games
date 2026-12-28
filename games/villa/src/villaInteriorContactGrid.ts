/** Ground and first storey are independent projections onto their finished floor plane. */
export const VILLA_INDOOR_CONTACT_GRID={x0:-24.48,z0:-18.40,w:960,h:352,p:.08,low:.072,high:2.64} as const;
const grid = VILLA_INDOOR_CONTACT_GRID;
export const VILLA_INDOOR_FINE_GRID = {
  ...grid, w: 4 * grid.w, h: 4 * grid.h, p: grid.p / 4, low: .052,
} as const;
