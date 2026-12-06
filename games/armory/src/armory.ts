import { BaseGame, createDefaultGameHost, type GameHost, type GameViewport } from '@carrick/game-sdk/game';
import { ArmoryStage, resolveQuality, type StageSnapshot } from './stage.js';
import { ModelStore } from './models.js';
import { gunById, nextScene, type GunId, type SceneId } from './manifest.js';
import { ArmoryUi, type HudState } from './ui.js';
import './style.css';

/**
 * The shell adapter: it owns the model store, the stage, the HUD and the input mapping.
 *
 * The 3D frame is rendered by the stage's own WebGL renderer and blitted into the shared
 * `#gameCanvas`; the HUD is game-owned DOM inside `#gameApp`. There is no pointer lock
 * and no Fullscreen API: dragging orbits, the wheel and a two-finger pinch zoom.
 */

const ORBIT_SPEED = 0.008;
const KEY_ORBIT_STEP = 0.05;
const ZOOM_STEP = 1.1;

interface AuditHook {
  state(): Record<string, unknown>;
}

export class ArmoryGame extends BaseGame {
  private stage: ArmoryStage | null = null;
  private store: ModelStore | null = null;
  private ui: ArmoryUi | null = null;
  private gunId: GunId = 'ak47';
  private sceneId: SceneId = 'studio';
  private loadToken = 0;
  private loading = true;
  private error: string | null = null;
  private frames = 0;
  private overlayOpen = false;
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private pinchDistance = 0;

