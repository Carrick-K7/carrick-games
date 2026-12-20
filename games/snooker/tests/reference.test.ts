import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { ReplaySession, type ReplayEvent } from '../src/classic-break';
import { RECORDING } from '../src/classic-recording';
import { DT, powerToSpeed } from '../src/geometry';
import { CLOTH } from '../src/physics';
import { TABLE } from '../src/table-spec';
import observations from './break-observations.json';
import { broadcast, cloth, equipment } from './reference-sources.json';

// The film clock is independent of the simulation clock. Compare at the
// nearest integration tick, without fitting a per-shot time or position offset.
const limits = { restMm: 13, pathRmsMm: 26.25, strikeMs: 250, durationMs: 250 };
// Replay quality uses the regulation ball diameter, independent of any
// changes to the simulated table. Keep the per-shot evidence checks below.
const ballDiameterMm = 52.5;
function compare() {
  const replay = new ReplaySession(RECORDING);
  const events: ReplayEvent[] = [];
  replay.onEvent = (e) => events.push(e);
  const origin = broadcast.firstStrikeMs;
  const tick = (ms: number) => Math.round(ms / (1000 * DT));
  let frame = 0;
  function advanceTo(target: number) {
    assert.ok(target >= frame);
    replay.advance((target - frame) * DT);
    assert.equal(replay.failedAt, undefined);
    frame = target;
  }
  const shots = observations.map(({ strikeMs: originMs, ball, pocket, pocketBasis, rest, path }, i) => {
    const shot = i + 1;
    // A reviewed impact can replace a camera cut as the cue's start time.
    // Every positional sample stays at its original absolute film time.
    const review = broadcast.strikeReviews.find((s) => s.shot === shot);
    if (review) assert.equal(review.originalMs, originMs);
    const strikeMs = review?.strikeMs ?? originMs;
    const g = replay.game;
    const start = g.balls.filter((b) => b.active).map((b) => [b.value, Math.round(b.x * 1000), Math.round(b.y * 1000)]);
    const errors = path.map(([t, x, y]) => {
      advanceTo(tick(originMs - origin + t));
      return Math.hypot(g.cue.x * 1000 - x, g.cue.y * 1000 - y);
    });
    // The next observation may include a stationary sample before impact.
    const next = observations[i + 1];
    advanceTo(
      next ? Math.min(RECORDING.strokes[i + 1].at, tick(next.strikeMs + next.path[0][0] - origin)) : tick(320000),
    );
    assert.equal(g.status, next ? 'ready' : 'over');
    const contacts = events.filter((e) => e.shot === shot);
    const pots = contacts.filter((e) => e.type === 'pot');
    assert.equal(pots.length, 1);
    const pot = pots[0];
    const measured = g.balls.find((b) => b.id === pot.a)!;
    // In these two shots the object ball used to rattle out of the top
    // corner, cross the entire table and return to the same pocket.
    if (shot === 16 || shot === 23) {
      const cushions = contacts.filter((e) => e.a === pot.a && e.type === 'cushion');
      assert.ok(cushions.every((e) => e.point.y < TABLE.width / 2), `Opposite cushion before pot on shot ${shot}`);
    }
    const pathRmsMm = Math.sqrt(errors.reduce((v, e) => v + e * e, 0) / errors.length);
    const restMm = rest ? Math.hypot(g.cue.x * 1000 - rest[0], g.cue.y * 1000 - rest[1]) : null;
    const deltaMs = RECORDING.strokes[i].at * DT * 1000 + origin - strikeMs;
    const correctTarget = measured.value === ball && g.world.first[0] === pot.a && pot.pocket === pocket;
    return {
      shot,
      strikeMs,
      deltaMs,
      ball,
      pocket,
      pocketBasis,
      simPocket: pot.pocket,
      correctTarget,
      score: g.scores[0],
      samples: errors.length,
      pathRmsMm,
      restMm,
      rest,
      simRest: [g.cue.x * 1000, g.cue.y * 1000],
      start,
      observation: path.map(([t, x, y]) => [originMs + t - strikeMs, x, y]),
      sampleErrorsMm: errors,
      simulated: replay.path.map((p) => [Math.round(p.x * 1000), Math.round(p.y * 1000)]),
      potMs: pot.time * 1000,
      contacts: contacts.map((e) => [e.time, e.a, e.b ?? e.surface ?? e.type]),
    };
  });
  const problems: string[] = [];
  if (!replay.complete || replay.game.highest[0] !== 147) problems.push('incomplete break');
  if (Math.abs(replay.seconds - broadcast.recordSeconds) * 1000 > limits.durationMs) problems.push('duration');
  for (const s of shots) {
    if (!s.correctTarget) problems.push('target ' + s.shot);
    if (Math.abs(s.deltaMs) > limits.strikeMs) problems.push('timing ' + s.shot);
    if (s.restMm === null || s.restMm > limits.restMm) problems.push('rest ' + s.shot);
    if (!(s.pathRmsMm <= limits.pathRmsMm)) problems.push('path ' + s.shot);
  }
  // Position estimates and direction-based guesses cannot certify the
  // full contact order or cover camera cuts. No template or physical trial
  // has been supplied by the video. See the separate evidence inventory.
  if (TABLE.corner.provenance !== 'measured' || TABLE.middle.provenance !== 'measured')
    problems.push('unverified corner and middle jaw and slate profiles');
  if (shots.some((s) => s.pocketBasis === 'inferred')) problems.push('inferred pocket assignments');
  if (broadcast.verifiedContactOrders.length !== shots.length) problems.push('full contact order unavailable');
  if (equipment.verifiedTemplates.length !== 4) problems.push('four independent gauges unavailable');
  if (!equipment.realTableTrials.length) problems.push('independent table trials unavailable');
  const rests = shots.flatMap((s) => (s.restMm === null ? [] : [s.restMm]));
  const samples = shots.reduce((n, s) => n + s.samples, 0);
  const summary = {
    score: replay.game.highest[0],
    seconds: replay.seconds,
    matchingTargets: shots.filter((s) => s.correctTarget).length,
    inferred: shots.filter((s) => s.pocketBasis === 'inferred').length,
    rests: rests.length,
    withinRest: rests.filter((v) => v <= limits.restMm).length,
    meanRestMm: rests.reduce((a, b) => a + b) / rests.length,
    maxRestMm: Math.max(...rests),
    samples,
    pathRmsMm: Math.sqrt(shots.reduce((n, s) => n + s.samples * s.pathRmsMm ** 2, 0) / samples),
    withinPath: shots.filter((s) => s.pathRmsMm <= limits.pathRmsMm).length,
  };
  // Check the first sighting against the preceding observed stop. This is
  // diagnostic only. Keep every sample in the original RMS comparison.
  const timingConflicts = shots.flatMap((s, i) => {
    const previous = shots[i - 1]?.rest;
    if (!previous) return [];
    const [offset, x, y] = s.observation[0];
    const sampleMs = s.strikeMs + offset;
    const ticks = Math.max(0, tick(sampleMs - origin) - RECORDING.strokes[i].at);
    const seconds = ticks * DT;
    // Before first contact even a centre strike at maximum power cannot
    // exceed this distance. Allow slide acceleration for the entire interval.
    if (s.contacts.some(([time]) => Number(time) <= (RECORDING.strokes[i].at + ticks) * DT)) return [];
    const travelBoundMm = (powerToSpeed(100) + CLOTH.slide * seconds) * seconds * 1000;
    const displacementMm = Math.hypot(x - previous[0], y - previous[1]);
    const minRmsMm = Math.max(0, displacementMm - limits.restMm - travelBoundMm) / Math.sqrt(s.samples);
    return minRmsMm > limits.pathRmsMm
      ? [{ shot: s.shot, sampleMs, ticks, displacementMm, travelBoundMm, minRmsMm }]
      : [];
  });
  const playback = {
    pathRmsLimitMm: ballDiameterMm,
    maxRestLimitMm: 2 * ballDiameterMm,
    complete: replay.complete,
    durationErrorMs: Math.abs(summary.seconds - broadcast.recordSeconds) * 1000,
    maxStrikeErrorMs: Math.max(...shots.map((s) => Math.abs(s.deltaMs))),
  };
  return { summary, playback, limits, shots, problems, timingConflicts, broadcast, equipment };
}

