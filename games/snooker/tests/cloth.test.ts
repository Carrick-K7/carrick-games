import assert from 'node:assert/strict';
import { it } from 'vitest';
import { DT, World, SnookerGame, newBall, powerGuide, type ClothPace } from '../src/engine';
import { CLOTH, ROLL_DECELERATION } from '../src/physics';
import observations from './break-observations.json';

function median(values: number[]) {
  const ordered = [...values].sort((a, b) => a - b);
  const mid = Math.floor(ordered.length / 2);
  return (ordered[mid] + ordered[ordered.length - 1 - mid]) / 2;
}

// For a free roll ending at rest, sqrt(2 * distance) = sqrt(a) * (stopTime - t).
// This difference cancels the unknown stop time, including a constant clock
// offset. Use one median per stroke so long televised rolls get no extra weight.
function estimate(samples: typeof observations) {
  return samples.flatMap(({ path, rest }) => {
    if (!rest) return [];
    const tail = path
      .map(([ms, x, y]) => ({ ms, distance: Math.hypot(x - rest[0], y - rest[1]) / 1000 }))
      .filter(({ distance }) => distance >= 0.013)
      .slice(-6);
    if (tail.length < 4 || tail.at(-1)!.ms - tail[0].ms < 1000) return [];
    const slopes = tail.flatMap((a) =>
      tail
        .filter((b) => b.ms - a.ms >= 600)
        .map((b) => ((Math.sqrt(2 * a.distance) - Math.sqrt(2 * b.distance)) * 1000) / (b.ms - a.ms)),
    );
    const slope = median(slopes);
    return slope > 0 ? [slope * slope] : [];
  });
}

it('recovers the same fast cloth pace on either side of the split without consulting simulated positions', () => {
  const before = estimate(observations.slice(0, 13));
  const after = estimate(observations.slice(13));
  assert.deepEqual([before.length, after.length], [11, 21]);
  for (const rolls of [before, after]) {
    assert.equal(Math.round(median(rolls) * 1000) / 1000, ROLL_DECELERATION.fast);
  }
});

it('keeps two simultaneous tables independent and agrees with the free rolling stopping distance', () => {
  const tables = (['standard', 'fast'] as const).map((pace) => {
    const b = newBall(0, 0, { x: 0.6, y: 0.8 });
    b.rx = b.vx = 0.5;
    return new World([b], pace);
  });
  for (let i = 0; i < 7 / DT; i++) tables.forEach((world) => world.tick());
  for (const world of tables) {
    assert.equal(world.moving(), false);
    const expected = 0.5 ** 2 / (2 * world.rollDeceleration * (1 - CLOTH.nap));
    assert.ok(Math.abs(world.balls[0].x - 0.6 - expected) < 0.5 * DT);
  }
  assert.ok(tables[1].balls[0].x - tables[0].balls[0].x > 0.5);
});

it('predicts the same reach as a live shot with the selected cloth in both modes', () => {
  function check(pace: ClothPace) {
    for (const mode of ['practice', 'ai'] as const) {
      const game = new SnookerGame(mode, pace);
      game.reset(mode);
      game.hand = false;
      game.world.balls = [newBall(0, 0, { x: 0.6, y: 0.8 }), newBall(8, 1, { x: 1.4, y: 0.8 })];
      const spin = { x: 0, y: 0 };
      const forecast = powerGuide(game.balls, 0, 15, spin, 100, 0, game.world.pace);
      assert.equal(forecast.ball?.id, pace === 'fast' ? 8 : undefined);
      assert.ok(game.shoot(0, 15, spin));
      for (let i = 0; i < 2400 && game.status === 'moving'; i++) game.tick();
      assert.equal(game.world.first[0], forecast.ball?.id);
    }
  }
  check('fast');
  check('standard');
});
