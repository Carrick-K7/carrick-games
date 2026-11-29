import { BaseGame, createDefaultGameHost, type GameHost, type GameViewport } from '@carrick/game-sdk/game';
import { loadBusData } from './data';
import { BusScene, type ViewMode } from './scene';
import { BusSimulation } from './simulation';
import { BusControls } from './ui';
import { loadingAudit, startLoadingAudit } from './loading';
import type { OrthographicView } from './model-views';
import './style.css';

export class BusGame extends BaseGame {
  private simulation: BusSimulation | null = null;
  private scene: BusScene | null = null;
  private controls: BusControls | null = null;
  private ui: HTMLElement | null = null;
  private loadToken = 0;
  private lastUpdate = 0;
  private rawDt = 0;

  constructor(host?: GameHost) {
    super(host ?? createDefaultGameHost('gameCanvas', 1120, 700));
  }

  init() {
    try { startLoadingAudit() } catch { /* diagnostics must never block the game */ }
    this.simulation = null; this.controls?.dispose(); this.controls = null;
    this.scene?.dispose(); this.scene = null;
    this.lastUpdate = performance.now(); this.rawDt = 0;
    this.canvas.setAttribute('aria-label', 'Carrick Bus Sim 深圳 M288 去程。使用按钮开始、暂停、复位、切换视角和画质');
    this.createUi();
    void this.load(++this.loadToken);
  }
  private createUi() {
    this.ui?.remove();
    const mount = this.canvas.closest('#gameApp') ?? this.canvas.parentElement;
    if (!mount) throw new Error('Bus game needs the shared #gameApp mount');
    const root = document.createElement('div'); root.className = 'bus-game-ui';
    root.innerHTML = `
      <div class="bus-error" role="alert" hidden></div>
      <ol class="visually-hidden" aria-label="M288 去程 31 站" data-bus="stations"></ol>
      <div class="visually-hidden" aria-live="polite" aria-atomic="true" data-bus="announcer"></div>
    `;
    mount.append(root); this.ui = root;
  }
  private async load(token: number) {
    try {
      const { manifest, route, driving } = await loadBusData(undefined, this.host.assetUrl);
      if (token !== this.loadToken || !this.ui) return;
      this.simulation = new BusSimulation(route, driving);
      this.scene?.dispose();
      const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
      this.scene = new BusScene(this.canvas.parentElement ?? this.canvas, route, manifest, driving, error => this.showError(error), { assetUrl: this.host.assetUrl, canvas: this.canvas, loading: params?.get('loading') === 'legacy' ? 'legacy' : 'tiered' });
      this.exposeAuditHook();
      const stations = this.ui.querySelector('[data-bus="stations"]')!;
      for (const stop of route.stops) { const item = document.createElement('li'); item.textContent = `${stop.sequence}. ${stop.name}`; stations.append(item); }
      this.controls = new BusControls(this.ui, this.simulation, this.scene);
      this.updateHud();
    } catch (error) { if (token === this.loadToken) this.showError(error); }
  }
  private updateHud() {
    if (!this.ui || !this.simulation) return;
    this.controls?.update(this.simulation.snapshot());
    const announcer = this.ui.querySelector('[data-bus="announcer"]')!;
    const state = this.simulation.snapshot();
    const value = `当前站：${state.currentStop.name}；下一站：${state.nextStop?.name || '无，线路已完成'}；${state.doors.state === 'closed' ? '车门关闭' : '车门动作中'}`;
    if (announcer.textContent !== value) announcer.textContent = value;
  }
  private showError(error: unknown) {
    const element = this.ui?.querySelector('[role="alert"]');
    if (element) { element.textContent = `预览遇到问题：${error instanceof Error ? error.message : String(error)}`; (element as HTMLElement).hidden = false; }
  }
  update(dt: number) {
    const now = performance.now(); this.rawDt = this.lastUpdate ? (now - this.lastUpdate) / 1000 : 0; this.lastUpdate = now;
    if (!this.presentationPaused && !document.hidden) this.simulation?.update(dt);
  }
  draw(_ctx: CanvasRenderingContext2D) {
    if (this.scene && this.simulation) { this.scene.render(this.simulation.snapshot(), 0, this.rawDt); this.updateHud(); return; }
    this.ctx.fillStyle = '#102a36'; this.ctx.fillRect(0, 0, this.width, this.height);
    this.ctx.fillStyle = '#eef6f4'; this.ctx.textAlign = 'center'; this.ctx.font = '500 24px sans-serif';
    this.ctx.fillText('Carrick Bus Sim · 深圳 M288', this.width / 2, this.height / 2 - 18);
    this.ctx.font = '16px sans-serif'; this.ctx.fillText('正在载入本地线路与 500m 分块…', this.width / 2, this.height / 2 + 24);
  }
  setViewport(viewport: GameViewport) { this.resizeLogicalViewport(viewport); }
  handleInput(event: KeyboardEvent | TouchEvent | MouseEvent) {
    if (!(event instanceof KeyboardEvent)) return;
    const key = event.key.toLowerCase();
    // 驾驶键优先于焦点判断：用户点过「开始/手动」后焦点停在按钮上，W/S/A/D 仍必须能开。
    // （Space/Enter 例外，留给按钮自身的激活语义。）
    if (['w', 's', 'a', 'd'].includes(key)) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      this.controls?.manualKey(key, event.type === 'keydown');
      return;
    }
    if (event.target instanceof HTMLButtonElement || event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
    if (event.type !== 'keydown' || event.repeat) return;
    if (event.key === ' ') { event.preventDefault(); this.simulation?.toggle(); this.updateHud(); }
    else if (key === 'r') { this.simulation?.reset(); this.scene?.resetPerformance(); this.controls?.setView('follow'); this.updateHud(); }
    else if (['1', '2', '3'].includes(event.key)) this.controls?.setView(({ '1': 'follow', '2': 'street', '3': 'overview' })[event.key] as ViewMode);
  }
  getShellSnapshot() { return {}; }
  getFrameTelemetry() { return null; }
  getDiagnostics() {
    return {
      ...(this.simulation?.snapshot() || {}), ...(this.scene?.diagnostics() || {}),
      surfaces: this.scene?.surfaceAudit() || null,
      performance: this.scene?.performanceSnapshot() || null, dataSource: 'frozen Amap + Geofabrik OSM',
    };
  }
  /**
   * Localhost-only QA hook for the release contract: the shell embeds this game without
   * `main.ts`, so the Playwright coverage gate needs a callable entry to the scene audit.
   * It is not attached on any public host.
   */
  private exposeAuditHook() {
    if (typeof window === 'undefined') return;
    if (!['127.0.0.1', 'localhost', '::1'].includes(window.location.hostname)) return;
    const state = () => this.simulation?.snapshot() ?? null;
    (window as unknown as { __CARRICK_BUS_SIM_AUDIT__?: unknown }).__CARRICK_BUS_SIM_AUDIT__ = {
      getState: state,
      setDistance: (distance: number) => { this.simulation?.jumpTo(distance); return state(); },
      setRunning: (running: boolean) => { if (running) this.simulation?.start(); else this.simulation?.pause(); return state(); },
      setMode: (mode: 'auto' | 'manual') => { this.simulation?.setMode(mode); return state(); },
      setManualInput: (input: Partial<{ throttle: boolean; brake: boolean; left: boolean; right: boolean }>) => { this.simulation?.setManualInput(input); return state(); },
      setSignalConstraint: (enabled: boolean) => { this.simulation?.setSignalConstraint(enabled); return state(); },
      step: (seconds: number) => {
        if (!Number.isFinite(seconds) || seconds < 0 || seconds > 7200) throw new Error('Step must be within 0–7200 seconds');
        if (!this.simulation || !this.scene) throw new Error('bus not ready');
        for (let elapsed = 0; elapsed < seconds; elapsed += 0.1) this.simulation.update(Math.min(0.1, seconds - elapsed));
        const snapshot = this.simulation.snapshot();
        this.scene.render(snapshot, 0.1, 0.1);
        this.updateHud();
        return snapshot;
      },
      wheelState: () => this.scene?.wheelState() ?? null,
      modelAudit: () => this.scene?.modelAudit() ?? null,
      orthographicSnapshot: (view: OrthographicView, options: { widthMeters?: number; heightMeters?: number; title?: string; doorsOpen?: boolean } = {}) => {
        if (!this.scene) throw new Error('bus scene not ready');
        return this.scene.orthographicSnapshot(view, options);
      },
      surfaceAudit: () => this.scene?.surfaceAudit() ?? null,
      roadCoverageAudit: (options: { spacing?: number; size?: number } = {}) => this.scene
        ? this.scene.roadCoverageAudit(options)
        : Promise.reject(new Error('bus scene not ready')),
      guidanceCoverageAudit: (options: { spacing?: number; size?: number } = {}) => this.scene
        ? this.scene.guidanceCoverageAudit(options)
        : Promise.reject(new Error('bus scene not ready')),
      guidanceAudit: () => this.scene?.guidanceAudit() ?? null,
      loadingAudit: () => ({ ...loadingAudit(), scene: this.scene?.loadingAudit() ?? null }),
    };
  }
  destroy() {
    this.loadToken++; this.simulation = null; this.controls?.dispose(); this.controls = null;
    this.scene?.dispose(); this.scene = null; this.ui?.remove(); this.ui = null;
    delete (window as unknown as { __CARRICK_BUS_SIM_AUDIT__?: unknown }).__CARRICK_BUS_SIM_AUDIT__;
    this.host.presentation?.setActions?.([]); super.destroy();
  }
}
