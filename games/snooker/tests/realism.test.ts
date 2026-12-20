import { it } from 'vitest';
import assert from 'node:assert/strict';
import {
  DT,
  R,
  W,
  H,
  BAULK,
  DR,
  POCKETS,
  World,
  SnookerGame,
  planAI,
  recommendShot,
  powerGuide,
  raycast,
  newBall,
  distance,
  validPosition,
} from '../src/engine';
import { cuePose, shaftPosition, strokeDuration, strokeTravel, TIP } from '../src/stroke';
import { CLOTH } from '../src/physics';
import { visibleFromD, visible } from '../src/visibility';

const ball = (id: number, x: number, y: number) => newBall(id, id < 8 ? id : 1, { x, y });
const centre = { x: 0, y: 0 };
function play(game: SnookerGame, angle = 0, power = 60) {
  assert.ok(game.shoot(angle, power));
  for (let n = 0; n < 12000 && game.status === 'moving'; n++) game.tick();
  assert.notEqual(game.status, 'moving');
}
it('uses actual contact time for all 11 legal red-first strokes independently of substep phase', () => {
  for (let x = 1000; x <= 1010; x++) {
    const game = new SnookerGame();
    game.hand = false;
    Object.assign(game.cue, { x: x / 1000, y: 0.8 });
    Object.assign(game.balls.find((b) => b.id === 7)!, { x: 1.503, y: 0.77 });
    Object.assign(game.balls.find((b) => b.id === 8)!, { x: 1.5, y: 0.83 });
    const events: number[] = [];
    game.world.onEvent = (e) => {
      if (e.type !== 'ball' || e.a !== 0) return;
      if (!events.length) {
        assert.equal(e.b, 8);
        assert.ok(Math.abs(distance(e.point, { x: 1.5, y: 0.83 }) - 2 * R) < 1e-9);
        assert.ok(distance(e.point, { x: 1.503, y: 0.77 }) - 2 * R > 0.00248);
      }
      events.push(e.time);
    };
    play(game);
    assert.equal(game.world.firstAt, events[0]);
    assert.deepEqual(game.world.first, [8]);
    assert.equal(game.lastFoul, null);
    assert.deepEqual(game.scores, [0, 0]);
  }
});
it('conserves mirror symmetry for simultaneous reds under reorder, relabelling and step subdivision', () => {
  for (const dt of [DT, DT / 2, DT / 4])
    for (const sign of [-1, 1])
      for (const reverse of [true, false]) {
        const reds = [ball(8, 1.5, 0.8 + sign * 0.03), ball(9, 1.5, 0.8 - sign * 0.03)];
        const cue = ball(0, 1, 0.8),
          w = new World([cue, ...(reverse ? reds.reverse() : reds)]);
        w.strike(0, 60, centre);
        for (let n = 0; n < 1 / dt && !w.first.length; n++) w.tick(dt);
        assert.deepEqual(w.first, [8, 9]);
        for (let n = 0; n < 0.5 / dt; n++) w.tick(dt);
        assert.ok(Math.abs(cue.y - 0.8) < 1e-9);
        assert.ok(Math.abs(reds[0].x - reds[1].x) < 1e-9);
        assert.ok(Math.abs(reds[0].y + reds[1].y - 1.6) < 1e-9);
      }
});
it('draws the ghost at analytical first contact even on a very thin cut', () => {
  const balls = [ball(0, 1, 0.8), ball(8, 1.503, 0.85)];
  const forecast = powerGuide(balls, 0, 80, centre, 500);
  const truth = raycast(balls[0], { x: 1, y: 0 }, balls)!;
  assert.ok(forecast.ghost && distance(forecast.ghost, truth.point) < 1e-9);
});
it('throws, transfers spin and curves in opposite directions on mirrored elevated shots', () => {
  const results = [-0.8, 0.8].map((x) => {
    const w = new World([ball(0, 1, 0.8), ball(8, 1.5, 0.82)]);
    w.strike(0, 60, { x, y: 0 });
    assert.ok(w.balls[0].vy * x < 0);
    for (let i = 0; i < 200 && !w.first.length; i++) w.tick();
    const b = w.balls[1];
    assert.ok(b.side * x > 0);
    const sw = new World([ball(0, 1, 0.8)]);
    sw.strike(0, 55, { x, y: 0 }, 20);
    for (let i = 0; i < 75; i++) sw.tick();
    assert.ok(sw.balls[0].vy * x > 0);
    return Math.atan2(b.vy, b.vx);
  });
  assert.ok(results[1] - results[0] > 0.1);
});
it('benchmarks rolling speeds and deflection against five filmed cuts', () => {
  // Mathavan et al., AJP 2009 Table I. Angles from their 2014 Table 2.
  // https://drdavepoolinfo.com/physics_articles/Mathavan_Sports_2014.pdf
  const shots = [
    [1.539, 33.83, 0.816, 0.836, 35.96],
    [1.032, 26.36, 0.52, 0.629, 33.2],
    [1.364, 40.52, 0.925, 0.7, 30.5],
    [1.731, 46.5, 1.275, 0.787, 27.97],
    [0.942, 18.05, 0.365, 0.581, 29.86],
  ];
  const errors = [0, 0, 0];
  for (const [v, cut, white, target, deviation] of shots) {
    const a = (cut * Math.PI) / 180;
    const cue = ball(0, 0.999, 0.8),
      object = ball(8, 1 + 2 * R * Math.cos(a), 0.8 + 2 * R * Math.sin(a));
    const w = new World([cue, object]);
    cue.vx = cue.rx = v + CLOTH.roll * (1 - CLOTH.nap) * DT;
    const measured = new Set<number>();
    for (let i = 0; i < 250 && measured.size < 2; i++) {
      w.tick();
      for (const b of w.balls)
        if (w.first.length && !measured.has(b.id) && Math.hypot(b.rx - b.vx, b.ry - b.vy) < 1e-5) {
          measured.add(b.id);
          const error = Math.abs(Math.hypot(b.vx, b.vy) / (b.id ? target : white) - 1);
          errors[b.id ? 1 : 0] += error / shots.length;
          if (!b.id) errors[2] += Math.abs((Math.atan2(-b.vy, b.vx) * 180) / Math.PI - deviation) / shots.length;
          assert.ok(error < 0.13);
        }
    }
    assert.equal(measured.size, 2);
  }
  assert.ok(errors[0] < 0.04 && errors[1] < 0.035 && errors[2] < 1, JSON.stringify(errors));
});
it('distinguishes nap and pace, keeps angular orientation normalized and changes bank response with spin', () => {
  const roll = (dir: number) => {
    const b = ball(0, W / 2, 0.8),
      w = new World([b]);
    b.rx = b.vx = dir * 0.5;
    for (let i = 0; i < 1200 && w.moving(); i++) w.tick();
    assert.ok(Math.abs(Math.hypot(b.qx, b.qy, b.qz, b.qw) - 1) < 1e-10);
    return Math.abs(b.x - W / 2);
  };
  const along = roll(1),
    against = roll(-1);
  assert.ok(along > against && along < 1.012 && against > 0.986);
  const bank = (speed: number, side: number) => {
    const b = ball(0, 1, 0.09),
      w = new World([b]);
    b.ry = b.vy = -speed;
    b.side = side;
    while (b.vy < 0) w.tick();
    return b;
  };
  assert.ok(bank(1, 0).vy > bank(4, 0).vy / 4);
  assert.ok(bank(2, -18).vx * bank(2, 18).vx < 0);
});
it('retains speed on a full cushion and progressively softens towards both pocket jaws', () => {
  function rebound(x: number, speed = 1) {
    const b = ball(0, x, R + 0.001);
    b.ry = b.vy = -speed;
    const world = new World([b]);
    world.tick();
    assert.ok(b.active && b.vy > 0 && b.vy < speed);
    return b;
  }
  const flat = rebound(1);
  assert.ok(Math.abs(flat.vy - 0.98) < 0.002);
  // Tangential impulse removes spin without reversing the direction of rotation.
  assert.ok(Math.abs(flat.ry - (-1 + 2.5 * 0.14 * 1.98)) < 0.002);
  assert.ok(rebound(1, 3.5).vy / 3.5 < flat.vy);
  for (const offset of [(d: number) => d, (d: number) => W / 2 - d]) {
    const jaw = rebound(offset(0.079));
    const shoulder = rebound(offset(0.112));
    assert.ok(jaw.vy < shoulder.vy && shoulder.vy < flat.vy);
    assert.ok(jaw.ry < shoulder.ry && shoulder.ry < flat.ry);
  }
});
it('supports soft stops, pulls unsupported balls in and lets glancing pocket entries rebound', () => {
  for (const power of [8, 9]) {
    const b = ball(0, W / 2, 0.186),
      w = new World([b]);
    w.strike(-Math.PI / 2, power, centre);
    for (let i = 0; i < 1800 && w.moving(); i++) w.tick();
    assert.equal(b.active, power === 8);
    if (b.active) assert.ok(distance(b, POCKETS[1]) >= POCKETS[1].well);
  }
  const lip = ball(8, W / 2, -0.030497),
    world = new World([lip]);
  for (let i = 0; i < 120; i++) world.tick();
  assert.deepEqual(world.potted, [8]);
  // The rounded front jaw now catches the original grazing line before
  // the lip. Also require an actual below-bed rattle back onto the cloth.
  for (const [offset, a, speed, depth] of [
    [-0.033, -0.5, 3.5, 0],
    [-0.019, -0.3, 5.3, 0.001],
  ]) {
    const b = ball(0, W / 2 + offset - 0.118 * Math.tan(a), 0.1),
      w = new World([b]);
    b.vx = b.rx = speed * Math.sin(a);
    b.vy = b.ry = -speed * Math.cos(a);
    let min = 0,
      contacts = 0;
    w.onEvent = (e) => {
      if (e.type === 'cushion') contacts++;
    };
    for (let i = 0; i < 100; i++) {
      w.tick();
      min = Math.min(b.z, min);
    }
    assert.ok(contacts >= 2 && b.y > R && b.active);
    if (depth) assert.ok(min < -depth);
    else assert.equal(min, 0);
    assert.deepEqual(w.potted, []);
  }
});
it('contains a matrix of 3128 oblique middle-pocket entries without trapping or tunnelling through the liner', () => {
  for (let mm = -45; mm <= 45; mm += 2)
    for (let n = -8; n <= 8; n++)
      for (const speed of [1, 2, 3.5, 5.3]) {
        const a = n / 10,
          b = ball(0, W / 2 + mm / 1000 - 0.118 * Math.tan(a), 0.1),
          w = new World([b]);
        b.vx = b.rx = speed * Math.sin(a);
        b.vy = b.ry = -speed * Math.cos(a);
        for (let i = 0; i < 4200 && w.moving(); i++) w.tick();
        assert.deepEqual(w.off, []);
        assert.ok(!w.moving() && (!b.active || POCKETS.every((p) => distance(b, p) >= p.well)));
      }
}, 15000);
it('raises over obstacles, keeps the tip on the sphere at impact and selects equipment by reach', () => {
  const cue = ball(0, 1, 0.8),
    p = cuePose([cue, ball(7, 0.85, 0.8)], 0, { x: 0.3, y: -0.6 });
  assert.ok(p.elevation > 0.2 && !p.blocked);
  const impact = shaftPosition(p, strokeTravel(p, 75, strokeDuration(75)));
  assert.ok(
    Math.abs(
      Math.hypot(
        impact.x + TIP * Math.cos(p.elevation) - cue.x,
        impact.y - cue.y,
        impact.height - TIP * Math.sin(p.elevation) - R,
      ) - R,
    ) < 1e-9,
  );
  assert.ok(cuePose([ball(0, 2, 0.89)], 0, centre).extension);
  assert.ok(cuePose([ball(0, 1.6, 0.89)], 0, centre).rest);
  assert.ok(cuePose([ball(0, R, 0.8)], 0, { x: 0, y: -1 }).blocked);
});
it('detects push, double contact and a jump over a ball independently', () => {
  for (const [gap, reason] of [
    [0.001, '推杆'],
    [0.01, '连击'],
  ] as const) {
    const g = new SnookerGame();
    g.hand = false;
    g.world.balls = [ball(0, 1, 0.8), ball(8, 1 + 2 * R + gap, 0.8)];
    play(g);
    assert.ok(g.lastFoul?.reason.includes(reason));
  }
  const w = new World([ball(0, 1, 0.8), ball(8, 1.32, 0.8)]);
  w.strike(0, 100, centre, 45);
  for (let i = 0; i < 120; i++) w.tick();
  assert.ok(w.jumped);
});
it('calls the second restored miss despite a changed score, warns then awards the frame', () => {
  const g = new SnookerGame();
  g.reset('ai', 'colours');
  g.hand = false;
  g.scores = [0, 20];
  Object.assign(g.cue, { x: 0.55, y: 1.181 });
  for (let i = 1; i <= 2; i++) {
    play(g, 0, 1);
    assert.equal(g.foul?.miss, true);
    assert.equal(g.scores[1], 20 + 4 * i);
    g.resolveFoul('replace');
    assert.equal(g.warning, i === 2);
  }
  play(g, 0, 1);
  assert.equal(g.winner, 1);
});
it('freezes colour intent before the shot and permits the leading striker to claim or finish', () => {
  const g = new SnookerGame();
  g.hand = false;
  g.phase = 'colour';
  g.world.balls = [ball(0, 1, 0.8), ball(6, 1.6, 0.8), ball(7, 2, 1.2), ball(8, 2, 0.4)];
  g.nominateColour(7);
  play(g, 0, 25);
  assert.equal(g.foul?.points, 7);
  const f = new SnookerGame();
  f.phase = 'colour';
  f.hand = false;
  f.world.balls = [ball(0, 1, 0.8), ball(8, 1.5, 0.8), ball(7, 2, 1.2)];
  play(f, 0, 25);
  assert.equal(f.foul?.points, 7);
  const leading = new SnookerGame();
  leading.hand = false;
  leading.phase = 'clear';
  leading.clearValue = 6;
  leading.scores = [40, 0];
  leading.world.balls = [ball(0, W / 2, 1), ball(6, W / 2, 0.38), ball(7, 3.1, 0.86)];
  play(leading, -Math.PI / 2, 24);
  assert.ok(leading.canClaim);
  leading.claim();
  assert.equal(leading.winner, 0);
});
it('uses true tangent limits, checks the D arc and honours nominated free balls', () => {
  const g = new SnookerGame();
  g.hand = false;
  g.world.balls = [ball(0, 1, 0.8), ball(8, 1.1, 0.8), ball(5, 1.015, 0.869)];
  assert.ok(g.isSnookered());
  const q = ball(8, 1.5, 0.89),
    blocker = ball(7, 1, 0.951);
  const visiblePoint = { x: BAULK, y: H / 2 - DR };
  assert.ok(validPosition(visiblePoint, [q, blocker], 0) && visible(visiblePoint, q, [blocker], true));
  assert.ok(visibleFromD([q, blocker], [q], [blocker]));
  g.world.balls = [ball(0, 1, 0.8), ball(8, 1.5, 0.8), ball(5, 1.25, 0.85), ball(7, 3, 0.9)];
  g.freeAvailable = true;
  g.nominateFree(7);
  assert.equal(recommendShot(g)?.ballId, 7);
});
it('changes the expert safety search when behind with snookers required', () => {
  const g = new SnookerGame();
  g.hand = false;
  Object.assign(g.cue, { x: 1.1, y: 0.8 });
  g.world.balls = g.balls.slice(0, 8);
  g.difficulty = 'expert';
  const level = planAI(g, true);
  g.scores = [0, 48];
  const chasing = planAI(g, true);
  assert.notDeepEqual([chasing.angle, chasing.power, chasing.spin], [level.angle, level.power, level.spin]);
  g.applyPlan(chasing);
  assert.ok(g.shoot(chasing.angle, chasing.power, chasing.spin));
  while (g.status === 'moving') g.tick();
  assert.equal(g.lastFoul, null);
  assert.equal(g.turn, 1);
  assert.ok(g.isSnookered());
  assert.equal(chasing.intent, 'safety');
  const ai = new SnookerGame();
  ai.turn = 1;
  ai.status = 'thinking';
  const choice = planAI(ai, true);
  assert.ok(choice.placement);
  assert.ok(validPosition(choice.placement, ai.balls, 0));
  ai.applyPlan(choice);
  assert.equal(ai.cue.x, choice.placement.x);
});

