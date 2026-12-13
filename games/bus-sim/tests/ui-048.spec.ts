import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { bootBus as boot, captureEvidence } from './bus-browser';

const evidenceDir = process.env.BUS_EVIDENCE_DIR ?? 'test-results/bus-048-ui';
mkdirSync(evidenceDir, { recursive: true });

interface AuditApi {
  getState(): { clockSeconds: number; running: boolean; speedKmh: number; lineId?: string };
  diagnostics(): { paused?: boolean; pauseSource?: string | null; line?: string; quality?: string; busLivery?: { lineName: string; destination: string | null; sideFrom: string | null; sideTo: string | null; plate: string | null } | null };
  pauseState(): { paused: boolean; pauseSource: string | null; overlayOpen: boolean };
  setRunning(running: boolean): unknown;
  setMode(mode: 'auto' | 'manual'): unknown;
  setView(view: 'follow' | 'street' | 'overview'): unknown;
  setQuality(level: 'low' | 'medium' | 'high' | 'ultra'): unknown;
  switchLine(id: string): string;
  lineId(): string;
}

declare global {
  interface Window { __CARRICK_BUS_SIM_AUDIT__?: AuditApi }
}

test('A1 Escape pauses and resumes in every view and mode, even with focus on a control', async ({ page }) => {
  test.setTimeout(150_000);
  await boot(page);
  await page.locator('[data-bus="line-start"]').click();
  await expect(page.locator('[data-bus="line-page"]')).toBeHidden({ timeout: 10_000 });
  const api = () => page.evaluate(() => {
    const a = window.__CARRICK_BUS_SIM_AUDIT__!;
    return { clock: a.getState().clockSeconds, pause: a.pauseState(), view: a.diagnostics() };
  });
  for (const mode of ['auto', 'manual'] as const) {
    for (const view of ['follow', 'street'] as const) {
      await page.evaluate(([m, v]) => {
        const a = window.__CARRICK_BUS_SIM_AUDIT__!;
        a.setMode(m as 'auto' | 'manual');
        a.setView(v as 'follow' | 'street');
        a.setRunning(true);
      }, [mode, view]);
      await page.waitForTimeout(300);
      await page.keyboard.press('Escape');
      const pausedAt = await api();
      expect(pausedAt.pause.paused, `${mode}/${view} should pause`).toBe(true);
      expect(pausedAt.pause.pauseSource, `${mode}/${view} pause source`).toBe('escape');
      await page.waitForTimeout(1500);
      const still = await api();
      expect(still.clock, `${mode}/${view} clock froze while paused`).toBe(pausedAt.clock);

      await page.keyboard.press('Escape');
      // 软件渲染下仿真时钟可能慢于墙钟：等它真的走够 0.5 s（上限 8 s），
      // 而不是假定 1.5 s 墙钟一定够；断言值不变。
      await page.waitForFunction(target => window.__CARRICK_BUS_SIM_AUDIT__!.getState().clockSeconds > target, still.clock + 0.5, { timeout: 8_000 });
      const resumed = await api();
      expect(resumed.pause.paused, `${mode}/${view} should resume`).toBe(false);
      expect(resumed.clock, `${mode}/${view} clock advanced after resume`).toBeGreaterThan(still.clock + 0.5);
    }
  }
  // Focus on a control must not swallow Escape (the input filter would otherwise eat it).
  await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.setRunning(true));
  await page.locator('[data-manual="throttle"]').focus();
  await page.keyboard.press('Escape');
  expect((await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.pauseState())).paused).toBe(true);
});

