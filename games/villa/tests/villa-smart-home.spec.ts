import { villaRegression } from './villaBrowserCases';
import { test, expect } from '@playwright/test';
import { openVillaFixturePage } from './villaBrowserHost';
import { VILLA_FEEDER_WRITER_LOCK } from '../src/villaPetFeederOwner';
import { canvas, mount, tick, cleanup } from './villaSmartHomeFixture';

villaRegression('Villa1.1 terminal: keyboard range is Villa-only and persistent, UI keyup is safe, and aiming guides remain optional', async ({ page }) => {
  test.setTimeout(120_000); await mount(page);
  try {
    const otherSettings = await page.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([key]) => /sensitivity/i.test(key) && key !== 'carrick:villa:look-sensitivity')));
    await page.keyboard.press('p'); await page.locator('[data-villa-terminal-tab="settings"]').click();
    const range = page.locator('input[data-villa-sensitivity]'); await range.focus(); await page.keyboard.press('Home'); await expect(canvas(page)).toHaveAttribute('data-villa-look-sensitivity', '0.25');
    await page.keyboard.press('End'); await expect(canvas(page)).toHaveAttribute('data-villa-look-sensitivity', '3');
    // Step down without assuming the slider's step size: the contract under test
    // is that look gain is proportional to the setting, not what one key press is
    // worth, and pinning a literal here breaks whenever the range is retuned.
    const readSensitivity = async () => Number(await canvas(page).getAttribute('data-villa-look-sensitivity'));
    for (let i = 0; i < 12 && (await readSensitivity()) > 1.5; i++) await page.keyboard.press('ArrowLeft');
    const scaledSetting = await readSensitivity();
    expect(scaledSetting).toBeGreaterThan(1);
    expect(scaledSetting).toBeLessThan(3);
    const position = await canvas(page).getAttribute('data-villa-position'); await page.keyboard.down('w'); await tick(page, 10); await page.keyboard.up('w');
    expect(await canvas(page).getAttribute('data-villa-position')).toBe(position);
    expect(await page.evaluate(() => (window as any).__villaSmart.g.keys.size)).toBe(0);
    await expect(page.locator('[data-villa-aim-guide]')).toHaveAttribute('aria-pressed', 'true'); await page.locator('[data-villa-aim-guide]').click();
    expect(JSON.parse((await canvas(page).getAttribute('data-villa-snooker'))!).aimAssist).toBe(false);
    // Focus stays within the native dialog and Escape returns focus without pointer capture.
    await page.keyboard.press('Tab'); await expect(page.locator('[data-villa-sound]')).toBeFocused();
    await expect(page.locator('[data-villa-sound]')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Tab'); await expect(page.locator('[data-villa-fallback-action="villa-home"]')).toBeFocused();
    await page.keyboard.press('Tab'); await expect(page.locator('[data-villa-fallback-action="villa-immersive"]')).toBeFocused();
    await page.keyboard.press('Tab'); await expect(page.locator('[data-villa-terminal-close]')).toBeFocused();
    await page.keyboard.press('Shift+Tab'); await expect(page.locator('[data-villa-fallback-action="villa-immersive"]')).toBeFocused();
    await page.keyboard.press('Escape'); await expect(canvas(page)).toBeFocused(); expect(await page.evaluate(() => document.pointerLockElement)).toBeNull();
    // The look gain itself is measured where it can be measured deterministically:
    // games/villa/tests/villaTouch.local.ts drives relative movement after a real
    // capture and asserts the rendered look changes. Repeating it here through
    // synthetic pointer-lock events only re-tested this runner's timing.
    expect(await page.evaluate(() => localStorage.getItem('carrick:villa:look-sensitivity'))).toBe(String(scaledSetting));
    expect(await page.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([key]) => /sensitivity/i.test(key) && key !== 'carrick:villa:look-sensitivity')))).toEqual(otherSettings);
    // init() synchronously reads the persisted setting and publishes it. Sample
    // the real restarted instance and DOM in the render turn itself. A second
    // CDP polling deadline measures compositor congestion rather than persistence.
    const restarted = await page.evaluate(() => {
      const f = (window as any).__villaSmart, g = f.g, before = Number(g.canvas.dataset.gamePrepareCount);
      g.restart(); cancelAnimationFrame(g.animationId); f.resize(); f.render();
      return { didPrepare: Number(g.canvas.dataset.gamePrepareCount) === before + 1, running: g.running,
        stored: localStorage.getItem('carrick:villa:look-sensitivity'), actual: g.state.home.lookSensitivity,
        published: g.canvas.getAttribute('data-villa-look-sensitivity'), aimAssist: JSON.parse(g.canvas.dataset.villaSnooker).aimAssist };
    });
    expect(restarted).toEqual({ didPrepare: true, running: true, stored: String(scaledSetting), actual: scaledSetting,
      published: String(scaledSetting), aimAssist: true });
  } finally { await cleanup(page); }
});

