import { BaseGame, type GameHost, type GameMenuAction, type GameViewport } from '@carrick/game-sdk/game';
import { TableAudio } from './audio';
import { CueControls, type Stroke } from './controls';
import {
  DT,
  R,
  SnookerGame,
  clamp,
  distance,
  guidePreset,
  nextGuideLength,
  recommendShot,
  type AIShot,
  type Difficulty,
  type Mode,
  type Vec,
} from './engine';
import { Hud, type Decision, type Pending, type TextPair } from './hud';
import { Planner } from './planner';
import { readPreferences, savePreferences, type View } from './preferences';
import { spinFromKey } from './shot-spin';
import { View2D, type TableRenderer, type TableSize } from './view2d';
import type { View3D } from './view3d';

type Layout = 'standard' | 'line' | 'colours';
const freshShot = (): Stroke => ({ angle: -0.02, power: 42, spin: { x: 0, y: 0 } });
const guideNames: Record<number, string> = { 0: 'Off', 35: 'Short', 100: 'Long', 500: 'Extended' };
const levels: Difficulty[] = ['easy', 'club', 'expert'];
const levelNames: Record<Difficulty, TextPair> = {
  easy: ['Easy', '休闲'],
  club: ['Club', '俱乐部'],
  expert: ['Expert', '高手'],
};

export class Snooker extends BaseGame {
  private game = new SnookerGame();
  private prefs = readPreferences();
  private planner = new Planner();
  private audio: TableAudio;
  private two: View2D;
  private three?: View3D;
  private loaded3D?: typeof View3D;
  private loading = false;
  private failed = false;
  private disposed = false;
  private size!: TableSize;
  private needsFit = true;
  private hud: Hud;
  private controls?: CueControls;
  private revision = 0;
  private position = 0;
  private painted = -1;
  private lang?: boolean;
  private dark?: boolean;
  private hudDirty = true;
  private shot = freshShot();
  private stroke?: Stroke & { elapsed: number };
  private think = 0;
  private plan: AIShot | null = null;
  private accumulated = 0;
  private placing = false;
  private selected = 0;
  private layout: Layout = 'standard';
  private pending?: { type: Pending; run: () => void };
  private notice?: TextPair;
  private timer: number | null = null;
  private rackNumber = 0;
  private score = 0;

  constructor(host: GameHost) {
    super(host);
    this.two = new View2D(this.ctx);
    this.audio = new TableAudio(host.assetUrl);
    this.audio.enabled = this.prefs.sound;
    this.game.world.onEvent = (event) => this.audio.play(event);
    this.game.onChange = () => this.positionChanged();
    this.hud = new Hud(this.canvas, this.shot, {
      view: (view) => this.chooseView(view),
      place: () => this.togglePlacement(),
      power: (value) => {
        if (this.canAct) {
          this.shot.power = value;
          this.changed();
        }
      },
      spin: (value) => {
        if (this.canAct) {
          this.shot.spin = value;
          this.changed();
        }
      },
      adjust: (direction) => this.adjust(direction, true),
      strike: () => this.strike(this.shot.power),
      decide: (action) => this.decide(action),
      nominate: (id) => {
        this.game.nominateFree(id);
        this.suggest();
      },
      undo: () => this.undo(),
    });
  }

  private get view(): TableRenderer {
    return this.prefs.view === '2d' || !this.three ? this.two : this.three;
  }
  private get canAct() {
    return (
      this.running &&
      !this.presentationPaused &&
      !this.pending &&
      !this.stroke &&
      this.game.humanTurn &&
      !this.game.blackChoice &&
      this.game.status === 'ready'
    );
  }
  private changed(updateHud = true) {
    this.revision++;
    if (updateHud) this.hudDirty = true;
  }
  private notify(message?: TextPair) {
    this.clearManagedTimeout(this.timer);
    this.notice = message;
    this.hudDirty = true;
    this.timer = message ? this.setManagedTimeout(() => this.notify(), 1800) : null;
  }

