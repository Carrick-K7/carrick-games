// Regression positions and expectations from the supplied Carrick Snooker v28.
import assert from 'node:assert/strict';
import { it as check } from 'vitest';
import * as e from '../src/engine';

const { W, H, R, BAULK, DR, POCKETS, SnookerGame, World, newBall, rack, distance, guide, planAI, inD } = e;
function adjudicate(g: e.SnookerGame, first: number[], potted: number[] = [], off: number[] = []) {
  g.status = 'ready';
  // These tests inject the contact list, so specify the player's intent separately.
  if (g.phase === 'colour') g.nominateColour(first[0] >= 2 && first[0] <= 7 ? first[0] : 2);
  assert.ok(g.shoot(0, 30));
  g.world.first = first;
  g.world.potted = potted;
  g.world.off = off;
  for (const id of [...potted, ...off]) g.balls.find((b) => b.id === id)!.active = false;
  g.finishShot();
}
check('Regulation dimensions, ball size, D and tightly packed fifteen-red rack', () => {
  assert.equal(W, 3.569);
  assert.equal(H, 1.778);
  assert.equal(R * 2, 0.0525);
  assert.equal(BAULK, 0.737);
  assert.equal(DR, 0.292);
  const balls = rack();
  assert.equal(balls.length, 22);
  assert.equal(balls.filter((b) => b.value === 1).length, 15);
  assert.ok(inD(balls[0]));
  for (let i = 0; i < balls.length; i++)
    for (let j = i + 1; j < balls.length; j++)
      assert.ok(distance(balls[i], balls[j]) >= R * 2 - 1e-8, 'Ball overlap in rack');
});
check('Equal-mass elastic collision transfers velocity without creating energy', () => {
  const world = new World([newBall(0, 0, { x: 1, y: 0.7 }), newBall(8, 1, { x: 1.12, y: 0.7 })]);
  world.balls[0].vx = world.balls[0].rx = 1;
  for (let i = 0; i < 20; i++) world.tick();
  assert.deepEqual(world.first, [8]);
  assert.ok(world.balls[1].vx > 0.8);
  assert.ok(Math.abs(world.balls[0].vx) < 0.2);
  assert.ok(world.balls.reduce((sum, b) => sum + b.vx ** 2 + b.vy ** 2, 0) < 1.01);
});
check('Pocket capture and cushion rebound share table geometry', () => {
  const world = new World([newBall(0, 0, { x: W / 2, y: 0.2 })]);
  world.balls[0].vy = world.balls[0].ry = -1;
  for (let i = 0; i < 85; i++) world.tick();
  assert.deepEqual(world.potted, [0]);
  const rebound = new World([newBall(0, 0, { x: 1, y: 0.1 })]);
  rebound.balls[0].vy = rebound.balls[0].ry = -1;
  for (let i = 0; i < 35; i++) rebound.tick();
  assert.ok(rebound.balls[0].vy > 0);
  assert.ok(rebound.balls[0].active);
});
check('All six pocket throats accept centred slow, medium and maximum-speed entries', () => {
  POCKETS.forEach((p, index) => {
    for (const speed of [0.6, 2, 5.3]) {
      const middle = index === 1 || index === 4,
        start = { x: middle ? W / 2 : p.x < W / 2 ? 0.24 : W - 0.24, y: p.y < H / 2 ? 0.24 : H - 0.24 };
      const angle = Math.atan2(p.y - start.y, p.x - start.x),
        world = new World([newBall(0, 0, start)]),
        b = world.balls[0];
      b.vx = b.rx = Math.cos(angle) * speed;
      b.vy = b.ry = Math.sin(angle) * speed;
      for (let i = 0; i < 600; i++) world.tick();
      assert.deepEqual(world.potted, [0]);
      assert.equal(b.pocket, index);
      assert.deepEqual(world.off, []);
    }
  });
});
check('Corner jaws are symmetric and reject off-centre strokes instead of swallowing balls', () => {
  for (const index of [0, 2, 3, 5])
    for (const speed of [0.6, 2, 5.3]) {
      const p = POCKETS[index],
        b = newBall(0, 0, { x: p.x < W / 2 ? 0.065 : W - 0.065, y: p.y < H / 2 ? 0.2 : H - 0.2 }),
        world = new World([b]);
      b.vy = b.ry = (p.y < H / 2 ? -1 : 1) * speed;
      let rebounds = 0;
      world.onEvent = (e) => {
        if (e.type === 'cushion') rebounds++;
      };
      for (let i = 0; i < Math.ceil(70 / speed); i++) world.tick();
      assert.ok(rebounds > 0);
      assert.ok(b.active);
      assert.equal(world.potted.length, 0);
      assert.ok(p.y < H / 2 ? b.vy > 0 : b.vy < 0);
    }
});
check('Fast off-centre middle-pocket entries hit the rounded throat without tunnelling', () => {
  for (const side of [-1, 1])
    for (const offset of [-0.07, -0.05, 0.05, 0.07]) {
      const b = newBall(0, 0, { x: W / 2 + offset, y: side < 0 ? 0.2 : H - 0.2 }),
        world = new World([b]);
      b.vy = b.ry = side * 5.3;
      let rebounds = 0;
      world.onEvent = (e) => {
        if (e.type === 'cushion') rebounds++;
      };
      for (let i = 0; i < 110; i++) world.tick();
      assert.ok(rebounds > 0);
      assert.ok(b.active);
      assert.deepEqual(world.potted, []);
      assert.deepEqual(world.off, []);
    }
});
check('Guides can be disabled and terminate at the physical contact point', () => {
  const balls = [newBall(0, 0, { x: 1, y: 0.7 }), newBall(8, 1, { x: 1.5, y: 0.7 })];
  assert.equal(guide(balls, 0, 0).segments.length, 0);
  const g = guide(balls, 0, 100);
  assert.equal(g.ball!.id, 8);
  assert.ok(Math.abs(g.ghost!.x - (1.5 - 2 * R)) < 0.00001);
  assert.ok(guide(balls, 0, 5).segments[0].b.x < 1.2);
  const intoPocket = guide([newBall(0, 0, { x: W / 2, y: 0.4 })], -Math.PI / 2, 100);
  assert.equal(intoPocket.segments.length, 1);
  assert.ok(
    intoPocket.segments[0].b.y < -0.03 && intoPocket.segments[0].b.y > -0.05,
    'The guide ends behind the middle jaws at the fall line',
  );
});
check('Backspin draws back and topspin follows after a straight collision', () => {
  const outcome = (spin: number) => {
    const world = new World([newBall(0, 0, { x: 1, y: 0.7 }), newBall(8, 1, { x: 1.4, y: 0.7 })]);
    world.strike(0, 65, { x: 0, y: spin });
    for (let i = 0; i < 150; i++) world.tick();
    return world.balls[0].vx;
  };
  assert.ok(outcome(-0.75) < -0.2);
  assert.ok(outcome(0.75) > 0.2);
});
check('Tip offsets do not add energy, modest draw wears off over distance, and follow grows smoothly', () => {
  const energy = (b: e.Ball) => b.vx * b.vx + b.vy * b.vy + 0.4 * (b.rx * b.rx + b.ry * b.ry + (R * b.side) ** 2);
  for (const power of [20, 45, 70, 100]) {
    const base = new World([newBall(0, 0, { x: 1, y: 0.7 })]);
    base.strike(0, power, { x: 0, y: 0 });
    for (const x of [-1, 0, 1])
      for (const y of [-1, -0.5, 0, 0.5, 1]) {
        const w = new World([newBall(0, 0, { x: 1, y: 0.7 })]);
        w.strike(0, power, { x, y });
        assert.ok(
          energy(w.balls[0]) <= energy(base.balls[0]) * 1.001,
          'An off-centre hit cannot create extra stroke energy',
        );
        let last = energy(w.balls[0]);
        for (let n = 0; n < 40; n++) {
          w.tick();
          const current = energy(w.balls[0]);
          assert.ok(current <= last + 1e-8, 'Cloth friction dissipates energy');
          last = current;
        }
      }
  }
  const contactSpin = (distance: number, power: number, spin: number) => {
    const w = new World([newBall(0, 0, { x: 0.5, y: 0.7 }), newBall(8, 1, { x: 0.5 + distance, y: 0.7 })]);
    w.strike(0, power, { x: 0, y: spin });
    for (let t = 0; t < 4800 && !w.first.length && w.moving(); t++) w.tick();
    assert.ok(w.first.length, 'Test shot reaches its target');
    return w.balls[0].rx;
  };
  assert.ok(contactSpin(0.2, 55, -0.5) < 0, 'Close low-ball contact retains draw');
  assert.ok(contactSpin(1.6, 55, -0.5) > 0, 'A longer run wears modest draw into natural roll');
  let previous = -Infinity;
  for (const spin of Array.from({ length: 21 }, (_, i) => i / 20)) {
    const current = contactSpin(0.3, 60, spin);
    assert.ok(
      previous === -Infinity || Math.abs(current - previous) < 0.25,
      'Small tip changes do not create an abrupt spin jump',
    );
    previous = current;
  }
});
check('Red then nominated colour scores, retains turn and re-spots colour', () => {
  const g = new SnookerGame();
  adjudicate(g, [8], [8]);
  assert.equal(g.scores[0], 1);
  assert.equal(g.phase, 'colour');
  assert.equal(g.turn, 0);
  adjudicate(g, [7], [7]);
  assert.equal(g.scores[0], 8);
  assert.equal(g.break, 8);
  assert.equal(g.phase, 'red');
  assert.ok(g.balls.find((b) => b.id === 7)!.active);
});
check('All six colours are legal immediately after a red, with their actual points and respot', () => {
  for (let value = 2; value <= 7; value++) {
    const g = new SnookerGame();
    adjudicate(g, [8], [8]);
    assert.deepEqual(
      g.onBalls().map((b) => b.value),
      [2, 3, 4, 5, 6, 7],
    );
    adjudicate(g, [value], [value]);
    assert.equal(g.lastFoul, null);
    assert.equal(g.scores[0], 1 + value);
    assert.equal(g.turn, 0);
    assert.equal(g.phase, 'red');
    assert.ok(g.balls.find((b) => b.value === value)!.active);
  }
});
check('A nominated colour safety is legal; missing every ball has no stale black penalty', () => {
  for (let value = 2; value <= 7; value++) {
    const g = new SnookerGame();
    adjudicate(g, [8], [8]);
    adjudicate(g, [value]);
    assert.equal(g.lastFoul, null);
    assert.equal(g.turn, 1);
    assert.equal(g.phase, 'red');
  }
  const g = new SnookerGame();
  adjudicate(g, [8], [8]);
  adjudicate(g, []);
  assert.equal(g.lastFoul!.points, 4);
});
check('Any-colour play still rejects red-first, mixed pots and simultaneous different-colour contact', () => {
  for (const [first, pots] of [
    [[9], []],
    [[5], [6]],
    [[5], [5, 6]],
    [[5, 6], []],
  ]) {
    const g = new SnookerGame();
    adjudicate(g, [8], [8]);
    adjudicate(g, first, pots);
    assert.ok(g.lastFoul);
    assert.equal(g.scores[0], 1);
  }
});
check('The colour after the final red is unrestricted, then ordered clearance resumes', () => {
  const g = new SnookerGame();
  g.balls.filter((b) => b.value === 1 && b.id !== 8).forEach((b) => (b.active = false));
  adjudicate(g, [8], [8]);
  adjudicate(g, [3], [3]);
  assert.equal(g.lastFoul, null);
  assert.equal(g.scores[0], 4);
  assert.equal(g.phase, 'clear');
  assert.equal(g.onValue, 2);
  adjudicate(g, [7], [7]);
  assert.equal(g.lastFoul!.points, 7);
  assert.equal(g.scores[0], 4);
});
check('Multiple reds count; red plus an illegal colour only awards a foul', () => {
  const g = new SnookerGame();
  adjudicate(g, [8], [8, 9]);
  assert.equal(g.scores[0], 2);
  assert.equal(g.reds, 13);
  const f = new SnookerGame();
  adjudicate(f, [8], [8, 7]);
  assert.deepEqual(f.scores, [0, 7]);
  assert.equal(f.reds, 14);
  assert.ok(f.balls.find((b) => b.id === 7)!.active);
});
check('White-ball scratch awards a minimum four and restricts placement to D', () => {
  const g = new SnookerGame();
  adjudicate(g, [8], [0]);
  assert.deepEqual(g.scores, [0, 4]);
  assert.ok(g.hand);
  assert.ok(inD(g.cue));
  g.resolveFoul('again');
  assert.equal(g.turn, 0);
  assert.equal(g.place(0, { x: 1.5, y: 0.8 }), false);
  assert.equal(g.place(0, { x: 0.6, y: 0.8 }), true);
});
check('A foul never credits that shot; earlier break points survive', () => {
  const g = new SnookerGame();
  adjudicate(g, [8], [8]);
  adjudicate(g, [7], [7, 0]);
  assert.deepEqual(g.scores, [1, 7]);
  assert.equal(g.break, 0);
});
check('Last red earns one colour before the ordered colour clearance', () => {
  const g = new SnookerGame();
  g.balls.filter((b) => b.value === 1 && b.id !== 8).forEach((b) => (b.active = false));
  adjudicate(g, [8], [8]);
  assert.equal(g.phase, 'colour');
  adjudicate(g, [7], [7]);
  assert.equal(g.phase, 'clear');
  assert.equal(g.clearValue, 2);
  assert.equal(g.scores[0], 8);
  for (let v = 2; v <= 6; v++) {
    adjudicate(g, [v], [v]);
    assert.equal(g.clearValue, v + 1);
    assert.equal(g.balls.find((b) => b.id === v)!.active, false);
  }
  adjudicate(g, [7], [7]);
  assert.equal(g.status, 'over');
  assert.equal(g.winner, 0);
  assert.equal(g.scores[0], 35);
});
check('Fifteen red-black pairs followed by the colours produce a 147 break', () => {
  const g = new SnookerGame();
  for (let id = 8; id < 23; id++) {
    adjudicate(g, [id], [id]);
    adjudicate(g, [7], [7]);
  }
  for (let v = 2; v <= 7; v++) adjudicate(g, [v], [v]);
  assert.equal(g.scores[0], 147);
  assert.equal(g.highest[0], 147);
  assert.equal(g.status, 'over');
});
check('A non-striker leading by more than seven wins on the last pink', () => {
  const g = new SnookerGame();
  g.balls.filter((b) => b.value > 0 && b.value < 6).forEach((b) => (b.active = false));
  g.phase = 'clear';
  g.clearValue = 6;
  g.scores = [0, 40];
  adjudicate(g, [6], [6]);
  assert.equal(g.status, 'over');
  assert.deepEqual(g.scores, [6, 40]);
  assert.equal(g.winner, 1);
});
check('Clearance fouls re-spot the target colour and preserve the target sequence', () => {
  const g = new SnookerGame();
  g.balls.filter((b) => b.value === 1).forEach((b) => (b.active = false));
  g.phase = 'clear';
  adjudicate(g, [2], [2, 0]);
  assert.equal(g.clearValue, 2);
  assert.ok(g.balls.find((b) => b.id === 2)!.active);
  assert.deepEqual(g.scores, [0, 4]);
});
check('Foul-and-miss replacement restores positions without erasing penalties', () => {
  for (const phase of ['red', 'colour', 'clear'] as const) {
    const g = new SnookerGame();
    g.turn = 1;
    g.phase = phase;
    g.hand = false;
    if (phase === 'clear') g.balls.filter((b) => b.value === 1).forEach((b) => (b.active = false));
    const before = g.snapshot();
    adjudicate(g, [phase === 'red' ? 2 : phase === 'colour' ? 8 : 7], [phase === 'clear' ? 3 : 9]);
    assert.ok(g.foul!.miss);
    assert.equal(g.turn, 0);
    g.balls
      .filter((b) => b.active)
      .forEach((b) => {
        b.x += 0.1;
        b.y += 0.05;
      });
    const awarded = [...g.scores];
    assert.ok(awarded[0] >= 4);
    g.resolveFoul('replace');
    assert.deepEqual(g.balls, before.balls, 'Every moved or potted ball returns, including reds');
    assert.equal(g.turn, 1);
    assert.equal(g.status, 'thinking');
    assert.equal(g.phase, phase);
    assert.equal(g.clearValue, before.clearValue);
    assert.equal(g.hand, before.hand);
    assert.deepEqual(g.scores, awarded);
    assert.equal(g.break, 0);
    assert.equal(g.foul, null);
  }
});
check('Requiring play from the current position never restores moved or potted balls', () => {
  const g = new SnookerGame();
  g.turn = 1;
  adjudicate(g, [2], [9]);
  assert.ok(g.foul!.miss);
  g.cue.x += 0.4;
  g.balls.find((b) => b.id === 8)!.y += 0.15;
  const current = g.snapshot();
  g.resolveFoul('again');
  assert.deepEqual(g.balls, current.balls);
  assert.deepEqual(g.scores, current.scores);
  assert.equal(g.turn, 1);
  assert.equal(g.status, 'thinking');
  assert.equal(g.foul, null);
});
check('An ordinary foul cannot restore the position or silently accept the turn', () => {
  const g = new SnookerGame();
  g.turn = 1;
  adjudicate(g, [8], [0]);
  assert.equal(g.foul!.miss, false);
  const current = g.snapshot(),
    foul = g.foul;
  g.resolveFoul('replace');
  assert.equal(g.status, 'decision');
  assert.equal(g.foul, foul);
  assert.deepEqual(g.snapshot(), current);
  g.resolveFoul('accept');
  assert.equal(g.turn, 0);
  assert.equal(g.status, 'ready');
  assert.deepEqual(g.balls, current.balls);
  assert.deepEqual(g.scores, current.scores);
});
check('A foul that makes penalty points necessary is not automatically a Miss', () => {
  const g = new SnookerGame();
  g.balls.filter((b) => b.value === 1).forEach((b) => (b.active = false));
  g.phase = 'clear';
  g.clearValue = 2;
  g.scores = [0, 24];
  adjudicate(g, [], []);
  assert.deepEqual(g.scores, [0, 28]);
  assert.equal(g.foul!.miss, false);
});
check('Three restored misses lose the frame when a full-ball central contact is available', () => {
  const g = new SnookerGame();
  g.balls.filter((b) => b.value > 0 && b.id !== 8).forEach((b) => (b.active = false));
  Object.assign(g.cue, { x: 0.6, y: 0.8 });
  Object.assign(g.balls.find((b) => b.id === 8)!, { x: 1.5, y: 0.8 });
  for (let n = 0; n < 2; n++) {
    adjudicate(g, [], []);
    assert.ok(g.foul!.fullContact);
    g.resolveFoul('replace');
  }
  assert.ok(g.warning);
  adjudicate(g, [], []);
  assert.equal(g.status, 'over');
  assert.equal(g.winner, 1);
});
check('Three misses from a genuinely snookered original position do not cause automatic loss', () => {
  const g = new SnookerGame();
  g.balls.filter((b) => b.value > 0 && ![8, 7].includes(b.id)).forEach((b) => (b.active = false));
  Object.assign(g.cue, { x: 0.6, y: 0.8 });
  Object.assign(g.balls.find((b) => b.id === 8)!, { x: 1.5, y: 0.8 });
  Object.assign(g.balls.find((b) => b.id === 7)!, { x: 1, y: 0.8 });
  for (let n = 0; n < 3; n++) {
    adjudicate(g, [], []);
    assert.equal(g.foul!.fullContact, false);
    g.resolveFoul('replace');
  }
  assert.equal(g.warning, false);
  assert.equal(g.winner, null);
});
check('Pushing into a touching non-target black is a seven-point foul', () => {
  const g = new SnookerGame();
  g.hand = false;
  Object.assign(g.cue, { x: 1, y: 0.5 });
  Object.assign(g.balls.find((b) => b.id === 7)!, { x: 1 + 2 * R, y: 0.5 });
  adjudicate(g, [8], []);
  assert.equal(g.foul!.points, 7);
  assert.match(g.foul!.reason, /贴球推杆/);
  assert.equal(g.foul!.miss, false);
});
check('Free ball scores the ball-on value and is re-spotted', () => {
  const g = new SnookerGame();
  g.freeAvailable = true;
  g.nominateFree(7);
  adjudicate(g, [7], [7, 8]);
  assert.equal(g.scores[0], 2);
  assert.equal(g.phase, 'colour');
  assert.equal(g.reds, 14);
  assert.ok(g.balls.find((b) => b.id === 7)!.active);
});
check('Final-black foul ends the frame, while a tied black is re-spotted', () => {
  const g = new SnookerGame();
  g.balls.filter((b) => b.value > 0 && b.value !== 7).forEach((b) => (b.active = false));
  g.phase = 'clear';
  g.clearValue = 7;
  adjudicate(g, [7], [0]);
  assert.equal(g.status, 'over');
  assert.equal(g.winner, 1);
  const tie = new SnookerGame();
  tie.balls.filter((b) => b.value > 0 && b.value !== 7).forEach((b) => (b.active = false));
  tie.phase = 'clear';
  tie.clearValue = 7;
  tie.scores = [0, 7];
  adjudicate(tie, [7], [7]);
  assert.deepEqual(tie.scores, [7, 7]);
  assert.notEqual(tie.status, 'over');
  assert.ok(tie.balls.find((b) => b.id === 7)!.active);
  assert.ok(tie.hand);
});
check('Blocked colour spots use the highest available spot without overlap', () => {
  const g = new SnookerGame(),
    black = g.balls.find((b) => b.id === 7)!,
    red = g.balls.find((b) => b.id === 8)!;
  Object.assign(red, { x: black.x, y: black.y });
  black.active = false;
  g.balls.find((b) => b.id === 6)!.active = false;
  g.spot(black);
  assert.ok(Math.abs(black.x - e.SPOTS[6].x) < 1e-8);
  assert.ok(g.balls.filter((b) => b.active && b.id !== 7).every((b) => distance(b, black) > R * 2));
});
check('Practice permits arbitrary ball order, repositioning and shot undo', () => {
  const g = new SnookerGame('practice');
  adjudicate(g, [5], [5]);
  assert.equal(g.scores[0], 5);
  assert.equal(g.scores[1], 0);
  assert.equal(g.turn, 0);
  assert.ok(g.place(0, { x: 1.3, y: 1.2 }));
  assert.ok(g.undo());
  assert.equal(g.scores[0], 0);
  assert.ok(g.balls.find((b) => b.id === 5)!.active);
});
check('Computer finds and physically pots a straightforward isolated red', () => {
  const g = new SnookerGame();
  g.world.balls = [newBall(0, 0, { x: W / 2, y: 0.95 }), newBall(8, 1, { x: W / 2, y: 0.4 })];
  g.hand = false;
  g.difficulty = 'expert';
  const shot = planAI(g, true);
  g.shoot(shot.angle, shot.power, shot.spin);
  for (let i = 0; i < 10000 && g.status === 'moving'; i++) g.tick();
  assert.ok(!g.balls[1].active, JSON.stringify(shot));
  assert.equal(g.scores[0], 1);
  assert.equal(g.status, 'ready');
});
check(
  'Maintains a continuous 24-shot computer match',
  () => {
    const game = new SnookerGame();
    game.difficulty = 'club';
    let turns = 0;
    const powers: number[] = [];
    while (turns < 24 && game.status !== 'over') {
      if (game.status === 'decision') {
        game.resolveFoul('accept');
      }
      if (game.blackChoice) game.chooseBlack(true);
      const shot = planAI(game, true);
      powers.push(shot.power);
      if (game.freeAvailable) game.nominateFree(shot.freeId ?? null);
      assert.ok(game.shoot(shot.angle, shot.power, shot.spin));
      let count = 0;
      while (game.status === 'moving' && count++ < 13000) game.tick();
      assert.notEqual(game.status, 'moving', 'Shot must settle');
      for (const b of game.balls) {
        assert.ok(Number.isFinite(b.x) && Number.isFinite(b.y), 'Finite ball centres');
        if (b.active) assert.ok(b.x > -0.12 && b.x < W + 0.12 && b.y > -0.12 && b.y < H + 0.12, 'Ball containment');
      }
      turns++;
    }
    assert.ok(
      powers.some((p) => p >= 65),
      'AI must use a firm stroke when the layout warrants it',
    );
    assert.ok(
      powers.some((p) => p < 45),
      'AI retains delicate shots as well',
    );
    assert.equal(turns, 24);
  },
  30000,
);
