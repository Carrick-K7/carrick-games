import { villaRegression } from './villaBrowserCases';
import { expect, test, type Page } from '@playwright/test';
import { gameModuleUrl } from '../../../tests/support/releases';
import { openVillaFixturePage } from './villaBrowserHost';
import { VILLA_CAR } from '../src/villaActivities';

/** One-key parking through the real game loop: no scene stubbing, the shipped
 *  autopilot drives the shipped car along the shipped roads. */
async function fixture(page: Page) {
  await openVillaFixturePage(page);
  const url = gameModuleUrl('villa');
  await page.evaluate(async url => {
    const { VillaGame } = await import(url);
    const canvas = document.createElement('canvas'); document.body.append(canvas);
    const game = new VillaGame({ canvas, logicalWidth: 1120, logicalHeight: 700, isDarkTheme: () => false, isZhLang: () => false,
      isPixelMode: () => false, getRecord: () => null, reportScore: () => {}, requestShellRender: () => {} }) as any;
    game.prepare(); game.start(); cancelAnimationFrame(game.animationId);
    (window as any).__villaPark = { game, canvas };
  }, url);
}

villaRegression('one-key parking returns the sedan from the estate and scenic oval and refuses its own bay', async ({ page }) => {
  test.setTimeout(300_000);
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  const canvas = page.locator('canvas[data-villa-park]');
  await test.step('one-key parking refuses a car that is already home and offers the ones outside', async () => {
    // The original startup snapshot and its deadline belong here, before the route fixture moves anything.
    await fixture(page);
    const initial = JSON.parse((await canvas.getAttribute('data-villa-park'))!);
    expect(initial.map((v: any) => v.id)).toEqual(['car', 'pickup', 'suv', 'roadster', 'cabriolet']);
    expect(initial.every((v: any) => v.parked && v.canPark && !v.active)).toBe(true);
    expect(await page.evaluate(() => (window as any).__villaPark.game.state.park.car.active)).toBe(false);
    await page.keyboard.press('v');
    await expect(canvas).toHaveAttribute('data-villa-use-feedback', 'No car nearby that can park itself.');
    expect(JSON.parse((await canvas.getAttribute('data-villa-park'))!)).toEqual(initial);
  }, { timeout: 120_000 });

  for (const { name, pose } of [
    // This route crosses the front link that used to run through the vegetable patch.
    { name: 'scenic oval', pose: { x: 24, z: 34, yaw: -.4 } },
    // Finish with the original estate approach: the fixed driver-door witness
    // below stands on the east side, whereas the oval can park nose-in.
    { name: 'estate', pose: { x: 34, z: 20, yaw: 0 } },
  ]) {
    await test.step('park from the ' + name, async () => {
      const before = await page.evaluate(pose => {
        const { game, canvas } = (window as any).__villaPark;
        Object.assign(game.state.driving, pose, { speed: 0, steering: 0 });
        game.publishState();
        return JSON.parse(canvas.dataset.villaPark);
      }, pose);
      expect(before.filter((v: any) => v.canPark && !v.parked).map((v: any) => v.id)).toEqual(['car']);
      await page.keyboard.press('v');
      const result = await page.evaluate(() => {
        const { game, canvas } = (window as any).__villaPark;
        const engaged = game.state.park.car.active;
        for (let i = 0; i < 60 * 300 && game.state.park.car.active; i++) game.update(1 / 60);
        const { x, z, collisions } = game.state.driving;
        return { engaged, x, z, collisions, failed: game.state.park.car.failed, after: JSON.parse(canvas.dataset.villaPark) };
      });
      expect(result).toMatchObject({ engaged: true, collisions: 0, failed: '' });
      expect(Math.hypot(result.x - 32.4, result.z + 2.6)).toBeLessThan(.1);
      expect(result.after.find((v: any) => v.id === 'car')).toMatchObject({ parked: true, active: false });
    });
  }
  const after = JSON.parse((await canvas.getAttribute('data-villa-park'))!);

  // The on-foot selector omits all parked cars. From inside this very sedan, V
  // targets it explicitly: require the actual own-bay refusal, not an unhandled key.
  await page.evaluate(door => {
    const { game } = (window as any).__villaPark;
    game.position = { ...door }; game.eyeY = door.y; game.yaw = Math.PI / 2; game.pitch = -.12;
    game.update(.05);
  }, VILLA_CAR.exit);
  await expect(canvas).toHaveAttribute('data-villa-target', 'car');
  await page.keyboard.press('e');
  await page.evaluate(() => { const { game } = (window as any).__villaPark; for (let i = 0; i < 40; i++) game.update(.05); });
  await expect(canvas).toHaveAttribute('data-villa-seat', 'car');
  await page.keyboard.press('v');
  await expect(canvas).toHaveAttribute('data-villa-use-feedback', 'That car is already in its own bay.');
  expect(JSON.parse((await canvas.getAttribute('data-villa-park'))!)).toEqual(after);
  expect(errors).toEqual([]);
});
