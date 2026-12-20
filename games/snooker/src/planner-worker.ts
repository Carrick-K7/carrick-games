import { SnookerGame, planAI } from './engine';
import type { Position } from './planner';

self.onmessage = ({ data }: MessageEvent<Position>) => {
  const game = new SnookerGame('ai', data.pace);
  game.restore(data.snapshot);
  game.difficulty = data.difficulty;
  self.postMessage(planAI(game));
};
