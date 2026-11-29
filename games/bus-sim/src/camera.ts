/**
 * Frame-rate independent smoothing for the chase camera.
 *
 * Both helpers take the real frame interval in seconds. The shell used to pass a
 * literal `0` as the camera dt, which froze convergence at ~0.6% per frame: at
 * 10 fps the camera fell more than 100 m behind a 30 km/h bus. The clamps below
 * only guard the first frame (dt=0) and keep the look target responsive.
 */

/** Exponential approach factor for the chase base camera (time constant 1/6 s). */
export function chaseSmoothing(dtSeconds: number): number {
  return 1 - Math.exp(-Math.max(0.001, dtSeconds) * 6);
}

/** Look-target smoothing: at least 5% per frame, saturating at 1 for long frames. */
export function aimSmoothing(dtSeconds: number): number {
  return Math.min(1, Math.max(0.05, dtSeconds * 8));
}
