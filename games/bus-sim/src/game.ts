import { BaseGame, createDefaultGameHost, type GameHost, type GameViewport } from '@carrick/game-sdk/game';
import { loadBusData, type BusLineData } from './data';
import { BusScene, type ViewMode } from './scene';
import { setFacadeMode } from './road-details';
import { BusSimulation } from './simulation';
import { BusControls } from './ui';
import { shellRequestedFromQuery } from './shell-glb';
import { loadingAudit, startLoadingAudit } from './loading';
import type { OrthographicView } from './model-views';
import { runDriveProbe, telemetryOf } from './probe';
import './style.css';

export class BusGame extends BaseGame {
  private simulation: BusSimulation | null = null;
  private scene: BusScene | null = null;
  private controls: BusControls | null = null;
  private ui: HTMLElement | null = null;
  private loadToken = 0;
  private lastUpdate = 0;
  private rawDt = 0;
  private lineId = '';
  private switching = false;
  private startAfterMount = false;
  private frames = 0;
  /** Why the simulation is manually paused; Esc and the primary button both record it. */
  private pauseSource: 'button' | 'escape' | null = null;
  /** Shell overlays own Escape while open; the game must not fight their close handler. */
  private overlayOpen = false;

  constructor(host?: GameHost) {
    super(host ?? createDefaultGameHost('gameCanvas', 1120, 700));
  }

