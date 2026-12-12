import { test } from '@playwright/test';
import { runInputExercise } from '../../../tests/support/gameover';
import { inputProfile } from './gameover.fixture';

test('solitaire: a stock click draws a card before repeated tableau clicks', async ({ page }) => {
  await page.goto('/#/solitaire');
  await runInputExercise(page, inputProfile);
});
