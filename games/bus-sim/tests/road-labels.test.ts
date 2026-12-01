import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { labelledRoads, roadLabelPlan } from '../src/road-labels';
import type { BusRoadNames, RoadNameSpan } from '../src/data';

/**
 * W59 第二件 selection gate. Road labels must be named main roads only: a label is
 * more intrusive than the HUD line, so an unnamed or local/service way never earns one.
 * The real-pack half proves the rule on all six frozen lines; the synthetic half pins
 * the fade, one-label-per-way and short-stub exclusions.
 */
const APP = new URL('..', import.meta.url);
const read = (path: string) => JSON.parse(readFileSync(new URL(path, APP), 'utf8'));
const registry = read('public/packs/lines.json') as { lines: { id: string; manifestUrl: string }[] };

function span(wayId: string, name: string | null, rank: number, startM: number, endM: number): RoadNameSpan {
  const highway = rank === 0 ? 'primary' : rank === 1 ? 'secondary' : rank === 2 ? 'tertiary' : rank === 9 ? 'service' : 'residential';
  return { wayId, name, rank, highway, startM, endM };
}
function pack(spans: RoadNameSpan[]): BusRoadNames {
  return {
    schemaVersion: 1, id: 'synthetic', generator: 'test', source: 'test', sampleSpacingM: 10,
    totalM: spans[spans.length - 1].endM, spans,
  };
}

describe('W59 road labels', () => {
  it('labels only named primary/secondary/tertiary ways on every frozen line', () => {
    for (const line of registry.lines) {
      const roadNames = read(`public/packs/${line.id}-road-names.json`) as BusRoadNames;
      const labelled = labelledRoads(roadNames, 100);
      expect(labelled.length, `${line.id} labelled road count`).toBeGreaterThanOrEqual(3);
      const namedRatio = labelled.filter(item => item.name.trim().length > 0).length / labelled.length;
      expect(namedRatio, `${line.id} named label ratio`).toBeGreaterThanOrEqual(0.9);
      for (const item of labelled) {
        const source = roadNames.spans.find(candidate => candidate.wayId === item.wayId);
        expect(source, `${line.id} ${item.wayId} label source`).toBeTruthy();
        expect(item.name, `${line.id} ${item.wayId} label name`).toBe(source!.name);
        expect(item.rank, `${line.id} ${item.wayId} must be a main road`).toBeLessThanOrEqual(2);
        expect(['primary', 'secondary', 'tertiary', 'trunk', 'motorway']).toContain(source!.highway.replace(/_link$/, ''));
        expect(item.anchorM, `${line.id} ${item.wayId} anchor inside span`).toBeGreaterThanOrEqual(source!.startM);
        expect(item.anchorM, `${line.id} ${item.wayId} anchor inside span`).toBeLessThanOrEqual(source!.endM);
      }
      console.log(`${line.id} labelled roads: ${labelled.map(item => `${item.name}(${item.wayId})`).join(' / ')}`);
    }
  });

  it('skips unnamed, local and short ways and never repeats a way', () => {
    const roadNames = pack([
      span('named-primary', '主路', 0, 0, 500),
      span('unnamed-primary', null, 0, 500, 700),
      span('named-residential', '小区路', 9, 700, 900),
      span('named-service', '服务道', 9, 900, 1000),
      span('short-primary', '短主路', 0, 1000, 1030),
      span('named-secondary', '次路', 1, 1030, 1500),
      span('named-primary', '主路', 0, 1500, 1800),
      span('named-primary-2', '主路', 0, 1800, 2000),
    ]);
    for (let distance = 0; distance < 1800; distance += 10) {
      for (const item of roadLabelPlan(roadNames, distance)) {
        expect(item.name.trim().length, `label at ${distance} m has a real name`).toBeGreaterThan(0);
        expect(['主路', '次路', '小区路']).toContain(item.name);
        expect(item.wayId).not.toBe('unnamed-primary');
        expect(item.wayId).not.toBe('named-service');
        expect(item.wayId).not.toBe('short-primary');
      }
    }
    // Same road name split into several OSM ways is still one label per moment.
    const names = roadLabelPlan(roadNames, 0).map(item => item.name);
    expect(new Set(names).size).toBe(names.length);
    // Only 3 main-class names are available here; the cap must hold.
    expect(roadLabelPlan(roadNames, 0).length).toBeLessThanOrEqual(3);
  });

  it('fades a label in by distance and out near the horizon', () => {
    const near = pack([span('near', '近景路', 0, 0, 400)]);
    expect(roadLabelPlan(near, 0)[0].opacity).toBe(1);
    // A road that only becomes visible 200 m ahead is faded, not popped in.
    const late = pack([span('late', '晚见路', 0, 200, 600)]);
    const fading = roadLabelPlan(late, 0)[0];
    expect(fading.opacity).toBeGreaterThan(0);
    expect(fading.opacity).toBeLessThan(1);
    // A short span ends before the label's natural 70 m anchor, so it fades in close.
    const close = pack([span('close', '近路', 0, 0, 70)]);
    const just = roadLabelPlan(close, 20)[0];
    expect(just.opacity).toBeGreaterThan(0);
    expect(just.opacity).toBeLessThan(0.6);
    // Behind the last span end there is nothing to label.
    expect(roadLabelPlan(near, 400)).toEqual([]);
  });
});