async function startLayout(page: import('@playwright/test').Page) {
  return page.evaluate(() => {
    const rect = (element: Element | null) => {
      if (!element) return null;
      const box = element.getBoundingClientRect();
      return { x: Math.round(box.x), y: Math.round(box.y), w: Math.round(box.width), h: Math.round(box.height) };
    };
    const start = document.querySelector<HTMLElement>('[data-bus="line-page"]');
    const hud = [...document.querySelectorAll<HTMLElement>('[data-hud-item]')];
    const capsule = document.querySelector<HTMLElement>('[data-im="capsule"]');
    return {
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      start: start ? { visible: start.getBoundingClientRect().height > 0, scrollWidth: start.scrollWidth, clientWidth: start.clientWidth } : null,
      rows: document.querySelectorAll('[data-bus-line-row]').length,
      hasPreview: Boolean(document.querySelector('.start-preview')),
      hudHidden: document.querySelector<HTMLElement>('[data-im="hud"]')?.hidden,
      hudItems: hud.map(item => ({ name: item.dataset.hudItem, rect: rect(item), visible: !item.hidden && item.getClientRects().length > 0 })),
      capsule: capsule ? { hidden: capsule.hidden, rect: rect(capsule), buttons: capsule.querySelectorAll('button').length } : null,
      foot: (document.querySelector('.start-foot')?.textContent ?? '').trim(),
    };
  });
}

test('A2 immersive HUD, capsule and start screen at 1280 and 390', async ({ page }) => {
  test.setTimeout(150_000);
  await boot(page);
  for (const [width, height, name] of [[1280, 720, '1280'], [390, 844, '390']] as const) {
    await page.setViewportSize({ width, height });
    // Each viewport starts from a fresh boot so the start screen is visible in both
    // iterations (starting once would leave the second iteration on the driving HUD).
    await page.reload();
    await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 45_000 });
    await expect(page.locator('[data-bus="line-page"]')).toBeVisible({ timeout: 45_000 });
    await expect(page.locator('[data-bus-line-row]')).toHaveCount(6);
    const start = await startLayout(page);
    expect(start.scrollWidth, `${name} horizontal overflow`).toBeLessThanOrEqual(start.innerWidth);
    expect(start.start?.visible, `${name} start screen visible at boot`).toBe(true);
    expect(start.start!.scrollWidth, `${name} start screen inner overflow`).toBeLessThanOrEqual(start.start!.clientWidth + 1);
    expect(start.rows, `${name} six line rows`).toBe(6);
    expect(start.hasPreview, `${name} static preview removed`).toBe(false);
    expect(start.foot, `${name} start footer keeps the OSM credit`).toContain('OpenStreetMap contributors');
    if (captureEvidence) await page.screenshot({ path: join(evidenceDir, `start-${name}.png`) });
    await page.locator('[data-bus="line-start"]').click();
    await expect(page.locator('[data-bus="line-page"]')).toBeHidden({ timeout: 10_000 });
    await expect(page.locator('[data-im="hud"]')).toBeVisible();
    const drive = await startLayout(page);
    expect(drive.hudHidden, `${name} HUD visible after depart`).toBe(false);
    const visible = drive.hudItems.filter(item => item.visible).map(item => item.name);
    expect(visible.sort(), `${name} persistent HUD is exactly three items`).toEqual(['next', 'remaining', 'speed']);
    const next = drive.hudItems.find(item => item.name === 'next')!.rect!;
    const speed = drive.hudItems.find(item => item.name === 'speed')!.rect!;
    const remaining = drive.hudItems.find(item => item.name === 'remaining')!.rect!;
    expect(next.y, `${name} next stop at the top edge`).toBeLessThan(height * 0.25);
    expect(speed.y, `${name} speed at the bottom edge`).toBeGreaterThan(height * 0.7);
    expect(remaining.y, `${name} remaining below speed`).toBeGreaterThan(speed.y);
    expect(next.x, `${name} HUD left edge`).toBeLessThanOrEqual(48);
    expect(speed.x, `${name} HUD left edge`).toBeLessThanOrEqual(48);
    for (const rect of [next, speed, remaining]) {
      const insideCenter = rect.x + rect.w > width * 0.2 && rect.x < width * 0.8 && rect.y + rect.h > height * 0.2 && rect.y < height * 0.8;
      expect(insideCenter, `${name} HUD item must stay out of the central 60%`).toBe(false);
    }
    expect(drive.capsule?.hidden, `${name} capsule hidden until called`).toBe(true);
    await page.mouse.move(width / 2, height - 5);
    await page.waitForTimeout(300);
    const called = await startLayout(page);
    expect(called.capsule?.hidden, `${name} capsule shows from the bottom edge`).toBe(false);
    expect(called.capsule?.rect?.w, `${name} capsule width`).toBe(204);
    expect(called.capsule?.rect?.h, `${name} capsule height`).toBe(44);
    expect(called.capsule?.buttons, `${name} capsule has four icons`).toBe(4);
    const cap = called.capsule!.rect!;
    expect(Math.abs((cap.x + cap.w / 2) - width / 2), `${name} capsule centered`).toBeLessThanOrEqual(2);
    if (captureEvidence) await page.screenshot({ path: join(evidenceDir, `drive-${name}.png`) });
  }
});

