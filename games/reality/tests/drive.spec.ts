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
  const record = await (await request.get(base + 'validation/record-27111.json')).json();
  await expect(page.locator('#recordBuild')).toContainText('验收快照 ' + snapshot.version + '　' + snapshot.asOf);
  await expect(page.locator('#recordBuild')).toContainText('回放版本 ' + record.version);
  await expect(page.locator('#tasks details')).toHaveCount(188);
  await expect(page.locator('#M014 em, #M118 em, #M122 em, #M123 em')).toHaveText(['通过', '通过', '通过', '通过']);
  for (const id of ['M009', 'M010', 'M011', 'M013']) {
    const card = page.locator('#' + id);
    await card.locator('summary').click();
    await expect(card.locator('em')).toHaveText('通过');
    await expect(card.locator('figure')).toHaveCount(6);
    for (const img of await card.locator('figure img').all()) {
      await img.scrollIntoViewIfNeeded();
      await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(960);
    }
    const report = id === 'M009' ? 'pioneer-film' : 'campus';
    await expect(card.locator('a[href="validation/' + report + '.json"]').first()).toBeVisible();
    if (id === 'M011') {
      const captions = card.locator('figcaption');
      await expect(captions.nth(1)).toHaveText('画面 2');
      await card.getByRole('button', { name: '显示地点' }).click();
      await expect(captions).toHaveText([/CEE/, /ADM/, /李伟南/, /李伟南/, /CEE/, /ADM/]);
      await card.getByRole('button', { name: '隐藏地点' }).click();
      await expect(captions.nth(1)).toHaveText('画面 2');
    }
    await card.locator('summary').click();
  }
  for (const [id, count] of Object.entries({ M017: 4, M021: 6, M028: 2 })) {
    const card = page.locator('#' + id);
    await expect(card.locator('figure')).toHaveCount(count);
    await expect(card.locator('a[href*="place="]')).toHaveCount(1);
    await expect(card.locator('img').first()).toHaveAttribute('src', /validation\/journey\//);
  }
  const { runs } = await (await request.get(base + 'validation/coach-27111.json')).json();
  expect(runs).toHaveLength(4);
  const rows = page.locator('#M014 tr');
  await expect(rows).toHaveCount(5);
  for (const [i, trip] of runs.entries()) {
    const mode = trip.auto ? '搭乘' : '手动';
    const light = trip.night ? '夜间' : '白天';
    const tenths = Math.round(trip.seconds * 10);
    await expect(rows.nth(i + 1).locator('td').nth(0)).toHaveText(mode + ' · ' + light);
    await expect(rows.nth(i + 1).locator('td').nth(1)).toHaveText('25');
    await expect(rows.nth(i + 1).locator('td').nth(2)).toHaveText(
      Math.floor(tenths / 600) + ' 分 ' + (tenths % 600) / 10 + ' 秒');
  }
  await expect(page.locator('#loop')).toHaveAttribute('href', 'validation/coach-27111.json');
  await page.locator('#kind').selectOption('stop');
  await page.locator('#scrub').evaluate((el: HTMLInputElement) => {
    el.value = '13';
    el.dispatchEvent(new Event('input'));
  });
  await expect(page.locator('#where')).toContainText('27111');
  await expect(page.locator('#photo')).toHaveAttribute('src', 'validation/frames-27111/179-s13.webp');
  await expect.poll(() => page.locator('#photo').evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(800);
  await page.locator('#lastTrack').click();
  await expect(page.locator('#recordBuild')).toContainText('回放版本 2.7.0');
  await expect(page.locator('#loop')).toHaveAttribute('href', 'validation/coach-179.json');
  await expect(page.locator('#photo')).toHaveAttribute('src', /^validation\/frames\/179-/);
  await expect(page.locator('#M014 tr td:nth-child(2)')).toHaveText(['24', '24', '24', '24']);
  await page.locator('#lastTrack').click();
  await expect(page.locator('#recordBuild')).toContainText('回放版本 ' + record.version);
  const current = snapshot;
  expect(current.version).toBe(version);
  expect(current.tally['通过']).toBeGreaterThanOrEqual(18);
  await expect(page.locator('#summary strong')).toHaveText(current.tally['通过'] + ' / 188');
  await expect(page.locator('#tasks [data-state="通过"]')).toHaveCount(current.tally['通过']);
  await page.locator('#previous').click();
  await expect(page.locator('#recordBuild')).toContainText('验收快照 2.5.0');
  await expect(page.locator('#recordBuild')).toContainText('回放版本 2.5.0');
  await expect(page.locator('#photo')).toHaveAttribute('src', /^validation\/frames-2\.5\.0\/179-/);
  await expect(page.locator('a[download][href="validation/record-2.5.0.json"]')).toHaveText('行程记录');
  await expect.poll(() => page.locator('#photo').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(page.locator('#summary strong')).toHaveText('14 / 188');
  await expect(page.locator('#M017 img').first()).toHaveAttribute('src', /validation\/kerbs\//);
  await expect(page.locator('#M028 figure')).toHaveCount(0);
  await expect(page.locator('#M014 table')).toContainText('27 分 10.1 秒');
  await expect(page.locator('#loop')).toHaveAttribute('href', 'validation/loop.json');
  await expect(page.locator('#tasks [data-state="通过"]')).toHaveCount(14);
  await page.locator('#previous').click();
  await expect(page.locator('#recordBuild')).toContainText('验收快照 ' + version);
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
  await expect(photo).toHaveAttribute('src', /^validation\/frames-27111\/night-/);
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

test('subzone coverage preserves empty areas and links each area to its own survey', async ({ page }) => {
  await page.goto('/reality/?milestones#M181');
  await expect(page.locator('#M181')).toHaveAttribute('open', '');
  await expect(page.locator('#M181 tbody tr')).toHaveCount(56);
  await expect(page.locator('#M181 tbody tr').last()).toContainText('5.166');
  await expect(page.locator('#M181 tbody a')).toHaveCount(55);
  await page.locator('#M181 tbody a').filter({ hasText: 'WESTERN WATER CATCHMENT' }).click();
  await expect(page.locator('#M126')).toHaveAttribute('open', '');
  await expect(page.locator('#M126 tbody tr')).toHaveCount(3);
  await expect(page.locator('#M126 tbody')).toContainText('MURAI');
  await page.locator('#search').fill('WCSZ03');
  await expect(page.locator('#tasks details')).toHaveCount(1);
  await expect(page.locator('#M126 tbody')).toContainText('BAHAR');
  await page.locator('#search').fill('CONEY ISLAND');
  const row = page.locator('tbody tr').filter({ hasText: 'CONEY ISLAND' });
  await expect(row).toContainText('无记录');
  await expect(row).toContainText('无样本');
  await expect(page.locator('#error')).toBeEmpty();
});
