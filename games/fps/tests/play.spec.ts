import { expect, test, type Route } from '@playwright/test';

test('lobby music reaches the Web Audio output, switches tracks and fades on leaving', async ({ page }) => {
  // Tap the final mix, downstream of every gain. A play() event alone cannot
  // tell us whether the actual MP3 decoded into audible samples.
  await page.addInitScript(() => {
    AudioNode.prototype.connect = new Proxy(AudioNode.prototype.connect, {
      apply(connect, node: AudioNode, args) {
        if (args[0] === node.context.destination) {
          const meter = node.context.createAnalyser();
          Reflect.apply(connect, node, [meter]);
          const samples = new Float32Array(meter.fftSize);
          Object.assign(window, {
            scorePeak() {
              meter.getFloatTimeDomainData(samples);
              return samples.reduce((peak, x) => Math.max(peak, Math.abs(x)), 0);
            },
          });
        }
        return Reflect.apply(connect, node, args);
      },
    });
  });
  const peak = () => page.evaluate(() => (window as typeof window & { scorePeak: () => number }).scorePeak());
  const music = page.locator('#scoreName');
  const audible = async (title: string) => {
    await expect(music).toHaveAttribute('aria-pressed', 'true', { timeout: 12000 });
    await expect(page.locator('#trackTitle')).toHaveText(title);
    await expect.poll(peak, { timeout: 10000 }).toBeGreaterThan(0.0002);
  };
  const silent = async () => {
    await expect(music).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(peak).toBeLessThan(0.00001);
  };
  await page.goto('/fps/');
  await music.click();
  await audible('雾港');
  await page.locator('#musicNext').click();
  await audible('潮痕');
  await music.click();
  await silent();
  await music.click();
  await audible('潮痕');
  await page.locator('#nav [data-do=record]').click();
  await silent();
  await page.locator('#nav [data-do=home]').click();
  await audible('潮痕');
});

for (const [index, title] of [[0, '突破'], [3, '占领']] as const) {
  test('enter a real AI round from the loadout lobby · ' + title, async ({ page }) => {
    test.setTimeout(120000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    let attempts = 0;
    const stalled: Route[] = [];
    if (index === 0) {
      await page.route(/\/art\/addons\.bin\?v=/, (route) => ++attempts === 1
        ? route.fulfill({ status: 503, body: 'Temporary failure' })
        : route.continue());
    } else {
      // Withhold the first byte until the round has drawn a frame and paused.
      await page.route(/\/art\/mist\.mp3\?v=/, (route) => { stalled.push(route); });
    }
    // Exercise a laptop-sized arena on headless software GL with the real default effects.
    await page.setViewportSize({ width: 960, height: 540 });
    await page.goto('/fps/');
    const mode = page.locator('#formats button').nth(index);
    await expect(mode).toContainText(title);
    await mode.click();
    await expect(mode).toHaveAttribute('aria-pressed', 'true');
    if (index !== 0) {
      await expect.poll(() => stalled.length).toBeGreaterThan(0);
      await expect(page.locator('#scoreName')).toHaveAttribute('aria-busy', 'true');
    }
    await page.locator('[data-do=play]').click();
    await expect(page.locator('#field')).toBeVisible({ timeout: 60000 });
    await expect(page.locator('#loading')).toBeHidden({ timeout: 45000 });
    // Loading closes after the first actual draw. Pause before further browser round trips
    // so SwiftShader does not queue new battle frames while we inspect that frame.
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: '战斗暂停' })).toBeVisible();
    await expect(page.locator('#scoreName')).toHaveAttribute('aria-pressed', 'false');
    if (index === 0) expect(attempts).toBe(2);
    await Promise.all(stalled.map((route) => route.abort()));
    await expect(page.locator('#view')).toBeVisible();
    expect(await page.evaluate(() => document.querySelector<HTMLCanvasElement>('#view')!.width)).toBeGreaterThan(100);
    expect(errors).toEqual([]);
  });
}

test('v2 export imports on confirmation and preserves prior modes after reload', async ({ page }) => {
  const settings = {
    volume: 31, music: 45, previousMusic: 82, feedback: 80, brightness: 75, mute: false, sens: 45,
    quality: 1, shake: 1, fps: 0, fov: 66, format: 2, team: 1, level: 1, kit: 0, sidearm: 3, alternate: 5, blade: 10,
  };
  const career = {
    played: 6, wins: 3, downs: 12, assists: 2, deaths: 4, seconds: 100,
    byMode: [0, 1, 2].map(() => ({ played: 2, wins: 1, downs: 4 })),
  };
  const file = { type: 'carrick-fps', version: 2, settings, career: { ...career, points: 5200 } };
  await page.goto('/fps/#export');
  const upload = () => page.locator('.profileTools input[type=file]').setInputFiles({
    name: 'profile.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)),
  });
  const saved = () => page.evaluate(() => localStorage.getItem('breakwater-career-v1'));
  const before = await saved();
  await upload();
  await page.locator('.profileTools').getByRole('button', { name: '取消' }).click();
  expect(await saved()).toEqual(before);
  await upload();
  await page.getByRole('button', { name: '确认替换' }).click();
  await page.reload();
  expect(JSON.parse((await saved())!)).toEqual({
    ...career, byMode: [...career.byMode, { played: 0, wins: 0, downs: 0 }],
  });
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('breakwater-settings-v1')!))).toMatchObject(settings);
});

test('armory swaps a single secondary and persists three slots', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/fps/');
  await page.locator('#kitBadge').click();
  const armed = page.locator('.pick[aria-pressed="true"]');
  const pick = (id: number) => page.locator('.pick[data-do=kit' + id + ']');
  for (const id of [5, 9, 2]) {
    await pick(id).click();
    await expect(armed).toHaveCount(3);
    await expect(pick(id)).toHaveAttribute('aria-pressed', 'true');
  }
  await pick(11).click();
  await expect(pick(0)).toHaveAttribute('aria-pressed', 'true');
  await expect(pick(9)).toHaveAttribute('aria-pressed', 'false');
  await expect(pick(2)).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(page.locator('#kitName > span')).toHaveText(['1AK47', '2AWP', '3爪子刀']);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('breakwater-settings-v1')!)))
    .toMatchObject({ kit: 0, secondary: 2, sidearm: 9, blade: 11 });
});

test('briefing draws the complete map before spawning and after switching teams', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    const draw = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (label, ...args) {
      if (this.canvas.id === 'chart' && label === 'N') {
        const state = this.canvas.dataset;
        state.draws = String(Number(state.draws || 0) + 1);
      }
      draw.call(this, label, ...args);
    };
  });
  await page.goto('/fps/');
  for (const mode of [0, 1, 2, 3]) {
    await page.locator('#formats button').nth(mode).click();
    await page.getByRole('button', { name: mode % 2 ? '东岬港' : '作战简报', exact: true }).click();
    const chart = page.locator('#chart');
    await expect(chart).toBeVisible();
    await expect(chart).toHaveAttribute('data-draws', '1');
    await page.locator('#dialogBody [data-config=team]:not(.on)').click();
    await expect(chart).toHaveAttribute('data-draws', '2');
    await page.keyboard.press('Escape');
    await expect(chart).toBeHidden();
  }
  expect(errors).toEqual([]);
});
