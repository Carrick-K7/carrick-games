import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { BusRoute } from '../src/data';
import { buildTerminalGroup, TERMINAL_SPEC, terminalLayout, terminalObjectCounts, terminalReadability } from '../src/terminal';

/**
 * 0.4.5 皇庭广场架空层公交场站 (M198 回程首站).
 *
 * Real values are hard-coded from the three independent sources recorded in the
 * README parameter table (交通百科 / 深圳新闻网 2019-04-19 / 阳光采购 2025-04-25),
 * not imported from the model, so the test cannot be satisfied by editing the
 * model's own constants.
 */
const EXPECTED = {
  areaM2: 7215.52,
  clearHeightM: 4.3,
  bays: 7,
  parking: 16,
  stopName: '皇庭广场公交首末站',
} as const;

function pack(name: string): BusRoute {
  return JSON.parse(readFileSync(new URL(`../public/packs/${name}`, import.meta.url), 'utf8')) as BusRoute;
}

describe('0.4.5 皇庭广场架空层场站', () => {
  const inbound = pack('m198-inbound-route.json');
  const layout = terminalLayout(inbound);

  it('only the M198 inbound start is the terminal', () => {
    expect(layout).not.toBeNull();
    expect(layout!.stopName).toBe(EXPECTED.stopName);
    expect(terminalLayout(pack('m198-route.json'))).toBeNull();
    expect(terminalLayout(pack('m288-route.json'))).toBeNull();
    expect(terminalLayout(pack('m288-inbound-route.json'))).toBeNull();
    expect(terminalLayout(pack('m584-route.json'))).toBeNull();
  });

  it('builds 7 departure bays and 16 parking spaces on a ~7,215 m² footprint', () => {
    expect(layout!.bays).toHaveLength(EXPECTED.bays);
    expect(layout!.parking).toHaveLength(EXPECTED.parking);
    expect(Math.abs(layout!.footprint.areaM2 - EXPECTED.areaM2) / EXPECTED.areaM2).toBeLessThan(0.05);
    expect(layout!.roof.clearHeightM).toBe(EXPECTED.clearHeightM);
    for (const bay of layout!.bays) {
      expect(bay.alongM).toBeGreaterThan(layout!.footprint.alongFromM);
      expect(bay.alongM).toBeLessThan(layout!.footprint.alongToM);
      expect(bay.lateralM).toBeGreaterThan(layout!.footprint.lateralFromM);
      expect(bay.lateralM).toBeLessThan(layout!.footprint.lateralToM);
    }
    // 纵列分布: the seven bays sit one behind another along the route.
    const alongs = layout!.bays.map(bay => bay.alongM).sort((a, b) => a - b);
    for (let index = 1; index < alongs.length; index++) expect(alongs[index] - alongs[index - 1]).toBeGreaterThan(5);
  });

  it('keeps the boarding point inside the east platform and off the live lane', () => {
    expect(layout!.boarding.insidePlatform).toBe(true);
    const laneHalf = (inbound.stops[0].laneWidth ?? 3.5) / 2;
    expect(layout!.boarding.laneDistanceM).toBeGreaterThan(laneHalf);
    expect(layout!.platformContainsFrozenStop).toBe(true);
    // The frozen Amap stop coordinate sits in the terminal, 22.8 m off the lane.
    expect(layout!.frozenStop.lateralM).toBeGreaterThan(15);
    expect(layout!.frozenStop.lateralM).toBeLessThan(layout!.footprint.lateralToM);
  });

  it('keeps the bays and parking readable from the shipped follow camera', () => {
    const readability = terminalReadability(layout!);
    expect(readability.edgeVisible).toBe(true);
    expect(readability.roofSegments).toBeGreaterThanOrEqual(2);
    expect(readability.follow.bays, JSON.stringify(readability)).toBeGreaterThanOrEqual(4);
    // The overview camera looks through the glazed bands at the bay and parking paint.
    expect(readability.overview.bays, JSON.stringify(readability)).toBeGreaterThanOrEqual(4);
    expect(readability.overview.parking, JSON.stringify(readability)).toBeGreaterThanOrEqual(6);
  });

  it('renders named roof, platform, bays and parking objects', () => {
    const group = buildTerminalGroup(layout!, 'medium');
    const counts = terminalObjectCounts(group);
    expect(counts['场站顶棚']).toBe(1);
    expect(counts['东侧站台']).toBe(1);
    expect(counts['发车位标线']).toBe(EXPECTED.bays);
    expect(counts['停车位']).toBe(EXPECTED.parking);
    expect(counts['场站立柱']).toBeGreaterThanOrEqual(8);
    expect(counts['场站地面']).toBe(1);
    expect(counts['顶棚梁']).toBeGreaterThanOrEqual(6);
    expect(counts['场站天窗']).toBe(2);
    expect(counts['场站站名']).toBe(1);
    expect(counts['场站檐口']).toBeGreaterThanOrEqual(4);
    expect(group.name).toContain(EXPECTED.stopName);
    expect(group.userData.terminal).toBe(layout);
    expect(TERMINAL_SPEC.areaM2).toBe(EXPECTED.areaM2);
  });
});
