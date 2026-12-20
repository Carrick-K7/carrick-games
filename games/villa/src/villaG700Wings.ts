/** Semi-span, wing waterline, leading and trailing stations, camber scale.
 * The leading edge holds a 36 degree sweep from the root to the last panel
 * and turns upward through a swept, blended winglet. */
export const GRAND_JET_WING = [
  [0.94, 1.14, -0.60, 6.60, .38], [2.90, 1.19, 0.811, 7.330, .355], [5.00, 1.27, 2.336, 8.049, .315],
  [7.30, 1.36, 4.007, 8.837, .265], [9.60, 1.45, 5.678, 9.625, .215], [11.70, 1.53, 7.203, 10.344, .165],
  [13.40, 1.60, 8.439, 10.927, .120], [14.50, 1.66, 9.239, 11.301, .082], [15.08, 1.87, 9.91, 11.60, .068],
  [15.40,2.26,10.29,11.81,.05], [15.59,2.98,10.84,12.09,.04], [15.695,3.56,11.44,12.20,.028],
] as const;
/** Horizontal stabiliser of the T tail: root at the fin head, 4.85 m semi span. */
export const GRAND_JET_TAIL = [
  [0.12, 7.56, 14.085, 16.585, .19], [1.30, 7.56, 14.475, 16.605, .16],
  [2.70, 7.56, 14.925, 16.615, .125], [4.00, 7.56, 15.315, 16.625, .09], [4.85, 7.56, 15.605, 16.635, .058],
] as const;
