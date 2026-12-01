/**
 * Reproducible evidence for the 0.1 m corridor-gap contract (W64).
 *
 * Manual run — this spec is skipped in every normal gate:
 *
 *   npm run build:shell
 *   npm run build:game -- bus-sim
 *   GAP_EVIDENCE=1 npx playwright test games/bus-sim/tests/gap-evidence.spec.ts
 *
 * It re-runs the pre-0.4.14 gap rule (`gapRetreatM: 0`) on the current build, records how
 * far each flagged sample sits from the nearest asphalt (0.01 m probe), renders a top-down
 * frame at every spot and writes `test-results/gap-evidence/` (`gaps.json` + PNGs).
 *
 * The approved contract (0.4.14+) is unchanged: a missing cross-section sample is first
 * re-probed 0.1 m towards the centreline; only a sample still missing after that counts as
 * a gap. See `docs/bus-map-audit/README.md` for the rule and the expected result.
 */
import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

test.describe('legacy gap samples evidence', () => {
  test.skip(!process.env.GAP_EVIDENCE, 'manual evidence: set GAP_EVIDENCE=1 (npm run build first)');

  test('reproduces the five legacy gap samples and renders each spot', async ({ page }) => {
    test.setTimeout(15 * 60_000);
    const out = resolve(process.env.GAP_EVIDENCE_DIR ?? 'test-results/gap-evidence');
    mkdirSync(out, { recursive: true });

    // --- geometry half: the old rule, plus the real surface distance per flagged sample ---
    const { runGeometryAudit } = await import('./map-audit');
    const audit = runGeometryAudit({ groups: ['m288', 'longgang'], gapRetreatM: 0, gapProbeMaxM: 0.5 });
    const spots = audit.groups.flatMap(group => group.surface.worst
      .filter(item => item.kind === 'gap')
      .map(item => ({ group: group.id, ...item })));
    writeFileSync(resolve(out, 'gaps.json'), `${JSON.stringify({
      generatedAt: new Date().toISOString(),
      rule: { gapRetreatM: 0, gapProbeMaxM: 0.5, note: 'legacy rule: missing samples are not re-probed towards the centreline' },
      version: audit.version,
      totals: { sectionGaps: audit.totals.sectionGaps, sectionSteps: audit.totals.sectionSteps },
      spots,
    }, null, 2)}\n`);
    expect(spots.length, 'legacy rule flags five samples').toBe(5);
    for (const spot of spots) {
      console.log(`[gap-evidence] ${spot.group} way ${spot.wayId} @ ${spot.distanceM} m (${spot.x}, ${spot.y}) surfaceDistanceM=${spot.surfaceDistanceM ?? 'n/a'}`);
    }

    // --- render half: same top-down framing the audit evidence uses ---
    await page.goto('/?line=m288#/bus-sim', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => {
      const auditBridge = (window as any).__CARRICK_BUS_SIM_AUDIT__;
      return Boolean(auditBridge && auditBridge.lineId() === 'm288' && auditBridge.getState());
    }, undefined, { timeout: 180_000 });
    let activeLine = 'm288';
    for (const [index, spot] of spots.entries()) {
      const line = spot.group === 'm288' ? 'm288' : 'm198';
      if (line !== activeLine) {
        await page.evaluate(id => (window as any).__CARRICK_BUS_SIM_AUDIT__.switchLine(id), line);
        await page.waitForFunction(id => (window as any).__CARRICK_BUS_SIM_AUDIT__?.lineId() === id, line, { timeout: 180_000 });
        await page.waitForTimeout(800);
        activeLine = line;
      }
      for (const widthMeters of [20, 60]) {
        const shot = await page.evaluate(async options => (window as any).__CARRICK_BUS_SIM_AUDIT__.auditSnapshot(options), {
          x: spot.x, y: spot.y, widthMeters, title: `${spot.wayId} @ ${spot.distanceM} m`,
        });
        const name = `${String(index + 1).padStart(2, '0')}-${spot.group}-${spot.wayId}-w${widthMeters}.png`;
        writeFileSync(resolve(out, name), Buffer.from(shot.dataUrl.split(',')[1], 'base64'));
        console.log(`[gap-evidence] ${name}`);
      }
    }
  });
});
