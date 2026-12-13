import { expect } from '@playwright/test';
import { frameLabels, type GameProfile } from '../../../tests/support/gameover';

// The opening ball breaks one brick and misses the stationary paddle.
export const gameoverProfile: GameProfile = {
  id: 'breakout', timeout: 15_000, expectScore: true, tone: 'danger', score: 10,
  async afterRestart(page) {
    expect((await frameLabels(page)).map(label => label.text)).toContainEqual(expect.stringMatching(/^(BRICKS|砖块) 24$/));
  },
};