  init() {
    this.cancelInteraction();
    this.planner.cancel();
    this.notify();
    this.pending = undefined;
    this.accumulated = this.think = this.selected = 0;
    this.placing = false;
    this.plan = null;
    this.score = 0;
    this.resetScoreReport();
    Object.assign(this.shot, freshShot());
    this.game.difficulty = this.prefs.difficulty;
    this.game.frame = this.rackNumber++;
    this.game.reset(this.game.mode, this.layout);
    this.size = this.tableSize();
    this.two.resize(this.size);
    this.two.resetCamera();
    this.three?.resetCamera();
    this.suggest();
    this.load3D();
    if (this.audio.enabled) void this.audio.preload();
  }

  private tableSize(): TableSize {
    const { top = 0, bottom = 0, left = 0, right = 0 } = this.viewport?.safeArea ?? {};
    const narrow = this.width <= 660 && (this.height > 450 || this.width <= 530);
    return {
      width: this.width,
      height: this.height,
      dpr: this.pixelRatio,
      top: top + (narrow ? 112 : 64),
      bottom: bottom + (narrow ? 148 : this.height <= 450 ? 80 : 98),
      left: left + 10,
      right: right + 10,
    };
  }

  override setViewport(viewport: GameViewport) {
    if (
      this.viewport?.width === viewport.width &&
      this.viewport.height === viewport.height &&
      this.viewport.dpr === viewport.dpr &&
      JSON.stringify(this.viewport.safeArea) === JSON.stringify(viewport.safeArea)
    )
      return;
    this.cancelInteraction();
    this.needsFit = true;
    this.resizeLogicalViewport(viewport);
  }

  private load3D() {
    if (this.three || this.loaded3D || this.loading || this.failed || this.prefs.view === '2d') return;
    this.loading = true;
    this.hudDirty = true;
    void import('./view3d')
      .then(({ View3D }) => {
        if (!this.disposed) this.loaded3D = View3D;
      })
      .catch(this.fallback)
      .finally(() => {
        this.loading = false;
        this.hudDirty = true;
      });
  }

  // A player can shoot immediately on the 2D table over a slow connection.
  // Keep the same projection from pointer-down through the end of the shot.
  private activate3D() {
    if (
      !this.loaded3D ||
      this.prefs.view === '2d' ||
      this.controls?.active ||
      this.stroke ||
      this.game.status === 'moving' ||
      this.game.status === 'over'
    )
      return;
    try {
      this.three = new this.loaded3D(this.ctx);
      this.three.canvas.addEventListener('webglcontextlost', this.fallback);
      this.three.resize(this.size);
      this.two.release();
      this.changed();
    } catch {
      this.fallback();
    }
    this.loaded3D = undefined;
  }

  private release3D() {
    if (!this.three) return;
    this.three.canvas.removeEventListener('webglcontextlost', this.fallback);
    this.three.dispose();
    this.three = undefined;
  }
  private fallback = () => {
    if (this.disposed) return;
    this.cancelInteraction();
    this.release3D();
    this.failed = true;
    this.prefs.view = '2d';
    this.two.resize(this.size);
    this.notify(['3D unavailable. Using overhead view.', '3D 不可用，已切换至俯视。']);
    this.changed();
  };

  private chooseView(view: View) {
    if (this.pending || (this.failed && view !== '2d')) return;
    this.cancelInteraction();
    const same = this.prefs.view === view;
    this.prefs.view = view;
    savePreferences(this.prefs);
    this.load3D();
    if (view === '2d') this.two.resize(this.size);
    else if (this.three) this.two.release();
    if (same || view === 'table') this.view.resetCamera();
    if (view === 'smart') this.three?.resumeCamera();
    this.canvas.focus({ preventScroll: true });
    this.changed();
  }

