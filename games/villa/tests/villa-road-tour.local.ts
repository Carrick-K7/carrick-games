import { expect, test, type Page } from '@playwright/test';
import { gameModuleUrl } from '../../../tests/support/releases';
import { openVillaFixturePage } from './villaBrowserHost';
import { villaRegression } from './villaBrowserCases';
import { VILLA_CAR } from '../src/villaActivities';
import { VILLA_PICKUP, VILLA_SUV } from '../src/villaEstateLayout';
import { VILLA_SOUTH_GATE as gate } from '../src/villaSouthGateLayout';
import { VILLA_AIRPORT_DROPOFF as head, VILLA_AIRPORT_APPROACH_STATIONS, villaAirportApproachContains } from '../src/villaAirportApproachLayout';
import { villaDistanceToRoad } from '../src/villaDrivingCourse';
import type { VillaDrivingState } from '../src/villaDriving';

type Car = 'car' | 'pickup' | 'suv';
type Destination = 'estate' | 'airport' | 'garage';
type Mark = 'east-leg' | 'west-leg' | 'gate' | 'arrived' | 'leaving-terminal';
type Pose = Pick<VillaDrivingState, 'x' | 'z' | 'yaw' | 'speed'>;
const cabins = { car: VILLA_CAR, pickup: VILLA_PICKUP, suv: VILLA_SUV };
const routeButton = (page: Page, dest: Destination) => page.locator(`button[data-villa-car-route="${dest}"]`);
const terminal = (page: Page) => page.locator('div[data-villa-terminal]');

/** Real release instance and its ordinary input listeners. Place ONLY the initial pedestrian.
 * No route planner, actuator, driving pose, speed, gate, clock deadline or collision override. */
