import { describe, expect, it } from 'vitest';
import { stopLineHalfWidthM } from '../src/global-details';

describe('停止线/斑马线横向裁宽（0.4.25 补的几何判据）', () => {
  it('clips the stop line to half of the carriageway width', () => {
    expect(stopLineHalfWidthM(7)).toBe(3.5);
    expect(stopLineHalfWidthM(10)).toBe(5);
    expect(stopLineHalfWidthM(14)).toBe(7);
    // 旧实现固定 ±5.7（停止线）/±5.4（斑马线）：在 7 m 窄路上会溢到人行道，
    // 这条断言就是让「改回固定值」立刻变红。
    expect(stopLineHalfWidthM(7)).not.toBe(5.7);
    expect(stopLineHalfWidthM(7)).toBeLessThan(5.4);
  });

  it('keeps a sane span for extreme and missing widths', () => {
    expect(stopLineHalfWidthM(undefined)).toBe(5.7);
    expect(stopLineHalfWidthM(6)).toBe(3);
    expect(stopLineHalfWidthM(30)).toBe(9);
    expect(stopLineHalfWidthM(Number.NaN)).toBe(5.7);
  });
});
