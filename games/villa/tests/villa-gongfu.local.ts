import { expect, test, type Locator, type Page } from '@playwright/test';
import { gameModuleUrl } from '../../../tests/support/releases';
import { TEA_TABLE, VILLA_TEA_ROOM_HOTSPOTS } from '../src/villaTeaRoom';
import { VILLA_RELAX_SEATS } from '../src/villaSeating';
import { villaRegression } from './villaBrowserCases';
import { draw, mountWitness, releaseWitness, tick, use, viewport } from './executiveCockpitWitness';

test.use({ hasTouch: true });

// Place a walking visitor at the host's corner or the south cushion. All
// changes to the service, the held cup and the seat come from live controls.
async function approach(page: Page, point: { x: number; z: number }, target: string) {
  const found = await page.evaluate(({ point, table }) => {
    const { g, tick } = (window as any).sight;
    const { x, z } = point;
    if (g.state.seated) throw Error('Stand before approaching the table');
    g.position = { x, y: 0, z }; g.eyeY = 0;
    g.yaw = Math.atan2(x - table.x, z - table.z);
    g.pitch = Math.atan2(table.trayTop - 1.65, Math.hypot(x - table.x, z - table.z));
    g.canvas.focus(); tick(2);
    return { clear: g.canFit(1.75), target: g.canvas.dataset.villaTarget };
  }, { point, table: TEA_TABLE });
  expect(found).toEqual({ clear: true, target });
}

async function touchTarget(control: Locator) {
  await control.scrollIntoViewIfNeeded();
  await expect(control).toBeInViewport({ ratio: .98 });
  const box = await control.boundingBox();
  expect(box!.width).toBeGreaterThanOrEqual(44);
  expect(box!.height).toBeGreaterThanOrEqual(44);
}

async function service(page: Page) {
  return page.evaluate(() => {
    const { g } = (window as any).sight, data = g.canvas.dataset;
    const boat = g.scene.scene.getObjectByName('gongfu/tea-boat');
    const item = (name: string) => boat.getObjectByName('gongfu/' + name);
    const levels = [1, 2, 3].map(i => {
      const cup = item('cup-' + i), tea = cup.getObjectByName('gongfu/liquor');
      if (!cup.visible) return null;
      if (!tea.visible || !tea.geometry.drawRange.count) return 0;
      return tea.geometry.getAttribute('position').getY(0);
    });
    return {
      ...JSON.parse(data.villaTeaRoom), carried: data.villaCarriedTea, sips: Number(data.villaCupsLeft),
      seat: data.villaRelaxSeat, caddy: data.villaTeaCaddy, levels, active: boat.visible,
      flowing: item('stream').visible, bead: item('last-drop').visible, leaves: item('leaves').visible,
    };
  });
}

