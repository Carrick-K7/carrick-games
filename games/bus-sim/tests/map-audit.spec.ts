/**
 * Corridor-wide map audit (W42 first delivery).
 *
 * Manual full run — not part of the normal browser gate because it rasterises every
 * 500 m chunk and takes minutes:
 *
 *   npm run build
 *   MAP_AUDIT=1 npx playwright test games/bus-sim/tests/map-audit.spec.ts
 *
 * It measures the frozen corridor SQLite + built packs (`map-audit.ts`), adds the
 * real identity-render pass (`BusScene.mapCoverageAudit`), takes 15 human-eye frames
 * (`BusScene.auditSnapshot`) and writes `docs/bus-map-audit/audit-<version>.{json,md}`.
 */
import { expect, test } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { AuditSample } from './map-audit';
import { hashAuditInputs } from './map-audit-inputs';
import { FIXED_REGRESSION_SPOTS, buildAuditDocument, pickScreenshotCases, renderMarkdown, type RenderReport, type ScreenshotRecord } from './map-audit-report';

const APP = resolve(import.meta.dirname, '..');
// The report is data, not runtime input: it lives with the other corridor audit documents.
const DOCS = resolve(APP, '../../docs/bus-map-audit');
const EVIDENCE = process.env.MAP_AUDIT_EVIDENCE ?? '/root/bus-map-audit-evidence';

interface CoverageResult {
  categories: string[];
  tiles: Array<{ key: string; points: number; buildMs: number; renderMs: number; triangles: number }>;
  missingChunks: number;
  renders: number;
  triangles: number;
  elapsedMs: number;
  quality: string;
  detail: string;
}

interface SnapshotResult {
  dataUrl: string; x: number; y: number; widthMeters: number; heightMeters: number;
  pixelsPerMetre: number; gridStepM: number; scaleBarMeters: number; chunks: number; elapsedMs: number;
}

interface AuditBridge {
  getState: () => unknown;
  lineId: () => string;
  switchLine: (id: string) => string;
  mapCoverageAudit: (points: Array<{ x: number; y: number }>, options?: { detail?: 'medium' | 'full'; tileSize?: number }) => Promise<CoverageResult>;
  auditSnapshot: (options: { x: number; y: number; widthMeters?: number; title?: string }) => Promise<SnapshotResult>;
}

declare global {
  interface Window { __CARRICK_BUS_SIM_AUDIT__?: AuditBridge }
}

