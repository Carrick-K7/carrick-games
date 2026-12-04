import { describe, expect, it } from 'vitest';
import { QUALITY, type QualityLevel } from '../src/quality';
import {
  FLAT_SKY_STOPS, FLAT_SUN_OFFSET, HAZE_COLOR, RICH_SKY_STOPS, RICH_SUN_OFFSET,
  fogFor, isLook, lightingFor, mulberry32, shadowFor, shadowTexelM, skyStopsFor,
  sunDirectionFor, sunOffsetFor, sunUvFor, surfaceNoiseFor, surfaceNoiseRange, tileableNoise,
} from '../src/atmosphere';

const LEVELS: QualityLevel[] = ['low', 'medium', 'high', 'ultra'];

describe('0.6.0 look switch', () => {
  it('accepts only rich and flat', () => {
    expect(isLook('rich')).toBe(true);
    expect(isLook('flat')).toBe(true);
    expect(isLook('legacy')).toBe(false);
    expect(isLook(undefined)).toBe(false);
  });

  it('flat restores the 0.5.5 sun offset and lighting exactly', () => {
    expect(sunOffsetFor('flat')).toEqual([-210, 300, 160]);
    expect(FLAT_SUN_OFFSET).toEqual([-210, 300, 160]);
    for (const level of LEVELS) {
      expect(lightingFor(level, 'flat')).toEqual({ sunColor: 0xfff1d8, sunIntensity: 2.55, skyColor: 0xdfefff, groundColor: 0x51684f, hemiIntensity: 0.9 });
      expect(shadowFor(level, 'flat').enabled).toBe(level === 'high' || level === 'ultra');
      expect(fogFor(level, 'flat', false, 0)).toMatchObject({ exp2: false, near: QUALITY[level].fogNear, far: QUALITY[level].fogFar });
    }
    expect(skyStopsFor('flat')).toBe(FLAT_SKY_STOPS);
  });
});

describe('0.6.0 lighting balance', () => {
  it('rich has a harder sun and a weaker, cooler sky light than flat', () => {
    for (const level of LEVELS) {
      const rich = lightingFor(level, 'rich'), flat = lightingFor(level, 'flat');
      expect(rich.sunIntensity).toBeGreaterThan(flat.sunIntensity);
      expect(rich.hemiIntensity).toBeLessThan(flat.hemiIntensity);
      // cooler sky: more blue than red in the sky colour
      const sky = rich.skyColor;
      expect((sky & 0xff)).toBeGreaterThan((sky >> 16) & 0xff);
    }
  });

  it('rich keeps the 0.5.5 sun elevation (a lower sun costs shadow-pass draw calls)', () => {
    expect(sunDirectionFor('rich')).toEqual(sunDirectionFor('flat'));
    expect(RICH_SUN_OFFSET).toEqual(FLAT_SUN_OFFSET);
  });
});

describe('0.6.0 shadows', () => {
  it('low never gets a shadow map in either look', () => {
    expect(shadowFor('low', 'rich').enabled).toBe(false);
    expect(shadowFor('low', 'flat').enabled).toBe(false);
  });

  it('rich turns medium on at 1024 without widening the shadow frustum', () => {
    expect(shadowFor('medium', 'rich')).toMatchObject({ enabled: true, mapSize: 1024 });
    expect(shadowFor('medium', 'flat').enabled).toBe(false);
    // A wider frustum would add shadow-pass draw calls; the radius must not regress.
    expect(shadowFor('high', 'rich').radius).toBe(shadowFor('high', 'flat').radius);
    expect(shadowFor('ultra', 'rich').soft).toBe(true);
  });

  it('texel size follows radius and map size', () => {
    expect(shadowTexelM(shadowFor('medium', 'rich'))).toBeCloseTo(340 / 1024, 6);
    expect(shadowTexelM(shadowFor('high', 'rich'))).toBeLessThan(shadowTexelM(shadowFor('medium', 'rich')));
  });
});

