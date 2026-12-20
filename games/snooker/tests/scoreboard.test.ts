import assert from 'node:assert/strict';
import { it } from 'vitest';
import { SnookerGame } from '../src/engine';
import { scoreboard } from '../src/scoreboard';

it('separates the live frame, the match at the table and the eventual result', () => {
  const game = new SnookerGame('ai');
  game.scores = [73, 0];
  game.break = 73;
  const current = scoreboard(game, true, true);
  assert.deepEqual(current.names, ['罗尼·奥沙利文', '米克·普莱斯']);
  assert.deepEqual(current.points, [73, 0]);
  assert.equal(current.frames, '8 (19) 5');
  assert.equal(current.run, '单杆 73');
  assert.equal(current.result, '全场 10–6');
  assert.equal(current.event, '1997 世锦赛首轮 · 第 14 局');
  const live = scoreboard(game, true);
  assert.equal(live.frames, '');
  assert.equal(live.result, '');
  assert.equal(live.event, '第 1 局');
  assert.deepEqual(live.names, ['你', '电脑']);
  assert.deepEqual(game.scores, [73, 0]);
});

it('shows the highest run beside practice points in both languages', () => {
  const game = new SnookerGame('practice');
  game.scores = [60, 0];
  game.highest[0] = 42;
  assert.deepEqual(scoreboard(game, false).points, [60, 42]);
  assert.deepEqual(scoreboard(game, false).names, ['Score', 'Best']);
  assert.deepEqual(scoreboard(game, true).names, ['得分', '最高']);
});
