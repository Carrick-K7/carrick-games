import { describe, expect, it } from 'vitest';
import { lineHeader } from '../src/line-title';
import type { BusLineInfo } from '../src/data';

const LINES: BusLineInfo[] = [
  {
    id: 'm288', lineId: 'm288', name: 'M288', title: 'Carrick Bus Sim · 深圳 M288',
    subtitle: '坂田旭景佳园总站 → 文澜有轨电车站', direction: '去程', directionKey: 'outbound', stops: 31,
    sourceDistanceMeters: 15668, manifestUrl: 'packs/manifest.json',
  },
  {
    id: 'm198', lineId: 'm198', name: 'M198', title: 'Carrick Bus Sim · 深圳 M198',
    subtitle: '皇庭广场公交首末站 → 山厦路口', direction: '去程', directionKey: 'outbound', stops: 29,
    sourceDistanceMeters: 30153, manifestUrl: 'packs/m198-manifest.json',
  },
];

describe('preview line header', () => {
  it('derives every visible label from the active line, never a hard-coded M288', () => {
    const header = lineHeader(LINES[1], LINES[1].title);
    expect(header.title).toBe('Carrick Bus Sim · 深圳 M198');
    expect(header.subtitle).toContain('M198 去程');
    expect(header.subtitle).toContain('皇庭广场公交首末站 → 山厦路口');
    expect(header.subtitle).toContain('29 站');
    expect(header.stageLabel).toBe('M198 去程 可试玩三维场景');
    expect(header.stationListLabel).toBe('M198 去程 29 站');
    expect(JSON.stringify(header)).not.toContain('M288');
    expect(JSON.stringify(header)).not.toContain('坂田');
  });

  it('changes every label when the line changes', () => {
    const a = lineHeader(LINES[0], LINES[0].title);
    const b = lineHeader(LINES[1], LINES[1].title);
    for (const key of ['title', 'subtitle', 'stageLabel', 'stationListLabel'] as const) {
      expect(a[key]).not.toBe(b[key]);
    }
  });
});
