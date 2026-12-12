import { expect, it } from 'vitest';
import type { GameHost } from '@carrick/game-sdk/game';
import { PongGame } from '../src/pong';

it('a missed ball scores once and serves again until the seventh point ends the round', () => {
  const canvas = { dataset: {}, style: {}, getContext: () => ({ setTransform() {} }) } as unknown as HTMLCanvasElement;
  const host: GameHost = { canvas, logicalWidth: 600, logicalHeight: 400, reportScore() {},
    isDarkTheme: () => false, isZhLang: () => false, isPixelMode: () => false,
    getRecord: () => null, requestShellRender() {} };
  const game = new PongGame(host);
  game.init();
  for (let point = 1; point <= 7; point++) {
    Object.assign(game, { ballX: 0, ballY: 90, ballDx: -260, ballDy: 0 });
    game.update(1 / 30);
    expect(game['aiScore']).toBe(point);
    expect(game['gameOver']).toBe(point === 7);
    if (point < 7) expect([game['ballX'], game['ballY']]).toEqual([300, 200]);
  }
  game.update(1 / 30);
  expect(game['aiScore']).toBe(7);
  expect(game['winner']).toBe('ai');
  game.init();
  expect(game['aiScore']).toBe(0);
  expect(game['gameOver']).toBe(false);
});