it('derives reviewed strike times from the player clock without consulting the simulation', () => {
  const seen = new Set<number>();
  for (const { shot, originalMs, strikeMs, samples } of broadcast.strikeReviews) {
    assert.ok(!seen.has(shot));
    seen.add(shot);
    assert.equal(observations[shot - 1].strikeMs, originalMs);
    const [still, moving, confirmation] = samples;
    assert.ok(still[0] <= still[1] && still[1] < moving[0] && moving[0] <= moving[1]);
    assert.ok(moving[1] < confirmation[0] && confirmation[0] <= confirmation[1]);
    const intervalMidpoint = (a: number[]) => (a[0] + a[1]) / 2;
    const estimate = (intervalMidpoint(still) + intervalMidpoint(moving)) / 2;
    assert.equal(strikeMs, Math.round(estimate / 10) * 10);
    const displacement = (a: number[]) => Math.hypot(a[2] - still[2], a[3] - still[3]);
    assert.ok(displacement(moving) > 0 && displacement(confirmation) > displacement(moving));
  }
  assert.ok(seen.has(18));
});

it('compares 36 live shots to independent broadcast observations and identifies missing evidence', () => {
  assert.equal(observations.length, 36);
  assert.equal(RECORDING.pace, cloth.replayPace);
  const result = compare();
  assert.equal(result.summary.samples, 338);
  for (const { shot, strikeMs, observation } of result.shots) {
    const raw = observations[shot - 1];
    assert.deepEqual(
      observation.map(([t, x, y]) => [strikeMs + t, x, y]),
      raw.path.map(([t, x, y]) => [raw.strikeMs + t, x, y]),
    );
  }
  assert.equal(result.summary.matchingTargets, 36);
  assert.equal(result.summary.rests, 35);
  assert.equal(result.summary.score, 147);
  assert.ok(result.shots.every((s) => s.samples > 0 && Number.isFinite(s.pathRmsMm)));
  assert.ok(result.summary.withinRest >= 28);
  // Development regressions only. Strict acceptance checks each individual
  // shot against the unchanged limits, including missing measurements.
  assert.ok(result.summary.withinPath >= 19);
  assert.ok(result.summary.pathRmsMm < 92);
  assert.ok(result.summary.meanRestMm < 27);
  assert.ok(result.summary.maxRestMm < 285);
  if (process.env.SNOOKER_REPORT) writeFileSync(process.env.SNOOKER_REPORT, JSON.stringify(result, null, 2) + '\n');
  const { playback, summary } = result;
  assert.ok(playback.complete);
  assert.ok(playback.durationErrorMs <= limits.durationMs);
  assert.ok(playback.maxStrikeErrorMs <= limits.strikeMs);
  assert.ok(summary.pathRmsMm <= playback.pathRmsLimitMm, `Overall cue path RMS was ${summary.pathRmsMm} mm`);
  assert.ok(summary.maxRestMm <= playback.maxRestLimitMm, `Worst visible stop was off by ${summary.maxRestMm} mm`);
  if (process.env.SNOOKER_ACCEPTANCE === '1') {
    console.log(result.summary);
    assert.deepEqual(result.problems, [], 'Unresolved physical or film discrepancies');
  }
});
