import { describe, expect, it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { auditAllLines } from './surface-audit';

/**
 * D7 gate: every 5 m of every one of the six frozen line/direction combos is checked across the
 * lane. A lane sample must be covered by asphalt (road quad, junction fan or junction base),
 * may not be stepped by more than 1 cm between overlapping surfaces, and may not carry kerb or
 * sidewalk geometry on top of it. Failures report distance, plan coordinates and way ids.
 */
describe('road surface cross-section gate', () => {
  it('keeps all six combos continuous, flat and free of foreign surfaces every 5 m', async () => {
    const results = await auditAllLines({ spacingM: 5, laneHalfWidthM: 1.2, offsetStepM: 0.2 });
    const evidence = process.env.BUS_EVIDENCE_DIR;
    if (evidence) {
      mkdirSync(evidence, { recursive: true });
      writeFileSync(`${evidence}/surface-audit.json`, JSON.stringify({ spacingM: 5, laneHalfWidthM: 1.2, offsetStepM: 0.2, results }, null, 2));
    }
    const summary = results.map(result =>
      `${result.line} ${result.direction}: sections=${result.sections} gaps=${result.gaps} steps=${result.steps} foreign=${result.foreign} (${result.elapsedMs} ms)`);
    const failures = results
      .filter(result => result.gaps || result.steps || result.foreign)
      .map(result => `${result.line} ${result.direction}: ${JSON.stringify(result.failures.slice(0, 8))}`);
    expect(failures, summary.join('\n')).toEqual([]);
  }, 900_000);
});
