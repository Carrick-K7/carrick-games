import { describe, expect, it } from 'vitest';
import { checkBuildingSample, sampleBuildings, type BuildingSample } from './building-samples';

const landmarks = Array.from({ length: 6 }, (_, i) => ({ name: `Building ${i}`, nameZh: null, mileage: (i + 1) * 1000 }));
const rect = { left: 10, top: 10, right: 40, bottom: 24 };
const plate = { text: '百瑞达大厦', font: 12, rect };
const visible: BuildingSample = { stable: true, candidates: [plate.text], labels: [plate], hud: [] };
const empty = { ...visible, candidates: [], labels: [] };

describe('building-label browser gate', () => {
  it('uses the full three search sets, checking a shared position just once', async () => {
    const visited: number[] = [];
    const hits = [3980, 5700, 11200]; // last landmark gap, sixth font target, last route-grid point
    const result = await sampleBuildings('m288', landmarks, 0, 12400, async distance => {
      visited.push(distance);
      return hits.includes(distance) ? visible : empty;
    });
    const expected = new Set([
      ...landmarks.slice(0, 4).flatMap(item => [140, 60, 240, 20].map(gap => item.mileage - gap)),
      ...landmarks.flatMap(item => [120, 60, 200, 300].map(gap => item.mileage - gap)),
      ...Array.from({ length: 12 }, (_, index) => 200 + 1000 * index),
    ]);
    expect(new Set(visited)).toEqual(expected);
    expect(visited.length).toBe(expected.size);
    expect(result).toMatchObject({ near: [plate.text], sized: [plate.text], route: [plate.text] });
  });

  it('never counts an unstable window, even if a later position would pass', async () => {
    await expect(sampleBuildings('m288', landmarks, 0, 12400, async distance =>
      distance === 860 ? { ...visible, stable: false } : visible)).rejects.toThrow(/unstable.*m288 @860/);
  });

  it('requires visible hits in each set, not just somewhere on the line', async () => {
    for (const hits of [[], [880, 200], [860, 200], [860, 880]]) {
      await expect(sampleBuildings('m288', landmarks, 0, 12400, async distance => hits.includes(distance) ? visible : empty))
        .rejects.toThrow(/m288/);
    }
  });

  it('keeps two distinct M198 inbound near/far views even when screenshots are off', async () => {
    const gaps: number[] = [];
    await sampleBuildings('m198-inbound', landmarks, 0, 12400, async (_, gap) => {
      if (gap) gaps.push(gap);
      return gap === 160 ? empty : visible;
    });
    expect(gaps).toEqual([240, 160, 80]);
    await expect(sampleBuildings('m198-inbound', landmarks, 0, 12400, async (_, gap) => gap === 240 ? visible : empty))
      .rejects.toThrow(/near\/far/);
    await expect(sampleBuildings('m198-inbound', landmarks, 0, 12400, async distance => distance === 760 ? visible : empty))
      .rejects.toThrow(/near\/far/);
  });

  it('rejects invalid source text, unreadable plates, occlusion and over-budget samples', () => {
    const check = (sample: Partial<BuildingSample>) => checkBuildingSample('m584 @20 m', { ...visible, ...sample });
    expect(check({ labels: [{ ...plate, text: '百瑞达…' }] })).toEqual(['百瑞达…']);
    expect(() => check({ candidates: ['其他大厦'] })).toThrow(/chunk OSM/);
    expect(() => check({ labels: [{ ...plate, text: '百瑞达' }] })).toThrow(/chunk OSM/);
    expect(() => check({ labels: [{ ...plate, text: '…' }] })).toThrow(/unreadable/);
    expect(() => check({ labels: [{ ...plate, font: 11 }] })).toThrow(/12px/);
    expect(() => check({ labels: [{ ...plate, rect: { ...rect, bottom: rect.top } }] })).toThrow(/empty/);
    expect(() => check({ hud: [rect] })).toThrow(/HUD/);
    expect(() => check({ labels: Array(5).fill(plate) })).toThrow(/cap/);
  });
});
