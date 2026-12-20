import { it } from 'vitest';
import assert from 'node:assert/strict';
import { World, newBall, R, H, W, guide, SnookerGame, recommendShot, powerGuide, distance } from '../src/engine';

it('separates a hanger, a jaw rebound and a committed pot past the old 62 cm cutoff', () => {
  for (const [power, offset, expected] of [
    [27, 0, 'hanger'],
    [28, 0, 'pot'],
    [44, 0.004, 'pot'],
    [44, 0.005, 'rebound'],
    [44, -0.005, 'rebound'],
  ] as const) {
    const game = new SnookerGame('practice');
    game.world.balls = [newBall(0, 0, { x: W / 2, y: 1.54 }), newBall(8, 1, { x: W / 2, y: 1.08 })];
    const angle = -Math.PI / 2 + offset;
    const forecast = (length: number) => powerGuide(game.balls, angle, power, { x: 0, y: 0 }, length);
    assert.deepEqual(forecast(0), { segments: [], ghost: null, ball: null });
    const normal = forecast(100);
    const short = forecast(35);
    assert.deepEqual(short.outcome, normal.outcome);
    assert.deepEqual(forecast(500).outcome, normal.outcome);
    const travel = short.segments.filter((s) => s.kind === 'object').reduce((sum, s) => sum + distance(s.a, s.b), 0);
    assert.ok(travel > 0 && travel < 0.218);
    const outcome = normal.outcome;
    assert.ok(outcome);
    assert.ok(game.shoot(angle, power));
    for (let i = 0; i < 12000 && game.status === 'moving'; i++) game.tick();
    assert.equal(game.world.potted.includes(8), expected === 'pot');
    if (expected === 'pot') {
      assert.equal(outcome.kind, 'pot');
      assert.equal(outcome.pocket, 1);
    } else {
      assert.equal(outcome.kind, 'stop');
      assert.ok(distance(outcome.point, game.balls[1]) < 0.00001);
      assert.equal(outcome.nearPocket, expected === 'hanger' ? 1 : undefined);
      assert.equal(!!outcome.rebound, expected === 'rebound');
    }
  }
});

it('tracks the first object through a cannon without crediting the second ball’s pot to it', () => {
  const balls = [1.32, 0.93, 0.46].map((y, i) => newBall(i ? i + 7 : 0, i ? 1 : 0, { x: W / 2, y }));
  const angle = -Math.PI / 2,
    spin = { x: 0, y: 0 };
  const forecast = powerGuide(balls, angle, 40, spin, 100);
  const sim = new World(balls);
  sim.strike(angle, 40, spin);
  for (let i = 0; i < 12000 && sim.moving(); i++) sim.tick();
  assert.deepEqual(sim.potted, [9]);
  assert.equal(forecast.ball?.id, 8);
  assert.equal(forecast.outcome?.kind, 'stop');
  assert.ok(distance(forecast.outcome.point, balls[1]) < 0.00001);
});

