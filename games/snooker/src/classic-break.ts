import { DT, H, R, W, SnookerGame, distance, type ClothPace, type PhysicsEvent, type Vec } from './engine';
import { cuePose, launchSpeed, strokeDuration, strokeTravel, followTravel, type CuePose } from './stroke';

// Only playable inputs cross this boundary. No object paths, coordinates after
// the break starts, pot IDs, or scores can be supplied by the recording.
export type BreakStroke = {
  at: number;
  angle: number;
  power: number;
  spin: Vec;
  lift: number;
  nominate?: number;
};
export type ClassicBreak = {
  pace: ClothPace;
  start: { id: number; x: number; y: number }[];
  strokes: BreakStroke[];
};
export type PlaybackCommand = 'play' | 'prev' | 'next' | 'trace' | 'exit' | number;
export type ReplayEvent = PhysicsEvent & { shot: number };

export function validateRecording(data: ClassicBreak) {
  if (data.pace !== 'standard' && data.pace !== 'fast') throw new Error('Invalid cloth pace');
  const rack = new SnookerGame().balls;
  if (data.start.length !== rack.length || data.strokes.length !== 36) throw new Error('Incomplete break');
  for (const b of rack) {
    const p = data.start.find((v) => v.id === b.id);
    if (
      !p ||
      !(p.x >= R && p.x <= W - R && p.y >= R && p.y <= H - R) ||
      data.start.some((o) => o !== p && distance(o, p) < 2 * R - 1e-9)
    )
      throw new Error('Invalid start ' + b.id);
  }
  data.strokes.forEach((s, i) => {
    if (
      !Number.isSafeInteger(s.at) ||
      (i ? s.at <= data.strokes[i - 1].at : s.at !== 0) ||
      !Number.isFinite(s.angle) ||
      !(s.power >= 1 && s.power <= 100) ||
      !(Math.hypot(s.spin.x, s.spin.y) <= 1) ||
      !(s.lift >= 0 && s.lift <= 60) ||
      s.nominate !== (i < 30 && i % 2 ? 7 : undefined)
    )
      throw new Error('Invalid stroke ' + (i + 1));
  });
}

export function playbackCue(shot: BreakStroke, elapsed: number, ready: boolean, pose: CuePose) {
  const follow = !ready && elapsed < 0.22;
  const delivery = elapsed + strokeDuration(shot.power);
  // Approach the ball, draw back and deliver. This affects only the cue
  // mesh. Impact always occurs on the recorded simulation tick.
  const draw = Math.max(0, 1 + delivery / 0.32);
  const travel = follow
    ? -followTravel(pose, launchSpeed(pose, shot.power), elapsed)
    : delivery < 0
      ? 0.007 + ((pose.draw * shot.power) / 100) * draw * draw * (3 - 2 * draw)
      : strokeTravel(pose, shot.power, delivery);
  return { pose, follow, travel, addressing: ready && elapsed >= -1.6 };
}

export class ReplaySession {
  readonly kind = 'classic';
  get count() {
    return this.data.strokes.length;
  }
  readonly data: ClassicBreak;
  game!: SnookerGame;
  paused = false;
  complete = false;
  failedAt?: number;
  trace = false;
  path: Vec[] = [];
  contacts: Vec[] = [];
  onEvent?: (event: ReplayEvent) => void;
  onStrike?: (power: number, cue: Vec) => void;
  private frame = 0;
  private fraction = 0;
  private finish?: number;
  private pose?: CuePose;
  private seeking = false;

  constructor(data: ClassicBreak) {
    validateRecording(data);
    this.data = data;
    this.reset();
  }

