import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formatSlope, slopeAt } from '../src/slope';
import type { BusSlope } from '../src/data';

/**
 * W59 第三件 gate. Every 10 m sample must exist and be finite; the HUD-facing slope is
 * the bounded display profile (|grade| ≤ 12%). The raw smoothed-DEM grade may exceed it
 * on DSM-contaminated hillsides — that distribution is committed to the audit, not
 * silently clipped away, so the owner can review the magnitudes.
 */
const APP = new URL('..', import.meta.url);
const read = (path: string) => JSON.parse(readFileSync(new URL(path, APP), 'utf8'));
const registry = read('public/packs/lines.json') as { lines: { id: string; manifestUrl: string }[] };
const MAX_DISPLAY_PERCENT = 12;

function moving5(values: number[]) {
  return values.map((_, index) => {
    let sum = 0, count = 0;
    for (let cursor = Math.max(0, index - 2); cursor <= Math.min(values.length - 1, index + 2); cursor++) { sum += values[cursor]; count += 1; }
    return sum / count;
  });
}

describe('W59 slope display layer', () => {
  it('covers every 10 m with finite raw/smooth/true/display values on all six lines', () => {
    for (const line of registry.lines) {
      const manifest = read(`public/${line.manifestUrl}`);
      const route = read(`public/${manifest.routeUrl}`);
      const pack = read(`public/packs/${line.id}-slope.json`) as BusSlope;
      expect(pack.schemaVersion, `${line.id} schema`).toBe(1);
      expect(pack.id, `${line.id} identity`).toBe(line.id);
      expect(pack.spacingM).toBe(10);
      expect(pack.source.dataset).toBe('Copernicus DEM 30m (DSM)');
      expect(pack.source.disclaimer).toContain('非实测纵断面');
      expect(pack.source.sha256).toMatch(/^[a-f0-9]{64}$/);
      let routeLength = 0;
      for (let index = 1; index < route.points.length; index++) routeLength += Math.hypot(route.points[index].x - route.points[index - 1].x, route.points[index].y - route.points[index - 1].y);
      expect(Math.abs(pack.totalM - routeLength), `${line.id} total vs route`).toBeLessThanOrEqual(1);
      expect(pack.samples).toBe(Math.floor(pack.totalM / 10) + 1);
      for (const key of ['raw', 'smooth', 'slopePercent', 'displayPercent'] as const) {
        expect(pack[key].length, `${line.id} ${key} length`).toBe(pack.samples);
        const finite = pack[key].every(value => Number.isFinite(value));
        expect(finite, `${line.id} ${key} has NaN/Infinity`).toBe(true);
      }
      // Every sample is addressable by the runtime lookup, including both ends.
      for (let index = 0; index < pack.samples; index++) {
        const sample = slopeAt(pack, index * 10);
        expect(Number.isFinite(sample.rawM) && Number.isFinite(sample.smoothM), `${line.id} sample ${index}`).toBe(true);
        expect(Number.isFinite(sample.displayPercent), `${line.id} display ${index}`).toBe(true);
      }
      expect(slopeAt(pack, -100).distanceM).toBe(0);
      expect(slopeAt(pack, pack.totalM + 100).distanceM).toBe((pack.samples - 1) * 10);
    }
  });

  it('smooths raw elevations with a 5-point moving average and bounds the display grade', () => {
    for (const line of registry.lines) {
      const pack = read(`public/packs/${line.id}-slope.json`) as BusSlope;
      const expected = moving5(pack.raw);
      let maxDiff = 0;
      for (let index = 0; index < pack.samples; index++) maxDiff = Math.max(maxDiff, Math.abs(expected[index] - pack.smooth[index]));
      expect(maxDiff, `${line.id} smooth is the 5-point mean of raw`).toBeLessThan(0.02);
      const displayMax = Math.max(...pack.displayPercent.map(value => Math.abs(value)));
      expect(displayMax, `${line.id} display bound`).toBeLessThanOrEqual(MAX_DISPLAY_PERCENT + 0.01);
      // The true slope is allowed to exceed the bound, but it must be recorded, not
      // silently replaced. Mountain lines (M198/M584) are expected to have such samples.
      const rawMax = Math.max(...pack.slopePercent.map(value => Math.abs(value)));
      const clamped = pack.slopePercent.filter(value => Math.abs(value) > MAX_DISPLAY_PERCENT + 0.01).length;
      if (line.id.startsWith('m198') || line.id.startsWith('m584')) expect(clamped, `${line.id} documented raw outliers`).toBeGreaterThan(0);
      if (clamped) console.log(`${line.id}: raw maxAbs ${rawMax.toFixed(1)}%, ${clamped} samples above the display bound`);
    }
  });

  it('matches the committed audit histogram and reports raw vs display magnitudes', () => {
    const audit = read('data/slope-audit.json');
    expect(audit.source).toBe('Copernicus DEM 30m (DSM)');
    expect(audit.thresholds).toEqual({ maxAbsSlopePercent: 12, everySampleFinite: true });
    expect(audit.histogram.edges[0]).toBe(-12);
    expect(audit.histogram.edges.at(-1)).toBe(12);
    for (const line of registry.lines) {
      const pack = read(`public/packs/${line.id}-slope.json`) as BusSlope;
      const row = audit.lines[line.id];
      expect(row, `${line.id} audit row`).toBeTruthy();
      expect(row.samples).toBe(pack.samples);
      expect(row.raw.maxAbs).toBeCloseTo(Math.max(...pack.slopePercent.map(value => Math.abs(value))), 1);
      expect(row.display.maxAbs).toBeCloseTo(Math.max(...pack.displayPercent.map(value => Math.abs(value))), 1);
      expect(row.display.maxAbs).toBeLessThanOrEqual(MAX_DISPLAY_PERCENT + 0.01);
      expect(row.raw.within3Percent).toBeGreaterThanOrEqual(0.6);
      for (const key of ['histogram', 'displayHistogram'] as const) {
        expect(row[key].counts.reduce((sum: number, value: number) => sum + value, 0), `${line.id} ${key} totals`).toBe(pack.samples);
      }
    }
  });

  it('formats the HUD value signed with one decimal', () => {
    expect(formatSlope(2.14)).toBe('+2.1%');
    expect(formatSlope(-2.16)).toBe('-2.2%');
    expect(formatSlope(0)).toBe('+0.0%');
    expect(formatSlope(Number.NaN)).toBe('+0.0%');
  });
});
