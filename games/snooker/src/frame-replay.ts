import { playbackCue, type BreakStroke, type ReplaySession } from './classic-break';
import { DT, SnookerGame, type ClothPace, type Mode, type Vec } from './engine';
import { cuePose, type CuePose } from './stroke';

export type FrameShot = BreakStroke & {
  start: ReturnType<SnookerGame['snapshot']>;
  mode: Mode;
  pace: ClothPace;
  frame: number;
  time: number;
  misses: number;
  warning: boolean;
};

// The rules engine captures "before"
// after resolving the nomination, before striking. It never mutates that snapshot.
const addressTicks = Math.round(0.7 / DT);
export class FrameHistory {
  private shots: FrameShot[] = [];
  id = '';
  started = 0;
  private retryAt?: number;
  get count() {
    return this.shots.length;
  }

  clear() {
    this.shots = [];
    this.retryAt = undefined;
    this.id = '';
  }
  undo() {
    // The live clock keeps running through an undo. Reuse the discarded
    // stroke's slot so it doesn't leave a gap on the replay clock.
    this.retryAt = this.shots.pop()?.at;
  }
  shoot(game: SnookerGame, angle: number, power: number, spin: Vec, lift = 0) {
    if (!game.shoot(angle, power, spin, lift)) return false;
    if (!this.count) {
      this.id = crypto.getRandomValues(new Uint32Array(4)).join('-');
      this.started = Date.now();
    }
    const {
      mode,
      frame,
      misses,
      warning,
      world: { pace, time },
    } = game;
    const previous = this.shots[this.shots.length - 1];
    // Skip the player's thinking time. Keep each strike and cloth speed exactly
    // as played, including manual placements, foul replacements and CPU shots.
    const at =
      this.retryAt ?? (previous ? previous.at + Math.round((time - previous.time) / DT) + addressTicks : addressTicks);
    this.retryAt = undefined;
    this.shots.push({
      start: game.before!,
      mode,
      frame,
      misses,
      warning,
      pace,
      time,
      angle,
      power,
      spin: { ...spin },
      lift,
      at,
    });
    return true;
  }

  replay() {
    return this.count ? new FrameReplay(this.snapshot()) : undefined;
  }
  snapshot() {
    return this.shots.slice();
  }
}

export type Playback = ReplaySession | FrameReplay;

export class FrameReplay {
  readonly kind = 'frame';
  number = 1;
  game!: SnookerGame;
  paused = false;
  complete = false;
  failedAt?: number;
  trace = false;
  path: Vec[] = [];
  contacts: Vec[] = [];
  onEvent?: ReplaySession['onEvent'];
  onStrike?: ReplaySession['onStrike'];
  private tick = 0;
  private fraction = 0;
  private pose!: CuePose;

  constructor(private readonly shots: FrameShot[]) {
    this.load(1);
  }
  get count() {
    return this.shots.length;
  }
  get shot() {
    return this.shots[this.number - 1];
  }
  get seconds() {
    return this.tick * DT;
  }
  get cue() {
    return playbackCue(this.shot, (this.tick - this.shot.at) * DT, this.tick <= this.shot.at, this.pose);
  }

  private load(number: number) {
    this.number = number;
    const s = this.shot;
    const game = (this.game = new SnookerGame(s.mode, s.pace));
    game.restore(s.start);
    game.frame = s.frame;
    game.shotCount = number - 1;
    game.misses = s.misses;
    game.warning = s.warning;
    game.world.time = s.time;
    this.tick = s.at - addressTicks;
    this.pose = cuePose(game.balls, s.angle, s.spin, s.lift);
    this.path = [];
    this.contacts = [];
    game.world.onEvent = (event) => {
      if (event.type === 'cushion' && event.a === 0) {
        this.contacts.push(event.point);
        this.path.push(event.point);
      }
      this.onEvent?.({ ...event, shot: number });
    };
  }

  seek(number: number) {
    if (!Number.isInteger(number) || number < 1 || number > this.count) return;
    this.load(number);
    this.fraction = 0;
    this.failedAt = undefined;
    this.complete = false;
    this.paused = true;
  }
  toggle() {
    if (this.complete || this.failedAt) this.seek(1);
    this.paused = !this.paused;
  }
  advance(dt: number) {
    if (this.paused || !Number.isFinite(dt) || dt <= 0) return;
    this.fraction += dt / DT;
    while (this.fraction >= 1 - 1e-9 && !this.paused) {
      this.fraction--;
      const { game, shot } = this;
      if (this.tick++ < shot.at) continue;
      if (this.tick === shot.at + 1) {
        if (!game.shoot(shot.angle, shot.power, shot.spin, shot.lift)) {
          this.failedAt = this.number;
          this.paused = true;
          break;
        }
        this.path.push({ x: game.cue.x, y: game.cue.y });
        this.onStrike?.(shot.power, game.cue);
      }
      game.tick(DT);
      if (this.tick % 6 === 0 || game.status !== 'moving') this.path.push({ x: game.cue.x, y: game.cue.y });
      if (game.status !== 'moving') {
        if (this.number === this.count) this.paused = this.complete = true;
        else this.load(this.number + 1);
      }
    }
  }
}
