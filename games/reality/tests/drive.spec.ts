import { expect, test } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

for (const city of ['bantian', 'singapore'])
  test('enter ' + city + ' from the map selector', async ({ page }) => {
    test.setTimeout(120000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('response', (r) => {
      if (!r.ok() && r.status() !== 304) errors.push(r.url());
    });
    await page.goto('/reality/');
    await page
      .locator('.choice')
      .nth(city === 'bantian' ? 0 : 1)
      .click();
    await page.locator('.start').click();
    await page.waitForURL('**/' + city + '.html');
    await expect(page).toHaveTitle('Carrick Reality');
    await expect(page.locator(city === 'bantian' ? '#openAtlas' : '#mapBtn')).toBeVisible({ timeout: 60000 });
    await expect
      .poll(
        () =>
          page.evaluate(() =>
            Array.from(document.querySelectorAll('canvas')).some(
              (c) => c.width > 500 && c.getBoundingClientRect().width > 500,
            ),
          ),
        { timeout: 60000 },
      )
      .toBe(true);
    await page.keyboard.press('m');
    await expect(page.locator('#app-recovery')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

test('both historical save keys remain readable and a current save wins', async ({ page }) => {
  await page.goto('/reality/');
  await page.evaluate(() => {
    for (const key of ['carrick.city.journey.v1', 'carrick.sg.2'])
      localStorage.setItem(key, JSON.stringify({ car: { x: 20, z: 50, parked: 'old' } }));
    localStorage.setItem('carrick.last', '0');
    localStorage.setItem('carrick.reality.sg.1', JSON.stringify({ car: { x: 30, z: 40, parked: 'new' } }));
  });
  await page.reload();
  await expect(page.locator('h1')).toHaveText('深圳');
  await expect(page.locator('.choice small')).toHaveText(['已停放 · old', '已停放 · new']);
  expect(await page.evaluate(() => localStorage.getItem('carrick.sg.2'))).toContain('old');
});

test('both service replays, night frames and acceptance records load under the same release', async ({ page, request }) => {
  const { base, version } = await (await request.get('/reality/current.json')).json();
  await page.goto('/reality/?milestones#M012');
  await page.waitForURL('**' + base + 'milestones.html#M012');
  await expect(page.locator('#M012')).toHaveAttribute('open', '');
  await expect(page.locator('#version')).toContainText(version);
  const snapshot = await (await request.get(base + 'validation/milestones.json')).json();
  const record = await (await request.get(base + 'validation/record.json')).json();
  await expect(page.locator('#recordBuild')).toContainText('验收快照 ' + snapshot.version + '　' + snapshot.asOf);
  await expect(page.locator('#recordBuild')).toContainText('回放版本 ' + record.version);
  await expect(page.locator('#tasks details')).toHaveCount(188);
  await expect(page.locator('#summary strong')).toHaveText('14 / 188');
  await expect(page.locator('#tasks [data-state="通过"]')).toHaveCount(14);
  const photo = page.locator('#photo');
  const ready = () => expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  await ready();
  const first = await photo.getAttribute('src');
  await page.locator('#next').click();
  await ready();
  expect(await photo.getAttribute('src')).not.toEqual(first);
  await page.locator('#b').click();
  await expect(page.locator('#title')).toContainText('Nanyang Crescent');
  await page.locator('#light').click();
  await expect(photo).toHaveAttribute('src', /^validation\/frames\/night-/);
  await ready();
  await expect(page.locator('#error')).toBeEmpty();
  const { files } = await (await request.get(base + 'release.json')).json();
  for (const name of ['roads', 'bus']) {
    const path = 'validation/' + name + '.json.gz';
    const pending = page.waitForEvent('download');
    await page.locator('a[download][href="' + path + '"]').click();
    const bytes = await readFile(await (await pending).path());
    expect(bytes.subarray(0, 2)).toEqual(Buffer.from([0x1f, 0x8b]));
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(files[path]);
  }
  await expect(page.locator('#app-recovery')).toHaveCount(0);
});
