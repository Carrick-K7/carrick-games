import { SnookerGame, planAI } from './engine';
import type { Position } from './planner';

self.onmessage = ({ data }: MessageEvent<Position>) => {
  const game = new SnookerGame();
  game.restore(data.snapshot);
  game.difficulty = data.difficulty;
  self.postMessage(planAI(game));
};
