import { villaRegression } from './villaBrowserCases';
import { test, expect } from '@playwright/test';
import { gameModuleUrl } from '../../../tests/support/releases';
import { openVillaFixturePage } from './villaBrowserHost';
import { VILLA_CAR } from '../src/villaActivities';
import { VILLA_ESTATE_BOUNDS } from '../src/villaEstateLayout';

const villaUrl = () => gameModuleUrl('villa');

villaRegression('villa sedan drives onto the scenic road, turns, safely exits at an angle and continues around the bend', async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await openVillaFixturePage(page);
  const result = await page.evaluate(async ([url, carExit]: [string, { x: number; z: number }]) => {
    const { VillaGame } = await import(url);
    const canvas = document.createElement('canvas'); document.body.append(canvas);
    let scores = 0;
    const game = new VillaGame({ canvas, logicalWidth: 1120, logicalHeight: 700, isDarkTheme: () => false, isZhLang: () => false, isPixelMode: () => false, getRecord: () => null, reportScore: () => scores++, requestShellRender: () => {} }) as any;
    game.prepare(); game.start(); cancelAnimationFrame(game.animationId);
    const key = (key: string, down = true) => game.handleInput(new KeyboardEvent(down ? 'keydown' : 'keyup', { key }));
    const tick = (n: number) => { for (let i = 0; i < n; i++) game.update(.05); };
    const walk = (x: number, z: number) => {
      for (const axis of ['x', 'z']) {
        const target = axis === 'x' ? x : z; let budget = 600;
        while (Math.abs(game.position[axis] - target) > .005 && budget-- > 0) {
          const diff = target - game.position[axis]; game.yaw = axis === 'x' ? (diff > 0 ? -Math.PI / 2 : Math.PI / 2) : (diff > 0 ? Math.PI : 0);
          key('w'); game.update(Math.min(.05, Math.abs(diff) / 2.75)); key('w', false);
        }
        if (budget <= 0) throw new Error('Walking blocked: ' + JSON.stringify(game.position));
      }
    };
    const cruise = () => { key('w'); key(' ', game.state.driving.speed > 2.6); tick(1); };
    const until = (condition: () => boolean, max = 900) => { while (!condition() && max-- > 0) cruise(); if (max <= 0) throw new Error('Drive blocked: ' + JSON.stringify(game.state.driving)); };
    const stop = () => { key('w', false); key('d', false); key('a', false); key(' '); tick(24); key(' ', false); };
    // Enter through the middle of the sedan's own bay door, then step across to
    // the driver's standing exit; the exit anchor sits just outside the door span.
    // The snooker/lounge wall came down for z<1, so the crossing sits in that band.
    key('h'); walk(0, 0.9); walk(carExit.x, 0.9); walk(carExit.x, 1.5); walk(carExit.x, carExit.z);
    key('e'); // One action opens, automatically boards, then closes the door.
    // Wait for the seat rather than a fixed number of frames: a blocked door
    // swing legitimately inserts a step-back before it opens.
    for (let i = 0; i < 200 && game.state.seated !== 'car'; i++) game.update(.05);
    if (game.state.seated !== 'car') throw new Error('The driver must board through the widened arc, at ' + JSON.stringify(game.position));
    const seated = game.state.seated;
    until(() => game.state.driving.z > 29);
    const reachedCourse = game.state.driving.z, room = canvas.dataset.villaRoom;
    key('e'); key('q');
    const movingDoorSafe = game.state.seated === 'car' && !game.state.carDoorOpen && game.exitCarAt === Infinity;
    key('c'); const noCarCrouch = !game.motion.crouched;
    game.look(50, 0, .0023); const relativeLook = game.yaw - Math.PI - game.state.driving.yaw;
    until(() => game.state.driving.z >= 41.8);
    key('d'); until(() => game.state.driving.yaw <= -.72, 200); stop();
    const angle = game.state.driving.yaw;
    const lookFollowsBody = Math.abs((game.yaw - Math.PI - game.state.driving.yaw) - relativeLook) < 1e-6;
    const parked = { x: game.state.driving.x, z: game.state.driving.z, yaw: angle };
    key('e'); tick(40); const angledExit = game.state.seated === null && !game.state.carDoorOpen;
    const exit = { ...game.position };
    walk(exit.x + Math.cos(angle) * .5, exit.z - Math.sin(angle) * .5); walk(exit.x, exit.z);
    key('e'); tick(40); const reentered = game.state.seated;
    key('d'); until(() => game.state.driving.yaw <= -1.48, 240); key('d', false);
    until(() => game.state.driving.x <= 9.2, 240); stop();
    const bend = { x: game.state.driving.x, yaw: game.state.driving.yaw };
    const road = game.scene.scene.getObjectByName('villa-driving-course').userData;
    const noExamState = ['progress', 'reverseParked', 'parallelParked', 'sCheckpoint', 'cornerCheckpoint'].every(k => !(k in game.state.driving));
    const vehicle = game.scene.scene.getObjectByName('villa-vehicle');
    const poseSynced = Math.abs(vehicle.position.x - game.state.driving.x) < 1e-9 && Math.abs(vehicle.position.z - game.state.driving.z) < 1e-9 && Math.abs(vehicle.rotation.y - game.state.driving.yaw) < 1e-9;
    game.scene.softwareInputFrames = 0; game.scene.lastDrawAt = -Infinity; game.renderFrame(); const image = canvas.toDataURL();
    // Seated, the camera follows the sampled terrain height under the car
    // (the southern road is no longer pinned to y=0).
    const stopped = game.state.driving.speed === 0 && game.position.y < .15
      && Math.abs(game.position.y - game.eyeY) < 1e-9 && game.motion.offset === 0;
    key('r'); tick(30); const reset = { x: game.state.driving.x, z: game.state.driving.z, speed: game.state.driving.speed, seated: game.state.seated };
    key('w'); tick(16); game.clearInput(); tick(30); const blurStops = game.state.driving.speed === 0;
    key('h'); const home = { seat: game.state.seated, speed: game.state.driving.speed, z: game.position.z };
    game.destroy(); const cleaned = !Object.keys(canvas.dataset).some(k => k.startsWith('villa')); canvas.remove();
    return { seated, reachedCourse, room, movingDoorSafe, noCarCrouch, angle, lookFollowsBody, parked, angledExit, reentered, bend, road, noExamState, poseSynced, stopped, reset, blurStops, home, scores, cleaned, image };
  }, [villaUrl(), VILLA_CAR.exit] as const);
  expect(result.seated).toBe('car'); expect(result.reachedCourse).toBeGreaterThan(29); expect(result.room).toBe('driving-course');
  expect(result.movingDoorSafe).toBe(true); expect(result.noCarCrouch).toBe(true); expect(Math.abs(result.angle)).toBeGreaterThan(.7); expect(Math.abs(result.angle)).toBeLessThan(1.1);
  expect(result.lookFollowsBody).toBe(true); expect(result.angledExit).toBe(true); expect(result.reentered).toBe('car');
  expect(result.bend.x).toBeLessThanOrEqual(9.2); expect(result.bend.yaw).toBeLessThanOrEqual(-1.48);
  expect(result.road).toMatchObject({ kind: 'scenic-loop', examination: false }); expect(result.noExamState).toBe(true);
  expect(result.poseSynced).toBe(true); expect(result.stopped).toBe(true);
  expect(result.reset).toEqual({ x: VILLA_CAR.center.x, z: VILLA_CAR.center.z, speed: 0, seated: 'car' }); expect(result.blurStops).toBe(true);
  expect(result.home).toEqual({ seat: null, speed: 0, z: 11.5 }); expect(result.cleaned).toBe(true); expect(result.scores).toBe(0); expect(errors).toEqual([]);
  await test.info().attach('scenic-driving-cockpit', { body: Buffer.from(result.image.split(',')[1], 'base64'), contentType: 'image/png' });
});

