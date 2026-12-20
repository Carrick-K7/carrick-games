import {
  W,
  H,
  R,
  BAULK,
  DR,
  DT,
  MAX_GUIDE_LENGTH,
  POCKETS,
  SPOTS,
  NAMES,
  cloneBalls,
  rack,
  clamp,
  add,
  mul,
  unit,
  dot,
  sub,
  distance,
  length,
  nearest,
  pathClear,
  validPosition,
  inD,
  raycast,
  speedToPower,
  type Ball,
  type Vec,
  type Mode,
  type Phase,
  type Difficulty,
  type Status,
} from './geometry';
import { World, departureDirection, type ClothPace } from './physics';
import { cuePose } from './stroke';
import { sealed, visible, visibleFromD } from './visibility';
export * from './geometry';
export { World, type ClothPace, type PhysicsEvent } from './physics';

const SHOT_LIMIT = 48;
export type GuideOutcome =
  | { kind: 'pot'; point: Vec; pocket: number }
  | { kind: 'stop'; point: Vec; nearPocket?: number; rebound?: Vec }
  | { kind: 'off'; point: Vec };

export type Guide = {
  segments: { a: Vec; b: Vec; kind: 'cue' | 'object' | 'tangent' }[];
  ghost: Vec | null;
  ball: Ball | null;
  outcome?: GuideOutcome;
};
export function guide(balls: Ball[], angle: number, guideLength: number): Guide {
  guideLength = clamp(Number.isFinite(guideLength) ? guideLength : 0, 0, MAX_GUIDE_LENGTH);
  const result: Guide = { segments: [], ghost: null, ball: null };
  if (guideLength <= 0 || !balls[0].active) return result;
  let start: Vec = { ...balls[0] },
    dir = { x: Math.cos(angle), y: Math.sin(angle) },
    remaining = (W * guideLength) / 100;
  for (let i = 0; i < Math.ceil(guideLength / 100) * 3 && remaining > 0.001; i++) {
    const hit = raycast(start, dir, balls, remaining);
    const end = hit?.point ?? add(start, mul(dir, remaining));
    result.segments.push({ a: start, b: end, kind: 'cue' });
    if (!hit) break;
    remaining -= hit.distance;
    if (hit.pocket !== undefined) break;
    if (hit.ball) {
      result.ghost = end;
      result.ball = hit.ball;
      const objectDir = departureDirection(dir, unit(sub(hit.ball, end)));
      const objectLength = Math.min((0.62 * guideLength) / 100, remaining),
        tangent = sub(dir, mul(objectDir, dot(dir, objectDir)));
      const objectHit = raycast(hit.ball, objectDir, balls, objectLength, [0, hit.ball.id]);
      if (objectLength > 0.01)
        result.segments.push({
          a: hit.ball,
          b: objectHit?.point ?? add(hit.ball, mul(objectDir, objectLength)),
          kind: 'object',
        });
      if (length(tangent) > 0.08)
        result.segments.push({
          a: end,
          b: add(end, mul(tangent, Math.min((0.28 * guideLength) / 100, remaining))),
          kind: 'tangent',
        });
      break;
    }
    dir = sub(dir, mul(hit.normal, 2 * dot(dir, hit.normal)));
    start = add(end, mul(dir, 0.0001));
  }
  return result;
}

// One ball diameter from the slate cut is a useful landmark for the label.
// Only the solver can call a pot, after the entire sphere has dropped.
function atMouth(point: Vec) {
  return POCKETS.find((p) => distance(point, p) <= p.well + 2 * R);
}

// The line can end at a contact or its distance limit. Keep the first
// object ball in play in the copy until its fate is known, even on a cannon.
export function powerGuide(
  balls: Ball[],
  angle: number,
  power: number,
  spin: Vec,
  guideLength: number,
  lift = 0,
  pace: ClothPace = 'standard',
): Guide {
  const result: Guide = { segments: [], ghost: null, ball: null };
  if (power <= 0 || guideLength <= 0 || !balls[0]?.active) return result;
  const sim = new World(cloneBalls(balls), pace);
  sim.strike(angle, power, spin, lift);
  let target: Ball | undefined,
    cueDone = false,
    objectDone = false;
  let rebound: Vec | undefined;
  let cueKind: 'cue' | 'tangent' = 'cue';
  let lastCue: Vec = { ...balls[0] },
    lastObject: Vec | null = null;
  const budget = {
    cue: (W * clamp(guideLength, 0, MAX_GUIDE_LENGTH)) / 100,
    object: ((guideLength < 100 ? 0.62 : Math.hypot(W, H) + 0.2) * guideLength) / 100,
    tangent: (0.28 * guideLength) / 100,
  };
  const traces: Record<'cue' | 'object' | 'tangent', Guide['segments']> = { cue: [], object: [], tangent: [] };
  const append = (a: Vec, b: Vec, kind: 'cue' | 'object' | 'tangent') => {
    const d = distance(a, b);
    if (d < 1e-7 || budget[kind] <= 0) return;
    const end = d > budget[kind] ? add(a, mul(sub(b, a), budget[kind] / d)) : { x: b.x, y: b.y };
    budget[kind] -= Math.min(d, budget[kind]);
    const last = traces[kind][traces[kind].length - 1];
    if (last && distance(last.b, a) < 0.0005 && distance(a, nearest(a, last.a, end)) < 0.0001) last.b = end;
    else traces[kind].push({ a: { x: a.x, y: a.y }, b: end, kind });
  };
  sim.onEvent = (e) => {
    if (e.type === 'ball') {
      if (!target && e.a === 0) {
        const object = sim.balls.find((b) => b.id === e.b)!;
        target = object;
        result.ball = balls.find((b) => b.id === object.id)!;
        if (budget.cue > 0) {
          append(lastCue, sim.balls[0], 'cue');
          result.ghost = { x: sim.balls[0].x, y: sim.balls[0].y };
        }
        lastCue = { ...sim.balls[0] };
        lastObject = { ...object };
        cueKind = 'tangent';
      } else {
        if (!cueDone && (e.a === 0 || e.b === 0)) {
          append(lastCue, sim.balls[0], cueKind);
          cueDone = true;
        }
        if (target && !objectDone && (e.a === target.id || e.b === target.id)) {
          if (lastObject) append(lastObject, target, 'object');
          objectDone = true;
        }
      }
    }
    if (e.type === 'cushion' && e.a === target?.id) {
      if (!rebound && atMouth(e.point)) rebound = e.point;
      if (!objectDone && lastObject) {
        append(lastObject, e.point, 'object');
        lastObject = e.point;
        // In the normal view show the direction out of the jaws or off
        // the cushion without drawing a long return across the table.
        if (guideLength <= 100) budget.object = Math.min(budget.object, 0.18);
      }
    }
    if (e.type === 'pot') {
      if (!cueDone && e.a === 0) {
        append(lastCue, sim.balls[0], cueKind);
        cueDone = true;
      }
      if (e.a === target?.id && e.pocket !== undefined) {
        if (!objectDone && lastObject) append(lastObject, e.point, 'object');
        result.outcome = { kind: 'pot', point: e.point, pocket: e.pocket };
        objectDone = true;
      }
    }
  };
  for (let step = 0; step <= SHOT_LIMIT / DT; step++) {
    sim.tick();
    const cue = sim.balls[0];
    if (!cueDone && budget[cueKind] > 0) {
      append(lastCue, cue, cueKind);
      lastCue = { x: cue.x, y: cue.y };
    }
    if (target && !objectDone && lastObject && budget.object > 0) {
      append(lastObject, target, 'object');
      lastObject = { x: target.x, y: target.y };
    }
    if (!target && !cue.active) break;
    if (target && !target.active && (cueDone || budget.tangent <= 0)) break;
    if (!sim.moving()) break;
  }
  if (target && !result.outcome) {
    const point = { x: target.x, y: target.y };
    result.outcome = target.active
      ? { kind: 'stop', point, nearPocket: atMouth(point)?.index, rebound }
      : { kind: 'off', point };
  }
  result.segments = [...traces.cue, ...traces.object, ...traces.tangent];
  return result;
}

