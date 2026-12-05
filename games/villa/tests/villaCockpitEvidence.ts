import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { boardRoadCar, chooseRoadRoute, draw, leaveRoadCar, rideTo, surveyRoad, tick, viewport, type RoadCar } from './executiveCockpitWitness';

/** The three real viewports the owner plays in: a desktop window, a phone held
 * upright and the same phone turned on its side. Nothing is scaled or cropped. */
export const COCKPIT_VIEWPORTS = [
  { name: 'desktop', width: 1600, height: 1000 },
  { name: 'phone-portrait', width: 320, height: 568 },
  { name: 'phone-landscape', width: 568, height: 320 },
] as const;

export type CockpitViewport = (typeof COCKPIT_VIEWPORTS)[number];
export type CockpitPhase = 'rest' | 'driving' | 'manual';

export interface CockpitShot {
  car: RoadCar;
  viewport: string;
  phase: CockpitPhase;
  file: string;
  survey: Awaited<ReturnType<typeof surveyRoad>>;
}

/** Board through the real driver-door Use action, then photograph the ACTUAL
 * submitted first-person frame at every real viewport, at rest, under the
 * game's own road tour and under real held keys. The seat, pose, look vector
 * and camera are never assigned: the only writes are the game's own key
 * presses, its own route chooser and its own reset button. */
export async function captureCockpitEvidence(page: Page, car: RoadCar, touch: boolean,
  outDir: string | null, viewports: readonly CockpitViewport[] = COCKPIT_VIEWPORTS): Promise<CockpitShot[]> {
  if (outDir) await mkdir(outDir, { recursive: true });
  const shots: CockpitShot[] = [];
  const shoot = async (phase: CockpitPhase, v: CockpitViewport) => {
    await viewport(page, v.width, v.height);
    await draw(page);
    const survey = await surveyRoad(page, car);
    let file = '';
    if (outDir) {
      file = join(outDir, `${car}-${v.name}-${phase}.png`);
      await page.screenshot({ path: file });
    }
    shots.push({ car, viewport: v.name, phase, file, survey });
  };
  await boardRoadCar(page, car, touch);
  for (const v of viewports) await shoot('rest', v);
  // The game's own road tour puts the car on the estate road at a real curve.
  await chooseRoadRoute(page, 'estate', touch);
  await rideTo(page, car, 'bend');
  for (const v of viewports) await shoot('driving', v);
  // A held key then takes the wheel, so the next frame is one the player
  // actually drives rather than a posed view.
  await page.keyboard.down('w');
  try { await tick(page, 14); } finally { await page.keyboard.up('w'); }
  for (const v of viewports) await shoot('manual', v);
  // The game's own reset returns the car to its bay, so a parked car can never
  // stand in the next vehicle's lane.
  await page.keyboard.press('r');
  await tick(page, 4);
  await leaveRoadCar(page, car, touch);
  if (outDir) await writeFile(join(outDir, `${car}.json`), JSON.stringify(shots, null, 2));
  return shots;
}
