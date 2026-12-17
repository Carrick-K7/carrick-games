// Reproduce a real opening position in the arena with the venue camera.
export async function prepare(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => window.__GAME_VIEWPORT_DEBUG__?.info().renderer?.endsWith('-3d'));
  await page.locator('#overflowBtn').click();
  await page.locator('[data-action-id="snooker-room"]').click();
  await page.waitForFunction(() => window.__GAME_VIEWPORT_DEBUG__.info().overview);
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  );
}