  init() {
    try { startLoadingAudit() } catch { /* diagnostics must never block the game */ }
    this.lineId = '';
    this.simulation = null; this.controls?.dispose(); this.controls = null;
    this.scene?.dispose(); this.scene = null;
    this.lastUpdate = performance.now(); this.rawDt = 0;
    this.canvas.setAttribute('aria-label', 'Carrick Bus Sim 深圳公交三维模拟。使用按钮开始、暂停、复位、切换视角、线路和画质');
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
      <div class="bus-notice" role="status" data-bus="shell-notice" hidden>
        <span data-bus="shell-notice-text"></span>
        <button type="button" data-bus="shell-notice-close" aria-label="关闭提示">知道了</button>
      </div>
      <ol class="visually-hidden" aria-label="公交站序" data-bus="stations"></ol>
      <div class="visually-hidden" aria-live="polite" aria-atomic="true" data-bus="announcer"></div>
    `;
    root.querySelector('[data-bus="shell-notice-close"]')?.addEventListener('click', () => this.hideShellNotice());
    mount.append(root); this.ui = root;
  }
  private async load(token: number, lineId?: string) {
    try {
      const data = await loadBusData(lineId, undefined, this.host.assetUrl);
      if (token !== this.loadToken || !this.ui) return;
      this.mount(data);
    } catch (error) { if (token === this.loadToken) this.showError(error); }
  }
  private mount(data: BusLineData) {
    if (!this.ui) return;
    this.hideShellNotice();   // 新线路会重新尝试挂壳，旧提示不能留到新线路上
    this.lineId = data.line.id;
    this.canvas.setAttribute('aria-label', `${data.line.name} ${data.line.direction} ${data.line.stops} 站三维模拟。使用按钮开始、暂停、复位、切换视角、线路和画质`);
    this.simulation = new BusSimulation(data.route, data.driving);
    this.scene?.dispose();
    const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    setFacadeMode(params?.get('facade') === '1');
    this.scene = new BusScene(this.canvas.parentElement ?? this.canvas, data.route, data.manifest, data.driving, error => this.showError(error), { assetUrl: this.host.assetUrl, canvas: this.canvas, loading: params?.get('loading') === 'legacy' ? 'legacy' : 'tiered', packs: params?.get('packs') === 'legacy' ? 'legacy' : 'bundles', parse: params?.get('parse') === 'worker' ? 'worker' : 'main', build: params?.get('build') === 'main' ? 'main' : 'worker', lod: params?.get('lod') === 'legacy' ? 'legacy' : 'layered', look: params?.get('look') === 'flat' ? 'flat' : 'rich', shadows: params?.get('shadows') === '0' ? false : undefined, roadNames: data.roadNames, shell: shellRequestedFromQuery(params), onShellError: message => this.showShellNotice(message),
      loadingLabel: `${data.line.name} ${data.line.direction} · ${data.route.stops[0].name} → ${data.route.stops[data.route.stops.length - 1].name}` });
    this.exposeAuditHook();
    // 0.5.1: `?bench=1` imports the measurement panel on demand only. A normal load issues
    // no extra request and attaches no hook.
    if (params?.get('bench') === '1') this.installBenchPanel();
    const stations = this.ui.querySelector('[data-bus="stations"]')!;
    stations.replaceChildren();
    stations.setAttribute('aria-label', `${data.line.name} ${data.line.direction} ${data.line.stops} 站`);
    for (const stop of data.route.stops) { const item = document.createElement('li'); item.textContent = `${stop.sequence}. ${stop.name}`; stations.append(item); }
    this.controls = new BusControls(this.ui, this.simulation, this.scene, {
      lines: data.registry.lines,
      current: data.line.id,
      roadNames: data.roadNames,
      slope: data.slope,
      stops: data.route.stops,
      routePoints: data.route.points,
      onSelect: (id, options) => { void this.switchLine(id, options?.start === true); },
      onTogglePause: () => this.togglePause('button'),
      onExit: () => {
        const picker = document.getElementById('gamePickerBtn');
        if (picker instanceof HTMLElement) picker.click();
        else this.controls?.showStart();
      },
    });
    if (this.startAfterMount) { this.startAfterMount = false; this.controls.beginDriving(); }
    this.updateHud();
  }
  private async switchLine(id: string, start = false) {
    if (!this.ui || this.switching) return;
    if (id === this.lineId) { if (start) this.controls?.beginDriving(); return; }
    this.startAfterMount = start;
    this.switching = true;
    this.controls?.setLineBusy(true);
    const token = ++this.loadToken;
    try {
      const data = await loadBusData(id, undefined, this.host.assetUrl);
      if (token !== this.loadToken || !this.ui) return;
      this.controls?.dispose(); this.controls = null;
      this.scene?.dispose(); this.scene = null;
      this.simulation = null;
      const stations = this.ui.querySelector('[data-bus="stations"]');
      stations?.replaceChildren();
      startLoadingAudit();
      this.mount(data);
    } catch (error) {
      this.controls?.setLineBusy(false);
      this.showError(error);
    } finally {
      this.switching = false;
    }
  }
  private togglePause(source: 'button' | 'escape') {
    if (!this.simulation) return;
    if (this.simulation.snapshot().running) {
      this.simulation.pause(); this.pauseSource = source;
      this.controls?.showPauseScreen();
    } else {
      this.simulation.start(); this.pauseSource = null;
      this.controls?.showDriveScreen();
    }
    this.updateHud();
  }
  /** The shell calls this when its menu/help overlay opens or closes. */
  onShellOverlayChange(open: boolean) {
    this.overlayOpen = open;
    if (!open) this.pauseSource = this.simulation?.snapshot().running ? null : this.pauseSource;
  }
  private updateHud() {
    if (!this.ui || !this.simulation) return;
    this.controls?.update(this.simulation.snapshot());
    const announcer = this.ui.querySelector('[data-bus="announcer"]')!;
    const state = this.simulation.snapshot();
    const value = `当前站：${state.currentStop.name}；下一站：${state.nextStop?.name || '无，线路已完成'}；${state.doors.state === 'closed' ? '车门关闭' : '车门动作中'}`;
    if (announcer.textContent !== value) announcer.textContent = value;
  }
  /**
   * 0.11.2: the GLB shell failed and the procedural bus took over. That fallback is complete, so
   * the game keeps running — but the player is told, because the body they see is not the one
   * the default skin promises. Dismissible; cleared when a line switch retries the shell.
   */
  private showShellNotice(message: string) {
    const element = this.ui?.querySelector<HTMLElement>('[data-bus="shell-notice"]');
    const text = this.ui?.querySelector<HTMLElement>('[data-bus="shell-notice-text"]');
    if (!element || !text) return;
    // 原始原因只进悬停提示、console.warn 与 shellState().error：玩家要的是「还能不能开」，
    // 不是一段 fetch 报错；把它塞进正文会把提示撑成三行并压住开始界面。
    text.textContent = '外壳模型未能加载，已改用程序化车身，可以继续驾驶。';
    text.title = message;
    element.hidden = false;
  }
  private hideShellNotice() {
    const element = this.ui?.querySelector<HTMLElement>('[data-bus="shell-notice"]');
    if (element) element.hidden = true;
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
    this.frames++;
    // Camera smoothing needs the real frame interval. Passing 0 (the 0.4.0 shell path)
    // froze convergence at ~0.6% per frame, so a slow renderer left the chase camera
    // ~95 m behind the bus after 60 s; the simulation step itself stays untouched.
    if (this.scene && this.simulation) { this.scene.render(this.simulation.snapshot(), this.rawDt, this.rawDt); this.updateHud(); return; }
    this.ctx.fillStyle = '#f4f6f5'; this.ctx.fillRect(0, 0, this.width, this.height);
    this.ctx.fillStyle = '#111315'; this.ctx.textAlign = 'center'; this.ctx.font = '500 24px sans-serif';
    this.ctx.fillText('Carrick Bus Sim · 深圳公交', this.width / 2, this.height / 2 - 18);
    this.ctx.font = '16px sans-serif'; this.ctx.fillText('正在加载沿途街区…', this.width / 2, this.height / 2 + 24);
  }
  setViewport(viewport: GameViewport) { this.resizeLogicalViewport(viewport); }
  handleInput(event: KeyboardEvent | TouchEvent | MouseEvent) {
    if (!(event instanceof KeyboardEvent)) return;
    const key = event.key.toLowerCase();
    // 驾驶键优先于焦点判断：用户点过「开始/手动」后焦点停在按钮上，W/S/A/D 仍必须能开。
    // （Space/Enter 例外，留给按钮自身的激活语义。）
    if (['w', 's', 'a', 'd'].includes(key)) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (key === 'w' && event.type === 'keydown') {
        const snapshot = this.simulation?.snapshot();
        if (snapshot?.doors.interlock && !snapshot.running) this.controls?.notifyInterlock();
      }
      this.controls?.manualKey(key, event.type === 'keydown');
      return;
    }
    if (event.key === 'Escape') {
      if (event.type !== 'keydown' || event.repeat) return;
      // An open shell overlay closes on its own Escape handler; only play gets the key.
      if (this.overlayOpen || this.presentationPaused) return;
      if (this.controls?.handleEscape()) return;
      event.preventDefault();
      this.togglePause('escape');
      return;
    }
    if (key === 'tab') {
      if (event.type !== 'keydown' || event.repeat) return;
      if (this.controls?.isDriving()) { event.preventDefault(); this.controls.toggleCapsule(); }
      return;
    }
    if (key === 'h') {
      if (event.type !== 'keydown' || event.repeat) return;
      if (this.controls?.isDriving()) { event.preventDefault(); this.controls.toggleHud(); }
      return;
    }
    // 0.7.3: O/P work even when focus is on a control (like W/S/A/D), but never inside
    // a text/select field. They are explicit keydowns: no repeat, no auto-fire.
    if (key === 'o' || key === 'p') {
      if (event.type !== 'keydown' || event.repeat) return;
      const target = event.target as HTMLElement | null;
      if (target && (target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement || target.isContentEditable)) return;
      if (this.overlayOpen || this.presentationPaused) return;
      event.preventDefault();
      this.simulation?.operateDoors(key === 'o' ? 'open' : 'close');
      this.updateHud();
      return;
    }
    if (key === 'q' || key === 'e') {
      if (event.type !== 'keydown' || event.repeat) return;
      const target = event.target as HTMLElement | null;
      if (target && (target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement || target.isContentEditable)) return;
      if (this.overlayOpen || this.presentationPaused) return;
      event.preventDefault();
      this.controls?.turnSignal(key === 'q' ? 'left' : 'right');
      return;
    }
    if (event.target instanceof HTMLButtonElement || event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
    if (event.type !== 'keydown' || event.repeat) return;
    if (event.key === ' ') {
      event.preventDefault();
      if (this.controls?.isStartScreenOpen()) { this.controls.beginDriving(); this.updateHud(); return; }
      const snapshot = this.simulation?.snapshot();
      if (snapshot?.doors.interlock && !snapshot.running) this.controls?.notifyInterlock();
      this.simulation?.toggle(); this.pauseSource = null;
      if (this.simulation?.snapshot().running) this.controls?.showDriveScreen(); else this.controls?.showPauseScreen();
      this.updateHud();
    }
    else if (key === 'r') { this.simulation?.reset(); this.scene?.resetPerformance(); this.controls?.setView('follow'); this.updateHud(); }
    else if (['1', '2', '3'].includes(event.key)) this.controls?.setView(({ '1': 'follow', '2': 'street', '3': 'overview' })[event.key] as ViewMode);
  }
  getShellSnapshot() { return {}; }
  getFrameTelemetry() { return null; }
  getDiagnostics() {
    return {
      ...(this.simulation?.snapshot() || {}), ...(this.scene?.diagnostics() || {}), line: this.lineId,
      paused: this.simulation ? !this.simulation.snapshot().running && !this.simulation.snapshot().finished : true,
      pauseSource: this.pauseSource, overlayOpen: this.overlayOpen,
      surfaces: this.scene?.surfaceAudit() || null,
      performance: this.scene?.performanceSnapshot() || null, dataSource: 'frozen Amap + Geofabrik OSM',
    };
  }
  /** `?bench=1` only: the panel module lives in its own chunk, imported on demand. */
  private installBenchPanel() {
    void import('./bench-panel.js').then(({ installBenchPanel }) => installBenchPanel({
      getReport: () => this.scene?.benchReport() ?? { ready: false },
      isReady: () => Boolean(this.scene?.drivableAt() !== null),
      getFeel: () => this.scene?.feelProbe() ?? null,
      getLive: () => this.scene?.feelLive() ?? null,
    }));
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
      diagnostics: () => this.getDiagnostics(),
      /** 0.6.2 QA: one forced frame's draw calls split by top-level scene bucket. */
      drawAttribution: () => this.scene?.drawAttribution() ?? null,
      landmarkLabels: () => (this.scene && this.simulation ? this.scene.landmarkLabels(this.simulation.snapshot()) : null),
      roadLabels: () => (this.scene && this.simulation ? this.scene.roadLabels(this.simulation.snapshot()) : null),
      buildingLabels: () => (this.scene && this.simulation ? this.scene.buildingLabels(this.simulation.snapshot()) : null),
      crossLabels: () => (this.scene && this.simulation ? this.scene.crossLabels(this.simulation.snapshot()) : null),
      pauseState: () => ({ paused: this.getDiagnostics().paused, pauseSource: this.pauseSource, overlayOpen: this.overlayOpen }),
      lights: () => this.scene?.lightsSnapshot() ?? null,
      doorSide: () => this.scene?.doorWorldSide() ?? null,
      lineId: () => this.lineId,
      frames: () => this.frames,
      sceneDebug: () => this.scene?.debugState() ?? null,
      switchLine: (id: string) => { void this.switchLine(id); return id; },
      setDistance: (distance: number) => { this.simulation?.jumpTo(distance); return state(); },
      setRunning: (running: boolean) => { if (running) this.simulation?.start(); else this.simulation?.pause(); return state(); },
      setMode: (mode: 'auto' | 'manual') => { this.simulation?.setMode(mode); return state(); },
      setView: (view: ViewMode) => { this.controls?.setView(view); return view; },
      /** Evidence runs need an explicit tier: the server default is `low`, which has no shadow map. */
      setQuality: (level: 'low' | 'medium' | 'high' | 'ultra') => { this.scene?.setQuality(level); return this.scene?.getQuality() ?? null; },
      /** Fixed-camera evidence: same orbit for every build before/after comparison. */
      setOrbit: (yaw: number, pitch: number, zoom: number) => { this.scene?.setOrbit(yaw, pitch, zoom); return this.scene?.getOrbit() ?? null; },
      getOrbit: () => this.scene?.getOrbit() ?? null,
      /** 0.8.4: feel probe / live pose / tail-lamp screen rect for evidence runs. */
      feelProbe: () => this.scene?.feelProbe() ?? Promise.reject(new Error('bus not ready')),
      feelLive: () => this.scene?.feelLive() ?? null,
      tailLampAudit: () => this.scene?.tailLampAudit() ?? null,
      setManualInput: (input: Partial<{ throttle: boolean; brake: boolean; left: boolean; right: boolean }>) => { this.simulation?.setManualInput(input); return state(); },
      setSignalConstraint: (enabled: boolean) => { this.simulation?.setSignalConstraint(enabled); return state(); },
      telemetry: () => (this.simulation ? telemetryOf(this.simulation.snapshot()) : null),
      driveProbe: (options: { targetKmh?: number; stepSeconds?: number } = {}) => {
        if (!this.simulation) throw new Error('bus not ready');
        const result = runDriveProbe(this.simulation, options);
        this.scene?.render(this.simulation.snapshot(), 0.1, 0.1); this.updateHud();
        return result;
      },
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
      shellState: () => this.scene?.shellState() ?? null,
      shellColourAudit: () => this.scene?.shellColourAudit() ?? null,
      setShellDoors: (front: number, middle: number) => this.scene?.setShellDoors(front, middle),
      terminalAudit: () => this.scene?.terminalAudit() ?? null,
      terminalFacadeAudit: () => this.scene?.terminalFacadeAudit() ?? null,
      terminalServiceAudit: () => this.scene?.terminalServiceAudit() ?? null,
      facadeAudit: () => this.scene?.facadeAudit() ?? null,
      labelAudit: () => this.controls?.labelAudit() ?? null,
      terminalSnapshot: (view: 'top' | 'entry') => this.scene?.terminalSnapshot(view) ?? null,
      interiorView: () => this.scene?.interiorView() ?? null,
      interiorAudit: () => this.scene?.interiorAudit() ?? null,
      orthographicSnapshot: (view: OrthographicView, options: { widthMeters?: number; heightMeters?: number; title?: string; doorsOpen?: boolean; face?: 'door' | 'far' } = {}) => {
        if (!this.scene) throw new Error('bus scene not ready');
        return this.scene.orthographicSnapshot(view, options);
      },
      surfaceAudit: () => this.scene?.surfaceAudit() ?? null,
      stopAudit: () => this.scene?.stopAudit() ?? null,
      topDownSnapshot: (options: { distance?: number; widthMeters?: number; title?: string } = {}) => this.scene?.topDownSnapshot(options) ?? null,
      roadCoverageAudit: (options: { spacing?: number; size?: number } = {}) => this.scene
        ? this.scene.roadCoverageAudit(options)
        : Promise.reject(new Error('bus scene not ready')),
      mapCoverageAudit: (points: Array<{ x: number; y: number }>, options: { detail?: 'medium' | 'full'; tileSize?: number } = {}) => this.scene
        ? this.scene.mapCoverageAudit(points, options)
        : Promise.reject(new Error('bus scene not ready')),
      auditSnapshot: (options: { x: number; y: number; widthMeters?: number; title?: string }) => this.scene
        ? this.scene.auditSnapshot(options)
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
