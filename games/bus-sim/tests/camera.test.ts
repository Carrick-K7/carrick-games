import { describe, expect, it } from 'vitest';
import { aimSmoothing, chaseSmoothing } from '../src/camera';

/** Fraction of the gap left after `steps` frames that each smooth by `dt` seconds. */
function remaining(steps: number, dt: number): number {
  return (1 - chaseSmoothing(dt)) ** steps;
}

describe('chase camera smoothing', () => {
  it('is exponential in the real frame interval', () => {
    expect(chaseSmoothing(1 / 60)).toBeCloseTo(1 - Math.exp(-0.1), 6);
    expect(chaseSmoothing(0.1)).toBeCloseTo(1 - Math.exp(-0.6), 6);
    expect(chaseSmoothing(10)).toBeGreaterThan(0.999);
  });

  it('only clamps the first frame, never disables the camera', () => {
    expect(chaseSmoothing(0)).toBeCloseTo(1 - Math.exp(-0.006), 6);
    expect(chaseSmoothing(-5)).toBeCloseTo(chaseSmoothing(0), 6);
  });

  it('does not converge while the interval stays zero (the shell regression)', () => {
    // The shell used to pass dt=0 every frame: one second of frames (60) still
    // leaves ~70% of the gap, so the camera drifts further behind as fps drops.
    expect(remaining(60, 0)).toBeGreaterThan(0.5);
  });

  it('converges to 5% within one second at real frame rates', () => {
    expect(remaining(60, 1 / 60)).toBeLessThan(0.05);
    expect(remaining(10, 0.1)).toBeLessThan(0.05);
    expect(remaining(5, 0.2)).toBeLessThan(0.05);
  });
});

describe('look-target smoothing', () => {
  it('keeps the target responsive without snapping every frame', () => {
    expect(aimSmoothing(0)).toBe(0.05);
    expect(aimSmoothing(1 / 60)).toBeCloseTo(0.1333, 3);
    expect(aimSmoothing(0.5)).toBe(1);
    expect(aimSmoothing(5)).toBe(1);
  });
});
