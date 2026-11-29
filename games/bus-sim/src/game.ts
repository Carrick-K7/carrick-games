import { BaseGame, createDefaultGameHost, type GameHost, type GameViewport } from '@carrick/game-sdk/game';
import { loadBusData } from './data';
import { BusScene, type ViewMode } from './scene';
import { BusSimulation } from './simulation';
import './style.css';

export class BusGame extends BaseGame {
  private simulation: BusSimulation | null = null;
  private scene: BusScene | null = null;
  private ui: HTMLElement | null = null;
  private loadToken = 0;
  private lastUpdate = 0;
  private rawDt = 0;

  constructor(host?: GameHost) {
    super(host ?? createDefaultGameHost('gameCanvas', 1120, 700));
  }

  init() {
    this.simulation = null;
    this.scene?.dispose(); this.scene = null;
    this.lastUpdate = performance.now(); this.rawDt = 0;
    this.canvas.setAttribute('aria-label', 'Carrick Bus Sim 深圳 M288 去程。使用原生按钮开始、暂停、复位和切换三个视角');
    this.createUi();
    void this.load(++this.loadToken);
  }

  private createUi() {
    this.ui?.remove();
    const mount = this.canvas.closest('#gameApp') ?? this.canvas.parentElement;
    if (!mount) throw new Error('Bus game needs the shared #gameApp mount');
    const root = document.createElement('div'); root.className = 'bus-game-ui';
    root.innerHTML = `
      <div class="hud" aria-label="车辆状态"><dl>
        <div class="station-value"><dt>当前站</dt><dd data-bus="current">正在载入本地线路</dd></div>
        <div class="station-value"><dt>下一站</dt><dd data-bus="next">—</dd></div>
        <div><dt>已行驶</dt><dd data-bus="distance">0.000 km</dd></div>
        <div><dt>速度</dt><dd data-bus="speed">0 km/h</dd></div>
      </dl></div>
      <div class="controls" aria-label="试玩控制">
        <button type="button" data-bus="toggle" disabled>开始</button>
        <button type="button" data-bus="reset" disabled>复位</button>
        <div class="view-controls" role="group" aria-label="观察视角">
          <button type="button" data-bus-view="follow" aria-pressed="true" disabled>跟车</button>
          <button type="button" data-bus-view="street" aria-pressed="false" disabled>街旁</button>
          <button type="button" data-bus-view="overview" aria-pressed="false" disabled>总览</button>
        </div>
      </div>
      <div class="bus-attribution">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a> · ODbL · 线路与站点：高德地图</div>
      <div class="bus-error" role="alert" hidden></div>
      <ol class="visually-hidden" aria-label="M288 去程 31 站" data-bus="stations"></ol>
      <div class="visually-hidden" aria-live="polite" aria-atomic="true" data-bus="announcer"></div>
    `;
    mount.append(root); this.ui = root;
  }

  private async load(token: number) {
    try {
      const { manifest, route } = await loadBusData(undefined, this.host.assetUrl);
      if (token !== this.loadToken || !this.ui) return;
      this.simulation = new BusSimulation(route);
      this.scene?.dispose();
      this.scene = new BusScene(this.canvas.parentElement ?? this.canvas, route, manifest, error => this.showError(error), { assetUrl: this.host.assetUrl, canvas: this.canvas });
      const stations = this.ui.querySelector('[data-bus="stations"]')!;
      for (const stop of route.stops) {
        const item = document.createElement('li'); item.textContent = `${stop.sequence}. ${stop.name}`; stations.append(item);
      }
      for (const button of this.ui.querySelectorAll<HTMLButtonElement>('button')) button.disabled = false;
      this.bindUi(); this.updateHud();
    } catch (error) { if (token === this.loadToken) this.showError(error); }
  }

