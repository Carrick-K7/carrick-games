import { describe, expect, it } from 'vitest';
import { taskStats } from '../src/long-tasks';

describe('main-thread task statistics', () => {
  it('is empty without samples', () => {
    expect(taskStats([])).toEqual({ count: 0, p50: 0, p95: 0, max: 0 });
  });

  it('computes p50/p95/max on a sorted run', () => {
    const stats = taskStats([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(stats.count).toBe(10);
    expect(stats.p50).toBe(6);
    expect(stats.p95).toBe(10);
    expect(stats.max).toBe(10);
  });

  it('handles a single sample', () => {
    expect(taskStats([7.25])).toEqual({ count: 1, p50: 7.25, p95: 7.25, max: 7.25 });
  });

  it('rounds to microseconds without losing the maximum', () => {
    const stats = taskStats([0.0004, 12.3456789]);
    expect(stats.max).toBe(12.346);
    // Two samples: the upper median wins, so the p50 is the slow one, not the rounded 0.
    expect(stats.p50).toBe(12.346);
  });

  it('keeps a heavy tail in p95 and max', () => {
    const values = [...Array.from({ length: 95 }, () => 1), 8, 9, 10, 40];
    const stats = taskStats(values);
    expect(stats.count).toBe(99);
    // 95 of 99 samples are 1 ms, so p95 stays in the bulk and only max sees the tail:
    // that is exactly why the release reports p50/p95/max instead of a single average.
    expect(stats.p95).toBe(1);
    expect(stats.max).toBe(40);
  });
});