  private reset() {
    const game = new SnookerGame('ai', this.data.pace);
    game.hand = false;
    for (const b of game.balls) {
      const p = this.data.start.find((v) => v.id === b.id)!;
      b.x = p.x;
      b.y = p.y;
    }
    game.world.onEvent = (e) => {
      if (e.type === 'cushion' && e.a === 0) {
        this.contacts.push(e.point);
        this.path.push(e.point);
      }
      if (game.shotCount === this.data.strokes.length && e.type === 'pot' && e.a === 7) this.finish = e.time;
      if (!this.seeking) this.onEvent?.({ ...e, shot: game.shotCount });
    };
    this.frame = this.fraction = 0;
    this.failedAt = undefined;
    this.finish = undefined;
    this.pose = undefined;
    this.complete = false;
    this.path = [];
    this.contacts = [];
    this.game = game;
  }

  get number() {
    const g = this.game;
    return this.failedAt ?? Math.min(this.data.strokes.length, g.shotCount + Number(g.status === 'ready'));
  }
  get seconds() {
    return this.finish === undefined ? this.frame * DT : Math.round(this.finish * 1e6) / 1e6;
  }
  get shot() {
    return this.data.strokes[this.number - 1];
  }
  get cue() {
    const shot = this.shot;
    const ready = this.game.status === 'ready';
    const pose = !ready && this.pose ? this.pose : cuePose(this.game.balls, shot.angle, shot.spin, shot.lift);
    return playbackCue(shot, (this.frame - shot.at) * DT, ready, pose);
  }
  private fail(number: number) {
    this.failedAt = number;
    this.paused = true;
  }

  private step() {
    const g = this.game;
    if (g.status === 'ready') {
      const s = this.data.strokes[g.shotCount];
      if (!s) return this.fail(g.shotCount);
      if (this.frame > s.at) return this.fail(g.shotCount + 1);
      if (this.frame === s.at) {
        this.pose = cuePose(g.balls, s.angle, s.spin, s.lift);
        if (s.nominate !== undefined) g.nominateColour(s.nominate);
        if (!g.shoot(s.angle, s.power, s.spin, s.lift)) return this.fail(g.shotCount + 1);
        this.path = [{ x: g.cue.x, y: g.cue.y }];
        this.contacts = [];
        if (!this.seeking) this.onStrike?.(s.power, g.cue);
      }
    }
    const moving = g.status === 'moving';
    g.tick(DT);
    this.frame++;
    if (!moving) return;
    if (this.frame % 6 === 0 || g.status !== 'moving') this.path.push({ x: g.cue.x, y: g.cue.y });
    if (g.status === 'moving') {
      if (this.frame >= (this.data.strokes[g.shotCount]?.at ?? Infinity)) this.fail(g.shotCount);
      return;
    }
    if (g.lastFoul || g.turn !== 0 || g.world.potted.length !== 1 || g.world.first[0] !== g.world.potted[0])
      return this.fail(g.shotCount);
    if (g.status === 'over' || g.shotCount === this.data.strokes.length) {
      if (
        g.status !== 'over' ||
        g.shotCount !== this.data.strokes.length ||
        this.finish === undefined ||
        g.highest[0] !== 147
      )
        return this.fail(g.shotCount);
      this.complete = this.paused = true;
    }
  }

  advance(dt: number) {
    if (this.paused || this.complete || this.failedAt || !(dt > 0 && Number.isFinite(dt))) return;
    this.fraction += dt / DT;
    while (this.fraction >= 1 - 1e-9 && !this.paused) {
      this.fraction--;
      this.step();
    }
  }

  // Seeking replays a prefix from the only initial position. No film-derived
  // position can be inserted, even when stepping backwards across a respot.
  seek(shot: number) {
    if (!Number.isInteger(shot) || shot < 1 || shot > this.data.strokes.length) return;
    const stop = this.data.strokes[shot - 1].at;
    this.seeking = true;
    this.reset();
    try {
      while (this.frame < stop && !this.failedAt && !this.complete) this.step();
    } finally {
      this.seeking = false;
      this.paused = true;
      this.path = [];
      this.contacts = [];
    }
  }
  toggle() {
    if (this.complete || this.failedAt) this.seek(1);
    this.paused = !this.paused;
  }
}