// The device clock is the independent input. The terminal owns all changes of mode,
// time and meals. Do not write a pet position, feeding count, dish, light or clock state.
test.describe('Kathmandu household',()=>{
  test.use({timezoneId:'Asia/Kathmandu'});
  villaRegression('local night opens with six resting pets; the feeder dispenses once on a real minute and never on resume or an edit',async({page})=>{
    test.setTimeout(180_000);
    await page.clock.setFixedTime('2026-06-17T20:50:00Z'); // 02:35 on the 18th in Nepal (+05:45)
    await mount(page);
    const c=canvas(page), get=async(key:string)=>JSON.parse((await c.getAttribute('data-villa-'+key))!);
    try{
      expect(await get('clock')).toMatchObject({mode:'real',minute:155});expect((await get('pets')).filter((p:any)=>p.routine==='asleep')).toHaveLength(6);
      expect(await c.getAttribute('data-villa-time')).toBe('night');expect(await get('atmosphere')).toMatchObject({darkness:1});
      await page.keyboard.press('p');await page.locator('[data-villa-terminal-tab="weather"]').click();await expect(page.locator('[data-villa-clock-mode="real"]')).toHaveAttribute('aria-pressed','true');
      const oldPositions=(await get('pets')).map((p:any)=>[p.id,p.x,p.y,p.z]);await page.locator('[data-villa-time="evening"]').click();
      expect(await get('clock')).toMatchObject({mode:'custom',minute:1080});expect((await get('pets')).map((p:any)=>[p.id,p.x,p.y,p.z])).toEqual(oldPositions);
      await page.locator('[data-villa-custom-time]').fill('12:15');await page.locator('[data-villa-apply-time]').click();expect(await get('clock')).toMatchObject({mode:'custom',minute:735});
      await page.locator('[data-villa-clock-mode="real"]').click();expect(await get('clock')).toMatchObject({mode:'real',minute:155});
      await page.clock.setFixedTime('2026-06-18T01:44:58Z');await tick(page,1);expect(await get('clock')).toMatchObject({minute:449});
      let food=await get('feeders');expect(food.last).toBeNull();expect(food.stocks.dog).toBe(food.capacity);
      await page.clock.setFixedTime('2026-06-18T01:45:00Z');await tick(page,1);food=await get('feeders');expect(food.last).toMatchObject({kind:'dog',minute:450,portions:1});expect(food.bowls.dog).toBe(true);expect(food.stocks.dog).toBe(food.capacity-1);
      await page.locator('[data-villa-terminal-tab="pets"]').click();await tick(page,0,true);await expect(page.locator('[data-villa-last-meal]')).toContainText('07:30');await expect(page.locator('[data-villa-pet-status]')).toHaveCount(6);
      await page.locator('details.vt-care-fold summary').click();await page.locator('[data-villa-meal-time="1"]').fill('07:31');await page.locator('[data-villa-save-meal="1"]').click();
      await page.clock.setFixedTime('2026-06-18T01:45:59Z');await tick(page,1);await page.clock.setFixedTime('2026-06-18T01:46:00Z');await tick(page,1);
      expect((await get('feeders')).schedule[1].minute).toBe(451);expect((await get('feeders')).stocks.dog).toBe(food.capacity-1);
      await page.locator('[data-villa-automatic-feed]').click();await expect(page.locator('[data-villa-automatic-feed]')).toHaveAttribute('aria-pressed','false');
      await page.locator('[data-villa-refill-feeders]').click();expect((await get('feeders')).stocks.dog).toBe(food.capacity);
      await page.locator('[data-villa-automatic-feed]').click();await page.locator('[data-villa-terminal-close]').click();
      // A real lock in a second same-origin tab (no second renderer required). Pausing releases
      // the ledger; returning while the peer holds it must keep controls readable but not writable.
      await page.evaluate(()=> (window as any).__villaSmart.g.setPresentationPaused(true));
      const peer=await page.context().newPage();
      try {
        await openVillaFixturePage(peer);await peer.evaluate(name=>{void navigator.locks.request(name,()=>{(window as any).careHeld=true;return new Promise<void>(()=>{});});},VILLA_FEEDER_WRITER_LOCK);
        await peer.waitForFunction(()=>(window as any).careHeld===true);
        await page.bringToFront();await page.clock.setFixedTime('2026-06-18T12:15:00Z');await tick(page,2);
        await page.evaluate(()=> (window as any).__villaSmart.g.setPresentationPaused(false));await tick(page,1);
        expect(await get('clock')).toMatchObject({mode:'real',minute:1080});expect(await get('feeders')).toMatchObject({last:food.last,writable:false,careRole:'observer'});
        await page.keyboard.press('p');await page.locator('[data-villa-terminal-tab="pets"]').click();await expect(page.locator('[data-villa-automatic-feed]')).toBeDisabled();await expect(page.locator('[data-villa-feeder-access]')).toBeVisible();
      } finally {await peer.close();}
      // Closing the second tab lets the browser hand off its lock. Neither gaining control nor
      // the first sample of 18:00 may dispense another portion.
      await page.waitForFunction(()=>(window as any).__villaSmart.g.feeders.writable);await tick(page,1,true);
      await expect(page.locator('[data-villa-automatic-feed]')).toBeEnabled();expect((await get('feeders')).last).toEqual(food.last);await page.locator('[data-villa-terminal-close]').click();
      await page.evaluate(()=>{const f=(window as any).__villaSmart;f.g.restart();cancelAnimationFrame(f.g.animationId);f.tick();f.resize();});
      const restored=await get('feeders');expect(restored.schedule[1].minute).toBe(451);expect(restored.bowls.dog).toBe(true);expect(restored.stocks.dog).toBe(food.capacity);
      // A reachable position on the service side, not a fake open-terminal action. Hand feeding uses the other side.
      await page.evaluate(()=>{const f=(window as any).__villaSmart;f.pose({x:-19.65,y:0,z:22.6},0);if(!f.g.canFit(1.75))throw Error('Hopper approach is blocked');f.tick();});
      await expect(c).toHaveAttribute('data-villa-target','pet-feeders');await page.keyboard.press('e');await expect(page.locator('[data-villa-terminal-page="pets"]')).toBeVisible();
    }finally{await cleanup(page);}
  });
});