  private suggest() {
    if (this.prefs.view === 'smart' && this.game.humanTurn && this.game.status === 'ready' && !this.game.blackChoice) {
      this.shot.angle = recommendShot(this.game)?.angle ?? this.shot.angle;
      this.three?.resumeCamera();
    }
    this.changed();
  }

  private positionChanged() {
    this.position++;
    this.changed();
    if (this.placing) return;
    const game = this.game;
    this.score = game.scores[0];
    if (game.status === 'decision' && game.foul && !game.humanTurn) {
      this.notify(['Foul · CPU +' + game.foul.points, '你犯规，电脑 +' + game.foul.points + ' · ' + game.foul.reason]);
    }
    if (game.status === 'over') {
      this.planner.cancel();
      this.submitScoreOnce(this.score);
    }
    if (game.status !== 'thinking') {
      this.plan = null;
      this.think = 0;
    }
    this.actions();
  }

  private requestFrame(mode: Mode, layout: Layout = 'standard') {
    const start = () => {
      this.game.mode = mode;
      this.layout = layout;
      this.restart();
    };
    if ((this.game.shotCount || this.placing) && this.game.status !== 'over') {
      this.pending = { type: mode === this.game.mode ? 'layout' : mode, run: start };
      this.changed();
    } else start();
  }

  private decide(action: Decision) {
    if (this.presentationPaused) return;
    if (this.pending) {
      const pending = this.pending;
      this.pending = undefined;
      if (action === 'confirm') pending.run();
    } else if (action === 'first' || action === 'second') this.game.chooseBlack(action === 'first');
    else if (action !== 'confirm' && action !== 'cancel') this.game.resolveFoul(action);
    if (action === 'cancel') this.changed();
    else this.suggest();
    this.actions();
    this.canvas.focus({ preventScroll: true });
  }

  private actions() {
    const g = this.game,
      practice = g.mode === 'practice',
      prefs = this.prefs;
    const actions: GameMenuAction[] = [];
    const add = (id: string, label: string, labelZh: string, run: () => void, checked?: boolean) =>
      actions.push({ id: 'snooker-' + id, label, labelZh, run, checked, disabled: !!this.pending });
    add('mode', practice ? 'Play against CPU' : 'Free practice', practice ? '人机对战' : '自由练习', () =>
      this.requestFrame(practice ? 'ai' : 'practice'),
    );
    if (practice) {
      add('standard', 'Full rack', '标准球型', () => this.requestFrame('practice'));
      add('line', 'Line-up', '一字球练习', () => this.requestFrame('practice', 'line'));
      add('colours', 'Six colours', '六彩球练习', () => this.requestFrame('practice', 'colours'));
    } else {
      const [name, nameZh] = levelNames[prefs.difficulty];
      add('difficulty', 'CPU · ' + name, '电脑水平 · ' + nameZh, () => {
        prefs.difficulty = g.difficulty = levels[(levels.indexOf(prefs.difficulty) + 1) % levels.length];
        this.plan = null;
        this.think = 0;
        this.planner.cancel();
        if (g.status === 'thinking') g.nominateFree(null);
        this.settingsChanged();
      });
      if (g.canConcede)
        add('concede', 'Concede frame', '认输', () => {
          this.pending = { type: 'concede', run: () => g.concede() };
          this.changed();
        });
    }
    add(
      'venue',
      prefs.venue === 'masters' ? 'Switch to club room' : 'Switch to arena',
      prefs.venue === 'masters' ? '切换到私人包厢' : '切换到比赛场地',
      () => {
        prefs.venue = prefs.venue === 'masters' ? 'club' : 'masters';
        this.settingsChanged();
      },
    );
    add('guide', 'Guide · ' + guideNames[prefs.guideLength], '引导线 · ' + guidePreset(prefs.guideLength).label, () =>
      this.cycleGuides(),
    );
    add('reset', 'Reset camera', '重置视角', () => {
      this.view.resetCamera();
      this.changed();
    });
    add(
      'sound',
      'Table sounds',
      '球桌音效',
      () => {
        this.audio.enabled = prefs.sound = !prefs.sound;
        if (prefs.sound) this.audio.unlock();
        else this.audio.silence();
        this.settingsChanged();
      },
      prefs.sound,
    );
    this.host.presentation?.setActions?.(actions);
  }