type Snapshot = {
  balls: Ball[];
  phase: Phase;
  clearValue: number;
  turn: number;
  hand: boolean;
  freeAvailable: boolean;
  colour: number | null;
  freeBall: number | null;
  scores: number[];
  break: number;
  highest: number[];
};
export type Foul = {
  points: number;
  reason: string;
  miss: boolean;
  beforeStroke?: boolean;
  offender: number;
  fullContact: boolean;
};
export class SnookerGame {
  world: World;
  mode: Mode;
  difficulty: Difficulty = 'club';
  status: Status = 'ready';
  phase: Phase = 'red';
  clearValue = 2;
  turn = 0;
  scores = [0, 0];
  break = 0;
  highest = [0, 0];
  hand = true;
  freeAvailable = false;
  colour: number | null = null;
  freeBall: number | null = null;
  private shot = { angle: 0, power: 0, spin: { x: 0, y: 0 }, lift: 0 };
  private quietTurns = 0;
  private rerackCountdown = -1;
  stalemate = false;
  get canClaim() {
    return (
      !this.stalemate &&
      this.mode === 'ai' &&
      this.phase === 'clear' &&
      this.clearValue === 7 &&
      this.scores[this.turn] - this.scores[1 - this.turn] > 7 &&
      (this.status === 'ready' || this.status === 'thinking')
    );
  }
  claim() {
    if (this.canClaim) {
      this.endBlack();
      this.changed();
    }
  }
  resolveStalemate(replay: boolean) {
    if (!this.stalemate) return;
    this.stalemate = false;
    if (replay) this.rerack();
    else {
      this.rerackCountdown = 6;
      this.changed();
    }
  }
  private rerack() {
    this.frame--;
    this.reset('ai');
    this.message = '僵局重摆，由原开球方开球';
  }
  foul: Foul | null = null;
  lastFoul: Foul | null = null;
  message = '在 D 区调整白球，然后瞄准开球';
  winner: number | null = null;
  shotCount = 0;
  frame = 1;
  misses = 0;
  warning = false;
  blackChoice = false;
  before: Snapshot | null = null;
  undoStack: Snapshot[] = [];
  private quiet = 0;
  private elapsed = 0;
  private touched: number[] = [];
  private touchFoul = false;
  private pushed: number[] = [];
  onChange?: () => void;
  constructor(mode: Mode = 'ai', pace: ClothPace = 'standard') {
    this.mode = mode;
    this.hand = mode === 'ai';
    this.world = new World(rack(), pace);
  }
  get balls() {
    return this.world.balls;
  }
  get cue() {
    return this.balls[0];
  }
  get reds() {
    return this.balls.filter((b) => b.active && b.value === 1).length;
  }
  get onValue() {
    return this.phase === 'red' ? 1 : this.phase === 'colour' ? (this.colour ?? 0) : this.clearValue;
  }
  get remaining() {
    return (
      this.reds * 8 +
      (this.phase === 'colour' ? 7 : 0) +
      this.balls.filter((b) => b.active && b.value > 1).reduce((n, b) => n + b.value, 0)
    );
  }
  get humanTurn() {
    return this.mode === 'practice' || this.turn === 0;
  }
  get canConcede() {
    return (
      this.mode === 'ai' &&
      this.scores[1] - this.scores[0] > this.remaining &&
      this.status !== 'moving' &&
      this.status !== 'over'
    );
  }
  changed() {
    this.onChange?.();
  }
  onBalls() {
    return this.balls.filter(
      (b) =>
        b.active &&
        (this.phase === 'colour'
          ? this.colour === null
            ? b.value > 1
            : b.value === this.colour
          : b.value === this.onValue),
    );
  }
  selectable() {
    return this.balls.filter((b) => b.active && b.value > 1);
  }
  snapshot(): Snapshot {
    return {
      balls: cloneBalls(this.balls),
      phase: this.phase,
      clearValue: this.clearValue,
      turn: this.turn,
      hand: this.hand,
      freeAvailable: this.freeAvailable,
      colour: this.colour,
      freeBall: this.freeBall,
      scores: [...this.scores],
      break: this.break,
      highest: [...this.highest],
    };
  }
  restore(s: Snapshot, score = true) {
    this.world.balls = cloneBalls(s.balls);
    this.phase = s.phase;
    this.clearValue = s.clearValue;
    this.turn = s.turn;
    this.hand = s.hand;
    this.freeAvailable = s.freeAvailable;
    this.freeBall = s.freeBall;
    this.colour = s.colour;
    if (score) {
      this.scores = [...s.scores];
      this.break = s.break;
      this.highest = [...s.highest];
    }
    this.world.resetEvents();
    this.status = this.humanTurn ? 'ready' : 'thinking';
  }
  reset(mode: Mode = this.mode, layout: 'standard' | 'line' | 'colours' = 'standard') {
    this.mode = mode;
    this.world.balls = rack(layout);
    this.world.time = 0;
    this.world.resetEvents();
    this.scores = [0, 0];
    this.highest = [0, 0];
    this.break = 0;
    this.turn = 0;
    this.phase = layout === 'colours' ? 'clear' : 'red';
    this.clearValue = 2;
    this.status = 'ready';
    this.hand = mode === 'ai';
    this.freeAvailable = false;
    this.freeBall = null;
    this.foul = this.lastFoul = null;
    this.winner = null;
    this.before = null;
    this.undoStack = [];
    this.misses = 0;
    this.warning = false;
    this.blackChoice = false;
    this.colour = null;
    this.stalemate = false;
    this.rerackCountdown = -1;
    this.quietTurns = 0;
    this.shotCount = 0;
    this.frame++;
    this.message = mode === 'ai' ? '在 D 区调整白球，然后瞄准开球' : '自由击球，也可以移动球来布置练习';
    this.changed();
  }
  applyPlan(shot: AIShot) {
    if (this.status !== 'thinking') return;
    if (shot.placement && this.hand && inD(shot.placement) && validPosition(shot.placement, this.balls, 0)) {
      this.cue.x = shot.placement.x;
      this.cue.y = shot.placement.y;
    }
    if (this.freeAvailable) this.nominateFree(shot.freeId ?? null);
    if (this.phase === 'colour') this.nominateColour(shot.value);
    this.changed();
  }
  nominateColour(id: number | null) {
    if (this.phase !== 'colour' || !['ready', 'thinking'].includes(this.status)) return;
    if (id !== null && !this.selectable().some((b) => b.id === id)) return;
    this.colour = id;
    this.changed();
  }
  indicatedColour(angle: number) {
    if (this.colour !== null) return this.colour;
    if (this.selectable().some((b) => distance(b, this.cue) <= 2 * R + 0.00002)) return null;
    const b = raycast(this.cue, { x: Math.cos(angle), y: Math.sin(angle) }, this.balls)?.ball;
    return b && b.value > 1 ? b.value : null;
  }
  nominateFree(id: number | null) {
    if (!this.freeAvailable || !['ready', 'thinking'].includes(this.status)) return;
    if (id !== null && !this.balls.some((b) => b.active && b.id === id && b.value !== this.onValue && b.value > 0))
      return;
    this.freeBall = id;
    this.changed();
  }
  place(id: number, p: Vec) {
    if (!this.humanTurn || this.status !== 'ready') return false;
    if (this.blackChoice || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
    if (this.mode === 'ai' && (id !== 0 || !this.hand || !inD(p))) return false;
    if (!validPosition(p, this.balls, id)) return false;
    const b = this.balls.find((b) => b.id === id);
    if (!b) return false;
    b.x = p.x;
    b.y = p.y;
    b.active = true;
    b.vx = b.vy = b.rx = b.ry = b.vz = b.z = b.side = 0;
    this.changed();
    return true;
  }
  fullVisibility(balls = this.balls, cue = balls[0], phase = this.phase, value = this.onValue, extremes = true) {
    const on = balls.filter((b) => b.active && (phase === 'colour' ? b.value > 1 : b.value === value));
    const blockers = balls.filter((b) => b.active && b.id !== 0 && !on.includes(b));
    return on.some((target) => visible(cue, target, blockers, extremes));
  }
  isSnookered() {
    if (!this.hand) return !this.fullVisibility();
    const on = this.onBalls();
    return !visibleFromD(
      this.balls,
      on,
      this.balls.filter((b) => b.active && b.id !== 0 && !on.includes(b)),
    );
  }
  shoot(angle: number, power: number, spin: Vec = { x: 0, y: 0 }, lift = 0) {
    if (this.stalemate || !Number.isFinite(lift)) return false;
    if (
      !['ready', 'thinking'].includes(this.status) ||
      this.blackChoice ||
      !Number.isFinite(angle) ||
      !Number.isFinite(power)
    )
      return false;
    if (
      !Number.isFinite(spin.x) ||
      !Number.isFinite(spin.y) ||
      !this.cue.active ||
      (this.mode === 'ai' && this.hand && !inD(this.cue))
    )
      return false;
    if (cuePose(this.balls, angle, spin, lift).blocked) return false;
    if (this.phase === 'colour' && this.mode === 'ai') this.colour = this.indicatedColour(angle);
    this.shot = { angle, power: clamp(power, 1, 100), spin: { ...spin }, lift };
    this.before = this.snapshot();
    if (this.mode === 'practice') {
      this.undoStack.push(this.before);
      if (this.undoStack.length > 20) this.undoStack.shift();
    }
    const touching = this.balls.filter((b) => b.id !== 0 && b.active && distance(this.cue, b) <= R * 2 + 0.00002);
    this.touched = touching
      .filter((b) => (this.freeBall !== null ? b.id === this.freeBall : b.value === this.onValue))
      .map((b) => b.id);
    const dir = { x: Math.cos(angle), y: Math.sin(angle) };
    this.pushed = touching.filter((b) => dot(sub(b, this.cue), dir) > 0.00001).map((b) => b.id);
    this.touchFoul = this.pushed.length > 0;
    this.world.strike(angle, this.shot.power, spin, lift);
    this.status = 'moving';
    this.hand = false;
    this.quiet = 0;
    this.elapsed = 0;
    this.foul = null;
    this.shotCount++;
    this.message = this.humanTurn ? '球在运动中' : '电脑击球';
    this.changed();
    return true;
  }
  tick(dt = DT) {
    if (this.status !== 'moving') {
      this.world.time += dt;
      return;
    }
    this.world.tick(dt);
    this.elapsed += dt;
    this.quiet = this.world.moving() ? 0 : this.quiet + dt;
    if (this.quiet > 0.18 || this.elapsed > SHOT_LIMIT) {
      this.balls.forEach((b) => {
        b.vx = b.vy = b.rx = b.ry = b.side = 0;
      });
      this.finishShot();
    }
  }
  spot(ball: Ball) {
    ball.active = false;
    const pos = SPOTS[ball.value];
    if (!pos) return;
    const options = [pos, ...[7, 6, 5, 4, 3, 2].map((v) => SPOTS[v])];
    let p = options.find((v) => validPosition(v, this.balls, ball.id));
    if (!p) {
      for (let d = 0.0002; d < W && !p; d += 0.0002) {
        const q = { x: pos.x + d, y: pos.y };
        if (validPosition(q, this.balls, ball.id)) p = q;
      }
      if (!p && ball.value >= 6)
        for (let d = 0.0002; d < W && !p; d += 0.0002) {
          const q = { x: pos.x - d, y: pos.y };
          if (validPosition(q, this.balls, ball.id)) p = q;
        }
    }
    if (p) {
      Object.assign(ball, p);
      ball.active = true;
      ball.sunkAt = -100;
      ball.pocket = -1;
      ball.vx = ball.vy = ball.rx = ball.ry = ball.side = ball.z = ball.vz = 0;
    }
  }
  spotCue() {
    const candidates: Vec[] = [
      { x: 0.58, y: H / 2 + 0.14 },
      { x: 0.6, y: H / 2 },
    ];
    for (let x = BAULK; x > BAULK - DR; x -= 0.02)
      for (let y = H / 2 - DR; y <= H / 2 + DR; y += 0.02) candidates.push({ x, y });
    const p = candidates.find((p) => inD(p) && validPosition(p, this.balls, 0));
    if (p)
      Object.assign(this.cue, p, {
        active: true,
        sunkAt: -100,
        pocket: -1,
        z: 0,
        vz: 0,
        side: 0,
        vx: 0,
        vy: 0,
        rx: 0,
        ry: 0,
      });
    this.hand = true;
  }
  private setNewTurn() {
    this.break = 0;
    this.colour = null;
    this.phase = this.reds > 0 ? 'red' : 'clear';
    if (this.phase === 'clear')
      this.clearValue = Math.min(...this.balls.filter((b) => b.active && b.value > 1).map((b) => b.value), 7);
    this.freeBall = null;
    this.freeAvailable = false;
  }
  // Section 3.9. A previously stationary hanger that falls independently
  // cannot score. Recreate the unsupported position at the nearest stable
  // lip and replay the stroke off-screen to test whether it was in the way.
  private reviewPocket(before: Snapshot) {
    const fallen = this.world.unassisted;
    if (!fallen.length) return false;
    for (const b of before.balls) {
      if (!fallen.includes(b.id)) continue;
      const well = POCKETS[this.balls.find((o) => o.id === b.id)!.pocket];
      if (distance(b, well) < well.well) {
        const axis = unit(sub(b, well));
        const dir = length(axis) > 0 ? axis : unit(sub({ x: W / 2, y: H / 2 }, well));
        Object.assign(b, add(well, mul(dir, well.well + 1e-6)));
      }
      b.z = b.vz = 0;
    }
    const check = new World(cloneBalls(before.balls), this.world.pace);
    const { angle, power, spin, lift } = this.shot;
    check.strike(angle, power, spin, lift);
    let affected = false;
    check.onEvent = (e) => {
      if (e.type === 'ball' && (fallen.includes(e.a) || fallen.includes(e.b!))) affected = true;
    };
    for (let n = 0; n < 12000 && check.moving() && !affected; n++) check.tick();
    if (!affected) {
      for (const b of before.balls) if (fallen.includes(b.id)) Object.assign(this.balls.find((o) => o.id === b.id)!, b);
      return false;
    }
    return true;
  }
  finishShot() {
    if (!this.before) return;
    const interference = this.reviewPocket(this.before);
    const potted = this.world.potted.map((id) => this.balls.find((b) => b.id === id)!),
      off = this.world.off.map((id) => this.balls.find((b) => b.id === id)!);
    const first = this.world.first.map((id) => this.balls.find((b) => b.id === id)!);
    if (this.mode === 'practice') {
      if (interference) {
        this.restore(this.before);
        this.undoStack.pop();
        this.changed();
        return;
      }
      const points = potted.reduce((n, b) => n + b.value, 0);
      this.scores[0] += points;
      this.break = points > 0 && this.cue.active ? this.break + points : 0;
      this.highest[0] = Math.max(this.highest[0], this.break);
      [...potted, ...off]
        .filter((b) => b.value > 1)
        .sort((a, b) => b.value - a.value)
        .forEach((b) => this.spot(b));
      if (!this.cue.active) this.spotCue();
      this.message = points ? `进球 +${points} · 继续练习` : !this.before.balls[0].active ? '白球已复位' : '继续练习';
      this.status = 'ready';
      this.changed();
      return;
    }
    // Nomination is frozen before impact. A missed black is still a
    // seven-point infringement even when the cue first strikes the pink.
    const value = this.onValue;
    const free = this.freeBall;
    const firstGood =
      free !== null
        ? first.some((b) => b.id === free) && first.every((b) => b.id === free || b.value === value)
        : first.length > 0 && first.every((b) => b.value === value) && (first.length === 1 || value === 1);
    const touchingGood = this.touched.length > 0 && !this.touchFoul;
    const wrongFirst = !firstGood && !touchingGood;
    const illegalPots = potted.filter((b) => b.value === 0 || (b.id !== free && b.value !== value));
    const errors: string[] = [];
    if (wrongFirst && (!interference || first.length > 0))
      errors.push(first.length ? `先碰到${first.map((b) => NAMES[b.value]).join('、')}` : '未碰到目标球');
    if (this.touchFoul) errors.push('贴球推杆');
    else if (this.world.pushed) errors.push('推杆');
    else if (this.world.doubleHit) errors.push('连击');
    if (this.world.jumped) errors.push('跳球');
    if (this.phase === 'colour' && !value) errors.push('未指定彩球');
    if (potted.some((b) => b.value === 0)) errors.push('白球落袋');
    if (illegalPots.some((b) => b.value > 0)) errors.push('非目标球落袋');
    if (off.length) errors.push('球离开台面');
    const wasFinalBlack = this.before.balls.filter((b) => b.active && b.value > 0).every((b) => b.value === 7);
    let points = 0;
    if (free !== null && value > 1) points = potted.some((b) => b.id === free || b.value === value) ? value : 0;
    else
      points = potted
        .filter((b) => b.value === value || b.id === free)
        .reduce((n, b) => n + (b.id === free ? value : b.value), 0);
    // A free ball must not be used as the effective snookering ball after a safety.
    if (
      free !== null &&
      !points &&
      this.balls.filter((b) => b.active && b.value > 0).length > 2 &&
      this.isSnookered()
    ) {
      const blockers = this.balls.filter((b) => b.id && b.active && b.value !== value);
      const nominated = blockers.find((b) => b.id === free);
      // WPBSA 2.17(b,c). For each red the nearest obstruction counts,
      // including equal distances. It must be effective against every red.
      if (
        nominated &&
        this.onBalls().every(
          (target) =>
            !visible(this.cue, target, [nominated], true) &&
            !blockers.some(
              (b) =>
                distance(this.cue, b) < distance(this.cue, nominated) - 1e-8 && !visible(this.cue, target, [b], true),
            ),
        )
      )
        errors.push('利用自由球形成斯诺克');
    }
    const foul = errors.length > 0;
    if (interference) this.restore(this.before);
    if (interference && !foul) {
      this.message = '袋沿球自行落袋，恢复原位重打';
      this.changed();
      return;
    }
    if (!interference)
      [...potted, ...off]
        .filter((b) => b.value > 1 && (foul || this.phase !== 'clear' || b.id === free))
        .sort((a, b) => b.value - a.value)
        .forEach((b) => this.spot(b));
    if (!this.cue.active) this.spotCue();
    if (foul) {
      const involved = [
        ...(wrongFirst ? first : []),
        ...this.pushed.map((id) => this.balls.find((b) => b.id === id)!),
        ...illegalPots,
        ...off,
      ];
      const penalty = Math.max(
        this.phase === 'colour' && !value ? 7 : 4,
        value,
        ...involved.map((b) => (b.id === free ? value : b.value)),
      );
      const beforeRemaining =
        this.before.balls.filter((b) => b.active && b.value === 1).length * 8 +
        (this.before.phase === 'colour' ? 7 : 0) +
        this.before.balls.filter((b) => b.active && b.value > 1).reduce((sum, b) => sum + b.value, 0);
      const neededBefore = Math.abs(this.before.scores[0] - this.before.scores[1]) > beforeRemaining;
      this.scores[1 - this.turn] += penalty;
      const neededAfter = Math.abs(this.scores[0] - this.scores[1]) > this.remaining;
      // Three misses concern an unobstructed full-ball CENTRAL contact, not
      // visibility of both extreme edges (the different free-ball criterion).
      const fullContact = this.before.balls.some(
        (b) =>
          b.active &&
          b.value > 0 &&
          (this.before!.phase === 'colour' ? b.value > 1 : b.value === value) &&
          pathClear(this.before!.balls[0], b, this.before!.balls, [0, b.id], R * 2),
      );
      const possible = this.before.balls.filter(
        (b) => b.active && b.value && (this.before!.phase === 'colour' ? b.value > 1 : b.value === value),
      );
      const impossible = possible.length > 0 && possible.every((b) => sealed(b, this.before!.balls));
      let adequate = false;
      if (impossible) {
        // Referee approximation. Remove only the obstructing balls and
        // check the actual line and pace, including indirect routes.
        const test = new World(cloneBalls([this.before.balls[0], ...possible]), this.world.pace);
        test.strike(this.shot.angle, this.shot.power, this.shot.spin, this.shot.lift);
        for (let i = 0; i < 4800 && test.moving() && !test.first.length; i++) test.tick();
        adequate = test.first.length > 0;
      }
      const miss =
        !interference &&
        wrongFirst &&
        !this.touchFoul &&
        (this.misses > 0 || (!(neededBefore || neededAfter) && !adequate));
      this.foul = { points: penalty, reason: errors.join(' · '), miss, offender: this.turn, fullContact };
      this.lastFoul = this.foul;
      this.turn = 1 - this.turn;
      this.setNewTurn();
      this.freeAvailable = this.isSnookered();
      this.message = `犯规，${this.turn === 0 ? '你' : '电脑'} +${penalty} 分 · ${errors.join(' · ')}`;
      if (this.warning && miss) {
        this.winner = this.turn;
        this.status = 'over';
        this.message = '连续三次未解到可直击目标球，判负';
      } else this.status = 'decision';
    } else {
      this.misses = 0;
      this.warning = false;
      this.freeAvailable = false;
      this.freeBall = null;
      if (points > 0) {
        this.scores[this.turn] += points;
        this.break += points;
        this.highest[this.turn] = Math.max(this.highest[this.turn], this.break);
        if (this.phase === 'red') this.phase = 'colour';
        else if (this.phase === 'colour') {
          this.colour = null;
          this.phase = this.reds > 0 ? 'red' : 'clear';
          this.clearValue = 2;
        } else if (potted.some((b) => b.value === value && b.id !== free)) this.clearValue++;
        this.message = `进球 +${points} · 单杆 ${this.break} 分`;
      } else {
        this.turn = 1 - this.turn;
        this.setNewTurn();
        this.message = `${this.turn === 0 ? '轮到你' : '轮到电脑'}击球`;
      }
      this.status = this.humanTurn ? 'ready' : 'thinking';
    }
    this.colour = null;
    // Section 2.1. Only the leading striker can elect to finish the
    // clearance. A non-striker more than seven ahead wins immediately.
    if (this.phase === 'clear' && this.clearValue === 7 && this.scores[1 - this.turn] - this.scores[this.turn] > 7)
      this.endBlack();
    else if (wasFinalBlack && (foul || points > 0)) this.endBlack();
    else if (!foul && this.phase === 'clear' && this.clearValue > 7) this.endBlack();

    const stayed =
      !foul &&
      !points &&
      !this.blackChoice &&
      this.status !== 'over' &&
      this.before.balls.every((b, i) => !b.active || distance(b, this.balls[i]) < (b.id === 0 ? 0.12 : 0.04));
    if (!stayed) {
      this.quietTurns = 0;
      this.rerackCountdown = -1;
    } else if (this.rerackCountdown > 0) {
      if (--this.rerackCountdown === 0) {
        this.rerack();
        return;
      }
    } else if (++this.quietTurns >= 6) this.stalemate = true;
    this.changed();
  }
  // Section 3, 10(i,j) and 14(e). The player can touch an object
  // while holding the white. There was no stroke and hence no miss.
  disturb(balls: Ball[]) {
    if (this.mode !== 'ai' || this.stalemate || this.blackChoice || !['ready', 'thinking'].includes(this.status))
      return;
    const touched = balls.filter((b) => b.active && this.balls.includes(b) && (!this.hand || b.id !== 0));
    if (!touched.length) return;
    this.before = this.snapshot();
    this.world.resetEvents();
    const points = Math.max(
      4,
      this.phase === 'colour' && !this.colour ? 7 : this.onValue,
      ...touched.map((b) => (b.id === this.freeBall ? this.onValue : b.value)),
    );
    this.foul = this.lastFoul = {
      points,
      offender: this.turn,
      miss: false,
      fullContact: false,
      beforeStroke: true,
      reason: '出杆前扰球',
    };
    this.turn = 1 - this.turn;
    this.scores[this.turn] += points;
    this.setNewTurn();
    this.freeAvailable = this.isSnookered();
    this.status = 'decision';
    this.quietTurns = 0;
    this.rerackCountdown = -1;
    if (this.phase === 'clear' && this.clearValue === 7) this.endBlack();
    this.changed();
  }
  resolveFoul(action: 'accept' | 'again' | 'replace') {
    if (this.status !== 'decision' || !this.foul || !this.before) return;
    const foul = this.foul;
    // A pre-stroke infringement can also be restored without counting as a miss.
    if (action === 'replace' && !foul.miss && !foul.beforeStroke) return;
    if (action === 'replace') {
      this.restore(this.before, false);
      this.break = 0;
      this.freeAvailable = false;
      this.freeBall = null;
      this.colour = null;
      if (!foul.beforeStroke) this.misses = foul.fullContact || this.misses ? this.misses + 1 : 0;
      this.warning = this.misses >= 2;
      this.message = this.warning ? '警告：再次未解到可直击目标球将判负' : '恢复原位，由犯规方重打';
    } else if (action === 'again') {
      this.turn = foul.offender;
      this.setNewTurn();
      this.misses = 0;
      this.warning = false;
      this.message = '由犯规方从当前球位继续';
    } else {
      this.misses = 0;
      this.warning = false;
      this.message = this.freeAvailable ? '获得自由球，可指定其他球作为目标球' : '从当前球位继续';
    }
    this.foul = null;
    this.status = this.humanTurn ? 'ready' : 'thinking';
    this.changed();
  }
  private endBlack() {
    this.foul = null;
    if (this.scores[0] === this.scores[1]) {
      const black = this.balls.find((b) => b.value === 7)!;
      this.spot(black);
      this.spotCue();
      this.phase = 'clear';
      this.clearValue = 7;
      this.break = 0;
      this.freeAvailable = false;
      this.freeBall = null;
      this.turn = Math.random() < 0.5 ? 0 : 1;
      this.blackChoice = this.turn === 0;
      this.status = this.humanTurn ? 'ready' : 'thinking';
      this.message = this.blackChoice
        ? '比分相同，重置黑球。你赢得掷币，请选择先后手'
        : '比分相同，重置黑球。电脑赢得掷币并选择先手';
    } else {
      this.winner = this.scores[0] > this.scores[1] ? 0 : 1;
      this.status = 'over';
      this.message = this.winner === 0 ? '你赢下了这一局' : '电脑赢下了这一局';
    }
  }
  chooseBlack(first: boolean) {
    if (!this.blackChoice) return;
    this.turn = first ? 0 : 1;
    this.blackChoice = false;
    this.status = first ? 'ready' : 'thinking';
    this.message = '重置黑球 · 第一次得分或犯规决定胜负';
    this.changed();
  }
  undo() {
    if (this.mode !== 'practice' || this.status === 'moving') return false;
    const s = this.undoStack.pop();
    if (!s) return false;
    this.restore(s);
    this.message = '已恢复上一杆球位';
    this.changed();
    return true;
  }
  concede() {
    if (!this.canConcede) return;
    this.winner = 1;
    this.status = 'over';
    this.message = '你已认输';
    this.changed();
  }
}

export type AIShot = {
  angle: number;
  power: number;
  spin: Vec;
  value: number;
  rating: number;
  freeId?: number;
  placement?: Vec;
  intent?: 'safety' | 'attack';
};
export type ShotSuggestion = {
  angle: number;
  ballId: number;
  pocket?: number;
  kind: 'pot' | 'contact' | 'escape';
  rating: number;
};
export function recommendShot(game: SnookerGame): ShotSuggestion | null {
  const cue = game.cue,
    balls = game.balls;
  const targets = balls.filter(
    (b) =>
      b.active &&
      b.value > 0 &&
      (game.mode === 'practice' ||
        (game.freeBall !== null
          ? b.id === game.freeBall
          : game.phase === 'colour' && !game.colour
            ? b.value > 1
            : b.value === game.onValue)),
  );
  if (!cue.active || !targets.length) return null;
  let best: ShotSuggestion | null = null;
  for (const ball of targets)
    for (let pocket = 0; pocket < POCKETS.length; pocket++) {
      const out = unit(sub(POCKETS[pocket], ball)),
        ghost = sub(ball, mul(out, 2 * R));
      const incoming = unit(sub(ghost, cue)),
        cut = dot(incoming, out);
      if (cut < 0.3 || !validPosition(ghost, balls, ball.id)) continue;
      if (!pathClear(cue, ghost, balls, [0, ball.id]) || !pathClear(ball, POCKETS[pocket], balls, [0, ball.id]))
        continue;
      // Check the actual rounded jaws as well as intervening balls.
      if (
        raycast(cue, incoming, balls)?.ball?.id !== ball.id ||
        raycast(ball, out, balls, 10, [0, ball.id])?.pocket !== pocket
      )
        continue;
      const d1 = distance(cue, ghost),
        d2 = distance(ball, POCKETS[pocket]);
      const rating = cut * cut * 5 - d1 * 0.85 - d2 * 0.65;
      if (!best || rating > best.rating)
        best = { angle: Math.atan2(incoming.y, incoming.x), ballId: ball.id, pocket, kind: 'pot', rating };
    }
  if (best) return best;
  // No clean pot: show an accessible legal contact, never an obstructed pot.
  for (const ball of targets) {
    const base = Math.atan2(ball.y - cue.y, ball.x - cue.x),
      arc = Math.asin(Math.min(0.999, (2 * R) / distance(cue, ball)));
    for (const fraction of [0, -0.65, 0.65, -0.9, 0.9]) {
      const angle = base + arc * fraction,
        hit = raycast(cue, { x: Math.cos(angle), y: Math.sin(angle) }, balls);
      if (hit?.ball?.id !== ball.id) continue;
      const rating = -hit.distance - Math.abs(fraction) * 0.35;
      if (!best || rating > best.rating) best = { angle, ballId: ball.id, kind: 'contact', rating };
    }
  }
  if (best) return best;
  // In a snooker, frame a possible cushion escape instead of an illegal ball.
  for (let step = 0; step < 360; step++) {
    const angle = (step * Math.PI) / 180;
    let origin: Vec = cue,
      dir = { x: Math.cos(angle), y: Math.sin(angle) },
      travel = 0;
    for (let bounce = 0; bounce < 3; bounce++) {
      const hit = raycast(origin, dir, balls);
      if (!hit || hit.pocket !== undefined) break;
      travel += hit.distance;
      if (hit.ball) {
        const rating = -travel - bounce * 2;
        if (targets.includes(hit.ball) && (!best || rating > best.rating))
          best = { angle, ballId: hit.ball.id, kind: 'escape', rating };
        break;
      }
      dir = sub(dir, mul(hit.normal, 2 * dot(dir, hit.normal)));
      origin = add(hit.point, mul(dir, 0.0001));
    }
  }
  return best;
}
export function planAI(game: SnookerGame, exact = false): AIShot {
  const twiceDrag = 2 * game.world.rollDeceleration;
  // Candidate generation discounts the initial slide. The search then plays
  // each candidate with the complete cloth and spin model.
  const cueDrag = 0.92 * twiceDrag;
  const deficit = game.scores[1 - game.turn] - game.scores[game.turn];
  const needFouls = deficit > game.remaining;
  const protecting = deficit < -game.remaining;
  const balls = cloneBalls(game.balls),
    cue = balls[0];
  let placement: Vec | undefined;
  if (game.hand && game.turn === 1) {
    const scratch = new SnookerGame('ai', game.world.pace);
    scratch.restore(game.snapshot());
    let quality = -Infinity;
    for (const radius of [0, 0.14, 0.275])
      for (let i = -4; i <= 4; i++) {
        const a = (i * Math.PI) / 8;
        const p = { x: BAULK - radius * Math.cos(a), y: H / 2 + radius * Math.sin(a) };
        if (!validPosition(p, balls, 0)) continue;
        Object.assign(scratch.cue, p);
        const choice = recommendShot(scratch);
        if (choice && choice.rating > quality) {
          placement = p;
          quality = choice.rating;
        }
        if (!radius) break;
      }
    if (placement) Object.assign(cue, placement);
  }
  const targets = balls.filter(
    (b) =>
      b.active &&
      b.value > 0 &&
      (game.freeAvailable || (game.phase === 'colour' ? b.value > 1 : b.value === game.onValue)),
  );
  const freeFor = (ball: Ball) =>
    game.freeAvailable && game.phase !== 'colour' && ball.value !== game.onValue ? ball.id : undefined;
  const candidates: (AIShot & { preferredPower: number })[] = [];
  const simulate = (shot: AIShot) => {
    const sim = new World(cloneBalls(balls), game.world.pace);
    sim.strike(shot.angle, shot.power, shot.spin);
    for (let t = 0; t < 4800; t++) {
      sim.tick();
      if (t > 50 && !sim.moving()) break;
    }
    return sim;
  };
  const isLegal = (sim: World, c: AIShot) => {
    const potted = sim.potted.map((id) => sim.balls.find((b) => b.id === id)!);
    return (
      !sim.moving() &&
      !sim.pushed &&
      !sim.doubleHit &&
      !sim.jumped &&
      !cuePose(balls, c.angle, c.spin).blocked &&
      !sim.off.length &&
      sim.balls[0].active &&
      sim.first.length > 0 &&
      (c.freeId !== undefined
        ? sim.first.includes(c.freeId) &&
          sim.first.every((id) => id === c.freeId || sim.balls.find((b) => b.id === id)!.value === game.onValue) &&
          potted.every((b) => b.id === c.freeId || b.value === game.onValue)
        : sim.first.every((id) => sim.balls.find((b) => b.id === id)!.value === c.value) &&
          potted.every((b) => b.value === c.value))
    );
  };
  // Reward a usable next pot, not merely the minimum speed that reaches a pocket.
  const positionScore = (sim: World, opponent = false) => {
    const cue = sim.balls[0],
      reds = sim.balls.some((b) => b.active && b.value === 1);
    const next = sim.balls.filter(
      (b) =>
        b.active &&
        (opponent
          ? b.value === (reds ? 1 : game.clearValue)
          : game.phase === 'red'
            ? b.value > 1
            : game.phase === 'colour' && reds
              ? b.value === 1
              : b.value === (game.phase === 'clear' ? game.clearValue + 1 : 2)),
    );
    let best = 0;
    for (const ball of next)
      for (const pocket of POCKETS) {
        const out = unit(sub(pocket, ball)),
          ghost = sub(ball, mul(out, 2 * R)),
          dir = unit(sub(ghost, cue)),
          cut = dot(dir, out);
        if (
          cut < 0.35 ||
          !validPosition(ghost, sim.balls, ball.id) ||
          !pathClear(cue, ghost, sim.balls, [0, ball.id]) ||
          !pathClear(ball, pocket, sim.balls, [0, ball.id])
        )
          continue;
        if (raycast(ball, out, sim.balls, 10, [0, ball.id])?.pocket === undefined) continue;
        best = Math.max(best, cut * 2.5 - distance(cue, ghost) * 0.45 - distance(ball, pocket) * 0.3);
      }
    return best - Math.max(0, 0.14 - Math.min(cue.x, W - cue.x, cue.y, H - cue.y)) * 3;
  };
  const clustered = (list: Ball[]) =>
    list
      .filter((b) => b.active && b.value === 1)
      .reduce((count, b, _, reds) => count + reds.filter((o) => o.id > b.id && distance(b, o) < R * 3.2).length, 0);
  const initialCluster = clustered(balls);
  for (const ball of targets)
    for (const pocket of POCKETS) {
      const out = unit(sub(pocket, ball)),
        ghost = sub(ball, mul(out, R * 2)),
        dir = unit(sub(ghost, cue)),
        cut = dot(dir, out);
      if (cut < 0.24 || !validPosition(ghost, balls, ball.id)) continue;
      if (!pathClear(cue, ghost, balls, [0, ball.id]) || !pathClear(ball, pocket, balls, [0, ball.id])) continue;
      const h = raycast(cue, dir, balls, distance(cue, ghost) + 0.015);
      if (h && h.ball?.id !== ball.id) continue;
      const d1 = distance(cue, ghost),
        d2 = distance(ball, pocket);
      // Pre-compensate for throw before simulating actual side and pace.
      const thrown = departureDirection(dir, out);
      const correction = unit(sub(mul(out, 2), thrown));
      const corrected = sub(sub(ball, mul(correction, 2 * R)), cue);
      const objectSpeed = Math.sqrt(0.24 + twiceDrag * d2) / 0.7;
      const speed = Math.sqrt(Math.pow(objectSpeed / cut, 2) + cueDrag * d1) / 0.72;
      const power = speedToPower(speed);
      const rating = cut * 3 - d1 * 0.35 - d2 * 0.45 + (freeFor(ball) !== undefined ? game.onValue : ball.value) * 0.07;
      candidates.push({
        angle: Math.atan2(corrected.y, corrected.x),
        power,
        preferredPower: clamp(28 + d1 * 10 + d2 * 9, 30, 78),
        value: ball.value,
        spin: { x: 0, y: 0 },
        rating,
        freeId: freeFor(ball),
      });
    }
  candidates.sort((a, b) => b.rating - a.rating);
  let chosen: AIShot | undefined;
  let best = -Infinity;
  // Verify promising pots against precisely the same physics used by the game.
  for (const c of candidates.slice(0, game.difficulty === 'expert' ? 10 : 6)) {
    const options = [
      { power: c.power, spin: { x: 0, y: 0 } },
      { power: clamp(Math.max(c.power * 1.18, c.preferredPower), 1, 100), spin: { x: 0, y: 0 } },
      { power: clamp(Math.max(c.power * 1.4, 72), 1, 100), spin: { x: 0, y: 0.22 } },
      { power: clamp(Math.max(c.power * 1.35, 66), 1, 100), spin: { x: 0, y: -0.25 } },
    ];
    if (game.difficulty !== 'easy')
      for (const x of [-0.36, 0.36]) options.push({ power: Math.max(c.power, 56), spin: { x, y: 0.05 } });
    for (const option of options) {
      const shot: AIShot = { ...c, ...option, angle: c.angle + option.spin.x * 0.025, intent: 'attack' },
        sim = simulate(shot);
      if (!isLegal(sim, shot) || !sim.potted.length) continue;
      const score =
        (needFouls && game.reds <= 1 ? -8 : 7) +
        (protecting ? 2.7 : 1) * c.rating +
        sim.potted.length +
        positionScore(sim) +
        Math.min(2, Math.max(0, initialCluster - clustered(sim.balls)) * 0.25) -
        Math.abs(shot.power - c.preferredPower) * 0.025;
      if (score > best) {
        chosen = shot;
        best = score;
      }
    }
    if (chosen && game.difficulty !== 'expert') break;
  }
  {
    const angles: number[] = [];
    for (const ball of targets) {
      const base = Math.atan2(ball.y - cue.y, ball.x - cue.x),
        arc = Math.asin(Math.min(0.999, (R * 2) / distance(cue, ball)));
      for (const s of [0, -0.9, 0.9, -0.6, 0.6]) angles.push(base + arc * s);
    }
    for (let i = 0; i < 480; i++) angles.push((i / 480) * Math.PI * 2);
    const escapes: AIShot[] = [];
    for (const angle of angles) {
      let start: Vec = cue,
        direction = { x: Math.cos(angle), y: Math.sin(angle) },
        total = 0;
      for (let bounce = 0; bounce < 3; bounce++) {
        const hit = raycast(start, direction, balls);
        if (!hit) break;
        if (hit.pocket !== undefined) break;
        total += hit.distance;
        if (hit.ball) {
          if (targets.includes(hit.ball)) {
            const cut = Math.abs(dot(direction, hit.normal)),
              rating = 4 - bounce * 1.6 - total * 0.3 + (1 - cut) * 0.6;
            escapes.push({
              angle,
              power: speedToPower(Math.sqrt(cueDrag * total + 0.22) / (0.72 * Math.pow(0.8, bounce))),
              value: hit.ball.value,
              spin: { x: 0, y: -0.08 },
              rating,
              freeId: freeFor(hit.ball),
            });
          }
          break;
        }
        direction = sub(direction, mul(hit.normal, 2 * dot(direction, hit.normal)));
        start = add(hit.point, mul(direction, 0.0001));
      }
    }
    escapes.sort((a, b) => b.rating - a.rating);
    const distinct = escapes
      .filter((c, i) => escapes.slice(0, i).every((p) => Math.abs(p.angle - c.angle) > 0.012))
      .slice(0, needFouls ? 16 : 6);
    const opponentValue = game.reds > 0 ? 1 : game.clearValue;
    const safetyOptions = [
      { power: 0, side: 0 },
      { power: 52, side: 0 },
      { power: 76, side: 0 },
      ...(game.difficulty === 'easy'
        ? []
        : [
            { power: 68, side: -0.42 },
            { power: 68, side: 0.42 },
          ]),
    ];
    if (needFouls) for (const power of [35, 45, 61, 83, 94]) safetyOptions.push({ power, side: 0 });
    for (const c of distinct)
      for (const option of safetyOptions) {
        const power = Math.max(option.power, c.power);
        const shot: AIShot = {
            ...c,
            angle: c.angle + option.side * 0.026,
            spin: { x: option.side, y: -0.08 },
            intent: 'safety',
            power: clamp(power, 1, 100),
          },
          sim = simulate(shot);
        if (!isLegal(sim, shot)) continue;
        const separation = sim.balls
          .filter((b) => b.active && b.value === opponentValue)
          .reduce((near, b) => Math.min(near, distance(sim.balls[0], b)), W);
        const spread = Math.min(4, Math.max(0, initialCluster - clustered(sim.balls)) * 0.45);
        const white = sim.balls[0];
        const hidden = !game.fullVisibility(sim.balls, white, 'clear', opponentValue, false);
        if (c.freeId && !sim.potted.length && hidden) continue;
        const exposure = positionScore(sim, true);
        const screened = needFouls && !game.fullVisibility(sim.balls, white, 'clear', opponentValue);
        const pressure = needFouls
          ? (screened ? 4 : 0) +
            Math.max(
              0,
              ...sim.balls
                .filter((b) => b.active && b.value > 0 && b.value !== opponentValue)
                .map((b) => 1.8 - distance(white, b) * 3),
            )
          : 0;
        const safety =
          pressure +
          c.rating -
          spread +
          separation * (protecting ? 1.5 : 0.8) +
          (white.x < BAULK && game.reds ? 1.25 : 0) +
          (hidden ? (needFouls ? 14 : 5) : 0) -
          Math.max(0, exposure) * (protecting ? 4 : 2) -
          power * 0.003;
        const score = sim.potted.length ? (needFouls ? -9 : 10 + positionScore(sim)) : safety;
        if (score > best) {
          chosen = shot;
          best = score;
        }
      }
    // Keep the best geometric escape when every simulation predicts a foul.
    if (!chosen) chosen = escapes.find((o) => !cuePose(balls, o.angle, o.spin).blocked);
  }
  if (!chosen) {
    const b = targets[0] ?? balls.find((b) => b.active && b.value > 0)!;
    chosen = {
      angle: Math.atan2(b.y - cue.y, b.x - cue.x),
      power: 32,
      spin: { x: 0, y: 0 },
      value: b.value,
      rating: 0,
      freeId: freeFor(b),
    };
  }
  if (!exact) {
    const error = game.difficulty === 'easy' ? 0.009 : game.difficulty === 'club' ? 0.002 : 0.00035;
    chosen.angle += (Math.random() + Math.random() - 1) * error;
    chosen.power *= 1 + (Math.random() - 0.5) * (game.difficulty === 'easy' ? 0.08 : 0.025);
  }
  if (cuePose(balls, chosen.angle, chosen.spin).blocked) {
    chosen.spin = { x: 0, y: 0.4 };
    for (let i = 0; i < 360; i++) {
      const a = chosen.angle + (Math.ceil(i / 2) * (i % 2 ? -1 : 1) * Math.PI) / 180;
      if (!cuePose(balls, a, chosen.spin).blocked) {
        chosen.angle = a;
        break;
      }
    }
  }
  chosen.placement = placement;
  chosen.rating = Number.isFinite(best) ? best : chosen.rating;
  chosen.power = clamp(chosen.power, 1, 100);
  return chosen;
}
