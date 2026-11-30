import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const LINES: Record<string, string> = {
  m288: 'driving.json',
  'm288-inbound': 'm288-inbound-driving.json',
  m198: 'm198-driving.json',
  'm198-inbound': 'm198-inbound-driving.json',
  m584: 'm584-driving.json',
  'm584-inbound': 'm584-inbound-driving.json',
};
const read = (path: string) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));

describe('0.4.10 地标标注数据（A8）', () => {
  for (const [line, file] of Object.entries(LINES)) {
    it(`${line}: 至少 5 个带 OSM 名字的地标，且都有 id`, () => {
      const landmarks = (read(`public/packs/${file}`).landmarks ?? []) as { id?: string; name?: string; nameZh?: string | null; mileage?: number }[];
      const named = landmarks.filter(landmark => ((landmark.nameZh || landmark.name || '').trim().length > 0));
      expect(named.length, `${line} named landmarks`).toBeGreaterThanOrEqual(5);
      for (const landmark of named) {
        expect(typeof landmark.id === 'string' && landmark.id.length > 0, `${line} landmark id`).toBe(true);
        expect(Number.isFinite(landmark.mileage), `${line} ${landmark.name} mileage`).toBe(true);
      }
    });
  }
});
