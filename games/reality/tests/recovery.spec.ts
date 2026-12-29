import { expect, test, type Page } from '@playwright/test';
import { gzipSync } from 'node:zlib';

test.use({ viewport: { width: 940, height: 580 } });

async function openMap(page: Page, sg: boolean) {
  // The entry document redirects to a city. A missing loader counts as
  // hidden, and the map button can already be painted under the splash.
  // Both cities set hidden on their actual loader after the first frame.
  const loader = page.locator(sg ? '#loader' : '#boot');
  await expect(loader).toHaveJSProperty('hidden', true, { timeout: 70000 });
  await expect(loader).toBeHidden();
  await expect(page.locator(sg ? '#scene' : '#play')).toHaveJSProperty('inert', false);
  await expect(page.locator(sg ? '#mapBtn' : '#openAtlas')).toBeVisible();
  await page.keyboard.press('m');
  await expect(page.locator('#mapSwitch')).toBeVisible();
  await expect(page.locator('#app-recovery[open]')).toHaveCount(0);
}

for (const sg of [true, false]) {
  const city = sg ? 'sg' : 'sz';
  const msg = sg ? '#message' : '#loading';
  const saveKey = 'carrick.reality.' + city + '.1';
  const url = '/reality/?city=' + city;

  test(city + ' recovers from a missing resource, preserves the previous save while offline', async ({ page, context }) => {
    test.setTimeout(170000);
    await page.goto(url + '&cpu=1');
    await openMap(page, sg);
    const before = await page.evaluate(key => localStorage.getItem(key), saveKey);
    expect(before).toBeTruthy();
    await page.route(sg ? '**/sg/roads.bin' : '**/render.wasm', route => route.abort('internetdisconnected'), { times: 1 });
    await page.goto(url + '&cpu=1');
    await expect(page.locator(msg)).toContainText('检查网络', { timeout: 20000 });
    await expect(page.locator('#retry')).toBeFocused();
    await expect(page.locator('#fallback')).toBeHidden();
    const lastSave = await page.evaluate(key => localStorage.getItem(key), saveKey);
    expect(lastSave).toBeTruthy();
    await context.setOffline(true);
    await page.locator('#retry').click();
    await expect(page.locator(msg)).toContainText('网络尚未恢复');
    expect(await page.evaluate(key => localStorage.getItem(key), saveKey)).toBe(lastSave);
    await context.setOffline(false);
    await page.locator('#retry').click();
    await openMap(page, sg);
  });

  test(city + ' offers software rendering when the graphics allocator fails', async ({ page }) => {
    test.setTimeout(160000);
    await page.addInitScript(() => {
      WebGLRenderingContext.prototype.createBuffer = () => null;
    });
    await page.goto(url);
    await expect(page.locator(msg)).toContainText('显存不足', { timeout: 60000 });
    await expect(page.locator('#fallback')).toBeVisible();
    await page.locator('#fallback').click();
    await openMap(page, sg);
    await expect(page.locator('body')).toHaveClass(/\bcpu\b/);
  });

  test(city + ' stops on a lost context while a dialog is open and restores the trip', async ({ page }) => {
    test.setTimeout(200000);
    await page.goto(url);
    await openMap(page, sg);
    const stored = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)!), saveKey);
    const position = (await stored()).car;
    await page.locator('#city').evaluate((canvas: HTMLCanvasElement) => {
      const lost = canvas.getContext('webgl')?.getExtension('WEBGL_lose_context');
      if (lost) lost.loseContext();
      else canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
    });
    await expect(page.locator('dialog[open]')).toHaveCount(0);
    await expect(page.locator(msg)).toContainText('图形设备已断开');
    await expect(page.locator(sg ? '#scene' : '#play')).toHaveAttribute('inert', '');
    await page.keyboard.press('m');
    await expect(page.locator('#mapSwitch')).toBeHidden();
    await page.locator('#fallback').click();
    await openMap(page, sg);
    const restored = (await stored()).car;
    expect(restored.x).toBeCloseTo(position.x, 1);
    expect(restored.z).toBeCloseTo(position.z, 1);
  });
}

test('truncated and malformed Singapore data can be retried without starting a partial scene', async ({ page }) => {
  test.setTimeout(160000);
  for (const body of [Buffer.from([31, 139, 8]), gzipSync('[null]')]) {
    await page.route('**/sg/roads.bin', route => route.fulfill({ body }), { times: 1 });
    await page.goto('/reality/?city=sg&cpu=1');
    await expect(page.locator('#message')).toContainText('地图数据损坏', { timeout: 30000 });
    await expect(page.locator('#retry')).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('carrick.reality.sg.1'))).toBeNull();
  }
  await page.locator('#retry').click();
  await openMap(page, true);
});

test('recovery is available even when the main module is missing', async ({ page }) => {
  test.setTimeout(120000);
  await page.route('**/singapore.js', route => route.abort(), { times: 1 });
  await page.goto('/reality/?city=sg&cpu=1');
  await expect(page.locator('#message')).toContainText('检查网络');
  await page.locator('#retry').click();
  await openMap(page, true);
});
