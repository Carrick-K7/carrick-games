import { BaseGame, type GameHost, type GameMenuAction, type GameViewport } from '@carrick/game-sdk/game';
import { cuePose, followTravel, launchSpeed, strokeDuration, strokeTravel, type CuePose } from './stroke';
import { ReplaySession, type PlaybackCommand } from './classic-break';
import { FrameHistory, type Playback } from './frame-replay';
import { FrameArchive, describeFrame, type FrameInfo } from './archive';
import { Club } from './club';
import { scoreboard } from './scoreboard';
import { RECORDING } from './classic-recording';
import { TableAudio } from './audio';
import { CueControls, type Stroke } from './controls';
import { drawGuideFeedback } from './guide-feedback';
import {
  DT,
  R,
  SnookerGame,
  clamp,
  distance,
  inD,
  guidePreset,
  nextGuideLength,
  powerGuide,
  recommendShot,
  type AIShot,
  type Guide,
  type Mode,
  type Vec,
} from './engine';
import { Hud, type Decision, type Pending, type TextPair } from './hud';
import { Planner } from './planner';
import { readPreferences, savePreferences, type Preferences, type View } from './preferences';
import { spinFromKey } from './shot-spin';
import { View2D, type TableRenderer, type TableSize } from './view2d';
import type { View3D } from './view3d';

type Layout = 'standard' | 'line' | 'colours';
const freshShot = (): Stroke => ({ angle: -0.02, power: 42, spin: { x: 0, y: 0 } });
const guideNames: Record<number, string> = { 0: 'Off', 35: 'Short', 100: 'Long', 500: 'Extended' };

