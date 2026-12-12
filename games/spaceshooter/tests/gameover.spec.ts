import { test } from '@playwright/test';
import { runInputExercise } from '../../../tests/support/gameover';
import { inputProfile } from './gameover.fixture';

test('spaceshooter: the HUD keeps rendering through idle play and a canvas click', async ({ page }) => {
  await page.goto('/#/spaceshooter');
  await runInputExercise(page, inputProfile);
});
