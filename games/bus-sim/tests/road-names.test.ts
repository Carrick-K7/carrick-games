import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { roadNameAt, type BusRoadNames } from '../src/data';

/**
 * W59 第一件：HUD 当前路名。These checks run on the frozen packs the runtime reads,
 * not on a re-match, so a data regeneration that silently loses a name fails here.
 * The 90% floor is the owner's acceptance: primary/secondary ways are nearly always
 * named in OSM, while link/service stubs legitimately are not.
 */
const APP = new URL('..', import.meta.url);
const read = (path: string) => JSON.parse(readFileSync(new URL(path, APP), 'utf8'));
const registry = read('public/packs/lines.json') as { lines: { id: string; manifestUrl: string }[] };
const SAMPLE_SPACING_M = 10;
const NAMED_RATIO_FLOOR = 0.9;

function polylineLength(points: { x: number; y: number }[]) {
  let total = 0;
  for (let index = 1; index < points.length; index++) total += Math.hypot(points[index].x - points[index - 1].x, points[index].y - points[index - 1].y);
  return total;
}

function auditLine(roadNames: BusRoadNames) {
  const samples = Math.floor(roadNames.totalM / SAMPLE_SPACING_M) + 1;
  let named = 0;
  const runs: { startM: number; endM: number; wayIds: string[] }[] = [];
  let current: { startM: number; endM: number; wayIds: string[] } | null = null;
  for (let index = 0; index < samples; index++) {
    const distance = Math.min(roadNames.totalM, index * SAMPLE_SPACING_M);
    const span = roadNameAt(roadNames, distance);
    if (span?.name) {
      named += 1;
      if (current) { runs.push(current); current = null; }
    } else {
      if (!current) current = { startM: Math.round(distance), endM: Math.round(distance), wayIds: [] };
      current.endM = Math.round(distance);
      if (span && !current.wayIds.includes(span.wayId)) current.wayIds.push(span.wayId);
    }
  }
  if (current) runs.push(current);
  return { samples, named, ratio: named / samples, runs };
}

describe('W59 HUD road names', () => {
  it('publishes a contiguous, route-aligned name pack for every selectable line', () => {
    expect(registry.lines).toHaveLength(6);
    for (const line of registry.lines) {
      const manifest = read(`public/${line.manifestUrl}`);
      const route = read(`public/${manifest.routeUrl}`);
      const pack = read(`public/packs/${line.id}-road-names.json`) as BusRoadNames;
      expect(pack.schemaVersion, `${line.id} schema`).toBe(1);
      expect(pack.id, `${line.id} identity`).toBe(line.id);
      expect(pack.sampleSpacingM).toBe(SAMPLE_SPACING_M);
      expect(pack.source).toMatch(/OSM/);
      expect(Math.abs(pack.totalM - polylineLength(route.points)), `${line.id} total vs route`).toBeLessThanOrEqual(1);
      expect(pack.spans.length, `${line.id} spans`).toBeGreaterThan(10);
      // Every named way on the driven lane must be a matched way; a name from a
      // neighbouring road would otherwise leak onto the HUD.
      const routeWays = new Set<string>(route.wayIds.map(String));
      for (const span of pack.spans) expect(routeWays.has(span.wayId), `${line.id} ${span.wayId} not in route.wayIds`).toBe(true);
      for (let index = 0; index < pack.spans.length; index++) {
        const span = pack.spans[index];
        expect(span.endM, `${line.id} span ${index} positive length`).toBeGreaterThan(span.startM);
        expect(span.name === null || span.name.trim().length > 0, `${line.id} span ${index} blank name`).toBe(true);
        expect(['primary', 'secondary', 'tertiary', 'trunk', 'motorway', 'residential', 'unclassified', 'service', 'living_street']).toContain(span.highway.replace(/_link$/, ''));
        if (index === 0) expect(Math.abs(span.startM), `${line.id} first span start`).toBeLessThanOrEqual(0.02);
        else expect(Math.abs(span.startM - pack.spans[index - 1].endM), `${line.id} span ${index} gap`).toBeLessThanOrEqual(0.02);
      }
      expect(Math.abs(pack.spans[pack.spans.length - 1].endM - pack.totalM), `${line.id} last span end`).toBeLessThanOrEqual(0.02);
    }
  });

  it('names at least 90% of every 10 m sample on all six lines and lists unnamed runs', () => {
    const audit = read('data/road-name-audit.json');
    expect(audit.thresholds).toEqual({ namedRatioFloor: NAMED_RATIO_FLOOR, sampleSpacingM: SAMPLE_SPACING_M });
    for (const line of registry.lines) {
      const pack = read(`public/packs/${line.id}-road-names.json`) as BusRoadNames;
      const result = auditLine(pack);
      const label = audit.lines[line.id];
      expect(label, `${line.id} audit row`).toBeTruthy();
      expect(label.samples, `${line.id} sampled every 10 m`).toBe(result.samples);
      expect(label.namedSamples, `${line.id} named samples`).toBe(result.named);
      expect(label.unnamedRuns.length, `${line.id} unnamed run count`).toBe(result.runs.length);
      expect(result.ratio, `${line.id} named ratio ${(result.ratio * 100).toFixed(2)}%`).toBeGreaterThanOrEqual(NAMED_RATIO_FLOOR);
      // The report needs the exact unnamed stretches (mileage + wayId), and the test
      // prints them so a failing regeneration is diagnosable from CI output alone.
      if (result.runs.length) {
        console.log(`${line.id} unnamed runs: ${JSON.stringify(result.runs)}`);
      }
      for (let index = 0; index < result.runs.length; index++) {
        expect(label.unnamedRuns[index].startM).toBe(result.runs[index].startM);
        expect(label.unnamedRuns[index].endM).toBe(result.runs[index].endM);
        expect(label.unnamedRuns[index].wayIds).toEqual(result.runs[index].wayIds);
      }
    }
  });

  it('returns the exact way at a mileage and never carries the previous name', () => {
    for (const line of registry.lines) {
      const pack = read(`public/packs/${line.id}-road-names.json`) as BusRoadNames;
      expect(roadNameAt(pack, 0), `${line.id} start`).toBe(pack.spans[0]);
      expect(roadNameAt(pack, -5), `${line.id} before start clamps`).toBe(pack.spans[0]);
      expect(roadNameAt(pack, pack.totalM + 50), `${line.id} past end clamps`).toBe(pack.spans[pack.spans.length - 1]);
      for (let index = 0; index < pack.spans.length - 1; index++) {
        const boundary = pack.spans[index].endM;
        expect(roadNameAt(pack, boundary), `${line.id} boundary ${boundary}`).toBe(pack.spans[index + 1]);
        expect(roadNameAt(pack, boundary - 0.01), `${line.id} before boundary ${boundary}`).toBe(pack.spans[index]);
      }
    }
    // An unnamed span must return null, not the previous road's name.
    const m288 = read('public/packs/m288-road-names.json') as BusRoadNames;
    const unnamed = m288.spans.find(span => span.name === null);
    expect(unnamed, 'M288 has a legitimately unnamed service way at the terminal').toBeTruthy();
    const hit = roadNameAt(m288, (unnamed!.startM + unnamed!.endM) / 2);
    expect(hit?.wayId).toBe(unnamed!.wayId);
    expect(hit?.name).toBeNull();
  });
});
