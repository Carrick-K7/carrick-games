import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { BusRoute } from '../src/data';
import { buildTerminalGroup, TERMINAL_SPEC, TERMINAL_STRUCTURE, terminalLayout, terminalObjectCounts, terminalPlatformPaint, terminalPlatformPaintAudit, terminalReadability, terminalStructure } from '../src/terminal';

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

  it('0.6.3 merges the static structure and keeps the audit reads', () => {
    const group = buildTerminalGroup(layout!, 'medium');
    let meshes = 0;
    const names = new Set<string>();
    group.traverse(object => {
      if (!(object as THREE.Mesh).isMesh) return;
      meshes++;
      names.add(object.name);
    });
    // 199 hand-built meshes become a handful of per-material buckets.
    expect(meshes).toBeLessThanOrEqual(30);
    const counts = terminalObjectCounts(group);
    expect(counts['场站立柱']).toBe(23);
    expect(counts['发车位标线']).toBe(EXPECTED.bays);
    // The facade raycast classifies hits by these name prefixes, so the merged buckets
    // must keep them.
    for (const prefix of ['场站立柱', '场站檐口', '场站栏杆', '场站站名']) {
      expect([...names].some(name => name.startsWith(prefix)), prefix).toBe(true);
    }
    expect(terminalPlatformPaintAudit(layout!, group).insidePlatform).toBe(true);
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

  it('0.4.18 structure lines: columns, eave, railing and one sign — no new wall', () => {
    const plan = terminalStructure(layout!);
    const roofTop = EXPECTED.clearHeightM + 0.4;
    const { alongFromM, alongToM, lateralFromM, lateralToM } = layout!.footprint;
    // 沿街两排立柱：路边一排 + 顶板边缘一排，全部落在顶板投影内、低于 4.3 m 净高。
    expect(plan.columns.filter(column => column.role === 'kerb').length).toBeGreaterThanOrEqual(8);
    expect(plan.columns.filter(column => column.role === 'deck-edge').length).toBeGreaterThanOrEqual(8);
    for (const column of plan.columns) {
      expect(column.alongM).toBeGreaterThan(alongFromM);
      expect(column.alongM).toBeLessThan(alongToM);
      expect(column.lateralM).toBeGreaterThan(lateralFromM);
      expect(column.lateralM).toBeLessThan(lateralToM);
    }
    expect(TERMINAL_STRUCTURE.columns.sizeM).toBeLessThan(1);
    // 檐口：四条边各一条压顶 + 一条阴影缝，不做整面墙。
    expect(plan.eaves.map(edge => edge.edge).sort()).toEqual(['end', 'kerb', 'rear', 'start']);
    expect(TERMINAL_STRUCTURE.eave.copingHeightM).toBeLessThan(1);
    expect(TERMINAL_STRUCTURE.eave.copingDepthM).toBeLessThan(0.6);
    // 栏杆：顶板一圈，顶高必须低于 6 m 跟车视角，否则会挡住驾驶视线。
    expect(plan.railing.runs.map(run => run.edge).sort()).toEqual(['end', 'kerb', 'rear', 'start']);
    expect(plan.railing.roofTopM).toBe(roofTop);
    expect(plan.railing.roofTopM + plan.railing.heightM).toBeLessThan(6);
    expect(plan.railing.heightM).toBeGreaterThan(0.9);
    expect(plan.railing.heightM).toBeLessThan(1.3);
    // 标牌：只立在顶板侧沿、面朝来车方向，不落地挡路。
    expect(plan.sign.widthM).toBeGreaterThan(3);
    expect(plan.sign.bottomM).toBeGreaterThan(roofTop);
    expect(plan.sign.lateralM).toBeGreaterThan(lateralFromM + layout!.roofPlan.openFrontM);
  });

  it('0.4.20 paints the 7 bays and 16 parking spaces onto the east platform', () => {
    const plan = terminalPlatformPaint(layout!);
    expect(plan.bays).toHaveLength(EXPECTED.bays);
    expect(plan.parking).toHaveLength(EXPECTED.parking);
    // Paint sits above the 0.52 m platform top (0.18 base + 0.34 slab) — never inside it.
    expect(plan.heightM).toBeGreaterThan(0.52);
    const platform = layout!.platform;
    const inside = (slot: { alongM: number; lateralM: number; alongSizeM: number; lateralSizeM: number }) =>
      Math.abs(slot.alongM - platform.alongM) + slot.alongSizeM / 2 <= platform.lengthM / 2 + 1e-6
      && Math.abs(slot.lateralM - platform.lateralM) + slot.lateralSizeM / 2 <= platform.widthM / 2 + 1e-6;
    expect(plan.bays.every(inside), JSON.stringify(plan.bays)).toBe(true);
    expect(plan.parking.every(inside), JSON.stringify(plan.parking)).toBe(true);
    // The plan uses the spec sizes: bays 3.5 m wide x 14 m deep, spaces 2.8 m x 6 m.
    expect(new Set(plan.bays.map(slot => slot.alongSizeM))).toEqual(new Set([3.5]));
    expect(new Set(plan.bays.map(slot => slot.lateralSizeM))).toEqual(new Set([14]));
    expect(new Set(plan.parking.map(slot => slot.alongSizeM))).toEqual(new Set([2.8]));
    expect(new Set(plan.parking.map(slot => slot.lateralSizeM))).toEqual(new Set([6]));
    const audit = terminalPlatformPaintAudit(layout!, buildTerminalGroup(layout!, 'medium'));
    expect(audit).toMatchObject({ bays: EXPECTED.bays, parking: EXPECTED.parking, insidePlatform: true });
  });

  it('0.4.18 new structure adds no wall surface', () => {
    const group = buildTerminalGroup(layout!, 'medium');
    const counts = terminalObjectCounts(group);
    // 唯一的墙仍是 0.4.5 已有的后方背景墙；新结构只有柱 / 檐口 / 栏杆 / 标牌四类。
    expect(Object.keys(counts).filter(name => name.includes('墙'))).toEqual(['场站背景墙']);
    expect(counts['场站背景墙']).toBe(1);
    expect(counts['场站立柱']).toBeGreaterThanOrEqual(16);
    expect(counts['场站檐口']).toBeGreaterThanOrEqual(4);
    expect(counts['场站檐口暗缝']).toBeGreaterThanOrEqual(4);
    expect(counts['场站栏杆']).toBe(1);
    expect(counts['场站站名']).toBe(1);
    expect(counts['场站女儿墙']).toBeUndefined();
    expect(counts['顶棚梁']).toBeGreaterThanOrEqual(6);
  });
});
