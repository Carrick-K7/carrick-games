import { expect, test, type Locator, type Page } from '@playwright/test';
import { gameModuleUrl } from '../../../tests/support/releases';
import { TEA_TABLE, VILLA_TEA_ROOM_HOTSPOTS } from '../src/villaTeaRoom';
import { GONGFU_LARGE, GONGFU_WARE } from '../src/villaGongfuWare';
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
    const pot = (name: string) => {
      const model = item(name);
      return { visible: model.visible, position: model.position.toArray(), rotation: model.quaternion.toArray() };
    };
    const levels = [1, 2, 3].map(i => {
      const cup = item('cup-' + i), tea = cup.getObjectByName('gongfu/liquor');
      if (!cup.visible) return null;
      if (!tea.visible || !tea.geometry.drawRange.count) return 0;
      return tea.geometry.getAttribute('position').getY(0);
    });
    return {
      ...JSON.parse(data.villaTeaRoom), carried: data.villaCarriedTea, sips: Number(data.villaCupsLeft),
      elapsed: g.state.teaRoom.elapsed, small: pot('mengchen'), large: pot('large-pot'),
      seat: data.villaRelaxSeat, caddy: data.villaTeaCaddy, levels, active: boat.visible,
      flowing: item('stream').visible, bead: item('last-drop').visible, leaves: item('leaves').visible,
    };
  });
}

async function checkStream(page: Page, large: boolean) {
  const gaps = await page.evaluate(({ name, offset }) => {
    const { g, math } = (window as any).sight;
    const boat = g.scene.scene.getObjectByName('gongfu/tea-boat');
    const stream = boat.getObjectByName('gongfu/stream'), cup = boat.getObjectByName('gongfu/cup-1');
    const tip = boat.getObjectByName(name).localToWorld(new math.Vector3(...offset));
    const surface = cup.getObjectByName('gongfu/liquor');
    const meniscus = surface.localToWorld(new math.Vector3(0, surface.geometry.getAttribute('position').getY(0), 0));
    return {
      from: stream.localToWorld(new math.Vector3(0, .5, 0)).distanceTo(tip),
      to: stream.localToWorld(new math.Vector3(0, -.5, 0)).distanceTo(meniscus),
    };
  }, { name: large ? 'gongfu/large-pot' : 'gongfu/mengchen', offset: large ? GONGFU_LARGE.potTip : GONGFU_WARE.potTip });
  expect(gaps.from).toBeLessThan(.0001);
  expect(gaps.to).toBeLessThan(.0001);
}

async function freezeService(page: Page) {
  const before = await service(page);
  await page.evaluate(() => (window as any).sight.g.setPresentationPaused(true));
  try {
    await tick(page, 125);
    expect(await page.evaluate(() => (window as any).sight.g.canvas.dataset.gamePresentation)).toBe('paused');
    expect(await service(page)).toEqual(before);
  } finally { await page.evaluate(() => (window as any).sight.g.setPresentationPaused(false)); }
}

