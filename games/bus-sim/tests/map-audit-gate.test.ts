/**
 * Fast CI gate for the committed corridor audit.
 *
 * The full audit is a manual, minutes-long run (`MAP_AUDIT=1`, see map-audit.spec.ts).
 * This file keeps the committed result honest: it validates the document shape and
 * proves the frozen inputs are still the ones that were audited. The numeric
 * thresholds stay informational until the captain flips
 * `maps/audit-thresholds.json` to `status: approved`; after that a stale input hash
 * fails loudly instead of enforcing numbers that no longer describe the build.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { hashAuditInputs } from './map-audit-inputs';

const APP = resolve(import.meta.dirname, '..');
const MAPS = resolve(APP, 'maps');
// Locate the newest committed audit instead of deriving it from package.json: an
// audit-only branch may advance the package version for the release fence while the
// measured numbers still describe the previous rendering build. Packs + SQLite are
// the audit identity; `inputs.version` records which build the numbers describe.
const auditFiles = existsSync(MAPS)
  ? readdirSync(MAPS).filter(name => /^audit-\d+\.\d+\.\d+\.json$/.test(name)).sort((a, b) => statSync(resolve(MAPS, b)).mtimeMs - statSync(resolve(MAPS, a)).mtimeMs)
  : [];
const auditPath = auditFiles.length ? resolve(MAPS, auditFiles[0]) : resolve(MAPS, 'audit-none.json');
const version = (JSON.parse(readFileSync(resolve(APP, 'package.json'), 'utf8')) as { version: string }).version;
const hasAudit = existsSync(auditPath);
const audit = hasAudit ? JSON.parse(readFileSync(auditPath, 'utf8')) as Record<string, any> : null;
const thresholds = hasAudit ? JSON.parse(readFileSync(resolve(MAPS, 'audit-thresholds.json'), 'utf8')) as Record<string, any> : null;

const sum = (items: Array<{ [key: string]: number }>, key: string) => items.reduce((total, item) => total + Number(item[key] ?? 0), 0);

describe.skipIf(!hasAudit)(`committed corridor audit`, () => {
  it('is internally consistent', () => {
    const document = audit!;
    expect(document.schemaVersion).toBe(1);
    expect(document.kind).toBe('carrick-bus-sim-corridor-map-audit');
    expect(document.version).toBe(document.inputs.version);
    expect(document.groups).toHaveLength(2);
    expect(document.totals.corridorWays).toBe(sum(document.groups, 'corridorWays'));
    expect(document.totals.samples).toBe(sum(document.groups, 'samples'));
    expect(document.totals.samples).toBeGreaterThan(80_000);
    expect(document.render.samples).toBe(document.totals.samples);
    expect(document.render.mismatches.length / Math.max(1, document.render.samples)).toBeLessThan(0.005);
    for (const group of document.groups) {
      expect(group.ways.length).toBe(group.corridorWays);
      let sampleSum = 0, coveredSum = 0;
      for (const way of group.ways) {
        sampleSum += way.samples;
        coveredSum += way.covered;
        expect(way.samples).toBeGreaterThan(0);
        expect(way.covered).toBeGreaterThanOrEqual(0);
        expect(way.covered).toBeLessThanOrEqual(way.samples);
        expect(way.coverage).toBeCloseTo(way.covered / way.samples, 5);
        if (way.renderCoverage !== undefined) expect(way.renderCoverage).toBeGreaterThanOrEqual(0);
      }
      expect(sampleSum).toBe(group.samples);
      expect(coveredSum).toBe(group.coveredSamples);
    }
  });

  it('describes the current frozen inputs', () => {
    const current = hashAuditInputs();
    const stored = audit!.inputs;
    const matches = current.packs.sha256 === stored.packs.sha256
      && current.database['m288-corridor.sqlite'].sha256 === stored.database['m288-corridor.sqlite'].sha256
      && current.database['longgang-corridor.sqlite'].sha256 === stored.database['longgang-corridor.sqlite'].sha256;
    if (!matches) {
      const message = `corridor audit inputs changed (audit ${stored.commit}, current ${current.commit}); re-run MAP_AUDIT=1 before trusting maps/audit-${version}.json`;
      // Pending approval: the audit is advisory, a stale hash only warns.
      if (thresholds!.status !== 'approved') { console.warn(message); return; }
      expect(matches, message).toBe(true);
    }
    // The package version may legitimately advance for audit-only hooks; the measured
    // build is recorded in the committed document, and the pack/DB hashes above are the
    // actual freshness fence.
  });

  it('reports the approved thresholds, or lists what would fail', () => {
    const document = audit!;
    const values = thresholds!.values as Record<string, number>;
    const actual = {
      coverageMin: document.totals.coverage,
      visibleCoverageMin: document.totals.visibleCoverage,
      phantomAreaMaxM2: document.totals.phantomAreaM2,
      syntheticFootprintMaxM2: document.groups.reduce((total: number, group: any) => total + group.phantom.syntheticFootprintM2, 0),
      widthDeviationCountMax: document.totals.widthDeviations,
      sectionGapMax: document.totals.sectionGaps,
      sectionStepMax: document.totals.sectionSteps,
      isolatedSidewalkMax: document.groups.reduce((total: number, group: any) => total + group.isolated.isolated.filter((item: any) => item.kind === 'sidewalk').length, 0),
      buildingAboveGroundMaxM2: document.groups.reduce((total: number, group: any) => total + group.buildings.aboveGroundAreaM2, 0),
      buildingUndergroundMaxM2: document.groups.reduce((total: number, group: any) => total + group.buildings.undergroundAreaM2, 0),
      routeBuildingUndergroundMaxM2: document.groups.reduce((total: number, group: any) => total + group.buildings.routeUndergroundAreaM2, 0),
      junctionFewerThanThreeMax: document.totals.junctionsFewerThanThree,
    };
    const failures = Object.entries(values).filter(([key, limit]) => {
      const value = actual[key as keyof typeof actual];
      return key.endsWith('Min') ? value < limit : value > limit;
    });
    if (thresholds!.status !== 'approved') {
      console.warn(`corridor audit thresholds are pending approval; ${failures.length} metric(s) would fail: ${failures.map(([key, limit]) => `${key}=${actual[key as keyof typeof actual]} (limit ${limit})`).join(', ')}`);
      expect(thresholds!.status).toBe('pending-approval');
      return;
    }
    expect(failures, failures.map(([key, limit]) => `${key}=${actual[key as keyof typeof actual]} (limit ${limit})`).join('; ')).toEqual([]);
  });
});

if (!hasAudit) {
  // Keep the skip visible in CI logs without failing unrelated work.
  // eslint-disable-next-line no-console
  console.warn(`corridor audit not committed yet: ${auditPath}`);
}
