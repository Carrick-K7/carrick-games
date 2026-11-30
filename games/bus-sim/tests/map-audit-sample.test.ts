/**
 * PR-sized sampled corridor audit.
 *
 * The full audit (82,902 points + 450 identity-render tiles + 15 evidence frames) is a
 * minutes-long manual run: `MAP_AUDIT=1 npx playwright test games/bus-sim/tests/map-audit.spec.ts`.
 * This file is the cheap gate that every PR/branch build can afford: the same
 * `runGeometryAudit` implementation with a coarse sample (one point per 500 m, one
 * section per 250 m) and the captain-approved thresholds asserted on that sample.
 * Runtime is asserted to stay within the 60 s budget so the browser/shared suites
 * never inherit the full audit again.
 */
import { describe, expect, it } from 'vitest';
import { runGeometryAudit } from './map-audit';

const SAMPLE_COVERAGE_SPACING_M = 500;
const SAMPLE_SECTION_SPACING_M = 250;
const SAMPLE_BUDGET_MS = 60_000;

describe('sampled corridor audit (PR gate)', () => {
  it('keeps the approved thresholds on a coarse sample within the 60 s budget', () => {
    const started = performance.now();
    const audit = runGeometryAudit({
      groups: ['m288', 'longgang'],
      coverageSpacingM: SAMPLE_COVERAGE_SPACING_M,
      sectionSpacingM: SAMPLE_SECTION_SPACING_M,
    });
    const elapsed = performance.now() - started;
    const totals = audit.totals;
    // eslint-disable-next-line no-console
    console.log(
      `[map-audit-sample] ${totals.samples} samples, coverage ${(totals.coverage * 100).toFixed(2)}%,`,
      `visible ${(totals.visibleCoverage * 100).toFixed(2)}%, gaps ${totals.sectionGaps},`,
      `steps ${totals.sectionSteps}, buildings ${totals.buildingOverlapAreaM2} m² in ${Math.round(elapsed)} ms`,
    );

    expect(totals.samples, 'sampled corridor points').toBeGreaterThan(1_000);
    expect(totals.coverage, 'sampled surface coverage').toBeGreaterThanOrEqual(0.95);
    expect(totals.visibleCoverage, 'sampled visible coverage').toBeGreaterThanOrEqual(0.95);
    expect(totals.missingWays, 'sampled fully missing ways').toBe(0);
    expect(totals.phantomAreaM2, 'sampled phantom road area').toBe(0);
    expect(totals.widthDeviations, 'sampled width deviations >20%').toBe(0);
    expect(totals.sectionSteps, 'sampled steps >1 cm').toBe(0);
    expect(totals.sectionGaps, 'sampled gaps >0.1 m').toBe(0);
    expect(totals.buildingOverlapAreaM2, 'sampled building-on-road area').toBe(0);
    expect(totals.junctionsFewerThanThree, 'sampled junctions with <3 arms').toBe(0);
    expect(elapsed, 'sampled audit budget').toBeLessThan(SAMPLE_BUDGET_MS);
  }, SAMPLE_BUDGET_MS + 60_000);
});