villaRegression('Gongfu · choose Dancong, warm the ware, divide the infusion and taste all three cups, then refill from the large pot', async ({ page }, info) => {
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
    const small = album.locator('button[data-villa-pot="small"]'), large = album.locator('button[data-villa-pot="large"]');
    const selectedPot = async (big: boolean) => {
      await expect(small).toHaveAttribute('aria-pressed', String(!big));
      await expect(large).toHaveAttribute('aria-pressed', String(big));
    };
    await expect(album).toBeVisible();
    await expect(select).toHaveValue('fenghuang-milanxiang');
    await expect(check).toBeChecked();
    await selectedPot(false);
    await expect(small).toContainText('107 mL · 三杯');
    await expect(large).toContainText('156 mL · 六杯');
    for (const button of [small, large]) {
      await expect(button).toHaveAttribute('type', 'button');
      await touchTarget(button);
    }
    await expect(album).toContainText('高冲低斟');
    await touchTarget(select);
    const ids = await select.locator('option').evaluateAll(options => options.map(o => (o as HTMLOptionElement).value));
    expect(ids).toHaveLength(18);
    const oolongs = ['wuyi-dahongpao', 'anxi-tieguanyin', 'fenghuang-milanxiang'];
    expect(ids).toEqual(expect.arrayContaining(oolongs));
    for (const id of ids.filter(id => !oolongs.includes(id))) {
      await select.selectOption(id);
      await expect(check).toBeHidden();
      await expect(small).toBeHidden();
      await expect(large).toBeHidden();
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
      await expect(small).toBeHidden();
      await expect(large).toBeHidden();
      await expect(album).toContainText('盖碗');
      await label.tap();
      await expect(check).toBeChecked();
      await selectedPot(false);
    }
    await touchTarget(take);
    expect(await album.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await take.tap();
    await expect(album).toHaveCount(0);
    await tick(page, 2);
    const original = await service(page);
    expect(original).toMatchObject({ active: true, phase: 'idle', leaf: 'fenghuang-milanxiang', gongfu: 0,
      small: { visible: true }, large: { visible: true } });
    expect(original.largePot).toBeUndefined();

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
    await freezeService(page);
    await tick(page, 110);
    await prompt(/三杯分茶/);
    expect((await service(page)).phase).toBe('infused');

    await key('e', 15);
    await prompt(/关公巡城/);
    const first = await service(page);
    expect(first.phase).toBe('pouring');
    expect(first.flowing).toBe(true);
    expect(first.large).toEqual(original.large);
    expect(first.small.rotation).not.toEqual(original.small.rotation);
    await checkStream(page, false);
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

    // Use the same scene again. The other pot stays visible on the tea boat
    // while the visitor fills the same three cups twice from one infusion.
    await viewport(page, 360, 640);
    await approach(page, VILLA_TEA_ROOM_HOTSPOTS[1], 'tea-service');
    await prompt(/从茶罐取茶/);
    await use(page, true);
    await expect(select).toHaveValue('fenghuang-milanxiang');
    await expect(check).toBeChecked();
    await selectedPot(false);
    for (const button of [large, small, large]) {
      await touchTarget(button);
      await button.tap();
      await selectedPot(button === large);
    }
    expect(await album.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    const guide=album.locator('.vt-method p');
    await expect(guide).toContainText('第二轮');
    expect(await guide.evaluate(el=>el.getBoundingClientRect().bottom<=el.closest('.vt-page')!.getBoundingClientRect().bottom+1)).toBe(true);
    await page.screenshot({ path: info.outputPath('large-pot-phone.png') });
    await touchTarget(take);
    await take.tap();
    await expect(album).toHaveCount(0);
    await tick(page, 2);
    const ready = await service(page);
    expect(ready).toMatchObject({ active: true, phase: 'idle', leaf: 'fenghuang-milanxiang', gongfu: 0, largePot: true,
      small: { visible: true }, large: { visible: true } });
    expect(ready.secondRound).toBeUndefined();
    expect(ready.small.position).not.toEqual(ready.large.position);
    await prompt(/大壶冲泡/);
    await key('e', 100);
    await prompt(/提铫高冲/);
    expect(await service(page)).toMatchObject({ phase: 'steeping', largePot: true, flowing: true, small: ready.small });
    await tick(page, 99);
    expect((await service(page)).phase).toBe('steeping');
    await tick(page, 2);

    for (const round of [1, 2]) {
      await test.step('large pot · serve and taste round ' + round, async () => {
        const waiting = await service(page);
        expect(waiting).toMatchObject({ phase: 'infused', largePot: true, gongfu: 0, levels: [0, 0, 0] });
        expect(waiting.secondRound).toBe(round === 2 ? true : undefined);
        await tick(page, 130);
        expect(await service(page)).toEqual(waiting);
        await prompt(round === 1 ? /三杯分茶/ : /大壶续茶/);
        await key('e', 15);
        await draw(page);
        const pouring = await service(page);
        expect(pouring).toMatchObject({ phase: 'pouring', flowing: true, small: ready.small, large: { visible: true } });
        expect(pouring.large.rotation).not.toEqual(ready.large.rotation);
        expect(pouring.large.position).not.toEqual(ready.large.position);
        expect(pouring.levels[0]).toBeGreaterThan(0);
        expect(pouring.levels.slice(1)).toEqual([0, 0]);
        await checkStream(page, true);
        await page.screenshot({ path: info.outputPath('large-pot-round-' + round + '.png') });
        await freezeService(page);
        await tick(page, 61); // At 3.80 s only the final round empties the pot.
        expect((await service(page)).bead).toBe(round === 2);
        await tick(page, (round === 1 ? 84 : 112) - 77); // one tick before 4.20 s or 5.60 s
        expect((await service(page)).phase).toBe('pouring');
        await tick(page, 2);
        const served = await service(page);
        expect(served).toMatchObject({ phase: 'served', gongfu: 0, flowing: false, bead: false, small: ready.small });
        await prompt(round === 1 ? /1\/6/ : /4\/6/);
        for (const h of served.levels) {
          expect(h).toBeGreaterThan(.018);
          expect(h).toBeLessThan(full.levels[0]);
          expect(h).toBeCloseTo(served.levels[0], 6);
        }
        for (let cup = 0; cup < 3; cup++) {
          expect(await service(page)).toMatchObject({ phase: 'served', largePot: true, gongfu: cup,
            levels: served.levels.map((h: number, i: number) => i < cup ? 0 : h) });
          await key('e', 55); // 2.75 s, just short of the 2.80 s gesture
          expect(await service(page)).toMatchObject({ phase: 'drinking', gongfu: cup });
          await tick(page, 2);
        }
      });
    }
    const done = await service(page);
    expect(done).toMatchObject({ phase: 'idle', leaf: null, caddy: 'empty', carried: '', levels: [0, 0, 0] });
    for (const flag of ['gongfu', 'largePot', 'secondRound']) expect(done[flag]).toBeUndefined();
    expect(errors).toEqual([]);
  } finally { await releaseWitness(page); }
});
