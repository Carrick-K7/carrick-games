import { expect, test } from '@playwright/test';
import { gameModuleUrl } from '../../../tests/support/releases';
import { villaRegression } from './villaBrowserCases';
import { boardRoadCar, chooseRoadRoute, draw, leaveRoadCar, mountWitness, releaseWitness, rideTo, roadCars, surveyRoad, tick, viewport, type RoadCar } from './executiveCockpitWitness';
import { captureCockpitEvidence, COCKPIT_VIEWPORTS, type CockpitShot } from './villaCockpitEvidence';

/** Evidence frames are written next to the run when the owner asks for them. */
const EVIDENCE = process.env.VILLA_COCKPIT_EVIDENCE_DIR || null;

/** The physical readouts must fill at least this share of the screen height. A
 * seven-segment digit and a gear letter have to be readable at a glance, not
 * merely present: the pre-fix pickup measured 4.6 % and its gear 4.6 %. */
const INK_MIN_SHARE = .05;
/** The forward road band between the horizon and the first piece of the car's
 * own furniture in the driver's line. The pre-fix sedan measured 10.1 % of the
 * screen and the pre-fix SUV 12.5 %: the dashboard and the instrument binnacle
 * ate the road. */
const ROAD_BAND_MIN_SHARE = .13;
/** Eighteen real road-surface points, 10-56 m ahead. The cabin may cut at most
 * the two extreme near-lateral verge points. */
const ROAD_GRID_MIN = 16;

function check(shot: CockpitShot) {
  const { survey } = shot, W = survey.size[0], H = survey.size[1];
  for (const [kind, ink] of [['speed', survey.speed], ['gear', survey.gear]] as const) {
    expect(ink, `${shot.car} ${shot.viewport} ${shot.phase}: no physical ${kind}`).toBeTruthy();
    expect(ink!.clear, `${shot.car} ${shot.viewport} ${shot.phase} ${kind}: ${JSON.stringify(ink)}`).toBeGreaterThanOrEqual(.95);
    expect(ink!.height, `${shot.car} ${shot.viewport} ${shot.phase} ${kind} is only ${ink!.height.toFixed(1)} px tall`).toBeGreaterThanOrEqual(H * INK_MIN_SHARE);
    const [x, y, X, Y] = ink!.box;
    expect(Math.min(x, y, W - X, H - Y), `${shot.car} ${shot.viewport} ${shot.phase} ${kind} runs off the screen`).toBeGreaterThan(1);
    // No part of the steering wheel, the binnacle or the cabin may hide a readout.
    expect(Object.keys(ink!.reasons).filter(k => /steering|cabin|instrument|wheel/i.test(k)),
      `${shot.car} ${shot.viewport} ${shot.phase} ${kind} is hidden by the interior`).toEqual([]);
  }
  expect(survey.gear!.literal).toBe(survey.pose.handbrake ? 'P' : survey.pose.speed < -.05 ? 'R' : 'D');
  expect(survey.speed!.literal).toBe(String(Math.round(Math.abs(survey.pose.speed) * 3.6)));
  // The road ahead: a real band of it, and no cabin geometry over the lane.
  expect(survey.roadBand.px, `${shot.car} ${shot.viewport} ${shot.phase}: only ${survey.roadBand.px.toFixed(1)} px of road`).toBeGreaterThanOrEqual(H * ROAD_BAND_MIN_SHARE);
  expect(survey.roadGrid.cockpitClear, `${shot.car} ${shot.viewport} ${shot.phase}: the cabin covers the lane`).toBeGreaterThanOrEqual(ROAD_GRID_MIN);
  // The lane ahead: no part of the car's own furniture may lie over it. The game's
  // own HUD panel and touch buttons sit over the lane in a 320 px tall window, so
  // the HUD is reported and never counted as the cabin.
  expect(survey.roadBlocked.filter(b => b !== null && b !== 'HUD'),
    `${shot.car} ${shot.viewport} ${shot.phase}: the cabin covers the lane: ${JSON.stringify(survey.roadBlocked)}`).toEqual([]);
  if (H > 320) expect(survey.roadClear, `${shot.car} ${shot.viewport} ${shot.phase}: blocked targets at 12, 20, 32 m: ${JSON.stringify(survey.roadBlocked)}`).toBeGreaterThanOrEqual(6);
  // The touch controls may not lie over the steering wheel. In portrait the
  // wheel fills the lower band of the screen, so every control - the painted
  // buttons, the Exit circle and the stick - has to sit clear of it.
  for (const control of survey.wheelCover)
    expect(control.cover, `${shot.car} ${shot.viewport} ${shot.phase}: the ${control.id} control covers the steering wheel`).toBe(0);
}

