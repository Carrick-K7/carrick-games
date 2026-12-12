import { test } from '@playwright/test';
import { runInputExercise } from '../../../tests/support/gameover';
import { inputProfile } from './gameover.fixture';

test('pong: the Up key moves the player paddle away from centre', async ({ page }) => {
  await page.goto('/#/pong');
  await runInputExercise(page, inputProfile);
});
