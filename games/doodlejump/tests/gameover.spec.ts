import { test } from '@playwright/test';
import { runInputExercise } from '../../../tests/support/gameover';
import { inputProfile } from './gameover.fixture';

test('doodlejump: the HUD keeps rendering through idle play and a canvas click', async ({ page }) => {
  await page.goto('/#/doodlejump');
  await runInputExercise(page, inputProfile);
});
