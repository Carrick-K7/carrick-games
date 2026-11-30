/**
 * Fast CI gate for the committed corridor audit (`npm run check:map-audit`).
 *
 * The full audit is a manual, minutes-long run (`MAP_AUDIT=1`, see map-audit.spec.ts).
 * This file keeps the committed result honest:
 *
 *  - the document is structurally consistent;
 *  - the frozen inputs it measured (packs + corridor SQLite) are still the committed ones,
 *    so a rebuilt pack cannot silently inherit yesterday's numbers;
 *  - every captain-approved threshold holds, and the only tolerated isolated pieces are
 *    the whitelisted OSM stubs (a new one fails, a stale entry fails too).
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { hashAuditInputs } from './map-audit-inputs';

const APP = resolve(import.meta.dirname, '..');
const DOCS = resolve(APP, '../../docs/bus-map-audit');
const thresholdsPath = resolve(DOCS, 'audit-thresholds.json');
const thresholds = JSON.parse(readFileSync(thresholdsPath, 'utf8')) as Record<string, any>;
// The nightly full audit (`.github/workflows/map-audit-nightly.yml`) regenerates
// `audit-<version>.json` in the working tree. `MAP_AUDIT_REPORT` points this same
// contract at that fresh file so a threshold regression fails the night even while
// the committed report still passes. PRs keep the default: the committed report.
const reportName = process.env.MAP_AUDIT_REPORT ?? String(thresholds.audit ?? 'audit-missing.json');
const auditPath = resolve(DOCS, reportName);
const hasAudit = existsSync(auditPath);
const audit = hasAudit ? JSON.parse(readFileSync(auditPath, 'utf8')) as Record<string, any> : null;

const sum = (items: Array<{ [key: string]: number }>, key: string) => items.reduce((total, item) => total + Number(item[key] ?? 0), 0);

interface IsolatedPiece { kind: string; wayId: string | null; x: number; y: number; areaM2: number }

/** Distance in metres on the corridor's local ENU grid. */
const near = (a: { x: number; y: number }, b: { x: number; y: number }, metres = 2) => Math.hypot(a.x - b.x, a.y - b.y) <= metres;

describe('corridor audit thresholds', () => {
  it('are approved, name a committed audit and list every tolerance explicitly', () => {
    expect(thresholds.schemaVersion).toBe(2);
    expect(thresholds.status).toBe('approved');
    expect(thresholds.approvedBy).toBeTruthy();
    expect(thresholds.approvedAt).toBeTruthy();
    expect(typeof thresholds.audit).toBe('string');
    expect(thresholds.values).toBeDefined();
    expect(hasAudit, `audit ${thresholds.audit} is missing in docs/bus-map-audit`).toBe(true);
    expect(Array.isArray(thresholds.isolatedWhitelist)).toBe(true);
  });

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
    expect(matches, `corridor audit inputs changed (audit ${stored.commit}, current ${current.commit}); re-run MAP_AUDIT=1 to regenerate ${thresholds.audit}`).toBe(true);
  });

  it('meets every approved threshold', () => {
    const document = audit!;
    const values = thresholds.values as Record<string, number>;
    const isolatedAsphalt = document.groups.flatMap((group: any) => group.isolated.isolated.filter((item: IsolatedPiece) => item.kind === 'asphalt'));
    const actual: Record<string, number> = {
      coverageMin: document.totals.coverage,
      visibleCoverageMin: document.totals.visibleCoverage,
      phantomAreaMaxM2: document.totals.phantomAreaM2,
      syntheticFootprintMaxM2: document.groups.reduce((total: number, group: any) => total + group.phantom.syntheticFootprintM2, 0),
      widthDeviationCountMax: document.totals.widthDeviations,
      sectionGapMax: document.totals.sectionGaps,
      sectionStepMax: document.totals.sectionSteps,
      isolatedSidewalkMax: document.groups.reduce((total: number, group: any) => total + group.isolated.isolated.filter((item: IsolatedPiece) => item.kind === 'sidewalk').length, 0),
      isolatedAsphaltMax: isolatedAsphalt.length,
      buildingAboveGroundMaxM2: document.groups.reduce((total: number, group: any) => total + group.buildings.aboveGroundAreaM2, 0),
      buildingUndergroundMaxM2: document.groups.reduce((total: number, group: any) => total + group.buildings.undergroundAreaM2, 0),
      routeBuildingUndergroundMaxM2: document.groups.reduce((total: number, group: any) => total + group.buildings.routeUndergroundAreaM2, 0),
      junctionFewerThanThreeMax: document.totals.junctionsFewerThanThree,
    };
    const failures = Object.entries(values).map(([key, limit]) => {
      const value = actual[key];
      if (value === undefined) return `${key}: threshold has no measured counterpart`;
      const broken = key.endsWith('Min') ? value < limit : value > limit;
      return broken ? `${key}=${Number(value.toFixed(4))} (limit ${limit})` : null;
    }).filter(Boolean);
    expect(failures, failures.join('; ')).toEqual([]);
  });

  it('only tolerates the whitelisted OSM stubs as isolated asphalt', () => {
    const pieces: IsolatedPiece[] = audit!.groups.flatMap((group: any) => group.isolated.isolated.filter((item: IsolatedPiece) => item.kind === 'asphalt'));
    const whitelist = thresholds.isolatedWhitelist as Array<{ wayId: string; kind: string; x: number; y: number; note: string }>;
    for (const piece of pieces) {
      const entry = whitelist.find(candidate => candidate.wayId === piece.wayId && near(candidate, piece));
      expect(entry, `unlisted isolated ${piece.kind} piece way ${piece.wayId} @ (${piece.x}, ${piece.y}) ${piece.areaM2} m² — fix it or whitelist it with a reason`).toBeTruthy();
      expect(entry!.note, `whitelist entry ${entry!.wayId} has no reason`).toBeTruthy();
    }
    for (const entry of whitelist) {
      const hit = pieces.find(piece => piece.wayId === entry.wayId && near(entry, piece));
      expect(hit, `stale whitelist entry ${entry.wayId} @ (${entry.x}, ${entry.y}) is no longer isolated; drop it`).toBeTruthy();
    }
    expect(pieces.length).toBeLessThanOrEqual(thresholds.values.isolatedAsphaltMax);
  });
});
