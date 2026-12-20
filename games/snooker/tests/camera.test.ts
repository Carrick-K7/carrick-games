import assert from 'node:assert/strict';
import { it } from 'vitest';
import * as T from 'three';
import { SnookerGame, newBall, W, H, R, POCKETS, DT, guide, MAX_GUIDE_LENGTH, recommendShot } from '../src/engine';
import {
  SmartCamera,
  frameShot,
  shotPoints,
  cameraPosition,
  choosePocketView,
  framePocket,
  inFrame,
  actionEnvelope,
} from '../src/smart-camera';

it('holds aim and reframes without changing the shot in both rooms', () => {
  const game = new SnookerGame('practice');
  game.world.balls = [newBall(0, 0, { x: 0.45, y: 0.32 }), newBall(8, 1, { x: 2.75, y: 1.45 })];
  const angle = Math.atan2(1.45 - 0.32, 2.75 - 0.45);
  for (const aspect of [1.6, 0.5, 2.2])
    for (const venue of ['masters', 'club']) {
      const pose = frameShot(game, angle, aspect, venue),
        camera = new T.PerspectiveCamera(35, aspect, 0.015, 50);
      camera.position.copy(cameraPosition(pose));
      camera.lookAt(pose.lookX, 0.02625, pose.lookZ);
      camera.updateMatrixWorld();
      const points = shotPoints(game, angle);
      assert.equal(points.length, 3, 'The likely target pocket is available for observation');
      for (const p of points.slice(0, 2)) {
        const screen = new T.Vector3(p.x - W / 2, 0.02625, p.y - H / 2).project(camera);
        assert.ok(Math.abs(screen.x) < 0.81 && Math.abs(screen.y) < 0.62 && screen.z < 1);
      }
      assert.ok(pose.distance < 1.4 && camera.position.y < 0.5, 'Aiming stays close behind the cue at player height');
      const white = new T.Vector3(game.cue.x - W / 2, 0.02625, game.cue.y - H / 2).project(camera);
      assert.ok(white.y < 0, 'Cue is framed in the lower half');
    }
  const opening = new SnookerGame('ai');
  opening.hand = false;
  for (const aspect of [1.6, 0.6, 2.2])
    for (const venue of ['masters', 'club']) {
      const pose = frameShot(opening, recommendShot(opening)!.angle, aspect, venue);
      assert.ok(pose.elevation <= 0.49 && pose.distance < 1.65, 'Opening pack cannot force an aerial aiming view');
      const camera = new T.PerspectiveCamera(35, aspect, 0.015, 50);
      camera.position.copy(cameraPosition(pose));
      camera.lookAt(pose.lookX, 0.02625, pose.lookZ);
      camera.updateMatrixWorld();
      for (const p of shotPoints(opening, recommendShot(opening)!.angle).slice(0, 2)) {
        const q = new T.Vector3(p.x - W / 2, 0.02625, p.y - H / 2).project(camera);
        assert.ok(
          Math.abs(q.x) < 0.81 && Math.abs(q.y) < 0.62 && q.z < 1,
          'Opening white and first target remain framed',
        );
      }
    }

  for (const degrees of [12, 20, 30, 45, 68]) {
    const shaft = (degrees * Math.PI) / 180;
    const pose = frameShot(opening, -0.02, 0.46, 'club', shaft);
    assert.ok(pose.elevation - shaft > 0.18, 'Eye clears the raised shaft');
  }
  const smart = new SmartCamera(),
    input = { game, angle, aspect: 1.6, venue: 'masters', now: 0, locked: false, reducedMotion: false, placing: false };
  smart.update(input);
  smart.update({ ...input, now: 1000 });
  const settled = { ...smart.pose };
  smart.update({ ...input, angle: angle + 0.08, now: 1050 });
  smart.update({ ...input, angle: angle + 0.08, now: 1800 });
  assert.deepEqual(smart.pose, settled, 'Small aiming changes never rotate the camera');
  smart.update({ ...input, angle: angle + 0.8, now: 1900 });
  smart.update({ ...input, angle: angle + 0.8, now: 2300 });
  assert.deepEqual(smart.pose, settled, 'Large changes wait for the aim to settle');
  smart.update({ ...input, angle: angle + 0.8, now: 2700 });
  smart.update({ ...input, angle: angle + 0.8, now: 2900 });
  assert.deepEqual(smart.pose, settled, 'Even large aim changes leave the selected view fixed');
  const lock = { ...smart.pose };
  smart.update({ ...input, angle: angle + 0.8, now: 3100, locked: true });
  smart.update({ ...input, angle: angle + 0.8, now: 5000, locked: true });
  assert.deepEqual(smart.pose, lock, 'Charging and fine aim cancel all transitions');
  const entry = new SmartCamera();
  entry.update(input);
  entry.update({ ...input, now: 180 });
  assert.ok(entry.pose.distance > 2);
  assert.equal(entry.prepareAim(), true);
  assert.deepEqual(entry.pose, settled, 'First pointer completes entry before ray mapping');
  entry.update({ ...input, now: 3000 });
  assert.deepEqual(entry.pose, settled, 'Entry cannot stall halfway or resume while aiming');
  const chosen = angle + Math.PI / 2;
  entry.resume();
  entry.update({ ...input, angle: chosen, now: 4000, reducedMotion: true });
  assert.deepEqual(entry.pose, frameShot(game, chosen, 1.6, 'masters'), 'C frames the currently chosen direction');
  entry.orbit(60, 20);
  const manual = { ...entry.pose };
  entry.update({ ...input, now: 5000 });
  assert.deepEqual(entry.pose, manual);
  assert.equal(entry.prepareAim(), false);
  entry.resume();
  entry.update({ ...input, now: 6000, reducedMotion: true });
  assert.equal(entry.manual, false);
  assert.deepEqual(entry.pose, settled);
  const pause = new SmartCamera();
  pause.update(input);
  pause.update({ ...input, now: 180 });
  const partial = { ...pause.pose };
  pause.update({ ...input, now: 180, locked: true });
  pause.update({ ...input, now: 4180, locked: true });
  assert.deepEqual(pause.pose, partial);
  pause.update({ ...input, now: 4180 });
  assert.deepEqual(pause.pose, partial, 'Paused clock does not jump the entry transition');
  pause.update({ ...input, now: 5000 });
  assert.deepEqual(pause.pose, settled);
  assert.equal(MAX_GUIDE_LENGTH, 500);
  const balls = [newBall(0, 0, { x: 0.2, y: H / 2 }), newBall(8, 1, { x: 0.5, y: H / 2 })];
  const normal = guide(balls, 0, 100).segments.find((s) => s.kind === 'object'),
    extended = guide(balls, 0, 500).segments.find((s) => s.kind === 'object');
  assert.ok(normal && extended);
  assert.ok(
    Math.hypot(extended.b.x - extended.a.x, extended.b.y - extended.a.y) >
      Math.hypot(normal.b.x - normal.a.x, normal.b.y - normal.a.y) * 4,
  );
  balls.push(newBall(9, 1, { x: 1.5, y: H / 2 }));
  const stop = guide(balls, 0, 500).segments.find((s) => s.kind === 'object');
  assert.ok(stop && stop.b.x < 1.5);
  const rebounds = guide([newBall(0, 0, { x: W * 0.31, y: H / 2 })], Math.PI / 2, 500);
  assert.ok(rebounds.segments.length > 3);
  for (const s of rebounds.segments)
    for (const p of [s.a, s.b]) assert.ok(p.x > -0.12 && p.x < W + 0.12 && p.y > -0.12 && p.y < H + 0.12);
  assert.deepEqual(guide(balls, 0, 900), guide(balls, 0, 500));
  assert.equal(guide(balls, 0, 0).segments.length, 0);
});