test('A1 0.4.10: Escape at 390 width, and the shell overlay keeps priority over the game', async ({ page }) => {
  test.setTimeout(150_000);
  await boot(page);
  await page.locator('[data-bus="line-start"]').click();
  await expect(page.locator('[data-bus="line-page"]')).toBeHidden({ timeout: 15_000 });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { window.__CARRICK_BUS_SIM_AUDIT__!.setRunning(true); });
  await page.waitForTimeout(400);
  const read = () => page.evaluate(() => {
    const api = window.__CARRICK_BUS_SIM_AUDIT__!;
    return { clock: api.getState().clockSeconds, pause: api.pauseState() };
  });
  await page.keyboard.press('Escape');
  const paused = await read();
  expect(paused.pause.paused, '390 width Escape pauses').toBe(true);
  await page.waitForTimeout(1200);
  expect((await read()).clock, '390 width clock frozen while paused').toBe(paused.clock);
  await page.keyboard.press('Escape');
  // 同上：按仿真时钟等 0.5 s，不按墙钟。
  await page.waitForFunction(target => window.__CARRICK_BUS_SIM_AUDIT__!.getState().clockSeconds > target, paused.clock + 0.5, { timeout: 8_000 });
  const resumed = await read();
  expect(resumed.pause.paused, '390 width Escape resumes').toBe(false);
  expect(resumed.clock).toBeGreaterThan(paused.clock + 0.5);

  // The shell menu owns Escape while it is open; the game must not toggle pause.
  // 0.8.4 hides the three shell capsules in the driving view, so enter the pause menu
  // (a menu state restores them) before opening the shell overlay.
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-bus="pause-overlay"]')).toBeVisible();
  await expect(page.locator('#overflowBtn')).toBeVisible();
  const before = await read();
  await page.click('#overflowBtn');
  await expect(page.locator('#overflowMenu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#overflowMenu')).toBeHidden();
  const after = await read();
  expect(after.pause.paused, 'shell overlay Escape is not a game pause toggle').toBe(before.pause.paused);
});

// 0.4.12 hotfix: a quality rebuild used to call buildK8Bus(level) without the line livery, so
// switching quality on M198/M584 silently rebranded the bus as M288. Assert the *built* model
// (root.userData.livery) after real quality changes, not a stored field.
test('A2 adjacent: quality rebuilds keep the active line livery', async ({ page }) => {
  test.setTimeout(240_000);
  await boot(page);
  const livery = () => page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.diagnostics().busLivery ?? null);
  const lineId = () => page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.lineId());

  const switchLine = async (id: string, expected: string) => {
    await page.evaluate(next => window.__CARRICK_BUS_SIM_AUDIT__!.switchLine(next), id);
    await expect.poll(lineId, { timeout: 60_000 }).toBe(id);
    await page.waitForFunction(
      expectedName => window.__CARRICK_BUS_SIM_AUDIT__?.diagnostics().busLivery?.lineName === expectedName,
      expected,
      { timeout: 60_000 },
    );
  };
  const setQuality = async (level: string, expected: string) => {
    await page.evaluate(next => window.__CARRICK_BUS_SIM_AUDIT__!.setQuality(next as 'low' | 'medium' | 'high' | 'ultra'), level);
    await page.waitForFunction(
      ({ next, name }) => {
        const diagnostics = window.__CARRICK_BUS_SIM_AUDIT__?.diagnostics();
        return diagnostics?.quality === next && diagnostics.busLivery?.lineName === name;
      },
      { next: level, name: expected },
      { timeout: 60_000 },
    );
  };
  const samples: Array<{ line: string; quality: string; livery: unknown }> = [];
  const check = async (line: string, expected: string, quality: string) => {
    const value = await livery();
    samples.push({ line, quality, livery: value });
    expect(value?.lineName, `${line} livery after quality=${quality}`).toBe(expected);
    if (expected !== 'M288') expect(value?.destination, `${line} keeps a destination`).not.toBeNull();
  };

  await switchLine('m584-inbound', 'M584');
  await check('m584-inbound', 'M584', 'loaded');
  await setQuality('medium', 'M584');
  await check('m584-inbound', 'M584', 'medium');
  await setQuality('high', 'M584');
  await check('m584-inbound', 'M584', 'high');

  await switchLine('m288', 'M288');
  await setQuality('high', 'M288');
  await check('m288', 'M288', 'high');

  await switchLine('m198', 'M198');
  await setQuality('medium', 'M198');
  await check('m198', 'M198', 'medium');
  await setQuality('high', 'M198');
  await check('m198', 'M198', 'high');

  writeFileSync(join(evidenceDir, 'livery-switch.json'), JSON.stringify(samples, null, 2));
  if (captureEvidence) await page.screenshot({ path: join(evidenceDir, 'livery-after-quality.png') });
});