async function mount(page: Page, first: Car) {
  await openVillaFixturePage(page);
  await page.clock.setFixedTime(await page.evaluate(() => new Date(2026, 5, 18, 11, 20).getTime()));
  await page.evaluate(async ({ url, cabins, first }) => {
    const { create } = await import(url), canvas = document.createElement('canvas');
    canvas.id = 'tour-canvas'; canvas.tabIndex = 0; document.querySelector('#gameApp')!.append(canvas);
    const g = create({ canvas, logicalWidth: innerWidth, logicalHeight: innerHeight,
      isDarkTheme: () => false, isZhLang: () => false, isPixelMode: () => false, getRecord: () => null,
      reportScore() { throw Error('A Villa journey is not a scored activity'); }, requestShellRender() {},
      assetUrl: (path: string) => new URL(path, new URL(url, location.href)).href });
    g.setViewport({ width: innerWidth, height: innerHeight, dpr: 1, safeArea: { top: 0, right: 0, bottom: 0, left: 0 } });
    g.prepare(); g.start(); cancelAnimationFrame(g.animationId); g.audio.setEnabled(false); canvas.focus();
    const tick = (n = 1) => { for (let i = 0; i < n; i++) g.update(.05); };
    const node = (name: string) => {
      const found = g.scene.scene.getObjectByName(name); if (!found) throw Error('Missing installed rig: ' + name); return found;
    };
    const rig = (id: Car) => {
      const part = id === 'car' ? 'vehicle' : id;
      return { body: node(`villa-${part}`), door: node(`${part}-driver-door`), wheel: node(`${part}-steering-wheel`) };
    };
    const state = (id: Car): VillaDrivingState => g.state[id === 'car' ? 'driving' : id];
    const pose = (id: Car): Pose => { const { x, z, yaw, speed } = state(id); return { x, z, yaw, speed }; };
    const checkSeat = (id: Car) => {
      const car = state(id), c = cabins[id], dx = c.seat.x - c.center.x, dz = c.seat.z - c.center.z;
      const x = car.x + dx * Math.cos(car.yaw) + dz * Math.sin(car.yaw), z = car.z - dx * Math.sin(car.yaw) + dz * Math.cos(car.yaw);
      if (g.state.seated !== id || g.motion.offset !== 0 || Math.hypot(g.position.x - x, g.position.z - z) > .002)
        throw Error('Driver no longer carried by ' + id + ': ' + JSON.stringify({ seat: g.state.seated, driver: g.position, x, z }));
    };
    const draw = () => {
      g.scene.invalidateCameraFrame(); g.renderFrame(); // Force ONE completed primary camera, not an old software frame.
      const v = g.view(), eye = g.scene.camera.position;
      if (canvas.dataset.villaRenderer !== 'webgl' || (g.scene.lowSpec && g.scene.cachedTime !== g.time) ||
          Math.hypot(eye.x - v.x, eye.y - v.y - v.eyeHeight, eye.z - v.z) > .01) throw Error('No current first-person world frame');
    };
    g.position = { ...cabins[first].exit }; g.eyeY = g.position.y;
    if (!g.canFit(1.75)) throw Error('Initial driver-side standing point obstructed');
    tick(2); draw();
    (window as any).journey = { g, tick, state, pose, rig, draw, checkSeat };
  }, { url: gameModuleUrl('villa'), cabins, first });
}
async function release(page: Page) {
  await page.evaluate(() => { const f = (window as any).journey; if (f) { f.g.destroy(); f.g.canvas.remove(); delete (window as any).journey; } });
}
async function keyframe(page: Page, name: string) {
  await page.evaluate(() => (window as any).journey.draw());
  await test.info().attach(`fixture-first-person-${name}`, { body: await page.screenshot(), contentType: 'image/png' });
}
async function board(page: Page, id: Car, touch = false) {
  const canvas = page.locator('#tour-canvas'); await expect(canvas).toHaveAttribute('data-villa-target', id);
  if (touch) await page.locator('button[data-villa-use]').tap(); else await page.keyboard.press('e');
  const opened = await page.evaluate(id => {
    const { g, tick, rig, pose } = (window as any).journey, p = pose(id), door = rig(id).door;
    for (let i = 0; i < 100 && g.state.seated !== id; i++) tick();
    return { seat: g.state.seated, angle: Math.abs(door.rotation.y), still: JSON.stringify(pose(id)) === JSON.stringify(p) };
  }, id);
  expect(opened.seat).toBe(id); expect(opened.still).toBe(true); expect(opened.angle).toBeGreaterThan(.9);
  if (!touch) {
    await page.keyboard.press('g'); // Press before the fully open leaf has closed: no drive may be armed.
    expect(await page.evaluate(() => (window as any).journey.g.state.roadTour.active)).toBe(false);
    await expect(terminal(page)).toBeHidden();
  }
  const shut = await page.evaluate(id => {
    const { g, tick, rig, state } = (window as any).journey, door = rig(id).door, d = state(id).distance;
    for (let i = 0; i < 100 && (door.rotation.y !== 0 || g.transition); i++) tick();
    return { angle: Math.abs(door.rotation.y), added: state(id).distance - d, speed: state(id).speed };
  }, id);
  expect(shut).toEqual({ angle: 0, added: 0, speed: 0 });
}
async function walkTo(page: Page, x: number, z: number) {
  const { turn, distance } = await page.evaluate(({ x, z }) => {
    const g = (window as any).journey.g, dx = x - g.position.x, dz = z - g.position.z, angle = Math.atan2(-dx, -dz) - g.yaw;
    return { turn: Math.atan2(Math.sin(angle), Math.cos(angle)), distance: Math.hypot(dx, dz) };
  }, { x, z });
  if (distance < .01) return;
  for (const [key, seconds] of [[turn > 0 ? 'ArrowLeft' : 'ArrowRight', Math.abs(turn) / 1.5], ['w', distance / 2.75]] as const) {
    await page.keyboard.down(key);
    try { await page.evaluate(seconds => { const g = (window as any).journey.g;
      for (let left = seconds; left > .000001; left -= .05) g.update(Math.min(.05, left));
    }, seconds); } finally { await page.keyboard.up(key); }
  }
  const gap = await page.evaluate(({ x, z }) => { const p = (window as any).journey.g.position; return Math.hypot(x-p.x, z-p.z); }, { x, z });
  expect(gap, `garage aisle to ${x},${z}`).toBeLessThan(.02);
}
async function useRoute(page: Page, dest: Destination, how: 'keyboard' | 'click' | 'touch') {
  await expect(page.locator('[data-villa-terminal-tab="vehicles"]')).toHaveAttribute('aria-selected', 'true');
  const button = routeButton(page, dest); await expect(button).toBeVisible(); await expect(button).toBeEnabled();
  if (how === 'keyboard') { await expect(button).toBeFocused(); await page.keyboard.press('Enter'); }
  else if (how === 'touch') await button.tap(); else await button.click();
  await expect(terminal(page)).toBeHidden();
  expect(await page.evaluate(() => { const r = (window as any).journey.g.state.roadTour; return [r.active, r.destination]; })).toEqual([true, dest]);
}

