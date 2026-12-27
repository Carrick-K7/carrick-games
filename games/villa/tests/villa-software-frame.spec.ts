import { villaCore } from './villaBrowserCases';
import { test } from '@playwright/test';
import { gameModuleUrl } from '../../../tests/support/releases';
import { openVillaFixturePage } from './villaBrowserHost';
import { checkSoftwareFrames, shareSoftwareScene, softwareTitle } from './villaSoftwareFrames';

if (!shareSoftwareScene) villaCore(softwareTitle, async ({ page }) => {
  test.setTimeout(90_000);
  await openVillaFixturePage(page);
  const fixture = await page.evaluateHandle(async url => {
    const { VillaGame } = await import(url);
    const canvas = document.createElement('canvas'), language = { zh: true };
    document.querySelector('#gameApp')!.append(canvas);
    const game = new VillaGame({ canvas, logicalWidth: 400, logicalHeight: 250, isDarkTheme: () => false,
      isZhLang: () => language.zh, isPixelMode: () => false, getRecord: () => null, reportScore() {}, requestShellRender() {} });
    return { game, canvas, language };
  }, gameModuleUrl('villa'));

  try {
    await checkSoftwareFrames(fixture);
  } finally {
    await fixture.evaluate(({ game, canvas }) => {
      try { game.destroy(); } finally { canvas.remove(); }
    }).finally(() => fixture.dispose());
  }
});
