import './style.css';
import { loadBusData } from './data';
import type { BusScene as BusSceneInstance, ViewMode } from './scene';
import { BusSimulation, type BusSnapshot } from './simulation';

const app = document.querySelector<HTMLElement>('#app')!;
app.innerHTML = `
  <header class="topbar">
    <div><h1>Carrick Bus Sim</h1><p>深圳 M288 · 坂田旭景佳园总站 → 文澜有轨电车站</p></div>
    <span class="preview-badge">去程骨架</span>
  </header>
  <section class="stage" aria-label="M288 可试玩三维场景">
    <div id="scene" class="scene"></div>
    <div class="hud" aria-label="车辆状态">
      <dl>
        <div class="station-value"><dt>当前站</dt><dd id="current-stop">—</dd></div>
        <div class="station-value"><dt>下一站</dt><dd id="next-stop">—</dd></div>
        <div><dt>已行驶</dt><dd id="distance">0.000 km</dd></div>
        <div><dt>速度</dt><dd id="speed">0 km/h</dd></div>
      </dl>
    </div>
    <div class="controls" aria-label="试玩控制">
      <button id="toggle" type="button" disabled>开始</button>
      <button id="reset" type="button" disabled>复位</button>
      <div class="view-controls" role="group" aria-label="观察视角">
        <button type="button" data-view="follow" aria-pressed="true" disabled>跟车</button>
        <button type="button" data-view="street" aria-pressed="false" disabled>街旁</button>
        <button type="button" data-view="overview" aria-pressed="false" disabled>总览</button>
      </div>
    </div>
    <progress id="loading" class="loading" max="1" value="0">正在装载本地线路</progress>
    <div id="error" class="error" role="alert" hidden></div>
  </section>
  <footer>
    <span>第一版可试玩骨架 · 数据离线冻结</span>
    <span>© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a> · ODbL 1.0 · 线路与站点：高德地图</span>
  </footer>
  <ol id="station-list" class="visually-hidden" aria-label="M288 去程 31 站"></ol>
  <div id="station-announcer" class="visually-hidden" aria-live="polite" aria-atomic="true"></div>
`;

const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!;
const toggle = byId<HTMLButtonElement>('toggle'), reset = byId<HTMLButtonElement>('reset');
const viewButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-view]')];

function showError(error: unknown) {
  byId('loading').hidden = true;
  const element = byId('error'); element.hidden = false;
  element.textContent = `预览遇到问题：${error instanceof Error ? error.message : String(error)}`;
}

async function bootstrap() {
  const { manifest, route } = await loadBusData();
  document.title = manifest.title;
  const list = byId<HTMLOListElement>('station-list');
  for (const stop of route.stops) {
    const item = document.createElement('li'); item.textContent = `${stop.sequence}. ${stop.name}`; list.append(item);
  }
  const simulation = new BusSimulation(route);
  const { BusScene } = await import('./scene');
  const scene: BusSceneInstance = new BusScene(byId('scene'), route, manifest, showError);
  let previous = performance.now(), frameId = 0, lastHud = 0, announcedStop = '';

  function updateHud(snapshot: BusSnapshot, force = false) {
    const now = performance.now();
    if (!force && now - lastHud < 100) return;
    lastHud = now;
    byId('current-stop').textContent = `${snapshot.currentStop.sequence}. ${snapshot.currentStop.name}`;
    byId('next-stop').textContent = snapshot.nextStop ? `${snapshot.nextStop.sequence}. ${snapshot.nextStop.name}` : '终点已到';
    byId('distance').textContent = `${(snapshot.travelledMeters / 1000).toFixed(3)} km`;
    byId('speed').textContent = `${Math.round(snapshot.speedKmh)} km/h`;
    toggle.textContent = snapshot.finished ? '已完成' : snapshot.running ? '暂停' : snapshot.dwelling ? '停站中' : '开始';
    toggle.disabled = snapshot.finished;
    if (snapshot.currentStop.name !== announcedStop) {
      announcedStop = snapshot.currentStop.name;
      byId('station-announcer').textContent = `当前站：${snapshot.currentStop.name}；下一站：${snapshot.nextStop?.name || '无，线路已完成'}`;
    }
  }

  function frame(now: number) {
    if (document.hidden) { frameId = 0; return; }
    const rawDt = Math.max(0, (now - previous) / 1000), dt = Math.min(0.25, rawDt); previous = now;
    simulation.update(dt); const snapshot = simulation.snapshot();
    scene.render(snapshot, dt, rawDt); updateHud(snapshot);
    frameId = requestAnimationFrame(frame);
  }
  function resumeRendering() {
    if (document.hidden || frameId) return;
    previous = performance.now(); frameId = requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { cancelAnimationFrame(frameId); frameId = 0; }
    else resumeRendering();
  });

  toggle.addEventListener('click', () => { simulation.toggle(); updateHud(simulation.snapshot(), true); });
  reset.addEventListener('click', () => { simulation.reset(); scene.resetPerformance(); updateHud(simulation.snapshot(), true); });
  for (const button of viewButtons) button.addEventListener('click', () => {
    const view = button.dataset.view as ViewMode;
    scene.setView(view);
    for (const other of viewButtons) other.setAttribute('aria-pressed', String(other === button));
  });

  for (const element of [toggle, reset, ...viewButtons]) (element as HTMLButtonElement).disabled = false;
  byId('loading').hidden = true;
  updateHud(simulation.snapshot(), true); resumeRendering();

  const localPreview = ['127.0.0.1', 'localhost', '::1'].includes(window.location.hostname);
  if (import.meta.env.DEV || localPreview) {
    const debug = {
      getState: () => ({ ...simulation.snapshot(), ...scene.diagnostics(), performance: scene.performanceSnapshot() }),
      step(seconds: number) {
        if (!Number.isFinite(seconds) || seconds < 0 || seconds > 7200) throw new Error('Step must be within 0–7200 seconds');
        for (let elapsed = 0; elapsed < seconds; elapsed += 0.1) simulation.update(Math.min(0.1, seconds - elapsed));
        const snapshot = simulation.snapshot(); scene.render(snapshot, 0.1); updateHud(snapshot, true); return debug.getState();
      },
      resetPerformance: () => scene.resetPerformance(),
    };
    Object.defineProperty(window, '__CARRICK_BUS_SIM__', { value: debug, configurable: true });
  }
  window.addEventListener('pagehide', () => { cancelAnimationFrame(frameId); scene.dispose(); }, { once: true });
}

bootstrap().catch(showError);