/** Advance the production game update (including the live gate and pets), not just the planner.
 * No render loop / per-frame browser round trip. Keep positions every ~2 m for the independent
 * road survey; check the moving rig, signed displacement and gate collider gap on EVERY step. */
async function ride(page: Page, id: Car, mark: Mark) {
  return page.evaluate(({ id, mark, gate }) => {
    const { g, rig, state, checkSeat } = (window as any).journey;
    const { body, wheel, door } = rig(id), car: VillaDrivingState = state(id), r = g.state.roadTour;
    const west = g.scene.scene.getObjectByName('gate/west-sliding-wing'), east = g.scene.scene.getObjectByName('gate/east-sliding-wing');
    const { halfWidth, halfLength } = g.roadSpec(id).limits;
    const samples: Pose[] = [], start = car.distance;
    let peakWheel = 0, turns = 0, sampleAt = start, gateOpening = false, gatePass = false, gateClosed = false;
    const fail = (why: string) => { throw Error(`${id} ${mark}: ${why}: ${JSON.stringify({ x: car.x, z: car.z, speed: car.speed, phase: r.phase, failed: r.failed })}`); };
    if (!r.active || r.vehicle !== id) fail('no passenger route on this chassis');
    const others = (['car', 'pickup', 'suv'] as Car[]).filter(k => k !== id).map(k => [k, state(k).distance] as const);
    for (let n = 0; n < 12_000; n++) { // 600 simulated seconds; arrival/waypoint normally ends much earlier.
      const { x, z, yaw, speed, distance } = car; g.update(.05); checkSeat(id);
      const delta = Math.hypot(car.x - x, car.z - z), turn = Math.atan2(Math.sin(car.yaw - yaw), Math.cos(car.yaw - yaw));
      if (car.contact || car.collisions || g.state.park[id].active || door.rotation.y !== 0) fail('collision, old parking or open door');
      if (Math.hypot(body.position.x - car.x, body.position.z - car.z, body.rotation.y - car.yaw) > .0001 ||
          Math.abs(wheel.rotation.z - car.steering * 4.5) > .001) fail('displayed chassis/wheel differs from physics');
      if (delta > .05 * Math.max(Math.abs(speed), Math.abs(car.speed)) + .005 || Math.abs(car.distance - distance - delta) > .005) fail('position jumped');
      if (delta > .012) {
        const heading = yaw + turn / 2, along = ((car.x - x) * Math.sin(heading) + (car.z - z) * Math.cos(heading)) / delta;
        if (along * Math.sign(car.speed || speed) < .99) fail('travel is not along the vehicle heading');
        if (Math.abs(turn) > .002 && Math.abs(wheel.rotation.z) > .1) {
          if (turn * (car.speed || speed) * wheel.rotation.z >= 0) fail('chassis turns against its steering wheel');
          turns++;
        }
      }
      peakWheel = Math.max(peakWheel, Math.abs(wheel.rotation.z));
      gateClosed ||= west.position.x === 0 && east.position.x === 0;
      gateOpening ||= west.position.x < -.03 && east.position.x > .03 && west.userData.openFraction < .98 && car.z < gate.z;
      const c = Math.abs(Math.cos(car.yaw)), s = Math.abs(Math.sin(car.yaw));
      if (Math.abs(car.x - gate.x) < gate.clearHalf && Math.abs(car.z - gate.z) < halfLength * c + halfWidth * s + .14) {
        const half = halfWidth * c + halfLength * s;
        if (car.x - half <= west.userData.collider.maxX || car.x + half >= east.userData.collider.minX) fail('entered occupied gate throat');
        if (z <= gate.z && car.z > gate.z) gatePass = true;
      }
      if (car.distance >= sampleAt) { samples.push({ x: car.x, z: car.z, yaw: car.yaw, speed: car.speed }); sampleAt = car.distance + 2; }
      const done = mark === 'arrived' ? !r.active : mark === 'east-leg' ? car.x > 17 && car.z > 76 :
        mark === 'west-leg' ? car.x < 8 && car.z > 56 : mark === 'gate' ? Math.abs(car.x - gate.x) < 6 && car.z > gate.z - 7 :
        car.x > 990 && car.z > 100 && car.speed > 1;
      if (done) {
        if (mark === 'arrived' ? r.phase !== 'arrived' || car.speed !== 0 : !r.active) fail('unexpected stop');
        if (others.some(([k, d]) => state(k).distance !== d)) fail('an empty vehicle departed');
        return { samples, travelled: car.distance - start, turns, peakWheel, gateClosed, gateOpening, gatePass, end: { x: car.x, z: car.z, yaw: car.yaw, speed: car.speed } };
      }
      if (!r.active) fail('route ended before waypoint');
    }
    throw Error(`No ${mark}: ${JSON.stringify({ vehicle: id, end: car, phase: r.phase, remaining: r.remaining })}`);
  }, { id, mark, gate });
}
function onSurvey(samples: Pose[]) {
  // The garage's four-bay apron is separate paving; outside it the centre must stay on
  // a road actually drawn on the map, not cross the lawn between two distant checkpoints.
  let worst = { distance: 0, x: 0, z: 0 };
  for (const p of samples) {
    if (p.x > 26 && p.x < 52 && p.z >= -12 && p.z < 15) continue;
    if (villaAirportApproachContains(p.x, p.z)) continue;
    const distance = villaDistanceToRoad(p.x, p.z);
    if (distance > worst.distance) worst = { distance, x: p.x, z: p.z };
  }
  expect(worst.distance, `off road at ${worst.x.toFixed(2)}, ${worst.z.toFixed(2)}`).toBeLessThan(4.6);
}
async function exit(page: Page, id: Car, touch = false) {
  const settled = await page.evaluate(id => {
    const { g, pose, tick, checkSeat } = (window as any).journey, before = pose(id); tick(20); checkSeat(id);
    return !g.state.roadTour.active && before.speed === 0 && JSON.stringify(before) === JSON.stringify(pose(id));
  }, id);
  expect(settled, 'the car must remain stopped before opening its door').toBe(true);
  if (touch) await page.locator('button[data-villa-use]').tap(); else await page.keyboard.press('e');
  const standing = await page.evaluate(id => {
    const { g, rig, state, tick } = (window as any).journey, door = rig(id).door;
    let opened = false;
    for (let i = 0; i < 120; i++) { tick(); opened ||= Math.abs(door.rotation.y) > .9; if (opened && g.state.seated === null && door.rotation.y === 0) break; }
    const p = g.position, car = state(id);
    return { seat: g.state.seated, fits: g.canFit(1.75), support: g.supportAt(p.x, p.z, p.y, 1.75), y: p.y,
      beside: Math.hypot(p.x - car.x, p.z - car.z), opened, shut: door.rotation.y === 0, speed: car.speed };
  }, id);
  expect(standing).toMatchObject({ seat: null, fits: true, opened: true, shut: true, speed: 0 });
  expect(standing.support).toBeCloseTo(standing.y, 3); expect(standing.beside).toBeGreaterThan(1.8); expect(standing.beside).toBeLessThan(3.2);
}

