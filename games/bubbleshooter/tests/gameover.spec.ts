import { test } from '@playwright/test';
import { runInputExercise } from '../../../tests/support/gameover';
import { inputProfile } from './gameover.fixture';

test('bubbleshooter: Space advances the row counter and rapid input stays playable', async ({ page }) => {
  await runInputExercise(page, inputProfile);
});