  private readonly onPointerDown = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    this.pointers.set(event.pointerId, this.canvasPoint(event.clientX, event.clientY));
    try {
      this.canvas.setPointerCapture(event.pointerId);
    } catch {
      // A synthetic or already-released pointer cannot be captured.
    }
    if (this.pointers.size === 2) this.pinchDistance = this.currentPinch();
  };

  private readonly onPointerMove = (event: PointerEvent) => {
    const previous = this.pointers.get(event.pointerId);
    if (!previous) return;
    const next = this.canvasPoint(event.clientX, event.clientY);
    if (this.pointers.size >= 2) {
      this.pointers.set(event.pointerId, next);
      const distance = this.currentPinch();
      if (this.pinchDistance > 0 && distance > 0) this.stage?.zoom(this.pinchDistance / distance);
      this.pinchDistance = distance;
      return;
    }
    this.stage?.orbit(-(next.x - previous.x) * ORBIT_SPEED, -(next.y - previous.y) * ORBIT_SPEED);
    this.pointers.set(event.pointerId, next);
  };

  private readonly onPointerUp = (event: PointerEvent) => {
    if (!this.pointers.delete(event.pointerId)) return;
    this.pinchDistance = 0;
    try {
      this.canvas.releasePointerCapture(event.pointerId);
    } catch {
      // Already released by the browser.
    }
  };

  private readonly onWheel = (event: WheelEvent) => {
    event.preventDefault();
    this.stage?.zoom(event.deltaY > 0 ? ZOOM_STEP : 1 / ZOOM_STEP);
  };

  constructor(host?: GameHost) {
    super(host ?? createDefaultGameHost('gameCanvas', 1280, 800));
  }

  init() {
    this.teardown();
    this.gunId = 'ak47';
    this.sceneId = 'studio';
    this.loading = true;
    this.error = null;
    this.canvas.setAttribute('aria-label', '枪械展示台：切换枪支与场景，拖拽环绕观察，扣扳机可见后坐、枪口焰与抛壳');
    const mount = this.canvas.closest<HTMLElement>('#gameApp') ?? this.canvas.parentElement;
    if (!mount) throw new Error('Armory needs the shared #gameApp mount');

    try {
      this.stage = new ArmoryStage({ quality: resolveQuality() });
    } catch (error) {
      this.stage = null;
      this.loading = false;
      this.error = error instanceof Error ? error.message : String(error);
    }

    const resolve = this.host.assetUrl;
    if (resolve) {
      this.store = new ModelStore(resolve);
    } else if (!this.error) {
      this.loading = false;
      this.error = '此运行环境没有提供游戏资源解析器（host.assetUrl）';
    }

    this.ui = new ArmoryUi(mount, {
      selectGun: id => this.selectGun(id),
      selectScene: id => this.selectScene(id),
      triggerDown: () => { this.stage?.triggerDown(); },
      triggerUp: () => { this.stage?.triggerUp(); },
      cycle: () => { this.stage?.cycle(); },
      reload: () => { this.stage?.reload(); },
      cycleSelector: () => { this.stage?.cycleSelector(); },
      toggleSight: () => { this.stage?.toggleSight(); },
      resetCamera: () => { this.stage?.resetCamera(); },
      toggleSection: () => { this.toggleSection(); },
      setSectionCut: cut => { this.stage?.setSectionCut(cut); },
    });
    this.attachPointer();
    this.exposeAuditHook();
    if (this.stage) void this.loadGun(this.gunId, ++this.loadToken);
  }

  update(dt: number) {
    if (this.presentationPaused || document.hidden) return;
    this.stage?.update(dt);
  }

  draw(ctx: CanvasRenderingContext2D) {
    this.frames++;
    const stage = this.stage;
    if (stage) {
      stage.setSize(this.canvas.width, this.canvas.height);
      stage.render(ctx);
    } else {
      this.paintMessage(ctx, this.error ?? '枪械展示台');
    }
    this.ui?.update(this.hudState(), this.isZhLang());
  }

  setViewport(viewport: GameViewport) {
    this.resizeLogicalViewport(viewport);
    this.stage?.setSize(this.canvas.width, this.canvas.height);
  }

  /** The shell calls this when its menu/help overlay opens or closes. */
  onShellOverlayChange(open: boolean) {
    this.overlayOpen = open;
    if (open) this.stage?.triggerUp();
  }

  handleInput(event: KeyboardEvent | TouchEvent | MouseEvent) {
    if (!(event instanceof KeyboardEvent)) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const down = event.type === 'keydown';
    if (this.presentationPaused || this.overlayOpen) {
      if (!down) this.stage?.triggerUp();
      return;
    }
    const key = String(event.key ?? '').toLowerCase();
    const target = event.target instanceof HTMLElement ? event.target : null;
    // The camera answers to the arrow keys and +/- even while a HUD button holds focus;
    // a focused slider keeps its own arrows.
    if (down && !(target instanceof HTMLInputElement)
      && (key.startsWith('arrow') || key === '+' || key === '=' || key === '-' || key === '_')) {
      switch (key) {
        case 'arrowleft': this.stage?.orbit(-KEY_ORBIT_STEP, 0); break;
        case 'arrowright': this.stage?.orbit(KEY_ORBIT_STEP, 0); break;
        case 'arrowup': this.stage?.orbit(0, -KEY_ORBIT_STEP); break;
        case 'arrowdown': this.stage?.orbit(0, KEY_ORBIT_STEP); break;
        case '+': case '=': this.stage?.zoom(1 / ZOOM_STEP); break;
        default: this.stage?.zoom(ZOOM_STEP); break;
      }
      event.preventDefault();
      return;
    }
    // A focused control owns Space and Enter; every other shortcut still reaches the game.
    if (target?.closest('.armory-ui') && (key === ' ' || key === 'enter')) return;
    if (key === ' ' || key === 'f') {
      event.preventDefault();
      if (down) this.stage?.triggerDown();
      else this.stage?.triggerUp();
      return;
    }
    if (!down || event.repeat) return;
    switch (key) {
      case '1': this.selectGun('ak47'); break;
      case '2': this.selectGun('mosin-nagant'); break;
      case 'v': this.selectScene(nextScene(this.sceneId)); break;
      case 'g': this.stage?.toggleSight(); break;
      case '0': this.stage?.resetCamera(); break;
      case 'x': this.stage?.cycleSelector(); break;
      case 'b': this.stage?.cycle(); break;
      case 'r': this.stage?.reload(); break;
      case 'c': this.toggleSection(); break;
      default: return;
    }
    event.preventDefault();
  }

  getShellSnapshot() { return {}; }

  getFrameTelemetry() { return null; }

  getDiagnostics() {
    const snapshot: StageSnapshot | null = this.stage?.snapshot() ?? null;
    return {
      loading: this.loading,
      error: this.error,
      frames: this.frames,
      gun: this.gunId,
      scene: this.sceneId,
      overlayOpen: this.overlayOpen,
      ...(snapshot ?? { ready: false }),
    };
  }

  destroy() {
    this.teardown();
    super.destroy();
  }

  private async loadGun(id: GunId, token: number): Promise<void> {
    const store = this.store;
    if (!store || !this.stage) return;
    this.loading = true;
    this.error = null;
    try {
      const entry = gunById(id);
      const model = await store.load(entry.model, entry.rootName);
      if (token !== this.loadToken) return;
      this.stage.mount(entry, model);
      this.loading = false;
    } catch (error) {
      if (token !== this.loadToken) return;
      this.loading = false;
      this.error = error instanceof Error ? error.message : String(error);
    }
  }

  private selectGun(id: GunId): void {
    if (id === this.gunId && !this.error) return;
    this.gunId = id;
    void this.loadGun(id, ++this.loadToken);
  }

  private toggleSection(): void {
    const section = this.stage?.snapshot().section;
    if (!section) return;
    this.stage?.setSection(!section.enabled);
  }

  private selectScene(id: SceneId): void {
    this.sceneId = id;
    this.stage?.setScene(id);
  }

  private hudState(): HudState {
    return {
      loading: this.loading,
      error: this.error,
      gunId: this.gunId,
      sceneId: this.sceneId,
      snapshot: this.stage?.snapshot() ?? null,
    };
  }

  private currentPinch(): number {
    const points = [...this.pointers.values()];
    if (points.length < 2) return 0;
    return Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
  }

  private attachPointer(): void {
    const canvas = this.canvas;
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerUp);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
  }

  private detachPointer(): void {
    const canvas = this.canvas;
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    canvas.removeEventListener('pointermove', this.onPointerMove);
    canvas.removeEventListener('pointerup', this.onPointerUp);
    canvas.removeEventListener('pointercancel', this.onPointerUp);
    canvas.removeEventListener('wheel', this.onWheel);
  }

  private teardown(): void {
    this.loadToken++;
    this.detachPointer();
    this.pointers.clear();
    this.pinchDistance = 0;
    this.ui?.dispose();
    this.ui = null;
    this.stage?.dispose();
    this.stage = null;
    void this.store?.dispose();
    this.store = null;
    if (typeof window !== 'undefined') delete (window as unknown as { __CARRICK_ARMORY__?: AuditHook }).__CARRICK_ARMORY__;
  }

  /**
   * Localhost-only, read-only QA hook: the release contract runs this game inside the
   * shell, so the browser coverage needs a callable entry to the stage snapshot. It is
   * never attached on a public host and it cannot change any state.
   */
  private exposeAuditHook(): void {
    if (typeof window === 'undefined') return;
    if (!['127.0.0.1', 'localhost', '::1'].includes(window.location.hostname)) return;
    (window as unknown as { __CARRICK_ARMORY__?: AuditHook }).__CARRICK_ARMORY__ = {
      state: () => this.getDiagnostics(),
    };
  }

  private paintMessage(ctx: CanvasRenderingContext2D, text: string): void {
    ctx.fillStyle = '#0d1412';
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.fillStyle = '#edf5f1';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '500 18px sans-serif';
    ctx.fillText(text, this.width / 2, this.height / 2);
  }
}
