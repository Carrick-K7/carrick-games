import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { MARKING_SPECS, crosswalkPitchM, markingSpec } from '../src/markings';
import { junctionSpans, subtractSpans } from '../src/road-details';

describe('GB 5768.3 marking table (0.4.22)', () => {
  it('uses the 60 km/h arterial dimensions the captain approved', () => {
    const spec = markingSpec('arterial-60');
    expect(spec.edgeLineWidthM).toBe(0.15);
    expect(spec.laneLineWidthM).toBe(0.15);
    expect(spec.laneDashM).toBe(2);
    expect(spec.laneGapM).toBe(4);
    expect(spec.stopLineWidthM).toBe(0.40);
    expect(spec.stopLineToCrosswalkM).toBe(2.0);
    expect(spec.crosswalkStripeWidthM).toBe(0.40);
    expect(spec.crosswalkStripeGapM).toBe(0.60);
    expect(crosswalkPitchM(spec)).toBeCloseTo(1.0, 6);
    expect(spec.crosswalkDepthM).toBe(5.0);
    expect(spec.arrowLengthM).toBe(4.5);
    expect(spec.arrowShaftWidthM).toBe(0.45);
    expect(spec.arrowHeadWidthM).toBe(1.20);
  });

  it('keeps the 40 km/h class as a table row, not a generator branch', () => {
    expect(MARKING_SPECS['urban-40'].arrowLengthM).toBe(3.0);
    expect(MARKING_SPECS['urban-40'].crosswalkDepthM).toBe(4.0);
    expect(MARKING_SPECS['urban-40'].edgeLineWidthM).toBe(MARKING_SPECS['arterial-60'].edgeLineWidthM);
  });

  it('rejects an unknown class instead of silently drawing defaults', () => {
    expect(() => markingSpec('nope' as never)).toThrow();
  });
});

describe('junction clipping (0.4.22)', () => {
  const square = [new THREE.Vector2(0, 0), new THREE.Vector2(10, 0), new THREE.Vector2(10, 10), new THREE.Vector2(0, 10)];

  it('cuts the marking spans that fall inside a junction hull', () => {
    const line = [new THREE.Vector2(-20, 5), new THREE.Vector2(20, 5)];
    const spans = junctionSpans(line, [square], 1);
    expect(spans).toHaveLength(1);
    expect(spans[0][0]).toBeGreaterThanOrEqual(19);
    expect(spans[0][1]).toBeLessThanOrEqual(31);
  });

  it('leaves runs that never enter a junction untouched', () => {
    const line = [new THREE.Vector2(-20, 40), new THREE.Vector2(20, 40)];
    expect(junctionSpans(line, [square], 1)).toEqual([]);
  });

  it('subtracts spans while preserving the outside pieces', () => {
    expect(subtractSpans(0, 40, [[10, 20]])).toEqual([[0, 10], [20, 40]]);
    expect(subtractSpans(0, 40, [])).toEqual([[0, 40]]);
    expect(subtractSpans(0, 10, [[0, 10]])).toEqual([]);
  });
});