export class Snooker extends BaseGame {
  private game = new SnookerGame();
  private history = new FrameHistory();
  private archive = new FrameArchive();
  private entries: FrameInfo[] = [];
  private archiveError = false;
  private lastSaved = '';
  private watching?: FrameInfo;
  private replay?: Playback;
  private club?: Club;
  private lobby = false;
  private started = false;
  private fromLobby = false;
  private previousView?: { view: View; overview: boolean };
  private instantCamera = false;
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
  private forecast?: { key: string; guide: Guide };
  private painted = -1;
  private lang?: boolean;
  private dark?: boolean;
  private hudDirty = true;
  private shot = freshShot();
  private stroke?: Stroke & { elapsed: number; lift: number; pose: CuePose };
  private following?: { speed: number; angle: number; pose: CuePose; elapsed: number };
  private lift = 0;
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
    this.audio.venue = this.prefs.venue;
    this.game.world.onEvent = (event) => this.audio.play(event, this.pan(event.point));
    this.game.onChange = () => this.positionChanged();
    const app = this.canvas.closest<HTMLElement>('#gameApp');
    if (app?.querySelector('#overflowMenu') && host.presentation && host.assetUrl) {
      this.lobby = true;
      this.club = new Club(app, host.assetUrl('lobby.webp'), this.prefs, {
        start: (mode) => this.enterTable(mode),
        watch: (kind) => this.startReplay(kind),
        browse: () => this.library(this.archive.list()),
        open: (entry) => this.openSaved(entry),
        favorite: (entry) => this.favorite(entry),
        change: (setting) => this.configure(setting),
      });
    }
    this.hud = new Hud(this.canvas, this.shot, {
      history: () => this.startReplay('frame'),
      favorite: () => this.favorite(this.watching),
      playback: (command) => this.playback(command),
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
      lift: () => {
        if (this.canAct && !this.controls?.active) this.cycleLift();
      },
      strike: () => this.strike(this.shot.power),
      decide: (action) => this.decide(action),
      nominate: (id) => {
        if (!this.canAct) return;
        if (this.game.phase === 'colour') this.game.nominateColour(id);
        else this.game.nominateFree(id);
        this.canvas.focus({ preventScroll: true });
      },
      undo: () => this.undo(),
    });
  }

  private pan(point: Vec) {
    const x = this.view.project(point).x;
    return Number.isFinite(x) ? clamp((x * 2) / this.width - 1, -1, 1) : 0;
  }
  private get view(): TableRenderer {
    return this.prefs.view === '2d' || !this.three ? this.two : this.three;
  }
  private get canAct() {
    return (
      this.running &&
      !this.presentationPaused &&
      !this.lobby &&
      !this.replay &&
      !this.pending &&
      !this.stroke &&
      this.game.humanTurn &&
      !this.game.blackChoice &&
      !this.game.stalemate &&
      this.game.status === 'ready'
    );
  }
  private changed(updateHud = true) {
    this.revision++;
    if (updateHud || this.game.status === 'ready') this.hudDirty = true;
  }
  private notify(message?: TextPair) {
    this.clearManagedTimeout(this.timer);
    this.notice = message;
    this.hudDirty = true;
    this.timer = message ? this.setManagedTimeout(() => this.notify(), 1800) : null;
  }

  init() {
    this.endReplay();
    this.cancelInteraction();
    this.planner.cancel();
    this.notify();
    this.pending = undefined;
    this.accumulated = this.think = this.selected = 0;
    this.placing = false;
    this.plan = null;
    this.score = 0;
    this.overview = false;
    this.lift = 0;
    this.following = undefined;
    this.audio.silence();
    this.resetScoreReport();
    Object.assign(this.shot, freshShot());
    this.game.difficulty = this.prefs.difficulty;
    this.game.world.pace = this.prefs.pace;
    this.history.clear();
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
    const narrow = this.width - left - right < 560;
    return {
      width: this.width,
      height: this.height,
      dpr: this.pixelRatio,
      top: top + (narrow ? 116 : 64) + (this.replay ? 48 : 0),
      bottom: bottom + (narrow || this.height <= 450 ? 76 : 96),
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
    if (this.lobby || this.three || this.loaded3D || this.loading || this.failed || this.prefs.view === '2d') return;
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
      (!this.replay && this.game.status === 'moving')
    )
      return;
    try {
      this.three = new this.loaded3D(this.ctx);
      this.three.canvas.addEventListener('webglcontextlost', this.fallback);
      this.three.resize(this.size);
      if (this.overview) this.three.overview();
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
    if (this.pending) return;
    if (view !== '2d') this.failed = false;
    this.cancelInteraction();
    this.overview = false;
    const same = this.prefs.view === view;
    this.prefs.view = view;
    if (this.replay) this.instantCamera = true;
    else savePreferences(this.prefs);
    this.load3D();
    if (view === '2d') this.two.resize(this.size);
    else if (this.three) this.two.release();
    if (same || view === 'table') this.view.resetCamera();
    if (view === 'smart') this.three?.resumeCamera();
    if (!this.lobby && !this.presentationPaused) this.canvas.focus({ preventScroll: true });
    this.refreshClub();
    this.changed();
  }

  private suggest() {
    if (this.prefs.view === 'smart' && this.game.humanTurn && this.game.status === 'ready' && !this.game.blackChoice) {
      if (this.game.mode === 'practice' && this.prefs.guideLength > 0)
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
    if (!game.shotCount && this.history.count) this.history.clear();
    if (game.status !== 'moving' && this.history.count) this.saveFrame();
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
    } else if (action === 'rerack' || action === 'continue') this.game.resolveStalemate(action === 'rerack');
    else if (action === 'first' || action === 'second') this.game.chooseBlack(action === 'first');
    else if (action !== 'confirm' && action !== 'cancel') this.game.resolveFoul(action);
    if (action === 'cancel') this.changed();
    else this.suggest();
    this.actions();
    this.canvas.focus({ preventScroll: true });
  }

  private enterTable(mode: Mode | 'resume') {
    if (!this.lobby || this.presentationPaused) return;
    this.lobby = false;
    if (mode !== 'resume') {
      if (this.started) this.requestFrame(mode);
      else {
        this.started = true;
        this.game.mode = mode;
        this.game.hand = mode === 'ai';
        this.suggest();
      }
    }
    this.load3D();
    this.audio.unlock();
    this.actions();
    this.changed();
    this.canvas.focus({ preventScroll: true });
  }

  private get paceLocked() {
    const g = this.game;
    return !!this.replay || !!this.stroke || this.placing || g.status !== 'ready' || (g.mode === 'ai' && !!g.shotCount);
  }

  private refreshClub() {
    this.club?.render({
      entries: this.entries,
      archiveError: this.archiveError,
      zh: this.isZhLang(),
      dark: this.isDarkTheme(),
      lobby: this.lobby,
      resume: this.started && this.game.status !== 'over',
      shots: this.history.count,
      practice: !this.lobby && this.game.mode === 'practice',
      paceLocked: this.paceLocked,
      pending: !!this.pending,
      replay: !!this.replay,
    });
  }

  private configure(setting: Partial<Preferences>) {
    if (this.pending) return;
    const g = this.game;
    if (setting.view) return this.chooseView(setting.view);
    if (setting.pace && this.paceLocked) return;
    if (setting.pace) g.world.pace = setting.pace;
    if (setting.venue) this.audio.venue = setting.venue;
    if (setting.sound !== undefined) {
      this.audio.enabled = setting.sound;
      if (setting.sound) this.audio.unlock();
      else this.audio.silence();
    }
    if (setting.difficulty && g.difficulty !== setting.difficulty) {
      g.difficulty = setting.difficulty;
      this.plan = null;
      this.think = 0;
      this.planner.cancel();
      if (g.status === 'thinking') g.nominateFree(null);
    }
    Object.assign(this.prefs, setting);
    this.settingsChanged();
  }

  private actions() {
    this.refreshClub();
    const g = this.game,
      practice = g.mode === 'practice';
    const actions: GameMenuAction[] = [];
    const add = (id: string, label: string, labelZh: string, run: () => void) =>
      actions.push({ id: 'snooker-' + id, label, labelZh, run, disabled: !!this.pending });
    if (this.replay) {
      add('return', 'Exit replay', '退出回放', () => this.playback('exit'));
    } else if (!this.lobby) {
      add('home', 'Start screen', '返回开始页', () => {
        this.cancelInteraction();
        this.audio.silence();
        this.lobby = true;
        this.actions();
      });
      add('restart', 'New frame', '重新开局', () => this.requestFrame(g.mode, this.layout));
      add('mode', practice ? 'Play CPU' : 'Free practice', practice ? '人机对战' : '自由练习', () =>
        this.requestFrame(practice ? 'ai' : 'practice'),
      );
      if (practice) {
        add('standard', 'Full rack', '标准球型', () => this.requestFrame('practice'));
        add('line', 'Line-up', '一字球练习', () => this.requestFrame('practice', 'line'));
        add('colours', 'Six colours', '六彩球练习', () => this.requestFrame('practice', 'colours'));
      } else {
        if (g.canClaim && g.humanTurn) add('claim', 'Claim frame', '申领本局胜利', () => g.claim());
        if (g.canConcede)
          add('concede', 'Concede', '认输', () => {
            this.pending = { type: 'concede', run: () => g.concede() };
            this.changed();
          });
      }
      add('room', 'Venue overview', '场馆全景', () => {
        this.chooseView('table');
        this.overview = true;
        this.three?.overview();
        this.changed();
      });
      add('reset', 'Reset camera', '重置视角', () => {
        this.overview = false;
        this.view.resetCamera();
        this.changed();
      });
      if (g.status === 'ready' && g.humanTurn && !this.placing && !g.blackChoice && !g.stalemate) {
        const angle = this.lift ? this.lift + '°' : null;
        add('lift', 'Cue lift · ' + (angle ?? 'Auto'), '抬杆角度 · ' + (angle ?? '自动'), () => this.cycleLift());
      }
      if (this.history.count) add('history', 'Frame replay', '本局回放', () => this.startReplay('frame'));
      add('replay', 'Classic match · 147', '经典对局 · 147', () => this.startReplay('classic'));
    }
    this.host.presentation?.setActions?.(actions);
  }

  private async library(request: Promise<FrameInfo[]>) {
    try {
      this.entries = await request;
      this.archiveError = false;
      const watching = this.watching;
      if (watching) this.watching = this.entries.find((f) => f.id === watching.id) ?? { ...watching, favorite: false };
    } catch {
      this.archiveError = true;
    }
    if (this.disposed) return;
    this.refreshClub();
    this.hudDirty = true;
  }

  private saveFrame() {
    const info = describeFrame(this.history, this.game);
    // Aiming, nominations and opening a replay must not rewrite a long frame.
    const key = JSON.stringify(info);
    if (!this.archiveError && key === this.lastSaved) return;
    this.lastSaved = key;
    void this.library(this.archive.save(info, this.history));
  }

  private favorite(entry?: FrameInfo) {
    if (!entry || this.presentationPaused) return;
    void this.library(this.archive.favorite(entry.id, !entry.favorite));
  }

  private async openSaved(entry: FrameInfo) {
    try {
      const playback = await this.archive.play(entry);
      if (!this.lobby || !this.club?.browsing || this.disposed) return;
      if (playback) return this.startReplay('frame', { playback, entry });
    } catch {
      // A stale or unreadable record must leave the live table untouched.
    }
    this.archiveError = true;
    this.refreshClub();
  }

  private startReplay(kind: Playback['kind'], saved?: { playback: Playback; entry: FrameInfo }) {
    if (this.replay || this.disposed || this.pending || this.presentationPaused) return;
    const replay = saved?.playback ?? (kind === 'classic' ? new ReplaySession(RECORDING) : this.history.replay());
    if (!replay) return;
    this.watching = saved?.entry;
    if (kind === 'frame' && !saved) {
      this.watching = describeFrame(this.history, this.game);
      this.watching.favorite = !!this.entries.find((f) => f.id === this.history.id)?.favorite;
      this.saveFrame();
    }
    this.needsFit = true;
    this.fromLobby = this.lobby;
    this.lobby = false;
    this.cancelInteraction();
    this.notify();
    this.audio.silence();
    this.audio.unlock();
    this.replay = replay;
    replay.onEvent = (event) => this.audio.play(event, this.pan(event.point));
    replay.onStrike = (power, cue) => this.audio.strike(power, this.pan(cue), replay.shot.spin);
    this.previousView = { view: this.prefs.view, overview: this.overview };
    this.chooseView(this.prefs.view);
    this.position++;
    this.actions();
  }

  private endReplay() {
    if (!this.replay) return;
    this.audio.silence();
    this.lobby = this.fromLobby;
    const previous = this.previousView!;
    this.chooseView(this.failed ? '2d' : previous.view);
    if (!this.failed && previous.overview) {
      this.overview = true;
      this.three?.overview();
    }
    this.previousView = undefined;
    this.replay = undefined;
    this.watching = undefined;
    this.needsFit = true;
    this.position++;
    this.actions();
    this.changed();
  }

  private playback(command: PlaybackCommand) {
    const replay = this.replay;
    if (!replay || this.disposed) return;
    if (command === 'exit') return this.endReplay();
    if (this.presentationPaused) return;
    if (command === 'play') replay.toggle();
    else if (command === 'trace') replay.trace = !replay.trace;
    else {
      replay.seek(typeof command === 'number' ? command : replay.number + (command === 'next' ? 1 : -1));
      this.instantCamera = true;
      this.three?.resumeCamera();
    }
    if (replay.paused) this.audio.silence();
    this.canvas.focus({ preventScroll: true });
    this.position++;
    this.changed();
  }

  private overview = false;
  private cycleLift() {
    const levels = [0, 6, 12, 20, 30, 45];
    this.lift = levels[(levels.indexOf(this.lift) + 1) % levels.length];
    this.actions();
    this.changed();
  }
  private cycleGuides() {
    const value = (this.prefs.guideLength = nextGuideLength(this.prefs.guideLength));
    this.notify(['Guide · ' + guideNames[value], '引导线 · ' + guidePreset(value).label]);
    this.settingsChanged();
  }
  private settingsChanged() {
    savePreferences({ ...this.prefs, view: this.previousView?.view ?? this.prefs.view });
    this.actions();
    this.changed();
  }

  private togglePlacement() {
    if (!this.canAct || (this.game.mode === 'ai' && !this.game.hand)) return;
    this.cancelInteraction();
    this.placing = !this.placing;
    this.actions();
    this.overview = false;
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
    else if (this.game.mode === 'ai' && this.game.hand && inD(point))
      this.notify(['Move clear before releasing the white', '请移开白球，松手碰球将判扰球犯规']);
    else
      this.notify(
        this.game.mode === 'practice'
          ? ['Choose a clear spot on the cloth', '请放在台面内，球不能重叠']
          : ['Choose a clear spot in the D', '请放在 D 区内，球不能重叠'],
      );
  }

  private undo() {
    if (!this.canAct || this.placing || this.game.mode !== 'practice' || !this.game.undoStack.length) return;
    this.cancelInteraction();
    // undo() notifies positionChanged synchronously. Shorten the log before
    // that callback can pair a restored score with the discarded shot.
    this.history.undo();
    if (this.game.undo()) {
      if (!this.history.count) this.saveFrame();
      this.actions();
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

  private strike(power: number, manual = false) {
    if (!this.canAct || this.placing || this.controls?.active) return;
    this.audio.unlock();
    this.view.freezeCamera?.();
    this.shot.power = power;
    if (this.game.mode === 'ai' && this.game.phase === 'colour' && !this.game.indicatedColour(this.shot.angle)) {
      this.notify(['Select your colour before striking', '请先在上方指定彩球']);
      return;
    }
    const pose = cuePose(this.game.balls, this.shot.angle, this.shot.spin, this.lift);
    if (pose.blocked) {
      this.notify(['Cue obstructed · change aim or tip position', '后方挡杆，请调整方向或击球点']);
      return;
    }
    this.stroke = {
      ...this.shot,
      spin: { ...this.shot.spin },
      elapsed: manual ? strokeDuration(power) : 0,
      lift: this.lift,
      pose,
    };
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
      this.actions();
    }
  }

  protected override bindInput() {
    super.bindInput();
    this.controls = new CueControls(this.canvas, this.game, this.shot, {
      point: (x, y) => this.canvasPoint(x, y),
      view: () => this.view,
      enabled: () =>
        this.running &&
        !this.presentationPaused &&
        !this.lobby &&
        !this.replay &&
        !this.pending &&
        !this.stroke &&
        this.game.status !== 'over',
      aiming: () => this.canAct && !this.placing,
      placing: () => this.placing && this.canAct,
      unlock: () => this.audio.unlock(),
      strike: (power, manual) => this.strike(power, manual),
      releaseWhite: (p) => {
        const g = this.game;
        if (!g.hand || g.mode !== 'ai' || !inD(p)) return;
        const struck = g.balls.filter((b) => b.id && b.active && distance(b, p) < 2 * R - 1e-6);
        if (!struck.length) return;
        this.placing = false;
        this.selected = 0;
        this.view.resetCamera();
        g.disturb(struck);
      },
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
    if (
      this.lobby &&
      !this.presentationPaused &&
      e instanceof KeyboardEvent &&
      e.type === 'keydown' &&
      e.key === 'Escape'
    )
      this.club?.back();
    if (!this.running || this.presentationPaused || this.lobby) return;
    if (
      e.target instanceof Element &&
      e.target.closest('button, input, select') &&
      (!(e instanceof KeyboardEvent) || e.key !== 'Escape')
    )
      return;
    if (!this.replay && this.game.status === 'over') {
      if (this.isRestartInput(e)) {
        e.preventDefault();
        this.restart();
      }
      return;
    }
    if (!(e instanceof KeyboardEvent) || e.type !== 'keydown' || e.altKey || e.ctrlKey || e.metaKey) return;
    const key = e.key.toLowerCase();
    if (this.replay && !['2', '3', 'c', 'r'].includes(key)) {
      const commands: Record<string, PlaybackCommand> = {
        ' ': 'play',
        arrowleft: 'prev',
        arrowright: 'next',
        g: 'trace',
        escape: 'exit',
      };
      if (!e.repeat && Object.prototype.hasOwnProperty.call(commands, key)) {
        e.preventDefault();
        this.playback(commands[key]);
      }
      return;
    }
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
    else if (key === 'e' && !e.repeat && this.canAct) this.cycleLift();
    else if (key === 'r') {
      this.overview = false;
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
    if (this.pending || this.lobby || (this.game.stalemate && !this.replay)) return;
    if (this.loaded3D) this.activate3D();
    if (this.replay) {
      if (!this.replay.paused) {
        const before = this.replay.number;
        const status = this.replay.game.status;
        const second = Math.floor(this.replay.seconds);
        this.replay.advance(dt);
        const next = before !== this.replay.number;
        if (next) this.position++;
        this.revision++;
        if (
          next ||
          this.replay.paused ||
          status !== this.replay.game.status ||
          second !== Math.floor(this.replay.seconds)
        )
          this.hudDirty = true;
      }
      return;
    }
    const g = this.game;
    if (this.following && (this.following.elapsed += dt) > 0.22) {
      this.following = undefined;
      this.changed();
    }
    if (this.stroke) {
      const stroke = this.stroke;
      stroke.elapsed += dt;
      this.changed();
      const duration = strokeDuration(stroke.power);
      if (stroke.elapsed >= duration) {
        dt = stroke.elapsed - duration;
        this.stroke = undefined;
        if (this.history.shoot(g, stroke.angle, stroke.power, stroke.spin, stroke.lift)) {
          this.following = {
            speed: launchSpeed(stroke.pose, stroke.power),
            angle: stroke.angle,
            pose: stroke.pose,
            elapsed: dt,
          };
          this.audio.strike(stroke.power, this.pan(g.cue), stroke.spin);
          this.lift = 0;
          this.actions();
          this.shot.spin = { x: 0, y: 0 };
        }
      }
    }
    if (g.status === 'moving') {
      this.advanceBalls(dt);
      const rolling = g.balls.reduce(
        (fast, b) => (b.active && b.vx * b.vx + b.vy * b.vy > fast.vx * fast.vx + fast.vy * fast.vy ? b : fast),
        g.cue,
      );
      this.audio.roll(Math.hypot(rolling.vx, rolling.vy), this.pan(rolling));
    } else if (g.status === 'thinking') {
      if (g.canClaim && g.break === 0) {
        g.claim();
        return;
      }
      this.think += dt;
      if (!this.plan) {
        this.plan = this.planner.read(g);
        if (this.plan) g.applyPlan(this.plan);
      }
      if (this.plan && this.think > 0.65) this.revision++;
      if (this.plan && this.think > 1.45) {
        const shot = this.plan;
        const pose = cuePose(g.balls, shot.angle, shot.spin);
        if (this.history.shoot(g, shot.angle, shot.power, shot.spin)) {
          this.actions();
          this.following = { speed: launchSpeed(pose, shot.power), pose, angle: shot.angle, elapsed: 0 };
          this.audio.strike(shot.power, this.pan(g.cue), shot.spin);
        } else {
          this.plan = null;
          this.think = 0;
        }
      }
    } else if (g.status === 'decision' && !g.humanTurn) {
      this.think += dt;
      if (this.think > 1.15) {
        const replace = (g.foul?.miss || g.foul?.beforeStroke) && g.difficulty === 'expert' && g.isSnookered();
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

  private predict(shot: Stroke, power: number, lift: number) {
    const { angle, spin } = shot;
    const { guideLength } = this.prefs;
    const { pace } = this.game.world;
    const key = [this.position, angle, power, spin.x, spin.y, lift, guideLength, pace].join('|');
    if (this.forecast?.key !== key) {
      this.forecast = { key, guide: powerGuide(this.game.balls, angle, power, spin, guideLength, lift, pace) };
    }
    return this.forecast.guide;
  }

  draw(ctx: CanvasRenderingContext2D) {
    const replay = this.replay,
      g = replay?.game ?? this.game,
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
      this.refreshClub();
      this.changed();
    }
    if (this.lobby) return;
    const score = scoreboard(g, zh, replay?.kind === 'classic', replay?.complete);
    const pull = this.controls?.power;
    const plan = !replay && this.think > 0.65 ? this.plan : null;
    const shot = replay?.shot ?? this.stroke ?? plan ?? this.shot;
    const lift = plan ? 0 : (replay?.shot.lift ?? this.stroke?.lift ?? this.lift);
    const follow = replay ? undefined : this.following;
    const cue = replay?.cue;
    const pose = cue?.pose ?? follow?.pose ?? this.stroke?.pose ?? cuePose(g.balls, shot.angle, shot.spin, lift);
    const degrees = ((pose.elevation * 180) / Math.PI).toFixed(1) + '°';
    const equipment: TextPair | undefined = pose.blocked
      ? ['Cue obstructed', '后方挡杆']
      : pose.rest
        ? pose.extension
          ? ['Long rest', '加长架杆']
          : ['Rest', '架杆']
        : undefined;
    if (this.hudDirty) {
      this.hud.show(g, {
        score,
        replay,
        watching: this.watching,
        archiveError: this.archiveError,
        zh,
        view: this.prefs.view,
        loading: this.loading && this.prefs.view !== '2d',
        history: this.history.count,
        placing: this.placing,
        pending: this.pending?.type,
        notice: this.notice,
        pull,
        striking: !!this.stroke,
        equipment,
        elevation: degrees,
        manualLift: this.lift > 0,
        blocked: pose.blocked,
      });
      this.hudDirty = false;
    }
    const over = !replay && g.status === 'over';
    const paint = this.painted !== this.revision;
    if (paint || (this.view === this.three && !over && !this.pending)) {
      this.painted = this.revision;
      ctx.save();
      try {
        const aim =
          (cue ? cue.addressing : g.status === 'ready' || !!plan) && !g.blackChoice && !g.stalemate && !pose.blocked;
        const guide =
          aim && !replay && !this.placing && g.cue.active && this.prefs.guideLength
            ? this.predict(shot, pull || shot.power, lift)
            : undefined;
        const rendered = this.view.render(g, {
          score,
          venue: this.prefs.venue,
          instantCamera: this.instantCamera,
          cameraMode: this.prefs.view === 'smart' ? 'smart' : 'table',
          cameraLocked: !!this.controls?.active || !!this.stroke || this.presentationPaused || !!this.pending,
          angle: follow?.angle ?? shot.angle,
          guide,
          placing: !replay && this.placing,
          selected: replay ? null : this.placing ? this.selected : (g.freeBall ?? g.colour),
          aim,
          pose,
          follow: cue?.follow ?? !!follow,
          travel: cue
            ? cue.travel
            : follow
              ? -followTravel(pose, follow.speed, follow.elapsed)
              : this.stroke
                ? strokeTravel(pose, shot.power, this.stroke.elapsed)
                : plan
                  ? strokeTravel(
                      pose,
                      shot.power * clamp((this.think - 0.65) / 0.57, 0, 1),
                      Math.max(0, this.think - 1.45 + strokeDuration(shot.power)),
                    )
                  : 0.007 + (pose.draw * (pull ?? 0)) / 100,
          now: replay ? g.world.time * 1000 : this.gameNow(),
          revision: this.revision,
        });
        this.instantCamera = false;
        if (rendered !== false && guide && g.humanTurn && !this.pending)
          drawGuideFeedback(ctx, this.size, this.view, guide, g.balls, zh);
        if (rendered !== false && replay?.trace) this.drawTrace(ctx, replay);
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

  private drawTrace(ctx: CanvasRenderingContext2D, replay: Playback) {
    // Table renderers leave different transforms. Projected coordinates
    // already include the camera and portrait rotation, in logical pixels.
    ctx.setTransform(this.size.dpr, 0, 0, this.size.dpr, 0, 0);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255, 255, 245, 0.82)';
    ctx.beginPath();
    for (const point of replay.path) {
      const p = this.view.project(point);
      ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.fillStyle = '#f3d59b';
    for (const point of replay.contacts) {
      const p = this.view.project(point);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  override getShellSnapshot() {
    return { score: this.score };
  }
  getDiagnostics() {
    const replay = this.replay,
      g = replay?.game ?? this.game;
    const shot = replay?.shot ?? this.shot,
      lift = replay?.shot.lift ?? this.lift;
    return {
      screen: this.lobby ? 'start' : replay ? 'replay' : 'table',
      history: this.history.count,
      replay: replay
        ? {
            kind: replay.kind,
            count: replay.count,
            number: replay.number,
            seconds: replay.seconds,
            paused: replay.paused,
            complete: replay.complete,
            failedAt: replay.failedAt ?? null,
            trace: replay.trace,
          }
        : null,
      mode: g.mode,
      frame: g.frame,
      status: g.status,
      turn: g.turn,
      shots: g.shotCount,
      first: [...g.world.first],
      nominated: g.freeBall ?? g.colour,
      elevation: (cuePose(g.balls, shot.angle, shot.spin, lift).elevation * 180) / Math.PI,
      lift,
      overview: this.overview,
      hand: g.hand,
      scores: [...g.scores],
      highest: [...g.highest],
      target: g.onValue,
      reds: g.reds,
      break: g.break,
      cue: { x: g.cue.x, y: g.cue.y },
      cueScreen: this.view.project(g.cue),
      moving: g.world.moving(),
      angle: shot.angle,
      power: shot.power,
      spin: { ...shot.spin },
      pull: this.controls?.power ?? null,
      placing: this.placing,
      undo: g.undoStack.length,
      ...this.prefs,
      pace: g.world.pace,
      rollDeceleration: g.world.rollDeceleration,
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
    this.club?.dispose();
    this.archive.close();
    this.hud.dispose();
    this.host.presentation?.setActions?.([]);
    super.destroy();
  }
}