test.describe('corridor map audit', () => {
  test.skip(!process.env.MAP_AUDIT, 'manual audit: set MAP_AUDIT=1 (npm run build first)');

  test('measures all seven items, renders identity coverage and captures evidence', async ({ page }) => {
    test.setTimeout(30 * 60_000);
    mkdirSync(DOCS, { recursive: true });
    mkdirSync(EVIDENCE, { recursive: true });

    // --- 1. Geometry half (Node, frozen inputs) -------------------------------------
    // Dynamic import keeps `node:sqlite` out of Playwright's collection path: this
    // spec is skipped in normal CI and must not break test discovery on a Node build
    // where the SQLite module needs a flag.
    const { runGeometryAudit } = await import('./map-audit');
    const geometry = runGeometryAudit({ groups: ['m288', 'longgang'] });
    const inputs = hashAuditInputs();
    expect(inputs.version).toBe(geometry.version);
    const samples = geometry.samples as AuditSample[];
    expect(samples.length).toBeGreaterThan(80_000);
    expect(geometry.totals.missingWays).toBe(0);

    // --- 2. Identity-render half (real built shell) --------------------------------
    const pageErrors: string[] = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    await page.addInitScript(() => { try { localStorage.setItem('ds-bus-quality', 'high'); } catch { /* storage may be blocked */ } });
    await page.goto('/?line=m288#/bus-sim', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => {
      const audit = window.__CARRICK_BUS_SIM_AUDIT__;
      return Boolean(audit && audit.lineId() === 'm288' && audit.getState());
    }, undefined, { timeout: 180_000 });

    const renderCategories = new Map<number, string>();
    const renderReport: RenderReport = {
      quality: 'unknown', detail: 'medium', samples: 0, renders: 0, tiles: 0, elapsedMs: 0,
      missingChunks: 0, categories: {}, coverage: 0, visibleCoverage: 0, mismatches: [], perGroup: {}, pageErrors,
    };
    for (const groupId of ['m288', 'longgang'] as const) {
      const lineId = groupId === 'm288' ? 'm288' : 'm198';
      await activateLine(page, lineId);
      const indices = samples.map((sample, index) => sample.group === groupId ? index : -1).filter(index => index >= 0);
      const points = indices.map(index => ({ x: samples[index].x, y: samples[index].y }));
      const started = Date.now();
      const result = await page.evaluate(async pts => window.__CARRICK_BUS_SIM_AUDIT__!.mapCoverageAudit(pts, { detail: 'medium' }), points);
      const categoryCounts: Record<string, number> = {};
      let covered = 0, visible = 0, mismatches = 0;
      result.categories.forEach((category, index) => {
        const sample = samples[indices[index]];
        renderCategories.set(indices[index], category);
        categoryCounts[category] = (categoryCounts[category] ?? 0) + 1;
        const renderCovered = category === 'road' || category === 'paint';
        if (renderCovered) covered++;
        if (renderCovered && (!sample.building || sample.tunnel)) visible++;
        // A sidewalk/kerb over the centreline is a geometry-covered but visually foreign
        // sample; it agrees with the render if the render says sidewalk.
        const foreignCase = sample.foreign && category === 'sidewalk';
        if (!foreignCase && renderCovered !== sample.covered) {
          mismatches++;
          if (renderReport.mismatches.length < 200) {
            renderReport.mismatches.push({
              group: sample.group, wayId: sample.wayId, x: sample.x, y: sample.y, distanceM: sample.distanceM,
              geometryCovered: sample.covered, renderCategory: category,
            });
          }
        }
      });
      renderReport.perGroup[groupId] = {
        samples: points.length, coverage: points.length ? covered / points.length : 0,
        visibleCoverage: points.length ? visible / points.length : 1,
        categories: categoryCounts, renders: result.renders, tiles: result.tiles.length,
        missingChunks: result.missingChunks, elapsedMs: result.elapsedMs, quality: result.quality,
        wallMs: Date.now() - started,
        maxTileRenderMs: Math.max(0, ...result.tiles.map(tile => tile.renderMs)),
      };
      renderReport.samples += points.length;
      renderReport.renders += result.renders;
      renderReport.tiles += result.tiles.length;
      renderReport.elapsedMs += result.elapsedMs;
      renderReport.missingChunks += result.missingChunks;
      renderReport.quality = result.quality;
      renderReport.detail = result.detail;
      renderReport.coverage += covered;
      renderReport.visibleCoverage += visible;
      for (const [category, count] of Object.entries(categoryCounts)) renderReport.categories[category] = (renderReport.categories[category] ?? 0) + count;
      console.log(`[map-audit] render ${groupId}: ${points.length} points, ${result.tiles.length} tiles, ${result.renders} renders, ${result.elapsedMs} ms, mismatches ${mismatches}`);
    }
    renderReport.coverage /= Math.max(1, renderReport.samples);
    renderReport.visibleCoverage /= Math.max(1, renderReport.samples);
    expect(renderReport.missingChunks).toBe(0);
    expect(renderReport.mismatches.length / Math.max(1, renderReport.samples)).toBeLessThan(0.005);

    // Fold the render result into each way row.
    for (const group of geometry.groups) {
      const byWay = new Map<string, { samples: number; covered: number }>();
      for (let index = 0; index < samples.length; index++) {
        const sample = samples[index];
        if (sample.group !== group.id) continue;
        const category = renderCategories.get(index);
        const entry = byWay.get(sample.wayId) ?? { samples: 0, covered: 0 };
        entry.samples++;
        if (category === 'road' || category === 'paint') entry.covered++;
        byWay.set(sample.wayId, entry);
      }
      for (const way of group.ways) {
        const entry = byWay.get(way.wayId);
        if (entry) way.renderCoverage = Number((entry.covered / Math.max(1, entry.samples)).toFixed(4));
      }
    }

    // --- 3. Fifteen human-eye frames ------------------------------------------------
    const cases = pickScreenshotCases(geometry);
    const shots: ScreenshotRecord[] = [];
    let activeLine = 'm198';
    let index = 0;
    for (const item of cases) {
      index++;
      const lineId = item.group === 'm288' ? 'm288' : 'm198';
      if (lineId !== activeLine) { await activateLine(page, lineId); activeLine = lineId; }
      const filename = `${String(index).padStart(2, '0')}-${item.kind}-${item.group}-${item.id}.png`;
      const path = resolve(EVIDENCE, filename);
      const shot = await page.evaluate(async options => window.__CARRICK_BUS_SIM_AUDIT__!.auditSnapshot(options), {
        x: item.x, y: item.y, widthMeters: item.widthMeters, title: item.title,
      });
      writeFileSync(path, Buffer.from(shot.dataUrl.split(',')[1], 'base64'));
      shots.push({ ...item, path, widthMeters: shot.widthMeters });
      console.log(`[map-audit] shot ${filename} ${shot.elapsedMs} ms, ${shot.chunks} chunks`);
    }
    expect(shots.length).toBeGreaterThanOrEqual(10);

    // --- 3b. The five 坂雪岗大道 spots that the 0.4.12 audit found covered ---------
    // Same camera (x/y/width) as the 0.4.12 evidence, so before/after frames line up.
    await activateLine(page, 'm288');
    const fixedShots: ScreenshotRecord[] = [];
    for (const item of FIXED_REGRESSION_SPOTS) {
      const path = resolve(EVIDENCE, `${item.id}-${item.wayId}.png`);
      const shot = await page.evaluate(async options => window.__CARRICK_BUS_SIM_AUDIT__!.auditSnapshot(options), {
        x: item.x, y: item.y, widthMeters: item.widthMeters, title: item.title,
      });
      writeFileSync(path, Buffer.from(shot.dataUrl.split(',')[1], 'base64'));
      fixedShots.push({ ...item, path, widthMeters: shot.widthMeters });
      console.log(`[map-audit] fixed ${item.id} ${shot.elapsedMs} ms, ${shot.chunks} chunks`);
    }
    expect(fixedShots).toHaveLength(FIXED_REGRESSION_SPOTS.length);

    // --- 4. Report + thresholds -----------------------------------------------------
    const thresholds = JSON.parse(readFileSync(resolve(DOCS, 'audit-thresholds.json'), 'utf8')) as Record<string, unknown>;
    // The committed thresholds keep pointing at the previously enforced audit until the
    // report is reviewed; the document itself names the file it was written to.
    const document = buildAuditDocument({
      geometry, render: renderReport, shots, fixedShots, inputs, evidenceDir: EVIDENCE,
      thresholds: { ...thresholds, audit: `audit-${geometry.version}.json` },
    });
    const jsonPath = resolve(DOCS, `audit-${geometry.version}.json`);
    const mdPath = resolve(DOCS, `audit-${geometry.version}.md`);
    writeFileSync(jsonPath, `${JSON.stringify(document, null, 1)}\n`);
    writeFileSync(mdPath, renderMarkdown(document));
    console.log(`[map-audit] wrote ${jsonPath}`);
    console.log(`[map-audit] wrote ${mdPath}`);
    console.log(`[map-audit] totals ${JSON.stringify(document.totals)}`);
    console.log(`[map-audit] point audit-thresholds.json -> audit=${thresholds.audit} (now measured ${geometry.version})`);
    expect(pageErrors).toEqual([]);
  });
});

async function activateLine(page: import('@playwright/test').Page, lineId: string) {
  await page.evaluate(id => window.__CARRICK_BUS_SIM_AUDIT__!.switchLine(id), lineId);
  await page.waitForFunction(id => {
    const audit = window.__CARRICK_BUS_SIM_AUDIT__;
    return Boolean(audit && audit.lineId() === id && audit.getState());
  }, lineId, { timeout: 180_000 });
  await page.waitForTimeout(600);
  // A swapped line may still be finishing its first frame; the audit builds its own
  // scene and only needs the manifest, so this is a settle margin, not a dependency.
}
