import { test } from '@playwright/test';
import { runInputExercise } from '../../../tests/support/gameover';
import { inputProfile } from './gameover.fixture';

test('2048: repeated arrow keys advance the live board', async ({ page }) => {
  await page.goto('/#/2048');
  await runInputExercise(page, inputProfile);
});
