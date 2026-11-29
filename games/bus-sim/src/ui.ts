import type { BusScene, ViewMode } from './scene';
import type { BusSimulation, BusSnapshot } from './simulation';
import { QUALITY_ORDER, qualityLabel, type QualityLevel } from './quality';

const QUALITY_OPTIONS = QUALITY_ORDER.map(level => `<option value="${level}">${qualityLabel(level)}</option>`).join('');
const SIGNAL_TEXT: Record<string, string> = { green: '绿灯', amber: '黄灯', red: '红灯' };

export class BusControls {
  private readonly root: HTMLElement;
  private readonly simulation: BusSimulation;
  private readonly scene: BusScene;
  private readonly refs: {
    current: HTMLElement; next: HTMLElement; distance: HTMLElement; speed: HTMLElement; limit: HTMLElement;
    mode: HTMLElement; signal: HTMLElement; door: HTMLElement; dock: HTMLElement; toggle: HTMLButtonElement;
    quality: HTMLSelectElement; constraint: HTMLInputElement; manualPad: HTMLElement; signalOption: HTMLElement;
  };
  private held = new Set<string>();

  constructor(root: HTMLElement, simulation: BusSimulation, scene: BusScene) {
    this.root = root; this.simulation = simulation; this.scene = scene;
    const mount = document.createElement('div');
    mount.className = 'bus-dashboard';
    mount.innerHTML = `
      <div class="hud" aria-label="车辆状态"><dl>
        <div class="station-value"><dt>当前站</dt><dd data-bus="current">—</dd></div>
        <div class="station-value"><dt>下一站</dt><dd data-bus="next">—</dd></div>
        <div><dt>已行驶</dt><dd data-bus="distance">0.000 km</dd></div>
        <div class="speed-value"><dt>速度</dt><dd data-bus="speed">0 km/h</dd></div>
        <div><dt>限速</dt><dd data-bus="limit">—</dd></div>
        <div><dt>模式</dt><dd data-bus="mode">自动</dd></div>
        <div class="wide"><dt>信号 / 车门</dt><dd data-bus="signal">前方无信号</dd><dd data-bus="door" class="door-line">车门关闭</dd></div>
      </dl></div>
      <div class="controls" aria-label="试玩控制">
        <div class="mode-switch" role="group" aria-label="驾驶模式">
          <button type="button" data-bus-mode="auto" aria-pressed="true">自动</button>
          <button type="button" data-bus-mode="manual" aria-pressed="false">手动</button>
        </div>
        <button type="button" data-bus="toggle" disabled>开始</button>
        <button type="button" data-bus="reset" disabled>复位</button>
        <div class="view-controls" role="group" aria-label="观察视角">
          <button type="button" data-bus-view="follow" aria-pressed="true" disabled>跟车</button>
          <button type="button" data-bus-view="street" aria-pressed="false" disabled>街旁</button>
          <button type="button" data-bus-view="overview" aria-pressed="false" disabled>总览</button>
        </div>
        <label class="quality-control">画质
          <select data-bus-quality aria-label="画质档位">${QUALITY_OPTIONS}</select>
        </label>
        <label class="signal-option" hidden><input type="checkbox" data-bus-constraint checked> 遵守信号</label>
        <div class="manual-pad" hidden aria-label="手动驾驶">
          <button type="button" data-manual="left" aria-label="向左">←</button>
          <button type="button" data-manual="throttle" aria-label="加速">加速</button>
          <button type="button" data-manual="brake" aria-label="刹车">刹车</button>
          <button type="button" data-manual="right" aria-label="向右">→</button>
        </div>
      </div>
      <div class="dock-prompt" data-bus="dock" hidden></div>
      <div class="bus-attribution">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a> · ODbL · 线路与站点：高德地图</div>
    `;
    root.append(mount);
    const q = <T extends HTMLElement>(name: string) => mount.querySelector<T>(`[data-bus="${name}"]`)!;
    this.refs = {
      current: q('current'), next: q('next'), distance: q('distance'), speed: q('speed'), limit: q('limit'), mode: q('mode'),
      signal: q('signal'), door: q('door'), dock: q('dock'), toggle: q<HTMLButtonElement>('toggle'),
      quality: mount.querySelector<HTMLSelectElement>('[data-bus-quality]')!, constraint: mount.querySelector<HTMLInputElement>('[data-bus-constraint]')!,
      manualPad: mount.querySelector<HTMLElement>('.manual-pad')!, signalOption: mount.querySelector<HTMLElement>('.signal-option')!,
    };
    this.refs.quality.value = scene.getQuality();
    this.refs.toggle.onclick = () => { this.simulation.toggle(); this.update(this.simulation.snapshot()); };
    mount.querySelector<HTMLButtonElement>('[data-bus="reset"]')!.onclick = () => { this.simulation.reset(); this.scene.resetPerformance(); this.setView('follow'); this.update(this.simulation.snapshot()); };
    for (const button of mount.querySelectorAll<HTMLButtonElement>('[data-bus-view]')) button.onclick = () => this.setView(button.dataset.busView as ViewMode);
    for (const button of mount.querySelectorAll<HTMLButtonElement>('[data-bus-mode]')) button.onclick = () => { this.simulation.setMode(button.dataset.busMode as 'auto' | 'manual'); this.update(this.simulation.snapshot()); };
    this.refs.quality.onchange = () => this.scene.setQuality(this.refs.quality.value as QualityLevel);
    this.refs.constraint.onchange = () => this.simulation.setSignalConstraint(this.refs.constraint.checked);
    for (const button of mount.querySelectorAll<HTMLButtonElement>('[data-manual]')) {
      const key = button.dataset.manual! as 'throttle' | 'brake' | 'left' | 'right';
      const set = (active: boolean) => { this.simulation.setManualInput({ [key]: active }); button.classList.toggle('held', active); };
      button.addEventListener('pointerdown', event => { event.preventDefault(); button.setPointerCapture(event.pointerId); set(true); });
      for (const type of ['pointerup', 'pointercancel', 'pointerleave']) button.addEventListener(type, () => set(false));
    }
    for (const element of mount.querySelectorAll<HTMLButtonElement>('button')) element.disabled = false;
    this.update(simulation.snapshot());
  }
  private ref<T extends HTMLElement>(name: string) { return this.root.querySelector<T>(`[data-bus="${name}"]`)!; }
  setView(view: ViewMode) {
    this.scene.setView(view);
    for (const button of this.root.querySelectorAll<HTMLElement>('[data-bus-view]')) button.setAttribute('aria-pressed', String(button.dataset.busView === view));
  }
  manualKey(key: string, active: boolean) {
    const map: Record<string, 'throttle' | 'brake' | 'left' | 'right'> = { w: 'throttle', s: 'brake', a: 'left', d: 'right' };
    const input = map[key.toLowerCase()];
    if (input) this.simulation.setManualInput({ [input]: active });
  }
  update(snapshot: BusSnapshot) {
    const text = (name: string, value: string) => { const element = this.ref(name); if (element) element.textContent = value; };
    text('current', `${snapshot.currentStop.sequence}. ${snapshot.currentStop.name}`);
    text('next', snapshot.nextStop ? `${snapshot.nextStop.sequence}. ${snapshot.nextStop.name}` : '终点已到');
    text('distance', `${(snapshot.travelledMeters / 1000).toFixed(3)} km`);
    text('speed', `${Math.round(snapshot.speedKmh)} km/h`);
    text('limit', `${Math.round(snapshot.speedLimitKmh)} km/h`);
    text('mode', snapshot.mode === 'manual' ? '手动' : '自动');
    const signal = snapshot.signal;
    text('signal', signal ? `${SIGNAL_TEXT[signal.state]} · ${Math.ceil(signal.remainingSeconds)}s · 距停止线 ${Math.max(0, Math.round(signal.distanceToStopLine))}m` : '前方无信号');
    const doorText = snapshot.doors.state === 'closed' ? '车门关闭' : snapshot.doors.state === 'opening' ? `开门中 ${Math.round(snapshot.doors.front * 100)}%` : snapshot.doors.state === 'open' ? '停站中 · 车门已开' : `关门中 ${Math.round(snapshot.doors.front * 100)}%`;
    text('door', doorText);
    this.refs.toggle.textContent = snapshot.finished ? '已完成' : snapshot.running ? (snapshot.doors.interlock ? '停站中' : '暂停') : '开始';
    this.refs.toggle.disabled = snapshot.finished;
    this.root.querySelectorAll<HTMLButtonElement>('[data-bus-mode]').forEach(button => {
      const active = button.dataset.busMode === snapshot.mode;
      button.setAttribute('aria-pressed', String(active));
      button.disabled = snapshot.doors.interlock;
    });
    this.refs.signalOption.hidden = snapshot.mode !== 'manual';
    this.refs.manualPad.hidden = snapshot.mode !== 'manual';
    this.refs.constraint.checked = snapshot.signalConstraint;
    let prompt = '';
    if (snapshot.doors.state !== 'closed') prompt = snapshot.doors.state === 'open' ? `停站完成：${snapshot.currentStop.name}，门已打开；关门后才能起步` : `车门动作中（${doorText}）；联锁生效`;
    else if (snapshot.mode === 'manual') {
      const target = snapshot.nextStop ?? snapshot.currentStop;
      const distance = target.routeDistance - snapshot.distance;
      prompt = distance > 10 ? `停靠点：${target.name} · 还有 ${Math.round(distance)} m` : distance < -10 ? `已过 ${target.name} 停靠范围，继续到下一站` : `停靠点：${target.name} · 已进入可开门范围，停稳后开门`;
    } else if (snapshot.doors.interlock) prompt = '车门未关，禁止起步';
    this.refs.dock.hidden = !prompt; this.refs.dock.textContent = prompt;
  }
  dispose() { this.root.querySelector('.bus-dashboard')?.remove(); }
}
