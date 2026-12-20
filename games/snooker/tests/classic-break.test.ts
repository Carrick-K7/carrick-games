import assert from 'node:assert/strict';
import { it } from 'vitest';
import { ReplaySession, validateRecording, type ReplayEvent } from '../src/classic-break';
import { RECORDING } from '../src/classic-recording';
import { DT, SPOTS } from '../src/geometry';
import { powerGuide } from '../src/engine';

it('plays the full maximum using live frame rules with no ball writes between strokes', () => {
  const replay = new ReplaySession(RECORDING);
  const initial = replay.game;
  const events: ReplayEvent[] = [];
  replay.onEvent = (e) => events.push(e);
  const potted = [];
  for (let i = 0; i < 36; i++) {
    const g = replay.game;
    assert.equal(g, initial);
    assert.equal(g.shotCount, i);
    assert.equal(g.status, 'ready');
    assert.equal(g.turn, 0);
    assert.equal(g.hand, false);
    assert.equal(g.reds, 15 - Math.min(15, Math.ceil(i / 2)));
    if (i >= 2 && i <= 30 && i % 2 === 0) {
      const b = g.balls.find((b) => b.id === 7)!;
      assert.ok(b.active);
      assert.equal(b.x, SPOTS[7].x);
      assert.equal(b.y, SPOTS[7].y);
    }
    const stroke = RECORDING.strokes[i];
    assert.deepEqual(Object.keys(stroke).sort(), [
      'angle',
      'at',
      'lift',
      ...(stroke.nominate ? ['nominate'] : []),
      'power',
      'spin',
    ]);
    assert.equal(replay.cue.pose.blocked, false);
    const forecasts = [35, 100, 500].map((length) =>
      powerGuide(g.balls, stroke.angle, stroke.power, stroke.spin, length, stroke.lift, g.world.pace),
    );
    replay.advance(((RECORDING.strokes[i + 1]?.at ?? 320 / DT) - stroke.at) * DT);
    assert.equal(replay.failedAt, undefined);
    assert.equal(g.lastFoul, null);
    const pots = events.filter((e) => e.type === 'pot' && e.shot === i + 1);
    assert.equal(pots.length, 1);
    const pot = pots[0];
    for (const forecast of forecasts) {
      assert.equal(forecast.ball?.id, pot.a);
      assert.equal(forecast.outcome?.kind, 'pot');
      assert.equal(forecast.outcome.pocket, pot.pocket);
    }
    assert.ok(Number.isInteger(pot.pocket));
    assert.equal(g.world.first[0], pot.a);
    potted.push(g.balls.find((b) => b.id === pot.a)!.value);
    assert.equal(
      g.scores[0],
      potted.reduce((a, b) => a + b),
    );
  }
  assert.deepEqual(potted, [...Array(15).fill([1, 7]).flat(), 2, 3, 4, 5, 6, 7]);
  assert.equal(initial.status, 'over');
  assert.deepEqual(initial.highest, [147, 0]);
  assert.ok(replay.complete && replay.paused);
  assert.ok(Math.abs(replay.seconds - events.filter((e) => e.type === 'pot').pop()!.time) < 1e-6);
  assert.ok(Math.abs(replay.seconds - 308) <= 0.25);
});

it('seeks by replaying the same prefix, freezes on pause and emits no historical sound events', () => {
  const session = new ReplaySession(RECORDING);
  const target = RECORDING.strokes[22].at;
  for (let i = 0; i < target - 2; i += 3) session.advance(3 * DT);
  session.advance((target % 3) * DT);
  const expected = session.game.snapshot();
  const events: ReplayEvent[] = [];
  session.onEvent = (e) => events.push(e);
  session.seek(28);
  session.seek(23);
  assert.equal(session.number, 23);
  assert.equal(session.seconds, target * DT);
  session.advance(250);
  assert.deepEqual(session.game.snapshot(), expected);
  assert.equal(events.length, 0);
  session.toggle();
  session.advance(160);
  assert.ok(session.complete);
  assert.equal(events.filter((e) => e.type === 'pot').length, 14);
  session.toggle();
  assert.equal(session.game.shotCount, 0);
  assert.equal(session.seconds, 0);
  assert.equal(session.paused, false);
});

it('rejects malformed inputs and halts at the first failed shot instead of inserting results', () => {
  for (const change of [
    (data: typeof RECORDING) => {
      Reflect.deleteProperty(data, 'pace');
    },
    (data: typeof RECORDING) => {
      data.start[1].x = NaN;
    },
    (data: typeof RECORDING) => {
      data.strokes[1].at = 0;
    },
    (data: typeof RECORDING) => {
      data.strokes[1].nominate = 6;
    },
    (data: typeof RECORDING) => {
      data.strokes[1].spin.y = -2;
    },
  ]) {
    const data = structuredClone(RECORDING);
    change(data);
    assert.throws(() => validateRecording(data));
  }
  for (const fast of [true, false]) {
    const data = structuredClone(RECORDING);
    if (fast) data.strokes[1].at = 1;
    else data.strokes[0].power = 1;
    const session = new ReplaySession(data);
    session.advance(330);
    assert.equal(session.failedAt, 1);
    assert.equal(session.complete, false);
    assert.equal(session.game.shotCount, 1);
    assert.deepEqual(session.game.scores, [0, fast ? 0 : 4]);
  }
});