villaRegression('Gongfu · choose Dancong, warm the ware, divide the infusion and taste all three cups', async ({ page }, info) => {
  test.setTimeout(220_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 360, height: 640 });
  await mountWitness(page, gameModuleUrl('villa'));
  const key = async (k: string, frames: number) => { await page.keyboard.press(k); await tick(page, frames); };
  const prompt = async (label: RegExp) => {
    await draw(page);
    await expect(page.locator('button[data-villa-use]')).toHaveAccessibleName(label);
  };
  try {
    await approach(page, VILLA_TEA_ROOM_HOTSPOTS[1], 'tea-service');
    await prompt(/从茶罐取茶/);
    await use(page, true);
    const album = page.locator('dialog[data-villa-tea-cabinet]');
    const select = album.getByRole('combobox'), check = album.locator('[data-villa-gongfu]');
    const label = album.locator('label:has([data-villa-gongfu])'), take = album.getByRole('button', { name: '取茶' });
    await expect(album).toBeVisible();
    await expect(select).toHaveValue('fenghuang-milanxiang');
    await expect(check).toBeChecked();
    await expect(album).toContainText('高冲低斟');
    await touchTarget(select);
    const ids = await select.locator('option').evaluateAll(options => options.map(o => (o as HTMLOptionElement).value));
    expect(ids).toHaveLength(18);
    const oolongs = ['wuyi-dahongpao', 'anxi-tieguanyin', 'fenghuang-milanxiang'];
    expect(ids).toEqual(expect.arrayContaining(oolongs));
    for (const id of ids.filter(id => !oolongs.includes(id))) {
      await select.selectOption(id);
      await expect(check).toBeHidden();
    }
    for (const id of oolongs) {
      await select.selectOption(id);
      await expect(check).toBeVisible();
      await touchTarget(label);
      if (id === 'fenghuang-milanxiang') {
        await expect(check).toBeChecked();
        await label.tap();
      }
      await expect(check).not.toBeChecked();
      await expect(album).toContainText('盖碗');
      await label.tap();
      await expect(check).toBeChecked();
    }
    await touchTarget(take);
    expect(await album.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await take.tap();
    await expect(album).toHaveCount(0);
    expect(await service(page)).toMatchObject({ phase: 'idle', leaf: 'fenghuang-milanxiang', gongfu: 0 });

    await viewport(page, 1100, 690);
    await key('e', 16); // 0.80 s
    await prompt(/热罐/);
    expect(await service(page)).toMatchObject({ active: true, phase: 'steeping', flowing: true });
    await tick(page, 28);
    await prompt(/温杯/);
    await tick(page, 32);
    await prompt(/壶纳乌龙/);
    expect((await service(page)).leaves).toBe(true);
    await tick(page, 24); // 5.00 s
    await prompt(/提铫高冲/);
    expect(await service(page)).toMatchObject({ leaves: false, flowing: true });
    await page.screenshot({ path: info.outputPath('high-pour.png') });
    const paused = await page.evaluate(() => {
      const { g, tick } = (window as any).sight;
      const before = g.state.teaRoom.elapsed;
      g.setPresentationPaused(true);
      try {
        tick(125);
        return { before, after: g.state.teaRoom.elapsed, state: g.canvas.dataset.gamePresentation };
      } finally { g.setPresentationPaused(false); }
    });
    expect(paused.state).toBe('paused');
    expect(paused.after).toBe(paused.before);
    await tick(page, 110);
    await prompt(/三杯分茶/);
    expect((await service(page)).phase).toBe('infused');

    await key('e', 15);
    await prompt(/关公巡城/);
    const first = await service(page);
    expect(first.phase).toBe('pouring');
    expect(first.levels[0]).toBeGreaterThan(0);
    expect(first.levels.slice(1)).toEqual([0, 0]);
    await tick(page, 61); // first of the three discrete drops
    await prompt(/韩信点兵/);
    expect((await service(page)).bead).toBe(true);
    await page.screenshot({ path: info.outputPath('last-drops.png') });
    await tick(page, 44);
    const full = await service(page);
    expect(full).toMatchObject({ phase: 'served', gongfu: 0, carried: '', flowing: false, bead: false });
    for (const h of full.levels) expect(h).toBeCloseTo(.0234, 4);

    await key('f', 16);
    await draw(page);
    expect(await service(page)).toMatchObject({ carried: 'room', sips: 3, levels: [null, ...full.levels.slice(1)] });
    for (const left of [2, 1, 0]) {
      await key('f', 42);
      expect((await service(page)).sips).toBe(left);
    }
    expect(await service(page)).toMatchObject({ carried: '', phase: 'served', gongfu: 1, levels: [0, ...full.levels.slice(1)] });

    await viewport(page, 390, 844);
    const seat = VILLA_RELAX_SEATS.find(s => s.id === 'stool-tea-3')!;
    await approach(page, seat.approach, seat.id);
    await key('e', 25);
    expect((await service(page)).seat).toBe(seat.id);
    await key('q', 16);
    expect(await service(page)).toMatchObject({ seat: seat.id, phase: 'drinking', gongfu: 1 });
    await tick(page, 46);
    expect(await service(page)).toMatchObject({ phase: 'served', gongfu: 2, levels: [0, 0, full.levels[2]] });
    await draw(page);
    const button = await page.evaluate(() => {
      const { g } = (window as any).sight;
      return JSON.parse(g.canvas.dataset.villaButtons).find((b: {id: string}) => b.id === 'secondary');
    });
    expect(button).toMatchObject({ label: '品茶' });
    expect(Math.min(button.w, button.h)).toBeGreaterThanOrEqual(44);
    expect(button.x).toBeGreaterThanOrEqual(0);
    expect(button.y).toBeGreaterThanOrEqual(0);
    expect(button.x + button.w).toBeLessThanOrEqual(390);
    expect(button.y + button.h).toBeLessThanOrEqual(844);
    await page.touchscreen.tap(button.x + button.w / 2, button.y + button.h / 2);
    await tick(page, 12);
    expect(await service(page)).toMatchObject({ seat: seat.id, phase: 'drinking', gongfu: 2 });
    await tick(page, 50);
    const empty = await service(page);
    expect(empty).toMatchObject({ phase: 'idle', leaf: null, caddy: 'empty', carried: '', levels: [0, 0, 0] });
    expect(empty.gongfu).toBeUndefined();
    await key('e', 25);
    expect((await service(page)).seat).toBe('');
    expect(errors).toEqual([]);
  } finally { await releaseWitness(page); }
});