villaRegression('a pickup carries its driver around both sides of the estate and back to its own bay; a second driver uses the sedan without switching to parking', async ({ page }) => {
  test.setTimeout(90_000); const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 800, height: 500 }); await mount(page, 'pickup');
  try {
    await page.keyboard.press('g'); await expect(terminal(page)).toBeHidden();
    expect(await page.evaluate(() => { const { g, state, tick } = (window as any).journey; tick(40);
      return [g.state.roadTour.active, ...['car', 'pickup', 'suv'].map(id => state(id).distance)]; })).toEqual([false, 0, 0, 0]);
    await page.keyboard.press('p'); await page.locator('[data-villa-terminal-tab="vehicles"]').click();
    await expect(page.locator('[data-villa-car-navigation]')).toBeHidden(); await expect(page.locator('button[data-villa-park-action]')).toHaveCount(3);
    await page.keyboard.press('Escape'); await page.keyboard.press('v');
    await expect(page.locator('#tour-canvas')).toHaveAttribute('data-villa-use-feedback', 'No car nearby that can park itself.');
    await board(page, 'pickup'); await page.keyboard.press('g'); await useRoute(page, 'estate', 'keyboard');
    const lap = await ride(page, 'pickup', 'arrived'); onSurvey(lap.samples);
    expect(lap.travelled).toBeGreaterThan(240); expect(lap.peakWheel).toBeGreaterThan(.35); expect(lap.turns).toBeGreaterThan(20);
    expect(Math.max(...lap.samples.map(p => p.z))).toBeGreaterThan(146);
    const leg = (east: boolean) => lap.samples.find(p => p.z > 82 && p.z < 96 && (east ? p.x > 18 : p.x < 7) && p.speed > .5);
    const a = leg(true), b = leg(false); expect(a && b, 'missed one side of the southern loop').toBeTruthy();
    expect(Math.cos(a!.yaw) * Math.cos(b!.yaw)).toBeLessThan(-.5);
    await keyframe(page, 'pickup-loop-stop');
    await page.keyboard.press('p'); await page.locator('[data-villa-terminal-tab="vehicles"]').click(); await useRoute(page, 'garage', 'click');
    const home = await ride(page, 'pickup', 'arrived'); onSurvey(home.samples);
    expect(Math.hypot(home.end.x - VILLA_PICKUP.center.x, home.end.z - VILLA_PICKUP.center.z)).toBeLessThan(.8);
    expect(Math.abs(Math.sin(home.end.yaw))).toBeLessThan(.22); await exit(page, 'pickup');
    // Walk along the clear aisle to the neighbouring sedan's real handle. No second pose or reset.
    await walkTo(page, await page.evaluate(() => (window as any).journey.g.position.x), 1.1);
    await walkTo(page, VILLA_CAR.exit.x, 1.1); await walkTo(page, VILLA_CAR.exit.x, VILLA_CAR.exit.z);
    await board(page, 'car'); await page.keyboard.press('v'); await expect(page.locator('#tour-canvas')).toHaveAttribute('data-villa-use-feedback', 'That car is already in its own bay.');
    await page.keyboard.press('g'); await useRoute(page, 'estate', 'keyboard');
    const start = await ride(page, 'car', 'west-leg'); onSurvey(start.samples); expect(start.travelled).toBeGreaterThan(65); expect(start.peakWheel).toBeGreaterThan(.2);
    await page.keyboard.down(' '); await page.evaluate(() => (window as any).journey.tick(32)); await page.keyboard.up(' ');
    expect(await page.evaluate(() => { const f = (window as any).journey; f.checkSeat('car'); return [f.g.state.roadTour.active, f.state('car').speed]; })).toEqual([false, 0]);
    await page.keyboard.press('v'); expect(await page.evaluate(() => { const g = (window as any).journey.g; return [g.state.park.car.active, g.state.roadTour.active, g.state.flight.autopilot]; })).toEqual([true, false, false]);
    expect(errors).toEqual([]);
  } finally { await release(page); }
});

