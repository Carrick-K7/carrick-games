import { describe, expect, it } from 'vitest';
import { labelPriority, planLabels, visibleLabelText, type LabelCandidate } from '../src/label-plan';

/**
 * 0.4.20 W66-1: a plate showing only "…" (or nothing) must never reach the screen, and
 * competing labels resolve by distance/main-road priority instead of pool order.
 */
const candidate = (patch: Partial<LabelCandidate> & { id: string }): LabelCandidate => ({
  name: patch.id, kind: 'landmark', distanceM: 100, u: 0.5, v: 0.5, opacity: 1, ...patch,
});

describe('0.4.20 floating-label policy', () => {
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

  it('prefers the nearer label and the main road when slots conflict', () => {
    const planned = planLabels([
      candidate({ id: 'near-landmark', name: '近处地标', distanceM: 30 }),
      candidate({ id: 'far-landmark', name: '远处地标', distanceM: 240 }),
      candidate({ id: 'second-road', name: '次干路', kind: 'road', rank: 3, distanceM: 26 }),
      candidate({ id: 'main-road', name: '深南大道', kind: 'road', rank: 1, distanceM: 60 }),
    ]);
    // 4 slots: the main road outranks the far landmark, which is dropped by the budget.
    expect(planned.map(item => item.text)).toEqual(['深南大道', '次干路', '近处地标', '远处地标']);
    expect(planned[0].text).toBe('深南大道'); // rank-1 reach advantage (90 − 80 = 10)
    expect(planned[1].text).toBe('次干路');    // 26 − 20 = 6 … both roads lead
    expect(labelPriority({ kind: 'landmark', distanceM: 30 })).toBe(30);
    expect(labelPriority({ kind: 'road', rank: 1, distanceM: 60 })).toBe(-20);
    expect(labelPriority({ kind: 'road', rank: 2, distanceM: 90 })).toBe(40);
  });

  it('caps roads, landmarks and the total; duplicate texts collapse', () => {
    const planned = planLabels([
      candidate({ id: 'road-1', name: '福华路', kind: 'road', rank: 2, distanceM: 10 }),
      candidate({ id: 'road-2', name: '福华路', kind: 'road', rank: 2, distanceM: 20 }),
      candidate({ id: 'road-3', name: '福田路', kind: 'road', rank: 2, distanceM: 30 }),
      candidate({ id: 'landmark-1', name: '皇庭广场', distanceM: 15 }),
      candidate({ id: 'landmark-2', name: '会展中心', distanceM: 25 }),
      candidate({ id: 'landmark-3', name: '市民中心', distanceM: 35 }),
      candidate({ id: 'landmark-4', name: '莲花山', distanceM: 45 }),
    ]);
    expect(planned).toHaveLength(4);
    expect(planned.filter(item => item.kind === 'road')).toHaveLength(2); // duplicate 福华路 collapsed
    expect(planned.filter(item => item.kind === 'landmark')).toHaveLength(2);
    expect(new Set(planned.map(item => item.text)).size).toBe(planned.length);

    const roadsOnly = planLabels(
      Array.from({ length: 6 }, (_, index) => candidate({ id: `r${index}`, name: `道路${index}`, kind: 'road', rank: 2, distanceM: index })),
    );
    expect(roadsOnly.filter(item => item.kind === 'road')).toHaveLength(3);
  });
});
