import { describe, expect, it } from 'vitest';
import { LABEL_LIMITS, labelPriority, planLabels, visibleLabelText, type LabelCandidate } from '../src/label-plan';

/**
 * 0.4.25 label policy. The 0.4.20 half (readability, one text once) is unchanged; the new
 * contract is three kinds sharing six plates: cross road ≤1, current road ≤3, building ≤4,
 * and the absolute priority order cross > road > building. Buildings are ordered by
 * distance and, at equal distance, by larger footprint area.
 */
const candidate = (patch: Partial<LabelCandidate> & { id: string }): LabelCandidate => ({
  name: patch.id, kind: 'building', distanceM: 100, u: 0.5, v: 0.5, opacity: 1, ...patch,
});

describe('0.4.25 floating-label policy', () => {
  it('uses the 0.4.25 budget: 6 total, 4 buildings, 1 cross road, 3 roads', () => {
    expect(LABEL_LIMITS).toEqual({ total: 6, building: 4, cross: 1, road: 3, maxChars: 22 });
  });

  it('hides names with fewer than two visible characters', () => {
    for (const text of ['', ' ', '\n\t', '…', '⋯', '·', 'A', '福', '1', '—']) {
      expect(visibleLabelText(text), JSON.stringify(text)).toBeNull();
    }
    expect(visibleLabelText('福华路')).toBe('福华路');
    expect(visibleLabelText('  福华路  ')).toBe('福华路');
    // A 22-code-point ceiling keeps the ellipsis meaningful: at least 21 real characters.
    const long = visibleLabelText('深圳市福田区皇庭广场公交首末站东侧落客区二层平台');
    expect(long).not.toBeNull();
    expect(Array.from(long!).length).toBe(22);
    expect(long!.endsWith('…')).toBe(true);
    expect(Array.from(long!).filter(character => character !== '…').length).toBe(21);
  });

  it('never plans a plate whose visible text would be only an ellipsis', () => {
    const planned = planLabels([
      candidate({ id: 'a', name: '…' }),
      candidate({ id: 'b', name: '…' }),
      candidate({ id: 'c', name: '福华路', kind: 'road', rank: 2, distanceM: 40 }),
    ]);
    expect(planned.map(item => item.text)).toEqual(['福华路']);
  });

  it('orders cross road > current road > building regardless of raw distance', () => {
    const planned = planLabels([
      candidate({ id: 'building-near', name: '近处大楼', distanceM: 5, areaM2: 900 }),
      candidate({ id: 'road-far', name: '深南大道', kind: 'road', rank: 1, distanceM: 220 }),
      candidate({ id: 'cross-far', name: '贝尔路', kind: 'cross', alongM: 79, distanceM: 79 }),
    ]);
    expect(planned.map(item => item.kind)).toEqual(['cross', 'road', 'building']);
    expect(labelPriority({ kind: 'cross', distanceM: 79 })).toBeLessThan(labelPriority({ kind: 'road', rank: 1, distanceM: 220 }));
    expect(labelPriority({ kind: 'road', rank: 1, distanceM: 220 })).toBeLessThan(labelPriority({ kind: 'building', distanceM: 5 }));
  });

  it('caps buildings at 4 and cross roads at 1, keeping the nearest building plates', () => {
    const planned = planLabels([
      ...Array.from({ length: 6 }, (_, index) => candidate({ id: `b${index}`, name: `建筑${index}`, distanceM: 100 + index })),
      candidate({ id: 'cross-a', name: '横路甲', kind: 'cross', alongM: 40 }),
      candidate({ id: 'cross-b', name: '横路乙', kind: 'cross', alongM: 50 }),
    ]);
    expect(planned.filter(item => item.kind === 'building')).toHaveLength(4);
    expect(planned.filter(item => item.kind === 'cross')).toHaveLength(1);
    expect(planned.find(item => item.kind === 'cross')!.text).toBe('横路甲');
    expect(planned.map(item => item.text)).not.toContain('建筑4');
    expect(planned.map(item => item.text)).not.toContain('建筑5');
  });

  it('keeps the total at six when all three kinds compete', () => {
    const planned = planLabels([
      ...Array.from({ length: 4 }, (_, index) => candidate({ id: `b${index}`, name: `建筑${index}`, distanceM: 20 + index })),
      ...Array.from({ length: 3 }, (_, index) => candidate({ id: `r${index}`, name: `道路${index}`, kind: 'road', rank: 2, distanceM: 10 + index })),
      candidate({ id: 'cross', name: '临近横路', kind: 'cross', alongM: 30 }),
    ]);
    expect(planned).toHaveLength(6);
    expect(planned.filter(item => item.kind === 'cross')).toHaveLength(1);
    expect(planned.filter(item => item.kind === 'road')).toHaveLength(3);
    expect(planned.filter(item => item.kind === 'building')).toHaveLength(2);
  });

  it('orders buildings by distance, then larger footprint area, and drops unnamed ones', () => {
    const planned = planLabels([
      candidate({ id: 'far-large', name: '远处大裙楼', distanceM: 180, areaM2: 9000 }),
      candidate({ id: 'near-small', name: '近处小楼', distanceM: 60, areaM2: 120 }),
      candidate({ id: 'same-distance-small', name: '同距小楼', distanceM: 120, areaM2: 200 }),
      candidate({ id: 'same-distance-large', name: '同距大楼', distanceM: 120, areaM2: 2600 }),
      candidate({ id: 'unnamed', name: '   ', distanceM: 10 }),
    ]);
    expect(planned.map(item => item.text)).toEqual(['近处小楼', '同距大楼', '同距小楼', '远处大裙楼']);
  });

  it('collapses duplicate visible texts across kinds and keeps the stronger kind', () => {
    const planned = planLabels([
      candidate({ id: 'road', name: '福华路', kind: 'road', rank: 2, distanceM: 20 }),
      candidate({ id: 'cross', name: '福华路', kind: 'cross', alongM: 40 }),
      candidate({ id: 'building', name: '福华路', distanceM: 30 }),
    ]);
    expect(planned.map(item => item.text)).toEqual(['福华路']);
    expect(planned[0].kind).toBe('cross');
  });

  it('caps roads at 3 and still keeps one per name', () => {
    const planned = planLabels([
      candidate({ id: 'road-1', name: '福华路', kind: 'road', rank: 2, distanceM: 10 }),
      candidate({ id: 'road-2', name: '福华路', kind: 'road', rank: 2, distanceM: 20 }),
      candidate({ id: 'road-3', name: '福田路', kind: 'road', rank: 2, distanceM: 30 }),
      candidate({ id: 'road-4', name: '新洲路', kind: 'road', rank: 1, distanceM: 40 }),
      candidate({ id: 'road-5', name: '益田路', kind: 'road', rank: 1, distanceM: 50 }),
    ]);
    expect(planned.filter(item => item.kind === 'road')).toHaveLength(3);
    expect(new Set(planned.map(item => item.text)).size).toBe(planned.length);
  });
});