it('keeps the ball spinning after translation stops and exempts a short hop landing on the near side', () => {
  const cue = ball(0, 1, 0.8),
    w = new World([cue]);
  cue.side = 10;
  assert.ok(w.moving());
  for (let n = 0; n < 240; n++) w.tick();
  assert.ok(!w.moving() && Math.abs(cue.qy) > 0.05);
  const hop = new World([ball(0, 1, 0.8), ball(8, 1.17, 0.8)]);
  hop.strike(0, 72, centre, 23);
  let airborne = false;
  hop.onEvent = (e) => {
    if (e.type === 'ball' && hop.balls[0].z > 0) airborne = true;
  };
  for (let n = 0; n < 500; n++) hop.tick();
  assert.ok(airborne && !hop.jumped);
});
it('uses the nearest effective blocker when multiple colours mask the same red', () => {
  for (const nominated of [5, 7]) {
    const g = new SnookerGame();
    g.hand = false;
    g.world.balls = [ball(0, 1, 0.8), ball(5, 1.25, 0.8), ball(7, 1.5, 0.8), ball(8, 2, 0.8)];
    g.freeAvailable = true;
    g.nominateFree(nominated);
    assert.ok(g.shoot(0, 30));
    g.world.first = [nominated];
    g.finishShot();
    assert.equal(!!g.lastFoul, nominated === 5);
  }
});
it('awards pre-stroke penalties with restoration, in-hand rights and no extra miss', () => {
  const g = new SnookerGame();
  g.disturb([g.balls.find((b) => b.id === 5)!]);
  assert.ok(g.hand && g.foul?.beforeStroke && !g.foul.miss);
  assert.equal(g.scores[1], 5);
  assert.equal(g.shotCount, 0);
  g.resolveFoul('replace');
  assert.equal(g.turn, 0);
  assert.equal(g.misses, 0);
  g.warning = true;
  g.misses = 2;
  g.hand = false;
  g.disturb([g.cue]);
  g.resolveFoul('replace');
  assert.ok(g.warning);
  assert.equal(g.misses, 2);
  g.disturb([g.cue]);
  g.resolveFoul('again');
  assert.equal(g.misses, 0);
  assert.ok(!g.warning);
});
it('restores an unstruck hanger, replaying only a stroke that would have hit it', () => {
  for (const [offset, power] of [
    [0, 14],
    [0, 40],
    [0.6, 40],
  ]) {
    const game = new SnookerGame();
    game.hand = false;
    const x = W / 2 + offset;
    game.world.balls = [ball(0, x, 0.6), ball(8, W / 2, -0.030497), ball(9, 2.7, 1), ball(7, 3, 1.4)];
    play(game, -Math.PI / 2, power);
    assert.ok(game.balls[1].active && distance(game.balls[1], POCKETS[1]) >= POCKETS[1].well);
    if (!offset && power === 14) {
      assert.equal(game.cue.y, 0.6);
      assert.equal(game.status, 'ready');
      assert.deepEqual(game.scores, [0, 0]);
      assert.equal(game.turn, 0);
    } else {
      assert.equal(game.foul?.points, 4);
      if (!offset) {
        assert.ok(!game.foul?.miss);
        assert.equal(game.cue.y, 0.6);
        assert.ok(game.foul?.reason.includes('白球落袋'));
      }
    }
  }
});