  private cycleGuides() {
    const value = (this.prefs.guideLength = nextGuideLength(this.prefs.guideLength));
    this.notify(['Guide · ' + guideNames[value], '引导线 · ' + guidePreset(value).label]);
    this.settingsChanged();
  }
  private settingsChanged() {
    savePreferences(this.prefs);
    this.actions();
    this.changed();
  }

  private togglePlacement() {
    if (!this.canAct || (this.game.mode === 'ai' && !this.game.hand)) return;
    this.cancelInteraction();
    this.placing = !this.placing;
    this.notify();
    this.selected = 0;
    if (!this.placing) this.suggest();
    this.view.resetCamera();
    this.canvas.focus({ preventScroll: true });
    this.changed();
  }

  private place(point: Vec, pick: boolean) {
    if (!this.placing || !this.canAct) return;
    if (pick && this.game.mode === 'practice') {
      let nearest = R * 2.5,
        id: number | null = null;
      for (const b of this.game.balls) {
        const d = distance(point, b);
        if (b.active && d < nearest) {
          id = b.id;
          nearest = d;
        }
      }
      if (id !== null) {
        this.selected = id;
        this.notify();
        this.changed();
        return;
      }
    }
    if (this.game.place(this.selected, point)) this.notify();
    else
      this.notify(
        this.game.mode === 'practice'
          ? ['Choose a clear spot on the cloth', '请放在台面内，球不能重叠']
          : ['Choose a clear spot in the D', '请放在 D 区内，球不能重叠'],
      );
  }

  private undo() {
    if (!this.canAct || this.placing) return;
    this.cancelInteraction();
    if (this.game.undo()) {
      this.notify(['Shot undone', '已撤销上一杆']);
      this.suggest();
    }
  }

  private adjust(delta: number, fine: boolean) {
    if (!this.canAct || this.placing || this.controls?.active) return;
    this.view.freezeCamera?.();
    this.shot.angle += delta * (fine ? 0.00045 : 0.0025);
    this.changed(false);
  }

  private strike(power: number) {
    if (!this.canAct || this.placing || this.controls?.active) return;
    this.audio.unlock();
    this.view.freezeCamera?.();
    this.shot.power = power;
    this.stroke = { ...this.shot, spin: { ...this.shot.spin }, elapsed: 0 };
    this.canvas.focus({ preventScroll: true });
    this.notify();
    this.changed();
  }

  private cancelInteraction() {
    this.stroke = undefined;
    this.controls?.cancel();
    this.hud.cancel();
    this.changed();
  }

  onShellOverlayChange(open: boolean) {
    if (open) {
      this.cancelInteraction();
      this.audio.silence();
    }
  }

  protected override bindInput() {
    super.bindInput();
    this.controls = new CueControls(this.canvas, this.game, this.shot, {
      point: (x, y) => this.canvasPoint(x, y),
      view: () => this.view,
      enabled: () =>
        this.running && !this.presentationPaused && !this.pending && !this.stroke && this.game.status !== 'over',
      aiming: () => this.canAct && !this.placing,
      placing: () => this.placing && this.canAct,
      unlock: () => this.audio.unlock(),
      strike: (power) => this.strike(power),
      place: (point, pick) => this.place(point, pick),
      changed: (hud) => this.changed(hud),
    });
  }

  protected override unbindInput() {
    super.unbindInput();
    this.controls?.dispose();
    this.controls = undefined;
  }

