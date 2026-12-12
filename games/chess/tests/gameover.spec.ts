import { test } from '@playwright/test';
import { runInputExercise } from '../../../tests/support/gameover';
import { inputProfile } from './gameover.fixture';

test('chess: two pawn drags return control to the player after each reply', async ({ page }) => {
  await page.goto('/#/chess');
  await runInputExercise(page, inputProfile);
});