describe('0.6.0 atmosphere', () => {
  it('rich fog is exponential and denser on weaker tiers', () => {
    const densities = LEVELS.map(level => fogFor(level, 'rich', false, 0).density);
    expect(fogFor('low', 'rich', false, 0).exp2).toBe(true);
    for (let index = 1; index < densities.length; index++) expect(densities[index]).toBeLessThan(densities[index - 1]);
    expect(fogFor('low', 'rich', false, 0).color).toBe(HAZE_COLOR);
  });

  it('overview fog thins with the route extent in both looks', () => {
    expect(fogFor('low', 'rich', true, 30000).density).toBeLessThan(fogFor('low', 'rich', true, 4000).density);
    expect(fogFor('low', 'flat', true, 30000).near).toBe(15000);
  });

  it('rich sky has a deeper zenith and the same haze at the horizon', () => {
    const luminance = (hex: string) => {
      const value = parseInt(hex.slice(1), 16);
      return 0.2126 * ((value >> 16) & 0xff) + 0.7152 * ((value >> 8) & 0xff) + 0.0722 * (value & 0xff);
    };
    expect(luminance(RICH_SKY_STOPS[0][1])).toBeLessThan(luminance(FLAT_SKY_STOPS[0][1]));
    expect(RICH_SKY_STOPS[RICH_SKY_STOPS.length - 1][1]).toBe('#d2e0e0');
    expect(RICH_SKY_STOPS[RICH_SKY_STOPS.length - 1][0]).toBe(1);
    // every stop is ordered and inside the canvas
    for (const stops of [RICH_SKY_STOPS, FLAT_SKY_STOPS]) {
      for (let index = 1; index < stops.length; index++) expect(stops[index][0]).toBeGreaterThan(stops[index - 1][0]);
      expect(stops[0][0]).toBe(0);
    }
  });

  it('sun UV sits above the horizon and inside the texture', () => {
    for (const look of ['rich', 'flat'] as const) {
      const { u, v } = sunUvFor(look);
      expect(u).toBeGreaterThanOrEqual(0);
      expect(u).toBeLessThan(1);
      expect(v).toBeGreaterThan(0.5);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('0.6.0 surface noise', () => {
  it('never reaches the low tier, which is the software-rendering fallback', () => {
    expect(surfaceNoiseFor('low', 'rich')).toBe(false);
    expect(surfaceNoiseFor('low', 'flat')).toBe(false);
    expect(surfaceNoiseFor('medium', 'rich')).toBe(true);
    expect(surfaceNoiseFor('high', 'rich')).toBe(true);
    expect(surfaceNoiseFor('ultra', 'rich')).toBe(true);
    for (const level of ['medium', 'high', 'ultra'] as const) expect(surfaceNoiseFor(level, 'flat')).toBe(false);
  });

  it('is deterministic, bounded and actually varies', () => {
    const a = surfaceNoiseRange(64), b = surfaceNoiseRange(64);
    expect(Array.from(a.data)).toEqual(Array.from(b.data));
    expect(a.min).toBeGreaterThanOrEqual(0);
    expect(a.max).toBeLessThanOrEqual(1);
    expect(a.max - a.min).toBeGreaterThan(0.3);
    const mean = a.data.reduce((sum, value) => sum + value, 0) / a.data.length;
    expect(mean).toBeGreaterThan(0.3);
    expect(mean).toBeLessThan(0.7);
  });

  it('tiles: the wrap seam is no rougher than the interior', () => {
    const size = 64, data = tileableNoise(size, 6, 7);
    let interior = 0, seam = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size - 1; x++) interior = Math.max(interior, Math.abs(data[y * size + x] - data[y * size + x + 1]));
      seam = Math.max(seam, Math.abs(data[y * size + size - 1] - data[y * size]));
    }
    // The wrap step is one ordinary neighbour step, not a discontinuity.
    expect(seam).toBeLessThanOrEqual(interior + 1e-6);
  });

  it('mulberry32 is reproducible', () => {
    const a = mulberry32(42), b = mulberry32(42);
    for (let index = 0; index < 8; index++) expect(a()).toBe(b());
  });
});
