import { test } from '@playwright/test';
import { runInputExercise } from '../../../tests/support/gameover';
import { inputProfile } from './gameover.fixture';

test('iwanna: walking into the opening pit records a death without clearing the level', async ({ page }) => {
  await page.goto('/#/iwanna');
  await runInputExercise(page, inputProfile);
});
