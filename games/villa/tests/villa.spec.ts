import { villaCore } from './villaBrowserCases';
import { test, expect } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { installVillaSwitchTarget, leaveVillaByKeyboard, VILLA_SWITCH_ID, VILLA_COLD_BOOT_MS } from './villaBrowserHost';

test.describe('Warm Villa', () => {
  villaCore('real shell renders the home, supports walking and map, and cleans up on switch', async ({ page }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', e => { if (e.type() === 'error') errors.push(e.text()); });
    // Fix only the device clock. Villa must use that local reading on first entry.
    await page.clock.setFixedTime(await page.evaluate(()=>new Date(2026,5,18,18,17).getTime()));
    await installVillaSwitchTarget(page);
    try {
      await page.goto('/villa/');
      const canvas = page.locator('#gameCanvas');
      // Cold software-WebGL setup can outlast the generic 5s locator timeout.
      await expect(canvas).toHaveAttribute('data-villa-renderer', 'webgl', { timeout: VILLA_COLD_BOOT_MS });
      await expect(canvas).toHaveAttribute('data-game-running', 'true');
      // Entering plays immediately; the first canvas click grants mouse capture.
      await canvas.click();
      const exterior = await canvas.evaluate((c: HTMLCanvasElement) => {
        const ctx = c.getContext('2d')!;
        // Read the SAME pixels and positions in one snapshot. Thousands of separate GPU
        // readbacks artificially stall the very canvas whose next native input is measured.
        const pixels = ctx.getImageData(0, 0, c.width, c.height).data;
        const values = new Set<string>();
        for (let y = 100; y < c.height - 80; y += Math.max(1, Math.floor(c.height / 35))) {
          for (let x = 30; x < c.width - 30; x += Math.max(1, Math.floor(c.width / 45))) {
            const i = (y*c.width+x)*4;
            values.add(`${pixels[i]},${pixels[i+1]},${pixels[i+2]},${pixels[i+3]}`);
          }
        }
        return { colors: values.size, png: c.toDataURL('image/png').split(',')[1] };
      });
      expect(exterior.colors).toBeGreaterThan(150);
      // Retain the exact live canvas sampled above, not a second locator screenshot which
      // scrolls and waits for layout stability independently of Villa's movement test.
      await writeFile(test.info().outputPath('villa-exterior.png'),Buffer.from(exterior.png,'base64'));
      await page.keyboard.press('Escape');
      await expect.poll(() => page.evaluate(() => document.pointerLockElement)).toBeNull();
      await expect(page.locator('#overflowMenu')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.locator('#overflowMenu')).toBeHidden();
      await expect.poll(() => page.evaluate(() => document.pointerLockElement)).toBeNull();
      await page.keyboard.press('h');
      await expect(canvas).toHaveAttribute('data-villa-position', '{"x":0,"y":0,"z":11.5}');
      await page.keyboard.down('w');
      try {
        // Observe the same distance on real animation frames, without an external locator
        // round trip/backoff on every sample. Failure still has the original five-second limit.
        await page.waitForFunction(() => JSON.parse(document.querySelector<HTMLCanvasElement>('#gameCanvas')!.dataset.villaPosition!).z < 11.25,
          null,{timeout:5_000});
      } finally { await page.keyboard.up('w'); }
      await page.keyboard.press('m');
      await expect(canvas).toHaveAttribute('data-villa-map', 'true');
      const beforeMap = await canvas.getAttribute('data-villa-position');
      await page.keyboard.press('3');
      await page.keyboard.down('w');
      await page.waitForTimeout(150);
      await page.keyboard.up('w');
      expect(await canvas.getAttribute('data-villa-position')).toBe(beforeMap);
      await page.keyboard.press('Escape');
      await expect(canvas).toHaveAttribute('data-villa-map', 'false');
      await expect(canvas).toHaveAttribute('data-villa-time', 'evening');
      expect(JSON.parse((await canvas.getAttribute('data-villa-clock'))!)).toMatchObject({mode:'real',minute:1097});
      for (const time of ['night', 'day', 'evening']) {
        await page.keyboard.press('t');
        await expect(canvas).toHaveAttribute('data-villa-time', time);
      }
      const lookBefore = await canvas.getAttribute('data-villa-look');
      const box = await canvas.boundingBox();
      expect(box).not.toBeNull();
      await page.mouse.move(box!.x + box!.width * 0.5, box!.y + box!.height * 0.5);
      // Mouse movement alone changes view; no held button or drag gesture.
      await page.mouse.move(box!.x + box!.width * 0.66, box!.y + box!.height * 0.53, { steps: 4 });
      await expect.poll(() => canvas.getAttribute('data-villa-look')).not.toBe(lookBefore);
      await leaveVillaByKeyboard(page);
      await expect(page.locator('#' + VILLA_SWITCH_ID)).toBeFocused();
      await expect(page.locator('#gameCanvas, [data-villa-use]')).toHaveCount(0);
      expect(await page.evaluate(() => document.pointerLockElement)).toBeNull();
    } finally {
      await page.unrouteAll({ behavior: 'wait' });
    }
    expect(errors).toEqual([]);
  });
});
