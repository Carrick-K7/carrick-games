import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ROAD_BASE_Y } from '../src/surfaces';
import { planStopParts, REQUIRED_STOP_PARTS, stopBodySpec, stopIsTerminal } from '../src/stop-body';

const LINES = ['m288', 'm288-inbound', 'm198', 'm198-inbound', 'm584', 'm584-inbound'] as const;
const read = (path: string) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
const stopsOf = (line: string) => read(`public/packs/${line}-route.json`).stops as { sequence: number; name: string }[];

describe('0.4.10 站台形体（纯规格，6 条线每个站 × 4 档画质）', () => {
  it('总站判定只认名字里的 总站/首末站/公交场站', () => {
    expect(stopIsTerminal('坂田旭景佳园总站')).toBe(true);
    expect(stopIsTerminal('皇庭广场公交首末站')).toBe(true);
    expect(stopIsTerminal('平湖任屋村总站')).toBe(true);
    expect(stopIsTerminal('五园小学')).toBe(false);
    expect(stopIsTerminal('科学馆地铁公交接驳站')).toBe(false);
    expect(stopIsTerminal('')).toBe(false);
  });

  for (const line of LINES) {
    it(`${line}: 每个站每档画质都有落地的站台面、顶棚、站牌、候车座椅`, () => {
      const stops = stopsOf(line);
      expect(stops.length, `${line} stops`).toBeGreaterThan(5);
      for (const stop of stops) {
        for (const detail of [0, 1, 2, 3] as const) {
          const spec = stopBodySpec({ terminal: stopIsTerminal(stop.name), detail, sidewalkDepth: 2.2 });
          expect(spec.platformBaseY, `${line}#${stop.sequence} platform base`).toBe(ROAD_BASE_Y);
          expect(spec.platformTopY).toBeGreaterThan(spec.platformBaseY);
          expect(spec.platformHeight).toBeGreaterThanOrEqual(0.2);
          expect(spec.canopy.postCount).toBeGreaterThanOrEqual(2);
          expect(spec.canopy.roofBottomY - spec.platformTopY).toBeGreaterThan(1.8);
          expect(spec.bench.boardLength).toBeGreaterThan(1);
          const parts = planStopParts(spec);
          for (const part of REQUIRED_STOP_PARTS) expect(parts[part], `${line}#${stop.sequence} ${part}`).toBeGreaterThan(0);
          expect(parts['站台立柱']).toBe(spec.canopy.postCount);
        }
      }
    });
  }

  it('总站站台比路边站更长更宽', () => {
    const roadside = stopBodySpec({ terminal: false, detail: 3, sidewalkDepth: 2.4 });
    const terminal = stopBodySpec({ terminal: true, detail: 0, sidewalkDepth: 2.4 });
    expect(terminal.length).toBeGreaterThan(roadside.length);
    expect(terminal.depth).toBeGreaterThanOrEqual(roadside.depth);
    expect(terminal.canopy.roofLength).toBeGreaterThan(roadside.canopy.roofLength);
    expect(terminal.sign.terminal).toBe(true);
  });

  it('每条线至少有一个总站形态的站台（M198 回程场站端除外）', () => {
    const expected: Record<string, string> = {
      m288: '坂田旭景佳园总站',
      m198: '平湖任屋村总站',
      'm198-inbound': '皇庭广场公交首末站',
    };
    for (const [line, name] of Object.entries(expected)) {
      const stops = stopsOf(line);
      expect(stops.some(stop => stop.name === name && stopIsTerminal(stop.name)), `${line} ${name}`).toBe(true);
    }
  });
});