test.describe('the real first-person cockpit of the three road vehicles', () => {
  test.describe('desktop', () => {
    test.use({ viewport: { width: 1600, height: 1000 }, hasTouch: false, isMobile: false, deviceScaleFactor: 1 });
    villaRegression('keeps the instruments and the forward lane clear at 1600x1000', async ({ page }) => {
      test.setTimeout(300_000);
      const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
      await mountWitness(page, gameModuleUrl('villa'));
      try {
        for (const car of roadCars) {
          const shots = await captureCockpitEvidence(page, car, false, EVIDENCE ? `${EVIDENCE}/desktop` : null);
          for (const shot of shots) check(shot);
          // The same driving moment, seen upright and then on its side: the layout
          // rotates, the car and the readouts do not.
          const upright = shots.find(s => s.viewport === 'phone-portrait' && s.phase === 'manual')!;
          const rotated = shots.find(s => s.viewport === 'phone-landscape' && s.phase === 'manual')!;
          expect(rotated.survey.pose).toEqual(upright.survey.pose);
          expect(rotated.survey.camera.world.map(n => Math.round(n * 1000))).toEqual(upright.survey.camera.world.map(n => Math.round(n * 1000)));
        }
        expect(errors).toEqual([]);
      } finally { await releaseWitness(page); }
    });
  });
  test.describe('phone', () => {
    test.use({ viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    villaRegression('keeps the instruments and the forward lane clear in portrait and in landscape', async ({ page }) => {
      test.setTimeout(300_000);
      const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
      await mountWitness(page, gameModuleUrl('villa'));
      try {
        for (const car of roadCars) {
          const shots = await captureCockpitEvidence(page, car, true, EVIDENCE ? `${EVIDENCE}/phone` : null, COCKPIT_VIEWPORTS.slice(1));
          for (const shot of shots) check(shot);
          const upright = shots.find(s => s.viewport === 'phone-portrait' && s.phase === 'manual')!;
          const rotated = shots.find(s => s.viewport === 'phone-landscape' && s.phase === 'manual')!;
          expect(rotated.survey.pose).toEqual(upright.survey.pose);
        }
        expect(errors).toEqual([]);
      } finally { await releaseWitness(page); }
    });
  });
  test('the three-car road tour still drives itself to the private apron and back to its own bay', async ({ page }) => {
    test.setTimeout(300_000);
    const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
    await mountWitness(page, gameModuleUrl('villa'));
    try {
      for (const car of roadCars) {
        await boardRoadCar(page, car, false);
        await chooseRoadRoute(page, 'airport', false);
        const trip = await rideTo(page, car, 'arrived');
        expect(trip.distance, `${car} did not reach the private apron`).toBeGreaterThan(85);
        expect(trip.speed).toBe(0);
        await chooseRoadRoute(page, 'garage', false);
        const home = await rideTo(page, car, 'arrived');
        expect(home.speed).toBe(0);
        await leaveRoadCar(page, car, false);
      }
      expect(errors).toEqual([]);
    } finally { await releaseWitness(page); }
  });
});
