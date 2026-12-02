import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { DrivingData } from '../src/driving';

const read = (path: string) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
const packs = [
  { name: 'M288 去程', driving: 'public/packs/driving.json', route: 'public/packs/m288-route.json' },
  { name: 'M288 回程', driving: 'public/packs/m288-inbound-driving.json', route: 'public/packs/m288-inbound-route.json' },
  { name: 'M198 去程', driving: 'public/packs/m198-driving.json', route: 'public/packs/m198-route.json' },
  { name: 'M584 去程', driving: 'public/packs/m584-driving.json', route: 'public/packs/m584-route.json' },
];

/** 在里程处取路线切向（弧度）；路线数据是折线，按段线性插值。 */
function tangentAt(points: Array<{ x: number; y: number }>, mileage: number): number {
  let covered = 0;
  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1], b = points[index];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (covered + length >= mileage) return Math.atan2(b.y - a.y, b.x - a.x);
    covered += length;
  }
  const a = points[points.length - 2], b = points[points.length - 1];
  return Math.atan2(b.y - a.y, b.x - a.x);
}

describe('信号灯标线方向与宽度（0.4.23）', () => {
  it('keeps every signal heading on the route tangent (markings are not skewed)', () => {
    for (const pack of packs) {
      const driving = read(pack.driving) as DrivingData;
      const route = read(pack.route) as { points: Array<{ x: number; y: number }> };
      let checked = 0, reversed = 0;
      for (const signal of driving.signals) {
        const tangent = tangentAt(route.points, signal.routeDistance);
        const delta = Math.abs(Math.atan2(Math.sin(signal.heading - tangent), Math.cos(signal.heading - tangent)));
        // 折线在尖角处会有一个极短的退化段，取到的单段切向可能正好是反向；判据允许
        // 「同向或反向」，但把反向计数卡住——系统性翻转会让计数爆掉。
        if (delta > Math.PI - 0.035) { reversed++; continue; }
        expect(delta, `${pack.name} 信号 ${signal.id} 与路线切向偏了 ${(delta * 180 / Math.PI).toFixed(2)}°`).toBeLessThan(0.035);
        checked++;
      }
      expect(checked, `${pack.name} 没有可判定的信号`).toBeGreaterThan(0);
      expect(reversed, `${pack.name} 反向信号过多（疑似整条线翻转）`).toBeLessThanOrEqual(4);
    }
  });

  it('carries the carriageway width for every signal so the stop line can be clipped', () => {
    for (const pack of packs) {
      const driving = read(pack.driving) as DrivingData;
      for (const signal of driving.signals) {
        expect(typeof signal.roadWidthM, `${pack.name} 信号 ${signal.id} 缺 roadWidthM`).toBe('number');
        expect(signal.roadWidthM!, `信号 ${signal.id} 宽度越界`).toBeGreaterThanOrEqual(6);
        expect(signal.roadWidthM!, `信号 ${signal.id} 宽度越界`).toBeLessThanOrEqual(30);
      }
      // The old fixed span was 11.4 m; at least one signal must be narrower, otherwise
      // the clipping would be a no-op and this test would prove nothing.
      expect(driving.signals.some(signal => (signal.roadWidthM ?? 11.4) < 11.4), `${pack.name} 没有窄路口`).toBe(true);
    }
  });
});