test('A1 0.7.0: pause overlay shows while paused and resumes via the 继续 button', async ({ page }) => {
  test.setTimeout(120_000);
  await boot(page);
  await page.locator('[data-bus="line-start"]').click();
  await expect(page.locator('[data-bus="line-page"]')).toBeHidden({ timeout: 15_000 });
  // The overlay only replaces the mid-trip pause prompt, so start the trip and wait until the bus moved.
  await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.setRunning(true));
  await page.waitForFunction(() => {
    const state = window.__CARRICK_BUS_SIM_AUDIT__!.getState() as unknown as { travelledMeters?: number };
    return (state.travelledMeters ?? 0) > 1;
  }, undefined, { timeout: 30_000 });
  await page.keyboard.press('Escape');
  const overlay = page.locator('[data-bus="pause-overlay"]');
  await expect(overlay).toBeVisible();
  await expect(page.locator('[data-bus="resume"]')).toContainText('继续');
  // The pause prompt stays for screen readers and existing contracts, but the overlay is the new page.
  await expect(page.locator('[data-bus="dock"]')).toContainText('已暂停');
  // 0.7.0 第二页：暂停页 -> 设置页 -> 画质改动 -> 返回暂停页
  await page.locator('[data-bus="settings-open"]').click();
  const settings = page.locator('[data-bus="settings-page"]');
  await expect(settings).toBeVisible();
  await page.locator('[data-bus-quality-option="medium"]').click();
  await expect(page.locator('[data-bus-quality-option="medium"]')).toHaveAttribute('aria-pressed', 'true');
  expect((await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.diagnostics())).quality).toBe('medium');
  await page.locator('[data-bus="settings-back"]').click();
  await expect(settings).toBeHidden();
  await expect(overlay).toBeVisible();
  // 0.7.0 第三/四页：线路选择（6 行、同一驾驶车型）与操作说明，真跳转回家
  await page.locator('[data-bus="lines-open"]').click();
  const linePage = page.locator('[data-bus="line-page"]');
  await expect(linePage).toBeVisible();
  await expect(page.locator('[data-bus-line-row]')).toHaveCount(6);
  await expect(linePage.locator('.start-vehicle b')).toHaveText('K8 纯电动公交');
  await expect(linePage).not.toContainText('混编');
  await expect(page.locator('[data-bus-line-row="m288"]')).toContainText('站');
  await page.locator('[data-bus="line-help"]').click();
  await expect(page.locator('[data-bus="help-page"]')).toBeVisible();
  await page.locator('[data-bus="help-back"]').click();
  await expect(page.locator('[data-bus="help-page"]')).toBeHidden();
  await expect(linePage).toBeVisible();
  await page.locator('[data-bus="line-settings"]').click();
  await expect(settings).toBeVisible();
  await page.locator('[data-bus="settings-back"]').click();
  await expect(linePage).toBeVisible();
  await page.locator('[data-bus="line-start"]').click();
  await expect(linePage).toBeHidden();
  await expect(overlay).toBeHidden();
  const resumed = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.pauseState());
  expect(resumed.paused, '开始行驶 starts the trip').toBe(false);
});