it('cuts to a slow middle pot only on the cloth where it reaches the lip', () => {
  for (const pace of ['standard', 'fast'] as const) {
    const g = new SnookerGame('practice', pace);
    const red = newBall(8, 1, { x: W / 2, y: 0.3 });
    red.ry = red.vy = -0.275;
    g.world.balls = [g.cue, red];
    const before = g.snapshot();
    const view = choosePocketView(g);
    assert.deepEqual(g.snapshot(), before);
    for (let i = 0; i < 960 && g.world.moving(); i++) g.world.tick();
    if (pace === 'standard') {
      assert.ok(red.active);
      assert.equal(view, null);
    } else {
      assert.equal(red.pocket, 1);
      assert.deepEqual(view, { ballId: red.id, pocket: 1, eta: red.sunkAt });
    }
  }
});

it('follows physical pots, banks, cuts and pack splits without repeated camera cuts', () => {
  function setup(index = 1) {
    const g = new SnookerGame('practice'),
      p = POCKETS[index];
    const inward =
      index === 1
        ? { x: 0, y: 1 }
        : index === 4
          ? { x: 0, y: -1 }
          : { x: p.x < 0 ? Math.SQRT1_2 : -Math.SQRT1_2, y: p.y < 0 ? Math.SQRT1_2 : -Math.SQRT1_2 };
    const obj = { x: p.x + inward.x * 0.7, y: p.y + inward.y * 0.7 };
    g.world.balls = [newBall(0, 0, { x: obj.x + inward.x * 0.3, y: obj.y + inward.y * 0.3 }), newBall(8, 1, obj)];
    const b = g.balls[1];
    b.vx = b.rx = -inward.x * 0.65;
    b.vy = b.ry = -inward.y * 0.65;
    return g;
  }
  for (let index = 0; index < 6; index++)
    for (const aspect of [1.6, 0.5, 2.2])
      for (const venue of ['masters', 'club']) {
        const g = setup(index),
          view = choosePocketView(g);
        assert.equal(view?.pocket, index);
        const pose = framePocket(g, view!, aspect, venue),
          camera = new T.PerspectiveCamera(35, aspect, 0.015, 50);
        camera.position.copy(cameraPosition(pose));
        camera.lookAt(pose.lookX, R, pose.lookZ);
        camera.updateMatrixWorld();
        for (const b of [g.balls[1], POCKETS[index]]) {
          const v = new T.Vector3(b.x - W / 2, R, b.y - H / 2).project(camera);
          assert.ok(Math.abs(v.x) < 0.81 && Math.abs(v.y) < 0.62 && v.z < 1);
        }
        const p = POCKETS[index],
          b = g.balls[1];
        assert.ok(
          (camera.position.x - (p.x - W / 2)) * (p.x - b.x) + (camera.position.z - (p.y - H / 2)) * (p.y - b.y) > 0,
          'Camera stands beyond the receiving pocket',
        );
        assert.ok(camera.position.y > 0.5, 'Camera clears the rails');
      }
  const blocked = setup();
  blocked.balls.push(newBall(9, 1, { x: W / 2, y: 0.22 }));
  assert.equal(choosePocketView(blocked), null);
  const pack = setup();
  const extra = newBall(9, 1, { x: 1, y: 0.8 });
  extra.vx = 0.5;
  pack.balls.push(extra);
  assert.equal(choosePocketView(pack), null);
  const cueRun = setup();
  cueRun.cue.vx = 1.8;
  assert.equal(choosePocketView(cueRun), null);
  const scratch = setup();
  scratch.cue.x = W / 2;
  scratch.cue.y = H - 0.2;
  scratch.cue.vy = 0.6;
  assert.equal(choosePocketView(scratch), null);
  const late = setup();
  late.balls[1].y = 0.06;
  late.balls[1].vy = -2;
  late.balls[1].ry = -2;
  assert.equal(choosePocketView(late), null);
  const inputFor = (game: SnookerGame, angle = 0, aspect = 1.6) => ({
    game,
    angle,
    aspect,
    venue: 'masters',
    now: 0,
    locked: false,
    reducedMotion: false,
    placing: false,
  });
  const probe = setup(),
    before = JSON.stringify(probe.world);
  let events = 0;
  probe.world.onEvent = () => events++;
  const envelope = actionEnvelope(probe);
  assert.ok(envelope.length > 2);
  assert.equal(JSON.stringify(probe.world), before);
  assert.equal(events, 0, 'Forecast cannot mutate physics or emit sound');
  const results = [];
  for (const aspect of [0.6, 1.6, 2.2])
    for (const kind of ['pot', 'cut', 'bank', 'pack'])
      for (const power of [25, 65, 90]) {
        const g = new SnookerGame('practice');
        if (kind === 'pack') g.hand = false;
        else
          g.world.balls =
            kind === 'bank'
              ? [newBall(0, 0, { x: 1, y: 0.65 }), newBall(8, 1, { x: 2.9, y: 1.4 })]
              : [newBall(0, 0, { x: W / 2, y: 1.35 }), newBall(8, 1, { x: W / 2, y: 0.65 })];
        const angle = kind === 'bank' ? -0.5 : kind === 'pack' ? 0 : -Math.PI / 2 + (kind === 'cut' ? 0.065 : 0);
        const director = new SmartCamera(),
          i = inputFor(g, angle, aspect);
        director.update(i);
        director.update({ ...i, now: 1000 });
        g.shoot(angle, power, { x: 0, y: kind === 'pot' ? 0.6 : -0.6 });
        let phases: string[] = [],
          cuts = 0,
          previous = cameraPosition(director.pose),
          lastYaw = director.pose.yaw;
        for (let n = 0; n < 5000 && g.status === 'moving'; n++) {
          g.tick(DT);
          if (n % 4) continue;
          director.update({ ...i, now: 1100 + n * DT * 1000 });
          const phase = director.observation;
          if (phases[phases.length - 1] !== phase) phases.push(phase);
          const position = cameraPosition(director.pose);
          if (position.distanceTo(previous) > 1) cuts++;
          previous = position;
          if (g.cue.active) {
            assert.ok(
              inFrame(director.pose, g.cue, aspect, 0.99),
              `Entire white stays visible: ${aspect}/${kind}/${power}/${n}`,
            );
            if (g.world.potted.some((id) => id !== 0) && g.status === 'moving')
              assert.equal(phase, 'follow', 'A pot goes directly to cue follow');
          }
          if (phase === 'follow')
            assert.ok(
              Math.abs(Math.atan2(Math.sin(director.pose.yaw - lastYaw), Math.cos(director.pose.yaw - lastYaw))) < 0.06,
              'Cue tracking never spins at a rebound',
            );
          lastYaw = director.pose.yaw;
          if (phase !== 'follow')
            for (const b of g.balls.filter((b) => b.active && Math.hypot(b.vx, b.vy) > 0.12))
              assert.ok(
                inFrame(director.pose, b, aspect, 0.99),
                `Moving object stays visible: ${aspect}/${kind}/${power}`,
              );
        }
        assert.ok(cuts <= 1, `No repeated cuts: ${aspect}/${kind}/${power}`);
        assert.ok(phases.filter((p) => p === 'follow').length <= 1, 'No cycling out of cue tracking');
        results.push({ aspect, kind, power, phases, cuts });
      }
  // Same elapsed time, different action: no timer forces a harmless soft shot
  // into an overview, whereas a hard cut needs predictive coverage immediately.
  const soft = results.find((r) => r.aspect === 1.6 && r.kind === 'cut' && r.power === 25),
    hard = results.find((r) => r.aspect === 1.6 && r.kind === 'cut' && r.power === 90);
  assert.ok(soft && hard);
  assert.equal(soft.phases[0], 'stroke');
  assert.ok(!soft.phases.includes('table'));
  assert.equal(hard.phases[0], 'table');
  const g = setup(),
    tracker = new SmartCamera(),
    i = inputFor(g);
  tracker.update(i);
  tracker.update({ ...i, now: 1000 });
  g.status = 'moving';
  g.balls[1].active = false;
  g.world.potted = [8];
  g.cue.vx = 0.0;
  tracker.update({ ...i, now: 1100 });
  for (let n = 1; n <= 180; n++) {
    g.world.time = n / 60;
    tracker.update({ ...i, now: 1100 + (n * 1000) / 60 });
  }
  const held = { ...tracker.pose };
  for (let n = 0; n < 60; n++) {
    g.world.time += 1 / 60;
    g.cue.x += n < 30 ? 0.001 : -0.001;
    tracker.update({ ...i, now: 4200 + (n * 1000) / 60 });
  }
  for (const field of Object.keys(held) as (keyof typeof held)[])
    assert.ok(
      Math.abs(tracker.pose[field] - held[field]) < 1e-6,
      'Small white-ball movements inside the composition dead zone do not move the camera',
    );
  tracker.orbit(40, 10);
  const manual = { ...tracker.pose };
  g.world.time += 0.2;
  tracker.update({ ...i, now: 5300 });
  assert.deepEqual(tracker.pose, manual);
  tracker.resume();
  tracker.update({ ...i, now: 5400, reducedMotion: true });
  assert.equal(tracker.manual, false);
  assert.equal(tracker.observation, 'follow');
  const paused = { ...tracker.pose };
  tracker.update({ ...i, now: 5500, locked: true });
  tracker.update({ ...i, now: 15500, locked: true });
  assert.deepEqual(tracker.pose, paused);
  tracker.update({ ...i, now: 15500 });
  assert.deepEqual(tracker.pose, paused, 'Resuming pause does not jump a tracking view');
  g.cue.active = false;
  g.world.potted.push(0);
  tracker.update({ ...i, now: 15600, reducedMotion: true });
  assert.equal(tracker.observation, 'table');
  assert.ok(tracker.pose.elevation > 1.5);
  g.status = 'ready';
  tracker.update({ ...i, now: 15700 });
  const end = { ...tracker.pose };
  tracker.update({ ...i, now: 16100 });
  assert.deepEqual(tracker.pose, end, 'Hold the settled shot before the next entry');
}, 30000);
