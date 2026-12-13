import type { GameProfile } from '../../../tests/support/gameover';

// With no jump the first fall ends before a pipe can score.
export const gameoverProfile: GameProfile = {
  id: 'flappybird', timeout: 15_000, expectScore: true, tone: 'danger', score: 0,
  afterRestart: page => page.keyboard.press('Space'),
};