  private bindUi() {
    if (!this.ui) return;
    const byAction = (action: string) => this.ui!.querySelector<HTMLButtonElement>(`[data-bus="${action}"]`)!;
    byAction('toggle').onclick = () => { if (!this.simulation) return; this.simulation.toggle(); this.updateHud(); };
    byAction('reset').onclick = () => { if (!this.simulation) return; this.simulation.reset(); this.scene?.resetPerformance(); this.updateHud(); };
    for (const button of this.ui.querySelectorAll<HTMLButtonElement>('[data-bus-view]')) button.onclick = () => this.setView(button.dataset.busView as ViewMode);
  }

  private setView(view: ViewMode) {
    this.scene?.setView(view);
    for (const button of this.ui?.querySelectorAll('[data-bus-view]') ?? []) button.setAttribute('aria-pressed', String(button.getAttribute('data-bus-view') === view));
  }

  private updateHud() {
    if (!this.ui || !this.simulation) return;
    const state = this.simulation.snapshot(), text = (name: string, value: string) => {
      const element = this.ui!.querySelector(`[data-bus="${name}"]`); if (element) element.textContent = value;
    };
    text('current', `${state.currentStop.sequence}. ${state.currentStop.name}`);
    text('next', state.nextStop ? `${state.nextStop.sequence}. ${state.nextStop.name}` : '终点已到');
    text('distance', `${(state.travelledMeters / 1000).toFixed(3)} km`); text('speed', `${Math.round(state.speedKmh)} km/h`);
    const toggle = this.ui.querySelector<HTMLButtonElement>('[data-bus="toggle"]')!;
    toggle.textContent = state.finished ? '已完成' : state.running ? '暂停' : '开始'; toggle.disabled = state.finished;
    const announcer = this.ui.querySelector('[data-bus="announcer"]')!;
    const value = `当前站：${state.currentStop.name}；下一站：${state.nextStop?.name || '无，线路已完成'}`;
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
    if (this.scene && this.simulation) {
      this.scene.render(this.simulation.snapshot(), 0, this.rawDt); this.updateHud(); return;
    }
    this.ctx.fillStyle = '#102a36'; this.ctx.fillRect(0, 0, this.width, this.height);
    this.ctx.fillStyle = '#eef6f4'; this.ctx.textAlign = 'center'; this.ctx.font = '500 24px sans-serif';
    this.ctx.fillText('Carrick Bus Sim · 深圳 M288', this.width / 2, this.height / 2 - 18);
    this.ctx.font = '16px sans-serif'; this.ctx.fillText('正在载入本地线路与 500m 分块…', this.width / 2, this.height / 2 + 24);
  }

  setViewport(viewport: GameViewport) { this.resizeLogicalViewport(viewport); }

  handleInput(event: KeyboardEvent | TouchEvent | MouseEvent) {
    if (!(event instanceof KeyboardEvent) || event.type !== 'keydown' || event.repeat || event.target instanceof HTMLButtonElement) return;
    if (event.key === ' ') { event.preventDefault(); this.simulation?.toggle(); this.updateHud(); }
    else if (event.key.toLowerCase() === 'r') { this.simulation?.reset(); this.scene?.resetPerformance(); this.updateHud(); }
    else if (['1', '2', '3'].includes(event.key)) this.setView(({ '1': 'follow', '2': 'street', '3': 'overview' })[event.key] as ViewMode);
  }

  getShellSnapshot() { return {}; }
  getFrameTelemetry() { return null; }
  getDiagnostics() {
    return {
      ...(this.simulation?.snapshot() || {}),
      ...(this.scene?.diagnostics() || {}),
      performance: this.scene?.performanceSnapshot() || null,
      dataSource: 'frozen Amap + Geofabrik OSM',
    };
  }

  destroy() {
    this.loadToken++; this.simulation = null;
    this.scene?.dispose(); this.scene = null;
    this.ui?.remove(); this.ui = null;
    this.host.presentation?.setActions?.([]);
    super.destroy();
  }
}