test.describe('phone cabin navigation', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 568 }, deviceScaleFactor: 1 });
  villaRegression('a touch passenger changes a live SUV route at the terminal, crosses the opening gate, alights at the airport and takes over the return', async ({ page }) => {
    test.setTimeout(90_000); const errors: string[] = []; page.on('pageerror', e => errors.push(e.message)); await mount(page, 'suv');
    try {
      await board(page, 'suv', true); await keyframe(page, 'suv-cabin');
      const nav = page.locator('button[data-villa-road-nav]'); await nav.tap();
      const controls = page.locator('[data-villa-car-navigation]'); await expect(controls).toBeVisible();
      for (const [width, height] of [[320, 568], [568, 320], [320, 568]]) {
        if (page.viewportSize()?.width !== width) {
          await page.setViewportSize({ width, height });
          await page.evaluate(() => (window as any).journey.g.setViewport({ width: innerWidth, height: innerHeight, dpr: 1, safeArea: { top: 0, right: 0, bottom: 0, left: 0 } }));
        }
        expect(await controls.evaluate(el => {
          const c = el.closest('.vt-content')!; return c.scrollWidth <= c.clientWidth + 1 &&
            Array.from(el.querySelectorAll('button[data-villa-car-route]')).filter(b => { const r = b.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; }).length === 3;
        }), `native route targets at ${width}×${height}`).toBe(true);
      }
      await useRoute(page, 'estate', 'touch'); const first = await ride(page, 'suv', 'east-leg'); onSurvey(first.samples);
      await page.locator('button[data-villa-use]').tap(); // A moving passenger cannot step onto the roadway.
      expect(await page.evaluate(() => { const f = (window as any).journey; f.tick(); f.checkSeat('suv');
        return [f.g.state.roadTour.active, Math.abs(f.rig('suv').door.rotation.y), f.g.exitCarAt === Infinity]; })).toEqual([true, 0, true]);
      // The active cabin shortcut means Take over. Use the separate Terminal HUD button to actually change course.
      const pt = await page.evaluate(() => {
        const f = (window as any).journey; f.draw(); const c = f.g.canvas, b = JSON.parse(c.dataset.villaButtons).find((b: {id:string}) => b.id === 'terminal'), r = c.getBoundingClientRect();
        return { x: r.x + (b.x + b.w / 2) * r.width / f.g.width, y: r.y + (b.y + b.h / 2) * r.height / f.g.height };
      });
      await page.touchscreen.tap(pt.x, pt.y); await page.locator('[data-villa-terminal-tab="vehicles"]').tap();
      await expect(page.locator('[data-villa-car-takeover]')).toBeVisible(); await useRoute(page, 'airport', 'touch');
      const approach = await ride(page, 'suv', 'gate'); await keyframe(page, 'suv-south-gate');
      const country = await ride(page, 'suv', 'arrived'); onSurvey([...approach.samples, ...country.samples]);
      expect(first.gateClosed && approach.gateOpening && country.gatePass && country.gateClosed).toBe(true);
      expect(country.travelled).toBeGreaterThan(1070); expect(country.turns).toBeGreaterThan(20);
      // Survey tangents point gate → terminal (+X through the vales, then north), independent of the driver's planned points.
      for (const x of [300, 550, 820]) {
        const p = country.samples.reduce((a, b) => Math.abs(a.x - x) < Math.abs(b.x - x) ? a : b);
        const station = VILLA_AIRPORT_APPROACH_STATIONS.reduce((a, b) => Math.hypot(a.x-p.x,a.z-p.z) < Math.hypot(b.x-p.x,b.z-p.z) ? a : b);
        expect(Math.abs(p.x - x)).toBeLessThan(3); expect(-station.nz * Math.sin(p.yaw) + station.nx * Math.cos(p.yaw)).toBeGreaterThan(.9);
      }
      expect(country.samples.some(p => Math.abs(p.x - head.x) < 7 && p.z > 98 && p.z < 114 && Math.cos(p.yaw) < -.85)).toBe(true);
      expect(Math.hypot(country.end.x - head.x, country.end.z - head.z)).toBeLessThan(head.radius); expect(Math.sin(country.end.yaw)).toBeLessThan(-.8);
      await keyframe(page, 'suv-terminal-stop'); await exit(page, 'suv', true); await expect(page.locator('#tour-canvas')).toHaveAttribute('data-villa-room', 'airport-terminal');
      await board(page, 'suv', true); await page.evaluate(() => (window as any).journey.draw()); await nav.tap(); await useRoute(page, 'garage', 'touch');
      const inbound = await ride(page, 'suv', 'leaving-terminal'); expect(Math.cos(inbound.end.yaw)).toBeGreaterThan(.8);
      // A genuine held mobile stick must take the wheel, not walk the avatar out of the SUV.
      const input = await page.context().newCDPSession(page); const finger = { id: 4, x: 64, y: 483 };
      try {
        await input.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [finger] });
        await input.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...finger, x: finger.x + 36, y: finger.y - 24 }] });
        const manual = await page.evaluate(() => { const f = (window as any).journey, v = f.state('suv'), before = v.distance;
          f.tick(6); f.checkSeat('suv'); return { active: f.g.state.roadTour.active, moved: v.distance - before, wheel: f.rig('suv').wheel.rotation.z, collisions: v.collisions }; });
        expect(manual.active).toBe(false); expect(manual.moved).toBeGreaterThan(.1); expect(manual.wheel).toBeGreaterThan(.15); expect(manual.collisions).toBe(0);
      } finally { await input.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await input.detach(); }
      // The same native cabin target opens routes in manual mode, but takes over directly during a trip.
      await nav.tap(); await useRoute(page, 'garage', 'touch'); await page.evaluate(() => { const f = (window as any).journey; f.tick(3); f.draw(); });
      await nav.tap(); await expect(terminal(page)).toBeHidden();
      expect(await page.evaluate(() => { const f = (window as any).journey; f.checkSeat('suv');
        return [f.g.state.roadTour.active, f.g.state.roadTour.phase, f.state('suv').speed > 0]; })).toEqual([false, 'cancelled', true]);
      expect(errors).toEqual([]);
    } finally { await release(page); }
  });
});
