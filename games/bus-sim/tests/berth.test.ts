import { describe, expect, it } from 'vitest';
import { BUS_BERTH_DEFAULTS, busBerthOutline } from '../src/berth';

describe('bus-shaped stop berth (0.4.22)', () => {
  it('frames an 11.5 × 3.0 m footprint around a 10.49 m bus', () => {
    const outline = busBerthOutline();
    expect(outline.lengthM).toBe(BUS_BERTH_DEFAULTS.lengthM);
    expect(outline.widthM).toBe(BUS_BERTH_DEFAULTS.widthM);
    expect(outline.strokeM).toBe(BUS_BERTH_DEFAULTS.strokeM);
    const xs = outline.positions.filter((_, index) => index % 3 === 0);
    const zs = outline.positions.filter((_, index) => index % 3 === 2);
    expect(Math.max(...xs)).toBeCloseTo(1.5, 6);
    expect(Math.min(...xs)).toBeCloseTo(-1.5, 6);
    expect(Math.max(...zs)).toBeCloseTo(5.75, 6);
    expect(Math.min(...zs)).toBeCloseTo(-5.75, 6);
  });

  it('is four hollow edge strips, not a filled slab', () => {
    const outline = busBerthOutline();
    expect(outline.positions.length).toBe(4 * 4 * 3);
    expect(outline.indices.length).toBe(4 * 6);
    for (let quad = 0; quad < 4; quad++) {
      const base = quad * 12;
      const dx = Math.abs(outline.positions[base + 3] - outline.positions[base]);
      const dz = Math.abs(outline.positions[base + 8] - outline.positions[base + 2]);
      expect(Math.min(dx, dz)).toBeCloseTo(BUS_BERTH_DEFAULTS.strokeM, 6);
    }
  });

  it('rejects degenerate footprints instead of drawing a blob', () => {
    expect(() => busBerthOutline({ lengthM: 0 })).toThrow();
    expect(() => busBerthOutline({ widthM: Number.NaN })).toThrow();
    expect(() => busBerthOutline({ strokeM: 2 })).toThrow();
  });
});