villaRegression('villa rejects an exit across the garage wall and stops at the rendered garden fence', async ({ page }) => {
  await openVillaFixturePage(page);
  const result = await page.evaluate(async ([url, car, bounds] : [string, { center: { x: number; z: number } }, { maxX: number }]) => {
    const { VillaGame } = await import(url); const canvas = document.createElement('canvas'); document.body.append(canvas);
    const game = new VillaGame({ canvas, logicalWidth: 1120, logicalHeight: 700, isDarkTheme: () => false, isZhLang: () => false, isPixelMode: () => false, getRecord: () => null, reportScore: () => {}, requestShellRender: () => {} }) as any;
    game.prepare(); game.start(); cancelAnimationFrame(game.animationId);
    const key = (key: string, down = true) => game.handleInput(new KeyboardEvent(down ? 'keydown' : 'keyup', { key }));
    const tick = (n: number) => { for (let i = 0; i < n; i++) game.update(.05); };
    // Deliberate collision-fixture placement: both real standing candidates are
    // obstructed, so no safe exit exists and the car must refuse to open.
    // Two metres east of the sedan's bay, so the east wall is the only obstacle.
    Object.assign(game.state.driving, { x: car.center.x + 2.3, z: -.8, yaw: 0, speed: 0, steering: 0 });
    game.enterCarAt = game.exitCarAt = game.closeCarAt = Infinity;
    game.state.seated = 'car'; game.position = { x: car.center.x + 2.73, y: 0, z: -.75 }; game.yaw = Math.PI;
    game.scene.updateActivities(game.time, game.state);
    const wall = { minX: car.center.x - .7, maxX: car.center.x + 5.3, minZ: -1.15, maxZ: -.15, minY: 0, maxY: 2 };
    game.scene.colliders.push(wall); game.scene.drivingObstacles.push(wall);
    key('e'); key('q'); tick(30);
    const rejectsWallExit = game.state.seated === 'car' && !game.state.carDoorOpen && game.exitCarAt === Infinity;
    // The new apron road crosses the east fence at z=13. Check both
    // the usable drive and the first uninterrupted fence run south of it.
    const eastbound = (z: number) => {
      Object.assign(game.state.driving, { x: bounds.maxX - 22, z, yaw: Math.PI / 2, speed: 0, steering: 0, contact: false });
      game.yaw = Math.PI * 1.5; game.scene.updateActivities(game.time, game.state);
      key('w'); tick(120); key('w', false);
      const { x, contact, speed } = game.state.driving;
      return { x, contact, speed };
    };
    const drive = eastbound(13), fence = eastbound(24);
    game.destroy(); canvas.remove(); return { rejectsWallExit, drive, fence };
  }, [villaUrl(), VILLA_CAR, VILLA_ESTATE_BOUNDS] as const);
  expect(result.rejectsWallExit).toBe(true);
  expect(result.drive.x).toBeGreaterThan(VILLA_ESTATE_BOUNDS.maxX + 5);
  expect(result.drive.contact).toBe(false);
  expect(result.fence.x).toBeGreaterThan(VILLA_ESTATE_BOUNDS.maxX - 3.5);
  expect(result.fence.x).toBeLessThan(VILLA_ESTATE_BOUNDS.maxX);
  expect(result.fence.contact).toBe(true); expect(result.fence.speed).toBe(0);
});