  handleInput(e: KeyboardEvent | TouchEvent | MouseEvent) {
    if (!this.running || this.presentationPaused) return;
    if (
      e.target instanceof Element &&
      e.target.closest('button, input, select') &&
      (!(e instanceof KeyboardEvent) || e.key !== 'Escape')
    )
      return;
    if (this.game.status === 'over') {
      if (this.isRestartInput(e)) {
        e.preventDefault();
        this.restart();
      }
      return;
    }
    if (!(e instanceof KeyboardEvent) || e.type !== 'keydown' || e.altKey || e.ctrlKey || e.metaKey) return;
    const key = e.key.toLowerCase();
    if (key === 'escape') {
      if (this.pending) this.decide('cancel');
      else if (this.placing) this.togglePlacement();
      else this.cancelInteraction();
      return;
    }
    if (this.pending || this.controls?.active || this.stroke) return;
    if (key === '2' || key === '3' || key === 'c') {
      if (!e.repeat) this.chooseView(key === '2' ? '2d' : key === '3' ? 'table' : 'smart');
    } else if (key === 'g' && !e.repeat) this.cycleGuides();
    else if (key === 'r') {
      this.view.resetCamera();
      this.changed();
    } else if (this.canAct && !this.placing) {
      if (key === ' ' && !e.repeat) this.strike(this.shot.power);
      else if (key === 'arrowleft' || key === 'arrowright') this.adjust(key === 'arrowleft' ? -1 : 1, e.shiftKey);
      else if (key === 'arrowup' || key === 'arrowdown') {
        this.shot.power = clamp(
          Math.round(this.shot.power) + (key === 'arrowup' ? 1 : -1) * (e.shiftKey ? 1 : 3),
          1,
          100,
        );
        this.changed();
      } else {
        const spin = spinFromKey(this.shot.spin, e.key, e.shiftKey ? 0.025 : 0.1);
        if (spin) {
          this.shot.spin = spin;
          this.changed();
        }
      }
    }
  }

  private advanceBalls(dt: number) {
    this.accumulated += dt;
    while (this.accumulated >= DT && this.game.status === 'moving') {
      this.game.tick(DT);
      this.accumulated -= DT;
    }
    this.revision++;
    if (this.game.status !== 'moving') {
      this.accumulated = 0;
      this.suggest();
    }
  }

