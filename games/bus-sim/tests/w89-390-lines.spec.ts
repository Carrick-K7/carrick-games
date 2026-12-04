import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * 0.7.2 narrow line page gate.
 *
 * The captain's 0.7.0 note: at 390 the line rows were still four columns in one line
 * (line no / direction / origin→destination / stops·km), so the origin→destination text
 * was squeezed into a narrow third column. The fix is a two-row grid: the first row keeps
 * line no + direction + stops·km, the second row gives origin→destination the full width.
 * This gate measures real boxes at 390 and proves 1280 did not change.
 */

const evidenceDir = process.env.BUS_EVIDENCE_DIR ?? 'test-results/bus-072-390-lines';
mkdirSync(evidenceDir, { recursive: true });

interface AuditApi {
  setRunning(running: boolean): unknown;
  setDistance(distance: number): unknown;
  lineId(): string;
}
declare global { interface Window { __CARRICK_BUS_SIM_AUDIT__?: AuditApi } }

async function boot(page: import('@playwright/test').Page) {
  await page.goto('/#/bus-sim');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-id', 'bus-sim', { timeout: 45_000 });
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 45_000 });
  await page.waitForFunction(() => Boolean(window.__CARRICK_BUS_SIM_AUDIT__), undefined, { timeout: 45_000 });
}

async function openLinePage(page: import('@playwright/test').Page) {
  // Jump past the stop, then pause: the pause overlay only appears once the bus has moved
  // (0.4.18 made "paused before departure" invisible). This is the same UI the player uses.
  await page.evaluate(() => {
    const api = window.__CARRICK_BUS_SIM_AUDIT__!;
    api.setDistance(120);
    api.setRunning(false);
  });
  await expect(page.locator('[data-bus="pause-overlay"]')).toBeVisible({ timeout: 10_000 });
  await page.click('[data-bus="lines-open"]');
  await expect(page.locator('[data-bus="line-page"]')).toBeVisible({ timeout: 10_000 });
  await page.evaluate(() => { document.querySelector<HTMLElement>('[data-bus="line-page"]')!.scrollTop = 0; });
}

function measure(page: import('@playwright/test').Page) {
  return page.evaluate(() => {
    const pageEl = document.querySelector<HTMLElement>('[data-bus="line-page"]')!;
    const inner = pageEl.querySelector<HTMLElement>('.line-page-inner')!;
    const rows = [...pageEl.querySelectorAll<HTMLElement>('.line-row')];
    const rect = (element: Element) => {
      const box = element.getBoundingClientRect();
      return { left: box.left, right: box.right, top: box.top, bottom: box.bottom, width: box.width, height: box.height };
    };
    return {
      document: { scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth },
      inner: { scrollWidth: inner.scrollWidth, clientWidth: inner.clientWidth, width: inner.getBoundingClientRect().width },
      rows: rows.map(row => ({
        row: rect(row), no: rect(row.querySelector('.line-no')!), dir: rect(row.querySelector('.line-dir')!),
        route: rect(row.querySelector('.line-route')!), meta: rect(row.querySelector('.line-meta')!),
        scrollWidth: row.scrollWidth, clientWidth: row.clientWidth,
        fonts: {
          no: getComputedStyle(row.querySelector('.line-no')!).fontSize,
          route: getComputedStyle(row.querySelector('.line-route .body')!).fontSize,
          meta: getComputedStyle(row.querySelector('.line-meta')!).fontSize,
        },
      })),
    };
  });
}

test.describe('390 线路页', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('两行网格：起终整行铺开、站数里程靠右、无横向溢出', async ({ page }) => {
    test.setTimeout(120_000);
    await boot(page);
    await openLinePage(page);
    const m = await measure(page);

    expect(m.document.scrollWidth).toBeLessThanOrEqual(m.document.clientWidth + 1);
    expect(m.inner.scrollWidth, 'line page inner must not overflow').toBeLessThanOrEqual(m.inner.clientWidth + 1);
    expect(m.inner.width, '390 inner should use the extra 32 px').toBeGreaterThan(340);
    expect(m.rows.length).toBe(6);

    for (const [index, row] of m.rows.entries()) {
      expect(row.scrollWidth, `row ${index} horizontal overflow`).toBeLessThanOrEqual(row.clientWidth + 1);
      // The origin→destination owns the whole second row and starts at the line-no left edge.
      expect(Math.abs(row.route.left - row.no.left), `row ${index} route left`).toBeLessThanOrEqual(1.5);
      expect(row.route.right, `row ${index} route right`).toBeLessThanOrEqual(row.row.right + 1);
      expect(row.route.top, `row ${index} route below the no`).toBeGreaterThanOrEqual(row.no.bottom - 0.5);
      // The stops·km stays on the first row, flush right.
      expect(row.meta.right, `row ${index} meta right`).toBeLessThanOrEqual(row.row.right + 1);
      expect(row.meta.top, `row ${index} meta first row`).toBeLessThan(row.route.top);
      expect(row.fonts.no).toBe('20px');
      expect(row.fonts.route).toBe('14px');
      expect(row.fonts.meta).toBe('12px');
    }
    // Two rows minimum (the selected row may add the note line and grow taller).
    expect(m.rows[0].row.height).toBeGreaterThanOrEqual(64);
    await page.screenshot({ path: join(evidenceDir, 'lines-390.png') });
  });
});

test.describe('1280 线路页回归', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test('桌面仍是单行四段，起终在站数里程左侧', async ({ page }) => {
    test.setTimeout(120_000);
    await boot(page);
    await openLinePage(page);
    const m = await measure(page);
    const row = m.rows[0];
    expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth + 1);
    expect(row.route.left, 'desktop route starts after the line no').toBeGreaterThan(row.no.right - 1);
    expect(row.route.top, 'desktop route overlaps the first row').toBeLessThan(row.no.bottom);
    expect(row.route.bottom, 'desktop route overlaps the first row').toBeGreaterThan(row.no.top);
    expect(row.row.height, 'desktop row stays compact').toBeLessThan(80);
    await page.screenshot({ path: join(evidenceDir, 'lines-1280.png') });
  });
});
