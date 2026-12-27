import { expect, test, type Page } from '@playwright/test';
import { VILLA_CAR } from '../src/villaActivities';

/** Read the cold-start state before a household control can move or reset a car. */
export async function initialParking(page: Page) {
  const canvas = page.locator('canvas[data-villa-park]');
  const initial = JSON.parse((await canvas.getAttribute('data-villa-park'))!);
  expect(initial.map((v: any) => v.id)).toEqual(['car', 'pickup', 'suv', 'roadster', 'cabriolet']);
  expect(initial.every((v: any) => v.parked && v.canPark && !v.active)).toBe(true);
  expect(await page.evaluate(() => (window as any).__villaSmart.g.state.park.car.active)).toBe(false);
  return { cars: initial, position: await canvas.getAttribute('data-villa-position') };
}

/** One-key parking through the real game loop: no scene stubbing, the shipped
 *  autopilot drives the shipped car along the shipped roads. */
export async function checkParking(page: Page, cold: Awaited<ReturnType<typeof initialParking>>) {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  const canvas = page.locator('canvas[data-villa-park]');
  await test.step('one-key parking refuses a car that is already home and offers the ones outside', async () => {
    // The settings persistence check has just restarted the game. Restore the
    // parking viewport and compare the fresh run with the original cold world.
    await page.setViewportSize({width:1120, height:700});
    const state = await page.evaluate(() => {
      const f = (window as any).__villaSmart, g = f.g;
      f.resize();
      return { width:g.width, height:g.height, running:g.running, keys:g.keys.size, seat:g.state.seated, panel:g.terminal.visible };
    });
    expect(state).toEqual({width:1120, height:700, running:true, keys:0, seat:null, panel:false});
    expect(await initialParking(page)).toEqual(cold);
    await page.keyboard.press('v');
    await expect(canvas).toHaveAttribute('data-villa-use-feedback', 'No car nearby that can park itself.');
    expect(JSON.parse((await canvas.getAttribute('data-villa-park'))!)).toEqual(cold.cars);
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
        const game = (window as any).__villaSmart.g, canvas = game.canvas;
        Object.assign(game.state.driving, pose, { speed: 0, steering: 0 });
        game.publishState();
        return JSON.parse(canvas.dataset.villaPark);
      }, pose);
      expect(before.filter((v: any) => v.canPark && !v.parked).map((v: any) => v.id)).toEqual(['car']);
      await page.keyboard.press('v');
      const result = await page.evaluate(() => {
        const game = (window as any).__villaSmart.g, canvas = game.canvas;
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
    const game = (window as any).__villaSmart.g;
    game.position = { ...door }; game.eyeY = door.y; game.yaw = Math.PI / 2; game.pitch = -.12;
    game.update(.05);
  }, VILLA_CAR.exit);
  await expect(canvas).toHaveAttribute('data-villa-target', 'car');
  await page.keyboard.press('e');
  await page.evaluate(() => { const game = (window as any).__villaSmart.g; for (let i = 0; i < 40; i++) game.update(.05); });
  await expect(canvas).toHaveAttribute('data-villa-seat', 'car');
  await page.keyboard.press('v');
  await expect(canvas).toHaveAttribute('data-villa-use-feedback', 'That car is already in its own bay.');
  expect(JSON.parse((await canvas.getAttribute('data-villa-park'))!)).toEqual(after);
  expect(errors).toEqual([]);
}