  update(dt: number) {
    if (this.pending) return;
    if (this.loaded3D) this.activate3D();
    const g = this.game;
    if (this.stroke) {
      const stroke = this.stroke;
      stroke.elapsed += dt;
      this.changed();
      if (stroke.elapsed >= 0.075) {
        this.stroke = undefined;
        if (g.shoot(stroke.angle, stroke.power, stroke.spin)) {
          this.audio.strike(stroke.power);
          this.shot.spin = { x: 0, y: 0 };
        }
      }
    }
    if (g.status === 'moving') {
      this.advanceBalls(dt);
    } else if (g.status === 'thinking') {
      this.think += dt;
      if (!this.plan) {
        this.plan = this.planner.read(g);
        if (this.plan && g.freeAvailable) g.nominateFree(this.plan.freeId ?? null);
      }
      if (this.plan && this.think > 0.65) this.revision++;
      if (this.plan && this.think > 1.45) {
        const shot = this.plan;
        if (g.shoot(shot.angle, shot.power, shot.spin)) this.audio.strike(shot.power);
      }
    } else if (g.status === 'decision' && !g.humanTurn) {
      this.think += dt;
      if (this.think > 1.15) {
        const replace = g.foul?.miss && g.difficulty === 'expert' && g.isSnookered();
        this.think = 0;
        g.resolveFoul(replace ? 'replace' : 'accept');
        this.suggest();
      }
    }
    if (g.status !== 'moving' && g.balls.some((b) => !b.active && b.pocket >= 0 && g.world.time - b.sunkAt < 0.85)) {
      g.world.time += dt;
      this.revision++;
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    const g = this.game,
      zh = this.isZhLang(),
      dark = this.isDarkTheme();
    if (this.needsFit || this.size.dpr !== this.pixelRatio) {
      this.needsFit = false;
      this.size = this.tableSize();
      this.two.resize(this.size);
      this.three?.resize(this.size);
      this.changed();
    }
    if (this.lang !== zh || this.dark !== dark) {
      this.lang = zh;
      this.dark = dark;
      this.changed();
    }
    const pull = this.controls?.power;
    const plan = this.think > 0.65 ? this.plan : null;
    const shot = this.stroke ?? plan ?? this.shot;
    if (this.hudDirty) {
      this.hud.show(g, {
        zh,
        view: this.prefs.view,
        loading: this.loading && this.prefs.view !== '2d',
        failed: this.failed,
        placing: this.placing,
        pending: this.pending?.type,
        notice: this.notice,
        pull,
        striking: !!this.stroke,
      });
      this.hudDirty = false;
    }
    const over = g.status === 'over';
    const paint = this.painted !== this.revision;
    if (paint || (this.view === this.three && !over && !this.pending)) {
      this.painted = this.revision;
      ctx.save();
      try {
        this.view.render(g, {
          venue: this.prefs.venue,
          cameraMode: this.prefs.view === 'smart' ? 'smart' : 'table',
          cameraLocked: !!this.controls?.active || !!this.stroke || this.presentationPaused || !!this.pending,
          angle: shot.angle,
          power: pull || shot.power,
          spin: shot.spin,
          guideLength: this.prefs.guideLength,
          placing: this.placing,
          selected: this.placing ? this.selected : g.freeBall,
          aim: (g.status === 'ready' || !!plan) && !g.blackChoice,
          pullback: this.stroke
            ? (shot.power / 100) * (1 - this.stroke.elapsed / 0.075) ** 2
            : plan
              ? Math.sin((this.think - 0.65) * 3.9) * 0.4
              : (pull ?? 0) / 100,
          now: this.gameNow(),
          revision: this.revision,
          position: this.position,
        });
      } catch (error) {
        if (this.view === this.two) throw error;
        this.fallback();
      } finally {
        ctx.restore();
      }
    }
    if (over) {
      const won = g.winner === 0;
      const result = {
        tone: won ? ('success' as const) : ('neutral' as const),
        title: won ? (zh ? '你赢得本局' : 'You win') : zh ? '电脑赢得本局' : 'Computer wins',
        details: [g.scores.join('  –  '), (zh ? '你的最高单杆 ' : 'Your best break  ') + g.highest[0]],
        hint: zh ? '点击或按空格、回车再来一局' : 'Click, tap or press Space / Enter to play again',
      };
      if (paint) this.drawResultOverlay(ctx, result);
      else this.publishResult(result);
    }
  }

  override getShellSnapshot() {
    return { score: this.score };
  }
  getDiagnostics() {
    const g = this.game;
    return {
      mode: g.mode,
      frame: g.frame,
      status: g.status,
      turn: g.turn,
      shots: g.shotCount,
      hand: g.hand,
      scores: [...g.scores],
      highest: [...g.highest],
      target: g.onValue,
      reds: g.reds,
      break: g.break,
      cue: { x: g.cue.x, y: g.cue.y },
      cueScreen: this.view.project(g.cue),
      moving: g.world.moving(),
      angle: this.shot.angle,
      power: this.shot.power,
      spin: { ...this.shot.spin },
      pull: this.controls?.power ?? null,
      placing: this.placing,
      undo: g.undoStack.length,
      ...this.prefs,
      loading: this.loading,
      renderer: this.view === this.two ? '2d' : this.three?.canvas.dataset.renderer,
      time: g.world.time,
      revision: this.revision,
    };
  }

  override destroy() {
    this.disposed = true;
    this.planner.cancel();
    this.game.world.onEvent = this.game.onChange = undefined;
    this.audio.dispose();
    this.release3D();
    this.two.release();
    this.hud.dispose();
    this.host.presentation?.setActions?.([]);
    super.destroy();
  }
}
