import { test } from '@playwright/test';
import { runGameover } from '../../../tests/support/gameover';
import { gameoverProfile as profile, restartGameover } from './gameover.fixture';

test(`${profile.id}: reaches game over and restarts cleanly`, async ({ page }) => {
  await runGameover(page, profile, restartGameover);
});
