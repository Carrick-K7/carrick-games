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
      // 0.4.14 过滤掉 M288 固定清单里 5 个 `location=underground` 的地铁站（没有地上体块可建）；
      // 0.4.19 从 OSM 补了 4 个真实地上建筑，M288 两向各 8 个，恢复 0.4.10 的「每线 ≥5」契约。
      // 其余线路 6/7 个。标签显示上限仍是 3 个（A8 的 UI 契约）。
      const landmarks = (read(`public/packs/${file}`).landmarks ?? []) as { id?: string; name?: string; nameZh?: string | null; mileage?: number }[];
      const named = landmarks.filter(landmark => ((landmark.nameZh || landmark.name || '').trim().length > 0));
      expect(named.length, `${line} named landmarks`).toBeGreaterThanOrEqual(5);
      for (const station of ['坂田站', '贝尔路站', '华为站', '岗头站', '竹村站']) {
        expect(named.some(landmark => (landmark.nameZh || landmark.name) === station), `${station} is underground-only and must be filtered`).toBe(false);
      }
      for (const landmark of named) {
        expect(typeof landmark.id === 'string' && landmark.id.length > 0, `${line} landmark id`).toBe(true);
        expect(Number.isFinite(landmark.mileage), `${line} ${landmark.name} mileage`).toBe(true);
      }
    });
  }
});