it('aligns the predicted and actual thin cuts and keeps frozen balls on the table', () => {
  let worst = 0;
  for (const speed of [1, 2.5, 5.3])
    for (const offset of [-0.05, -0.045, -0.02, 0.02, 0.045, 0.05])
      for (const angle of [-0.0056, 0, 0.0056]) {
        const cue = newBall(0, 0, { x: 0.5, y: 0.8 }),
          ball = newBall(8, 1, { x: 1.5, y: 0.8 + offset });
        const prediction = guide([cue, ball], angle, 500),
          segment = prediction.segments.find((s) => s.kind === 'object');
        if (!segment) continue;
        const expected = Math.atan2(segment.b.y - segment.a.y, segment.b.x - segment.a.x);
        const world = new World([cue, ball]);
        cue.vx = cue.rx = Math.cos(angle) * speed;
        cue.vy = cue.ry = Math.sin(angle) * speed;
        let actual: number | undefined;
        world.onEvent = (e) => {
          if (e.type === 'ball' && actual === undefined) actual = Math.atan2(ball.vy, ball.vx);
        };
        for (let i = 0; i < 500 && actual === undefined; i++) world.tick();
        assert.ok(actual !== undefined);
        const error = Math.abs(Math.atan2(Math.sin(actual - expected), Math.cos(actual - expected)));
        worst = Math.max(worst, error);
        assert.ok(error < 1e-7, 'Object-ball departure matches the guide after fine angle changes');
      }
  for (const edge of ['top', 'bottom', 'left', 'right'])
    for (const speed of [0.5, 2, 4.1, 5.3]) {
      const points = [
        { x: 1, y: R * 3 + 0.0086 },
        { x: 1, y: R },
      ].map((p) =>
        edge === 'top'
          ? p
          : edge === 'bottom'
            ? { x: p.x, y: H - p.y }
            : edge === 'left'
              ? { x: p.y, y: p.x }
              : { x: W - p.y, y: p.x },
      );
      const cue = newBall(0, 0, points[0]),
        ball = newBall(8, 1, points[1]),
        world = new World([cue, ball]);
      const dx = ball.x - cue.x,
        dy = ball.y - cue.y,
        d = Math.hypot(dx, dy);
      cue.vx = cue.rx = (dx / d) * speed;
      cue.vy = cue.ry = (dy / d) * speed;
      for (let i = 0; i < 100; i++) {
        world.tick();
        for (const b of [cue, ball])
          assert.ok(
            b.x >= R - 1e-8 && b.x <= W - R + 1e-8 && b.y >= R - 1e-8 && b.y <= H - R + 1e-8,
            'A struck frozen ball never crosses a cushion face',
          );
      }
      assert.deepEqual(world.off, []);
    }
  const game = new SnookerGame('ai');
  game.hand = false;
  game.world.balls = [
    newBall(0, 0, { x: W / 2, y: 1.1 }),
    newBall(8, 1, { x: W / 2, y: 0.55 }),
    newBall(9, 1, { x: 3.1, y: 1.3 }),
    newBall(7, 7, { x: 0.5, y: 0.45 }),
    newBall(2, 2, { x: W / 2 + 0.4, y: 0.45 }),
  ];
  const red = recommendShot(game);
  assert.ok(red);
  assert.equal(red.ballId, 8);
  assert.equal(red.kind, 'pot');
  assert.equal(red.pocket, 1);
  game.phase = 'colour';
  assert.ok([2, 7].includes(recommendShot(game)!.ballId));
  game.phase = 'clear';
  game.clearValue = 2;
  assert.equal(recommendShot(game)!.ballId, 2);
  game.phase = 'red';
  game.freeAvailable = true;
  assert.ok([8, 9].includes(recommendShot(game)!.ballId), 'Unnominated colours cannot be treated as free balls');
  const a = recommendShot(game);
  game.difficulty = 'expert';
  assert.deepEqual(recommendShot(game), a, 'Camera choice is stable and independent of opponent difficulty');
  game.mode = 'practice';
  game.world.balls = game.balls.filter((b) => b.value !== 1);
  assert.ok(recommendShot(game), 'Practice can frame colours in arbitrary order');
  assert.equal(game.world.first.length, 0);
  assert.equal(game.shotCount, 0, 'Recommendation cannot strike or change the rules');
});

it('predicts spin and power on a separate world and follows the first contact', () => {
  const game = new SnookerGame('practice');
  game.world.balls = [newBall(0, 0, { x: W / 2, y: 1.2 }), newBall(8, 1, { x: W / 2, y: 0.4 })];
  const before = game.snapshot();
  const spin = { x: 0, y: 0.1 };
  const aim = -Math.PI / 2;
  let sounds = 0;
  game.world.onEvent = () => sounds++;
  const soft = powerGuide(game.balls, aim, 1, spin, 500);
  assert.equal(soft.ball, null);
  const firm = powerGuide(game.balls, aim, 55, spin, 500);
  assert.equal(firm.ball?.id, 8);
  assert.equal(firm.outcome?.kind, 'pot');
  assert.equal(sounds, 0);
  assert.deepEqual(game.snapshot(), before);
  assert.ok(game.shoot(aim, 55, spin));
  for (let i = 0; i < 600 && !game.world.potted.length; i++) game.tick();
  assert.deepEqual(game.world.first, [8]);
  assert.deepEqual(game.world.potted, [8]);
  assert.ok(sounds > 0);
});
