import { test, expect, type Page } from '@playwright/test';
import {
  canvasColorCount, collectErrors, filterFavicon, selectGame, startGame,
} from '../../../tests/support/gameplay';

/**
 * Browser coverage for Armory Bench. It drives the game through the shell and reads the
 * localhost-only, read-only audit hook; it never imports the game's own modules.
 */

interface ArmoryAction {
  kind: string;
  magazine: number;
  capacity: number;
  chambered: boolean;
  shots: number;
  hint: string;
  busy: boolean;
}

interface ArmoryState {
  ready: boolean;
  loading: boolean;
  quality: string;
  error: string | null;
  gunId: string;
  sceneId: string;
  sight: boolean;
  hasSelector: boolean;
  hasSight: boolean;
  action: ArmoryAction | null;
  stats: { lengthM: number; heightM: number; widthM: number; triangles: number; parts: number; materials: number } | null;
  camera: { theta: number; phi: number; distance: number };
  range: { shots: number; hits: number; marks: number; lastRing: number; distanceM: number };
  effects: { flash: number; smoke: number; cases: number; liveCases: number };
  drawCalls: number;
  triangles: number;
  mergedMeshes: number;
  unmergedMeshes: number;
}

const readState = (page: Page) => page.evaluate(() => {
  const hook = (window as unknown as { __CARRICK_ARMORY__?: { state(): unknown } }).__CARRICK_ARMORY__;
  return (hook ? hook.state() : null) as ArmoryState | null;
});

async function bootArmory(page: Page, touch = false) {
  await page.goto('/#/armory');
  await selectGame(page, 'armory');
  await startGame(page);
  await expect.poll(async () => (await readState(page))?.ready ?? false, { timeout: 60_000 }).toBe(true);
  const box = await page.locator('#gameCanvas').boundingBox();
  if (!box) throw new Error('missing #gameCanvas');
  // Focus the canvas itself so the keyboard reaches the game rather than a HUD button.
  const point = { x: box.x + box.width * 0.5, y: box.y + box.height * 0.7 };
  if (touch) await page.touchscreen.tap(point.x, point.y);
  else await page.mouse.click(point.x, point.y);
  return box;
}

/** The trigger is a hold control: a key press shorter than one frame would not fire. */
async function pull(page: Page, holdMs = 160) {
  await page.keyboard.down(' ');
  await page.waitForTimeout(holdMs);
  await page.keyboard.up(' ');
}

