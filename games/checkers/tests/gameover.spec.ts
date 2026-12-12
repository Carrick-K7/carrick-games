import { test } from '@playwright/test';
import { runInputExercise } from '../../../tests/support/gameover';
import { inputProfile } from './gameover.fixture';

test('checkers: a legal opening click pair moves a piece and the AI replies', async ({ page }) => {
  await page.goto('/#/checkers');
  await runInputExercise(page, inputProfile);
});
