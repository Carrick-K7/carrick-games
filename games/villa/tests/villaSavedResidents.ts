import { expect, type Page } from '@playwright/test';
import { canvas, terminal, tick } from './villaSmartHomeFixture';

const CHUNK = '**/villaResidentData-*.js';
export const RESIDENTS_KEY = 'carrick:villa:residents:v1';
/** What 1.25.0 persisted: a saved "on" must not come back and must never be rewritten. */
const ON = '{"v":1,"enabled":true,"controlled":"huhu"}';
/** The published resident attributes of 1.25.0: none of them may exist any more. */
export const ABSENT_ATTRIBUTES = ['data-villa-residents', 'data-villa-resident-control', 'data-villa-resident-meshes', 'data-villa-resident-state'];

export const savedResidentTitle = 'even a saved 1.25.0 opt-in cannot fetch a broken resident chunk or rewrite the preference';

/** The default household has its own storage-free cold visit. Start the other
 * household from the old opt-in before the game module is even fetched. Watch
 * requests throughout the cold night, settings, parking, restart and teardown. */
export async function watchSavedResidents(page: Page) {
  const chunk: string[] = [];
  page.on('request', request => { if (/villaResidentData/.test(request.url())) chunk.push(request.url()); });
  await page.route(CHUNK, route => route.abort('failed'));
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: RESIDENTS_KEY, value: ON });
  return async () => {
    expect(chunk).toEqual([]);
    expect(await page.evaluate(key => localStorage.getItem(key), RESIDENTS_KEY)).toBe(ON);
  };
}

export async function expectNoResidents(page: Page) {
  const snapshot = await page.evaluate(() => {
    const g = (window as any).__villaSmart.g;
    let objects = 0;
    g.scene.scene.traverse((o: any) => { if (o.name?.startsWith('villa-resident')) objects++; });
    return { objects, state: g.state.residents };
  });
  expect(snapshot.objects).toBe(0);
  expect(snapshot.state).toBeUndefined();
  for (const key of ABSENT_ATTRIBUTES) await expect(canvas(page)).not.toHaveAttribute(key);
}

export async function checkSavedResidents(page: Page) {
  // Start a real visit at noon in Kathmandu. A parked vehicle, held key or
  // open dialog from the preceding visit must not survive restart.
  await page.clock.setFixedTime('2026-06-18T06:15:00Z');
  const fresh = await page.evaluate(() => {
    const { g } = (window as any).__villaSmart;
    const scene = g.scene, prepared = Number(g.canvas.dataset.gamePrepareCount);
    g.restart(); cancelAnimationFrame(g.animationId);
    g.canvas.focus();
    return { sameScene: g.scene === scene, reset: Number(g.canvas.dataset.gamePrepareCount) === prepared + 1,
      running: g.running, minute: g.state.home.clock.minute, keys: g.keys.size, terminal: g.terminal.visible, seated: g.state.seated };
  });
  expect(fresh).toEqual({ sameScene: true, reset: true, running: true, minute: 720, keys: 0, terminal: false, seated: null });
  await tick(page, 20, true);
  await expectNoResidents(page);
  await page.keyboard.press('p'); await expect(terminal(page)).toBeVisible();
  await page.locator('[data-villa-terminal-tab="settings"]').click();
  await expect(terminal(page).locator('[data-villa-residents]')).toHaveCount(0);
  await page.locator('[data-villa-terminal-close]').click(); await expect(terminal(page)).toBeHidden();
  expect(await page.evaluate(() => (window as any).__villaSmart.g.toast)).not.toBe('Residents could not be loaded and stay switched off.');
  const start = await canvas(page).getAttribute('data-villa-position');
  await page.keyboard.down('w');
  try { await tick(page, 40); } finally { await page.keyboard.up('w'); }
  expect(await canvas(page).getAttribute('data-villa-position')).not.toBe(start);
  await tick(page, 1, true);
  await expectNoResidents(page);
}