if (!process.env.GAME_ID || process.env.GAME_ID === 'armory') {
  test.describe('Armory Bench', () => {
    // A cold mount parses a 3.2 MB GLB and builds the studio through software WebGL, and the
    // Mosin case loads a second model on top of that. Measured 7-12 s per case on a desktop
    // software renderer and about 20 s of boot alone on a loaded CI runner, so the default
    // 30 s per-test budget is not enough here.
    test.describe.configure({ timeout: 120_000 });

    test('boots the AKM with measured data, merged meshes and a HUD that never overlaps itself', async ({ page }) => {
      const { consoleErrors, pageErrors } = await collectErrors(page);
      await bootArmory(page);

      const state = (await readState(page))!;
      expect(state.error).toBeNull();
      expect(state.gunId).toBe('ak47');
      expect(state.sceneId).toBe('studio');
      expect(state.action?.kind).toBe('semi-auto');
      expect(state.action?.magazine).toBe(30);
      expect(state.stats!.lengthM).toBeGreaterThan(0.8);
      expect(state.stats!.lengthM).toBeLessThan(0.95);
      expect(state.stats!.triangles).toBeGreaterThan(10_000);
      expect(state.unmergedMeshes).toBe(0);
      // The studio floor's mirror pass draws the gun a second time on high quality.
      expect(state.drawCalls).toBeLessThan(state.quality === 'high' ? 80 : 40);
      expect(state.hasSelector).toBe(true);
      expect(state.hasSight).toBe(true);

      // The frame is a real render, not a flat fill.
      expect(await canvasColorCount(page)).toBeGreaterThan(20);

      // The data panel sits below the tabs: it must never slide under them.
      const layout = await page.evaluate(() => {
        const bar = document.querySelector('.armory-bar')!.getBoundingClientRect();
        const panel = document.querySelector('.armory-panel')!.getBoundingClientRect();
        return { gap: panel.top - bar.bottom, left: panel.left, top: panel.top };
      });
      expect(layout.gap).toBeGreaterThanOrEqual(0);
      expect(layout.left).toBeGreaterThanOrEqual(0);
      expect(layout.top).toBeGreaterThanOrEqual(0);

      // Only model-measured numbers are shown, always in metres with three decimals.
      await expect(page.locator('.armory-facts')).toContainText(/\d\.\d{3} m/);

      expect(filterFavicon(consoleErrors)).toEqual([]);
      expect(pageErrors).toEqual([]);
    });

    test('fires the AKM, ejects a case and scores a hit on the range', async ({ page }) => {
      const { consoleErrors, pageErrors } = await collectErrors(page);
      await bootArmory(page);

      await pull(page);
      await expect.poll(async () => (await readState(page))!.action!.shots).toBe(1);
      let state = (await readState(page))!;
      expect(state.action!.magazine).toBe(29);
      expect(state.effects.cases).toBeGreaterThanOrEqual(1);

      await page.keyboard.press('v');
      await expect.poll(async () => (await readState(page))!.sceneId).toBe('bench');
      await page.keyboard.press('v');
      await expect.poll(async () => (await readState(page))!.sceneId).toBe('range');

      await pull(page);
      await expect.poll(async () => (await readState(page))!.range.shots).toBe(1);
      state = (await readState(page))!;
      expect(state.range.hits).toBe(1);
      expect(state.range.marks).toBe(1);
      expect(state.range.lastRing).toBeGreaterThan(0);
      expect(state.range.distanceM).toBe(10);

      expect(filterFavicon(consoleErrors)).toEqual([]);
      expect(pageErrors).toEqual([]);
    });

    test('the Mosin-Nagant needs the bolt before and after every shot', async ({ page }) => {
      const { consoleErrors, pageErrors } = await collectErrors(page);
      await bootArmory(page);

      await page.keyboard.press('2');
      // The second asset is a cold async load too. Observe completion first,
      // without retrying the input or accepting a stale ready flag from boot.
      await expect.poll(() => readState(page), { timeout: 60_000 }).toMatchObject({ loading: false, ready: true, error: null });
      await expect.poll(async () => (await readState(page))!.gunId).toBe('mosin-nagant');
      await expect.poll(async () => (await readState(page))!.action?.kind).toBe('bolt-action');
      let state = (await readState(page))!;
      expect(state.hasSelector).toBe(false);
      expect(state.action!.chambered).toBe(false);
      expect(state.action!.hint).toBe('cycle');

      // The trigger cannot fire an empty chamber.
      await pull(page);
      expect((await readState(page))!.action!.shots).toBe(0);

      await page.keyboard.press('b');
      await expect.poll(async () => (await readState(page))!.action!.chambered).toBe(true);
      state = (await readState(page))!;
      expect(state.action!.magazine).toBe(4);

      await pull(page);
      await expect.poll(async () => (await readState(page))!.action!.shots).toBe(1);
      state = (await readState(page))!;
      expect(state.action!.chambered).toBe(false);
      expect(state.action!.hint).toBe('cycle');

      await page.keyboard.press('b');
      await expect.poll(async () => (await readState(page))!.action!.chambered).toBe(true);
      expect((await readState(page))!.action!.magazine).toBe(3);

      expect(filterFavicon(consoleErrors)).toEqual([]);
      expect(pageErrors).toEqual([]);
    });

    test('the sight view toggles and the keyboard orbits and resets the camera', async ({ page }) => {
      const { consoleErrors, pageErrors } = await collectErrors(page);
      await bootArmory(page);

      const before = (await readState(page))!.camera;
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('ArrowUp');
      await expect.poll(async () => (await readState(page))!.camera.theta).not.toBe(before.theta);
      const moved = (await readState(page))!.camera;
      expect(moved.phi).not.toBe(before.phi);

      await page.keyboard.press('+');
      await expect.poll(async () => (await readState(page))!.camera.distance).toBeLessThan(moved.distance);

      await page.keyboard.press('0');
      await expect.poll(async () => (await readState(page))!.camera.theta).toBeCloseTo(before.theta, 5);
      expect((await readState(page))!.camera.distance).toBeCloseTo(before.distance, 5);

      await page.keyboard.press('g');
      await expect.poll(async () => (await readState(page))!.sight).toBe(true);
      await page.keyboard.press('g');
      await expect.poll(async () => (await readState(page))!.sight).toBe(false);

      expect(filterFavicon(consoleErrors)).toEqual([]);
      expect(pageErrors).toEqual([]);
    });
  });

  test.describe('Armory Bench touch', () => {
    test.describe.configure({ timeout: 120_000 });
    test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });

    test('every action button is a 44px target and the on-screen trigger fires', async ({ page }) => {
      const { consoleErrors, pageErrors } = await collectErrors(page);
      await bootArmory(page, true);

      const buttons = page.locator('.armory-bottom .armory-button');
      const count = await buttons.count();
      expect(count).toBe(6);
      for (let index = 0; index < count; index++) {
        const box = await buttons.nth(index).boundingBox();
        expect(box, `button ${index} is laid out`).not.toBeNull();
        expect(box!.width).toBeGreaterThanOrEqual(44);
        expect(box!.height).toBeGreaterThanOrEqual(44);
      }

      // The trigger is the first action; a tap has to fire it.
      await buttons.first().tap();
      await expect.poll(async () => (await readState(page))!.action!.shots).toBe(1);

      expect(filterFavicon(consoleErrors)).toEqual([]);
      expect(pageErrors).toEqual([]);
    });
  });
}
