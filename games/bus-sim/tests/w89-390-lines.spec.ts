import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * 0.8.0 start screen replaces the 0.7.2 line page. This gate keeps the narrow-screen
 * promise: all six line rows stay inside the card, the origin→destination owns the full
 * second row, the stops·km stays on the first row, and the 1280 start screen fits one
 * screen without vertical scrolling.
 */
const evidenceDir = process.env.BUS_EVIDENCE_DIR ?? 'test-results/bus-080-start';
mkdirSync(evidenceDir, { recursive: true });

async function boot(page: import('@playwright/test').Page) {
  await page.goto('/#/bus-sim');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-id', 'bus-sim', { timeout: 45_000 });
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 45_000 });
  await expect(page.locator('[data-bus="line-page"]')).toBeVisible({ timeout: 45_000 });
}

function measure(page: import('@playwright/test').Page) {
  return page.evaluate(() => {
    const start = document.querySelector<HTMLElement>('[data-bus="line-page"]')!;
    const rows = [...start.querySelectorAll<HTMLElement>('.line-row')];
    const rect = (element: Element) => {
      const box = element.getBoundingClientRect();
      return { left: box.left, right: box.right, top: box.top, bottom: box.bottom, width: box.width, height: box.height };
    };
    return {
      document: { scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth },
      start: { scrollWidth: start.scrollWidth, clientWidth: start.clientWidth, scrollHeight: start.scrollHeight, clientHeight: start.clientHeight },
      rows: rows.map(row => ({
        row: rect(row), no: rect(row.querySelector('.line-no')!), route: rect(row.querySelector('.line-route')!), meta: rect(row.querySelector('.line-meta')!),
        scrollWidth: row.scrollWidth, clientWidth: row.clientWidth,
        fonts: {
          no: getComputedStyle(row.querySelector('.line-no')!).fontSize,
          route: getComputedStyle(row.querySelector('.line-route .body')!).fontSize,
          meta: getComputedStyle(row.querySelector('.line-meta')!).fontSize,
        },
      })),
      foot: (start.querySelector('.start-foot')?.textContent ?? '').trim(),
      preview: (() => { const img = start.querySelector<HTMLImageElement>('.start-preview img'); return img ? { complete: img.complete, nw: img.naturalWidth } : null; })(),
    };
  });
}

for (const [width, height, name, oneScreen] of [[390, 844, '390', false], [1280, 720, '1280', true]] as const) {
  test.describe(`${name} start screen`, () => {
    test.use({ viewport: { width, height } });

    test('six rows, full-width destination, right-aligned meta, no horizontal overflow', async ({ page }) => {
      test.setTimeout(120_000);
      await boot(page);
      const m = await measure(page);
      expect(m.document.scrollWidth).toBeLessThanOrEqual(m.document.clientWidth + 1);
      expect(m.start.scrollWidth, `${name} start inner overflow`).toBeLessThanOrEqual(m.start.clientWidth + 1);
      if (oneScreen) expect(m.start.scrollHeight, '1280 start screen fits one screen').toBeLessThanOrEqual(m.start.clientHeight + 1);
      expect(m.rows.length).toBe(6);
      expect(m.preview?.complete, `${name} preview loaded`).toBe(true);
      expect(m.foot, `${name} footer credit`).toContain('OpenStreetMap contributors');
      for (const [index, row] of m.rows.entries()) {
        expect(row.scrollWidth, `row ${index} overflow`).toBeLessThanOrEqual(row.clientWidth + 1);
        expect(Math.abs(row.route.left - row.no.left), `row ${index} route left`).toBeLessThanOrEqual(1.5);
        expect(row.route.right, `row ${index} route right`).toBeLessThanOrEqual(row.row.right + 1);
        expect(row.route.top, `row ${index} route below no`).toBeGreaterThanOrEqual(row.no.bottom - 0.5);
        expect(row.meta.right, `row ${index} meta right`).toBeLessThanOrEqual(row.row.right + 1);
        expect(row.meta.top, `row ${index} meta first row`).toBeLessThan(row.route.top);
        expect(row.fonts.no).toBe(oneScreen ? '20px' : '18px');
        expect(row.fonts.route).toBe('14px');
        expect(row.fonts.meta).toBe('12px');
      }
      await page.screenshot({ path: join(evidenceDir, `start-${name}.png`) });
    });
  });
}
