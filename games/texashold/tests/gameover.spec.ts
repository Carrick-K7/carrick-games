import { test } from '@playwright/test';
import { runInputExercise } from '../../../tests/support/gameover';
import { inputProfile } from './gameover.fixture';

test('texashold: native A and Enter settle one live hand without losing chips from the table', async ({ page }) => {
  await page.goto('/#/texashold');
  await runInputExercise(page, inputProfile);
});
