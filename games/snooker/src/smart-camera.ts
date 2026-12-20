import * as T from 'three';
import { W, H, R, DT, World, POCKETS, guide, raycast, clamp, distance, type SnookerGame, type Vec } from './engine';

export const SMART_FOV = 35;

export type SmartPose = {
  x: number;
  z: number;
  yaw: number;
  elevation: number;
  distance: number;
  lookX: number;
  lookZ: number;
};
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
export function cameraPosition(p: SmartPose) {
  const d = Math.cos(p.elevation) * p.distance;
  return new T.Vector3(
    p.x + Math.sin(p.yaw) * d,
    R + Math.max(0.19, Math.sin(p.elevation) * p.distance),
    p.z + Math.cos(p.yaw) * d,
  );
}
export function shotPoints(game: SnookerGame, angle: number): Vec[] {
  const cue = game.cue,
    points: Vec[] = [{ x: cue.x, y: cue.y }];
  const g = guide(game.balls, angle, 500);
  if (g.ball && g.ghost) {
    points.push({ x: g.ball.x, y: g.ball.y });
    const dx = g.ball.x - g.ghost.x,
      dy = g.ball.y - g.ghost.y,
      d = Math.hypot(dx, dy);
    const candidates = POCKETS.map((p) => ({
      p,
      along: ((p.x - g.ball!.x) * dx + (p.y - g.ball!.y) * dy) / d,
      across: Math.abs((p.x - g.ball!.x) * dy - (p.y - g.ball!.y) * dx) / d,
    }))
      .filter((p) => p.along > 0 && p.across < 0.2)
      .sort((a, b) => a.across - b.across);
    if (candidates[0]) points.push(candidates[0].p);
  } else if (g.segments[0]) points.push(g.segments[0].b);
  return points;
}
function fit(p: SmartPose, points: Vec[], aspect: number, venue: string) {
  const camera = new T.PerspectiveCamera(SMART_FOV, aspect, 0.015, 50);
  for (let i = 0; i < 230; i++) {
    const position = cameraPosition(p),
      outside =
        Math.abs(position.x) > (venue === 'club' ? 4.1 : 6.2) || Math.abs(position.z) > (venue === 'club' ? 3.3 : 6.2);
    if (outside && p.elevation < 1.25) {
      p.elevation += 0.04;
      continue;
    }
    camera.position.copy(position);
    camera.lookAt(p.lookX, R, p.lookZ);
    camera.updateMatrixWorld();
    const projected = points.map((o) => new T.Vector3(o.x - W / 2, R, o.y - H / 2).project(camera));
    if (projected.every((o) => Math.abs(o.x) < 0.8 && Math.abs(o.y) < 0.61 && o.z > -1 && o.z < 1)) break;
    p.distance += 0.065;
  }
  return p;
}
export function frameShot(
  game: SnookerGame,
  angle: number,
  aspect: number,
  venue: string,
  shaftElevation = 0,
): SmartPose {
  const points = shotPoints(game, angle),
    cue = points[0],
    target = points[1] ?? cue;
  const span = distance(cue, target),
    ahead = clamp(span * 0.32, 0.22, 0.65);
  // Eye behind the cue, just above the shaft. Frame the two balls, not the
  // entire pocket route: a distant pocket must not turn aiming into an aerial view.
  const visible = points
    .slice(0, 2)
    .flatMap((p) => [p, { x: p.x - R * 1.5, y: p.y - R * 1.5 }, { x: p.x + R * 1.5, y: p.y + R * 1.5 }]);
  const base: SmartPose = {
    x: cue.x - W / 2,
    z: cue.y - H / 2,
    yaw: -angle - Math.PI / 2,
    elevation: Math.max(0.34, shaftElevation + 0.19),
    distance: 0.85,
    lookX: cue.x + Math.cos(angle) * ahead - W / 2,
    lookZ: cue.y + Math.sin(angle) * ahead - H / 2,
  };
  let pose = fit({ ...base }, visible, aspect, venue);
  // Lift only as needed for a rail-side white or an object hidden behind a
  // nearer ball. Keep the low player view when the sight line is already clear.
  for (let n = 0; n < 12; n++) {
    const eye = cameraPosition(pose),
      end = new T.Vector3(target.x - W / 2, R * 1.65, target.y - H / 2),
      ray = end.clone().sub(eye),
      length = ray.length();
    ray.normalize();
    const blocked = game.balls.some((b) => {
      if (!b.active || b.id === 0 || distance(b, target) < R) return false;
      const v = new T.Vector3(b.x - W / 2, R, b.y - H / 2).sub(eye),
        t = v.dot(ray);
      return t > 0 && t < length - R && v.addScaledVector(ray, -t).length() < R * 0.95;
    });
    const white = new T.Vector3(cue.x - W / 2, R, cue.y - H / 2),
      rail = [
        ['x', W / 2],
        ['z', H / 2],
      ] as const;
    const hiddenRail = rail.some(([axis, edge]) => {
      if (Math.abs(eye[axis]) <= edge) return false;
      const t = (Math.sign(eye[axis]) * edge - eye[axis]) / (white[axis] - eye[axis]);
      return t > 0 && t < 1 && eye.y + (white.y - eye.y) * t < 0.052;
    });
    if (!blocked && !hiddenRail) break;
    // A clustered target need not expose its whole centre. Cap that lift,
    // and refit from player distance instead of accumulating every zoom-out.
    const limit = hiddenRail ? 0.84 : 0.49;
    if (pose.elevation >= limit) break;
    pose = fit({ ...base, elevation: Math.min(limit, pose.elevation + 0.025) }, visible, aspect, venue);
  }
  return pose;
}
function frameTable(yaw: number, aspect: number, venue: string, overhead = false): SmartPose {
  return fit(
    { x: 0, z: 0, yaw, elevation: overhead ? 1.52 : 0.93, distance: 3, lookX: 0, lookZ: 0 },
    [
      { x: -0.16, y: -0.16 },
      { x: W + 0.16, y: -0.16 },
      { x: W + 0.16, y: H + 0.16 },
      { x: -0.16, y: H + 0.16 },
    ],
    aspect,
    venue,
  );
}
// A steady elevated tracking view after the pot. Keep the camera bearing
// fixed through cushion rebounds; only its position follows the cue ball.
export function frameCueFollow(game: SnookerGame, yaw: number, aspect: number, venue: string): SmartPose {
  const cue = game.cue,
    lead = { x: clamp(cue.x + cue.vx * 0.55, R, W - R), y: clamp(cue.y + cue.vy * 0.55, R, H - R) };
  const x = (cue.x + lead.x) * 0.5 - W / 2,
    z = (cue.y + lead.y) * 0.5 - H / 2;
  const points: Vec[] = [cue, lead];
  for (const dx of [-0.6, 0.6])
    for (const dy of [-0.48, 0.48]) points.push({ x: clamp(cue.x + dx, R, W - R), y: clamp(cue.y + dy, R, H - R) });
  return fit({ x, z, yaw, elevation: 1.08, distance: 2.8, lookX: x, lookZ: z }, points, aspect, venue);
}
export type PocketView = { ballId: number; pocket: number; eta: number };
// An actual unobstructed trajectory, not the pre-shot suggestion, earns a
// pocket view. Safeties, pack splits and important cue-ball travel stay wide.
export function choosePocketView(game: SnookerGame): PocketView | null {
  const moving = game.balls.filter((b) => b.active && Math.hypot(b.vx, b.vy) > 0.12);
  if (moving.filter((b) => b.value > 0).length !== 1) return null;
  const cue = game.cue,
    cueSpeed = cue.active ? Math.hypot(cue.vx, cue.vy) : 0;
  if (cueSpeed > 1.2 || game.world.potted.includes(0)) return null;
  if (
    cueSpeed > 0.12 &&
    raycast(cue, { x: cue.vx / cueSpeed, y: cue.vy / cueSpeed }, game.balls, 1.6 * cueSpeed)?.pocket !== undefined
  )
    return null;
  const ball = moving.find((b) => b.value > 0)!;
  if (cueSpeed > 0.18 && distance(cue, ball) > 1.05) return null;
  const speed = Math.hypot(ball.vx, ball.vy),
    dir = { x: ball.vx / speed, y: ball.vy / speed };
  const hit = raycast(ball, dir, game.balls, 4, [ball.id]);
  if (hit?.pocket === undefined) return null;
  // A clear line can still stop short, catch the facing or bounce out.
  // Forecast only the approaching ball after the obstruction checks above.
  const rolling = { ...ball };
  const sim = new World([rolling], game.world.pace);
  for (let i = 0; i < 2.6 / DT && rolling.active && sim.moving(); i++) sim.tick();
  if (rolling.active || rolling.pocket !== hit.pocket || rolling.sunkAt < 0.48) return null;
  return { ballId: ball.id, pocket: hit.pocket, eta: rolling.sunkAt };
}
export function framePocket(game: SnookerGame, view: PocketView, aspect: number, venue: string): SmartPose {
  const ball = game.balls.find((b) => b.id === view.ballId)!,
    pocket = POCKETS[view.pocket];
  const d = distance(ball, pocket),
    dx = (pocket.x - ball.x) / d,
    dz = (pocket.y - ball.y) / d;
  const lookX = (ball.x + pocket.x) / 2 - W / 2,
    lookZ = (ball.y + pocket.y) / 2 - H / 2;
  // Stand beyond the receiving pocket, a little to one side of the line,
  // looking back towards the incoming ball. Stay above the cushion nose.
  const x = pocket.x - W / 2 + dx * 0.8 - dz * 0.22,
    z = pocket.y - H / 2 + dz * 0.8 + dx * 0.22;
  const height = 0.8,
    horizontal = Math.hypot(x - lookX, z - lookZ);
  const points: Vec[] = [
    ball,
    pocket,
    { x: pocket.x - 0.08, y: pocket.y - 0.08 },
    { x: pocket.x + 0.08, y: pocket.y + 0.08 },
  ];
  const cue = game.cue;
  if (cue.active) {
    points.push(cue, { x: clamp(cue.x + cue.vx * 0.65, R, W - R), y: clamp(cue.y + cue.vy * 0.65, R, H - R) });
  }
  return fit(
    {
      x: lookX,
      z: lookZ,
      lookX,
      lookZ,
      yaw: Math.atan2(x - lookX, z - lookZ),
      elevation: Math.atan2(height, horizontal),
      distance: Math.hypot(horizontal, height),
    },
    points,
    aspect,
    venue,
  );
}
// Check the whole ball, including the near plane, rather than only its centre.
export function inFrame(pose: SmartPose, point: Vec, aspect: number, margin = 0.84) {
  const camera = new T.PerspectiveCamera(SMART_FOV, aspect, 0.015, 50);
  camera.position.copy(cameraPosition(pose));
  camera.lookAt(pose.lookX, R, pose.lookZ);
  camera.updateMatrixWorld();
  return [
    [0, 0, 0],
    [R, 0, 0],
    [-R, 0, 0],
    [0, R, 0],
    [0, -R, 0],
    [0, 0, R],
    [0, 0, -R],
  ].every(([x, y, z]) => {
    const p = new T.Vector3(point.x - W / 2 + x, R + y, point.y - H / 2 + z).project(camera);
    return Math.abs(p.x) < margin && Math.abs(p.y) < margin && p.z > -1 && p.z < 1;
  });
}
// A short isolated physics forecast includes cushions, spin, collisions and
// pockets. Reused for 100 ms; it never emits audio or mutates the live world.
export function actionEnvelope(game: SnookerGame, cueOnly = false): Vec[] {
  const sim = new World(game.balls.map((b) => ({ ...b })), game.world.pace),
    points: Vec[] = [];
  const collect = () => {
    for (const b of sim.balls)
      if (b.active && (b.id === 0 || (!cueOnly && Math.hypot(b.vx, b.vy) > 0.06))) points.push({ x: b.x, y: b.y });
  };
  collect();
  for (let n = 0; n < 180; n++) {
    sim.tick(DT);
    if (n % 12 === 11) collect();
  }
  if (!points.length) return [];
  const b = bounds(points);
  // Four corners conservatively cover every sampled path, keeping per-frame
  // visibility checks independent of how many balls are moving in the pack.
  return [
    { x: b.left, y: b.top },
    { x: b.left, y: b.bottom },
    { x: b.right, y: b.top },
    { x: b.right, y: b.bottom },
  ];
}
function bounds(points: Vec[]) {
  return {
    left: Math.min(...points.map((p) => p.x)),
    right: Math.max(...points.map((p) => p.x)),
    top: Math.min(...points.map((p) => p.y)),
    bottom: Math.max(...points.map((p) => p.y)),
  };
}
function frameAction(points: Vec[], yaw: number, aspect: number, venue: string): SmartPose {
  if (!points.length) return frameTable(yaw, aspect, venue);
  const b = bounds(points),
    x = (b.left + b.right) / 2 - W / 2,
    z = (b.top + b.bottom) / 2 - H / 2;
  if (b.right - b.left > W * 0.68 || b.bottom - b.top > H * 0.78) return frameTable(yaw, aspect, venue);
  const corners: Vec[] = [];
  for (const x of [b.left - 0.22, b.right + 0.22])
    for (const y of [b.top - 0.2, b.bottom + 0.2]) corners.push({ x, y });
  return fit({ x, z, yaw, elevation: 0.98, distance: 2.5, lookX: x, lookZ: z }, corners, aspect, venue);
}
export type SmartInput = {
  game: SnookerGame;
  angle: number;
  shaftElevation?: number;
  aspect: number;
  venue: string;
  now: number;
  locked: boolean;
  reducedMotion: boolean;
  placing: boolean;
};
export class SmartCamera {
  pose: SmartPose = { x: 0, z: 0, yaw: 0.045, elevation: 0.74, distance: 5, lookX: 0, lookZ: 0 };
  manual = false;
  private key = '';
  private mode = '';
  private layout = '';
  private force = true;
  private wasMoving = false;
  private movingKey = '';
  private masterYaw = 0;
  private wide = false;
  private overhead = false;
  private following = false;
  private usedPocket = false;
  private contactAt: number | null = null;
  private settledAt = -Infinity;
  private candidate: (PocketView & { since: number }) | null = null;
  private pocketView: (PocketView & { at: number; lostAt: number | null }) | null = null;
  private transition: { from: SmartPose; to: SmartPose; at: number; duration: number } | null = null;
  private cue = { x: 0, z: 0 };
  private forecastAt = -Infinity;
  private forecast: Vec[] = [];
  private followTime = 0;
  private followYaw = 0;
  private followTarget: SmartPose | null = null;
  private followVelocity: SmartPose = { x: 0, z: 0, yaw: 0, elevation: 0, distance: 0, lookX: 0, lookZ: 0 };
  private pausedAt: number | null = null;
  get observation(): 'aim' | 'stroke' | 'table' | 'pocket' | 'follow' {
    return this.wasMoving
      ? this.following
        ? 'follow'
        : this.pocketView
          ? 'pocket'
          : this.wide
            ? 'table'
            : 'stroke'
      : 'aim';
  }
  update(input: SmartInput) {
    const { game: g, angle, aspect, venue, now, locked, reducedMotion, placing } = input;
    const moving = g.status === 'moving',
      key = [g.frame, g.shotCount, g.turn].join('/'),
      // Only reframe when the shaft approaches the eye. Quantising the
      // clearance avoids chasing tiny changes during fine aim.
      shaft = moving ? 0 : Math.ceil(Math.max(0, (input.shaftElevation ?? 0) - 0.15) * 12) / 12,
      layout = aspect.toFixed(3) + '/' + venue + '/' + shaft;
    this.cue = { x: g.cue.x - W / 2, z: g.cue.y - H / 2 };
    if (locked) {
      if (this.pausedAt === null) this.pausedAt = now;
      return false;
    }
    if (this.pausedAt !== null) {
      if (this.transition) this.transition.at += now - this.pausedAt;
      this.pausedAt = null;
    }
    if (moving && (!this.wasMoving || key !== this.movingKey)) {
      this.movingKey = key;
      this.contactAt = null;
      this.wide = false;
      this.overhead = false;
      this.following = false;
      this.usedPocket = false;
      this.candidate = null;
      this.pocketView = null;
      this.followTarget = null;
      this.forecastAt = -Infinity;
      this.masterYaw = this.pose.yaw;
      this.force = false;
      this.stop();
    }
    if (!moving && this.wasMoving) {
      this.manual = false;
      this.force = true;
      this.pocketView = null;
      this.settledAt = now;
      this.stop();
    }
    this.wasMoving = moving;
    if (!moving && key !== this.key) {
      this.key = key;
      this.manual = false;
      this.force = true;
    }
    if (this.manual) return false;
    if (!moving) {
      if (now - this.settledAt < 700) return this.protectCoverage(g, aspect, venue);
      const mode = g.humanTurn && g.status === 'ready' && g.cue.active && !placing && !g.blackChoice ? 'shot' : 'wide';
      if (this.force || mode !== this.mode || layout !== this.layout) {
        this.move(
          mode === 'shot' ? frameShot(g, angle, aspect, venue, shaft + 0.15) : frameTable(this.pose.yaw, aspect, venue),
          now,
          700,
        );
        this.mode = mode;
        this.layout = layout;
        this.force = false;
      }
      return this.advance(now, reducedMotion);
    }
    const potted = g.cue.active && g.world.potted.some((id) => id !== 0);
    const refresh =
      g.world.time - this.forecastAt >= 0.1 || this.force || layout !== this.layout || potted !== this.following;
    if (refresh) {
      this.forecast = actionEnvelope(g, potted);
      this.forecastAt = g.world.time;
      this.layout = layout;
    }
    if (!g.cue.active) {
      this.following = false;
      if (!this.overhead || this.force || refresh) {
        if (!this.overhead || this.force) this.move(frameTable(this.masterYaw, aspect, venue, true), now, 550);
        this.overhead = true;
        this.wide = true;
        this.pocketView = null;
        this.force = false;
      }
      return this.advance(now, reducedMotion);
    }
    if (potted) {
      if (!this.following || !this.followTarget) {
        if (!this.following) this.followYaw = this.pose.yaw;
        this.following = true;
        this.wide = true;
        this.pocketView = null;
        this.usedPocket = true;
        this.followTarget = frameCueFollow(g, this.followYaw, aspect, venue);
        this.followTime = g.world.time;
        this.followTarget.distance = Math.max(this.followTarget.distance, this.pose.distance);
        for (const field of Object.keys(this.followVelocity) as (keyof SmartPose)[]) this.followVelocity[field] = 0;
        // One continuous follower handles both the handoff and travel. Moving
        // the endpoint of a timed interpolation caused visible 10 Hz steps.
        this.stop();
      }
      // Move only the excess beyond a small world-space dead zone. Recentring
      // the whole composition at its boundary caused a start/stop pan pulse.
      const target = this.followTarget,
        dx = this.cue.x - target.x,
        dz = this.cue.z - target.z;
      const panX = dx - clamp(dx, -0.22, 0.22),
        panZ = dz - clamp(dz, -0.18, 0.18);
      target.x += panX;
      target.lookX += panX;
      target.z += panZ;
      target.lookZ += panZ;
      if (refresh) {
        const coverage = fit({ ...target }, this.forecast, aspect, venue);
        target.distance = Math.max(target.distance, coverage.distance, this.pose.distance);
      }
      const desired = this.followTarget,
        dt = clamp(g.world.time - this.followTime, 0, 0.1);
      this.followTime = g.world.time;
      // Exact critically damped response preserves velocity when a forecast
      // changes or the white rebounds. Essential tracking stays smooth even
      // with reduced-motion enabled; that preference only skips scenic moves.
      const omega = 7,
        decay = Math.exp(-omega * dt);
      for (const field of Object.keys(this.pose) as (keyof SmartPose)[]) {
        if (dt === 0) continue;
        const error = field === 'yaw' ? wrap(this.pose[field] - desired[field]) : this.pose[field] - desired[field];
        const velocity = this.followVelocity[field],
          c = velocity + omega * error;
        this.pose[field] = desired[field] + (error + c * dt) * decay;
        this.followVelocity[field] = (velocity - omega * c * dt) * decay;
      }
      this.force = false;
      if (this.protectCoverage(g, aspect, venue)) {
        // Retain emergency coverage: never shrink back to the stale target
        // and trigger the same protection again on the next frame.
        desired.distance = Math.max(desired.distance, this.pose.distance);
        this.followVelocity.distance = Math.max(0, this.followVelocity.distance);
      }
      return true;
    }
    if (this.overhead) {
      if (this.force || refresh) {
        this.pose = frameTable(this.masterYaw, aspect, venue, true);
        this.force = false;
        return true;
      }
      return false;
    }
    if (this.contactAt === null && g.world.first.length) this.contactAt = g.world.time;
    if (this.pocketView) {
      const view = this.pocketView,
        ball = g.balls.find((b) => b.id === view.ballId),
        speed = ball?.active ? Math.hypot(ball.vx, ball.vy) : 0;
      const heading =
        ball && speed > 0.06 ? raycast(ball, { x: ball.vx / speed, y: ball.vy / speed }, g.balls, 4, [ball.id]) : null;
      if (heading?.pocket !== view.pocket) {
        if (view.lostAt === null) view.lostAt = g.world.time;
      } else view.lostAt = null;
      if (
        this.force ||
        !this.forecast.every((p) => inFrame(this.pose, p, aspect, 0.8)) ||
        (g.world.time - view.at > 1.6 && view.lostAt !== null && g.world.time - view.lostAt > 0.5)
      ) {
        this.pocketView = null;
        this.wide = true;
        this.move(frameAction(this.forecast, this.masterYaw, aspect, venue), now, 550);
      }
    } else if (!this.wide) {
      if (refresh) {
        const candidate = this.contactAt !== null && !this.usedPocket ? choosePocketView(g) : null;
        if (candidate && candidate.eta >= 0.9) {
          if (this.candidate?.ballId !== candidate.ballId || this.candidate?.pocket !== candidate.pocket)
            this.candidate = { ...candidate, since: g.world.time };
        } else this.candidate = null;
      }
      if (refresh && this.candidate && g.world.time - this.candidate.since >= 0.24) {
        const pose = framePocket(g, this.candidate, aspect, venue);
        // Inserts must add detail without reversing the viewer's orientation.
        if (
          Math.abs(wrap(pose.yaw - this.masterYaw)) < 0.65 &&
          pose.distance < 3.4 &&
          this.forecast.every((p) => inFrame(pose, p, aspect, 0.78))
        ) {
          this.pocketView = { ...this.candidate, at: g.world.time, lostAt: null };
          this.usedPocket = true;
          this.move(pose, now, 500);
        }
      }
      if (
        !this.pocketView &&
        (this.force ||
          (this.contactAt !== null &&
            g.balls.filter((b) => b.active && b.value > 0 && Math.hypot(b.vx, b.vy) > 0.12).length > 1) ||
          !this.forecast.every((p) => inFrame(this.pose, p, aspect, 0.8)))
      ) {
        this.wide = true;
        this.usedPocket = true;
        this.move(frameAction(this.forecast, this.masterYaw, aspect, venue), now, 550);
      }
    } else if (refresh) {
      const destination = this.transition?.to ?? this.pose;
      if (this.force || !this.forecast.every((p) => inFrame(destination, p, aspect, 0.72))) {
        const desired = frameAction(this.forecast, this.masterYaw, aspect, venue);
        // Coverage only grows until a pot. No repeated close/wide zoom cycle.
        desired.distance = Math.max(desired.distance, destination.distance);
        // A fresh forecast can extend well past the previous frame after a
        // rebound. Start from the displayed pose so a late update cannot
        // apply an almost-complete easing curve to the new destination.
        this.move(desired, now, this.transition ? 340 : 550);
      }
    }
    this.force = false;
    const changed = this.advance(now, reducedMotion);
    return this.protectCoverage(g, aspect, venue) || changed;
  }
  private protectCoverage(game: SnookerGame, aspect: number, venue: string) {
    const points = game.balls.filter(
      (b) => b.active && (b.id === 0 || (!this.following && Math.hypot(b.vx, b.vy) > 0.06)),
    );
    if (points.every((p) => inFrame(this.pose, p, aspect, 0.9))) return false;
    // Widen before any sphere touches the screen edge. Never wait for the
    // white to disappear. Overhead is a final recovery, not a routine cut.
    const safe = fit(
      { ...this.pose },
      points.flatMap((p) => [p, { x: p.x - R * 2, y: p.y - R * 2 }, { x: p.x + R * 2, y: p.y + R * 2 }]),
      aspect,
      venue,
    );
    if (points.every((p) => inFrame(safe, p, aspect, 0.94))) this.pose = safe;
    else {
      this.pose = frameTable(this.masterYaw, aspect, venue, true);
      this.overhead = true;
      this.wide = true;
      this.pocketView = null;
      this.stop();
    }
    if (this.transition) {
      this.transition.from = { ...this.pose };
      this.transition.to.distance = Math.max(this.transition.to.distance, this.pose.distance);
    }
    return true;
  }
  private advance(now: number, reducedMotion: boolean) {
    if (!this.transition) return false;
    const { from, to, at, duration } = this.transition,
      t = reducedMotion ? 1 : clamp((now - at) / duration, 0, 1),
      k = t * t * (3 - 2 * t);
    for (const field of Object.keys(this.pose) as (keyof SmartPose)[])
      this.pose[field] = from[field] + (field === 'yaw' ? wrap(to[field] - from[field]) : to[field] - from[field]) * k;
    if (t === 1) {
      this.pose = { ...to };
      this.stop();
    }
    return true;
  }
  private move(to: SmartPose, at: number, duration: number) {
    this.transition = { from: { ...this.pose }, to, at, duration };
  }
  // Finish the single entry/reframe BEFORE mapping a pointer to the cloth.
  // Subsequent aim, fine adjustment and power gestures keep exactly this pose.
  prepareAim() {
    if (this.manual || this.wasMoving || this.mode !== 'shot' || !this.transition) return false;
    this.pose = { ...this.transition.to };
    this.stop();
    return true;
  }
  stop() {
    this.transition = null;
  }
  resume() {
    this.manual = false;
    this.force = true;
    this.followTarget = null;
    this.settledAt = -Infinity;
    this.stop();
  }
  seed(pose: SmartPose) {
    this.pose = { ...pose };
    this.resume();
  }
  private takeOver() {
    if (!this.manual) {
      const p = cameraPosition(this.pose),
        dx = p.x - this.cue.x,
        dz = p.z - this.cue.z,
        dy = p.y - R;
      this.pose = {
        ...this.pose,
        x: this.cue.x,
        z: this.cue.z,
        yaw: Math.atan2(dx, dz),
        elevation: Math.atan2(dy, Math.hypot(dx, dz)),
        distance: Math.hypot(dx, dy, dz),
      };
    }
    this.manual = true;
    this.stop();
  }
  orbit(dx: number, dy: number) {
    this.takeOver();
    const delta = -dx * 0.006,
      x = this.pose.lookX - this.pose.x,
      z = this.pose.lookZ - this.pose.z;
    this.pose.lookX = this.pose.x + x * Math.cos(delta) + z * Math.sin(delta);
    this.pose.lookZ = this.pose.z - x * Math.sin(delta) + z * Math.cos(delta);
    this.pose.yaw += delta;
    this.pose.elevation = clamp(this.pose.elevation + dy * 0.004, 0.1, 1.52);
  }
  zoomBy(delta: number) {
    this.takeOver();
    const previous = this.pose.distance;
    this.pose.distance = clamp(previous * Math.exp(delta * 0.001), 0.55, 12);
    const scale = this.pose.distance / previous;
    this.pose.lookX = this.pose.x + (this.pose.lookX - this.pose.x) * scale;
    this.pose.lookZ = this.pose.z + (this.pose.lookZ - this.pose.z) * scale;
  }
}
