import type { Page } from '@playwright/test';

/** Cold software-WebGL boot builds the complete Villa scene before the first
 * frame: ~22 s locally at 1.31 (28 s at 4K / DPR 2), and slower CI workers
 * measured about 1.5x that. Keep one finite budget for app-shell readiness;
 * every assertion still requires the real ready canvas and usable WebGL frame. */
export const VILLA_COLD_BOOT_MS = 90_000;

/** A same-origin document for Villa's private controller/scene fixtures.
 * No shell, unrelated game, or failed-load overlay participates in native input. */
export async function openVillaFixturePage(page: Page) {
  await page.route('**/__villa-fixture', route => route.fulfill({ contentType: 'text/html', body: `<!doctype html>
    <html><head><meta name="viewport" content="width=device-width, initial-scale=1">
    <style>html,body{margin:0;width:100%;height:100%}#gameApp{position:absolute;inset:0;pointer-events:none}#gameApp>*{pointer-events:auto}</style>
    </head><body><main id="gameApp"></main></body></html>` }));
  await page.goto('/__villa-fixture');
}

export const VILLA_SWITCH_ID = 'villa-test-destination';
/** A document navigation must release the old world, pointer lock and native controls.
 * Exercise the portal link without requiring a portal build or another game. */
export async function installVillaSwitchTarget(page: Page) {
  await page.route('**/', route => {
    if (new URL(route.request().url()).pathname !== '/') return route.continue();
    return route.fulfill({contentType: 'text/html', body: '<title>Library</title><main id="villa-test-destination" tabindex="0">Library</main><script>document.querySelector("main").focus()</script>'});
  });
}

/** A press or tap can resolve while the old WebGL document is still unloading.
 * Wait for the exact portal document before the caller checks focus and teardown. */
export async function leaveVillaForPortal(page: Page, activate: () => Promise<void>) {
  const portal = new URL('/', page.url()).href;
  const before = Date.now();
  const [requestAt] = await Promise.all([
    page.waitForRequest(r => r.isNavigationRequest() && r.url() === portal && r.frame() === page.mainFrame(),
      { timeout: 30_000 }).then(() => Date.now()),
    activate(),
  ]);
  // Activation has its own, stricter budget above. The new document can
  // only commit after the old WebGL page has left. Require both the exact
  // destination and DOM readiness, including on slow software renderers.
  await page.waitForURL(portal, { waitUntil: 'domcontentloaded', timeout: VILLA_COLD_BOOT_MS });
  const readyAt = Date.now();
  const unload = await page.evaluate(() => {
    const timing = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    return timing ? Math.round(timing.unloadEventEnd - timing.unloadEventStart) : null;
  });
  console.log('Villa portal switch (ms)', {
    request: requestAt - before, document: readyAt - requestAt, unload,
  });
}

export function leaveVillaByKeyboard(page: Page) {
  return leaveVillaForPortal(page, () => page.keyboard.press('Control+k'));
}
