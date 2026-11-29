import './style.css';
import { loadBusData } from './data';
import { BusScene, type ViewMode } from './scene';
import { BusSimulation, type BusSnapshot } from './simulation';
import { BusControls } from './ui';
import { loadingAudit, startLoadingAudit } from './loading';
import type { OrthographicView } from './model-views';

const app = document.querySelector<HTMLElement>('#app')!;
app.innerHTML = `
  <header class="topbar">
    <div><h1>Carrick Bus Sim</h1><p>深圳 M288 · 坂田旭景佳园总站 → 文澜有轨电车站 · K8 纯电动公交</p></div>
    <span class="preview-badge">v2 试玩</span>
  </header>
  <section class="stage" aria-label="M288 可试玩三维场景">
    <div id="scene" class="scene"></div>
    <progress id="loading" class="loading" max="1" value="0">正在装载本地线路</progress>
    <div id="error" class="error" role="alert" hidden></div>
  </section>
  <footer>
    <span>v2 增量试玩 · 数据离线冻结 · 红绿灯配时为推定</span>
    <span>© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a> · ODbL 1.0 · 线路与站点：高德地图</span>
  </footer>
  <ol id="station-list" class="visually-hidden" aria-label="M288 去程 31 站"></ol>
  <div id="station-announcer" class="visually-hidden" aria-live="polite" aria-atomic="true"></div>
`;
const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!;

function showError(error: unknown) {
  byId('loading').hidden = true;
  const element = byId('error'); element.hidden = false;
  element.textContent = `预览遇到问题：${error instanceof Error ? error.message : String(error)}`;
}

async function bootstrap() {
  const { manifest, route, driving } = await loadBusData();
  document.title = manifest.title;
  const list = byId<HTMLOListElement>('station-list');
  for (const stop of route.stops) { const item = document.createElement('li'); item.textContent = `${stop.sequence}. ${stop.name}`; list.append(item); }
  const simulation = new BusSimulation(route, driving);
  const { BusScene: Scene } = await import('./scene');
  const previewParams = new URLSearchParams(window.location.search);
  const scene: BusScene = new Scene(byId('scene'), route, manifest, driving, showError, { loading: previewParams.get('loading') === 'legacy' ? 'legacy' : 'tiered' });
  const controls = new BusControls(byId('scene'), simulation, scene);
  let previous = performance.now(), frameId = 0, lastHud = 0, announcedStop = '';
  let manualHeld = new Set<string>();
  // Evidence hook: freeze the real-time loop so a script can advance exactly one
  // simulation step per rendered frame (the software renderer is far below 60 fps).
  let framePaused = false;

  function updateHud(snapshot: BusSnapshot, force = false) {
    const now = performance.now();
    if (!force && now - lastHud < 80) return;
    lastHud = now; controls.update(snapshot);
    if (snapshot.currentStop.name !== announcedStop) {
      announcedStop = snapshot.currentStop.name;
      byId('station-announcer').textContent = `当前站：${snapshot.currentStop.name}；下一站：${snapshot.nextStop?.name || '无，线路已完成'}`;
    }
  }
  function frame(now: number) {
    if (document.hidden) { frameId = 0; return; }
    const rawDt = Math.max(0, (now - previous) / 1000), dt = Math.min(0.1, rawDt); previous = now;
    if (!framePaused) simulation.update(dt);
    const snapshot = simulation.snapshot();
    scene.render(snapshot, framePaused ? 0 : dt, rawDt); updateHud(snapshot);
    frameId = requestAnimationFrame(frame);
  }
  function resumeRendering() { if (document.hidden || frameId) return; previous = performance.now(); frameId = requestAnimationFrame(frame); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAnimationFrame(frameId); frameId = 0; } else resumeRendering(); });

  const keyboard = (event: KeyboardEvent, down: boolean) => {
    const target = event.target as HTMLElement | null;
    if (target && (target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement || target.isContentEditable)) return;
    if (event.repeat && down) return;
    const key = event.key.toLowerCase();
    if (['w', 's', 'a', 'd'].includes(key)) { if (down) manualHeld.add(key); else manualHeld.delete(key); controls.manualKey(key, down); return; }
    if (!down) return;
    if (event.key === ' ') { event.preventDefault(); simulation.toggle(); updateHud(simulation.snapshot(), true); }
    else if (key === 'r') { simulation.reset(); scene.resetPerformance(); controls.setView('follow'); updateHud(simulation.snapshot(), true); }
    else if (['1', '2', '3'].includes(event.key)) controls.setView(({ '1': 'follow', '2': 'street', '3': 'overview' })[event.key] as ViewMode);
  };
  window.addEventListener('keydown', event => keyboard(event, true));
  window.addEventListener('keyup', event => keyboard(event, false));

  byId('loading').hidden = true; updateHud(simulation.snapshot(), true); resumeRendering();
  const localPreview = ['127.0.0.1', 'localhost', '::1'].includes(window.location.hostname);
  if (import.meta.env.DEV || localPreview) {
    const debug = {
      getState: () => ({ ...simulation.snapshot(), ...scene.diagnostics(), performance: scene.performanceSnapshot(), drivingBasis: driving.basis, signalTiming: driving.signalTiming }),
      step(seconds: number) {
        if (!Number.isFinite(seconds) || seconds < 0 || seconds > 7200) throw new Error('Step must be within 0–7200 seconds');
        for (let elapsed = 0; elapsed < seconds; elapsed += 0.1) simulation.update(Math.min(0.1, seconds - elapsed));
        const snapshot = simulation.snapshot(); scene.render(snapshot, 0.1); updateHud(snapshot, true); return debug.getState();
      },
      advance(seconds: number) {
        if (!Number.isFinite(seconds) || seconds < 0 || seconds > 7200) throw new Error('Advance must be within 0–7200 seconds');
        for (let elapsed = 0; elapsed < seconds; elapsed += 0.1) simulation.update(Math.min(0.1, seconds - elapsed));
        return debug.getState();
      },
      setMode: (mode: 'auto' | 'manual') => { simulation.setMode(mode); return debug.getState(); },
      setManualInput: (input: Partial<{ throttle: boolean; brake: boolean; left: boolean; right: boolean }>) => { simulation.setManualInput(input); return debug.getState(); },
      setSignalConstraint: (enabled: boolean) => { simulation.setSignalConstraint(enabled); return debug.getState(); },
      setQuality: (level: 'low' | 'medium' | 'high' | 'ultra') => { scene.setQuality(level); return debug.getState(); },
      setView: (view: ViewMode) => { controls.setView(view); return debug.getState(); },
      setDistance: (distance: number) => { simulation.jumpTo(distance); const state = simulation.snapshot(); scene.render(state, 0.1); updateHud(state, true); return debug.getState(); },
      setOrbit: (yaw: number, pitch: number, zoom: number) => { scene.setOrbit(yaw, pitch, zoom); const state = simulation.snapshot(); scene.render(state, 0.1); updateHud(state, true); return scene.getOrbit(); },
      getOrbit: () => scene.getOrbit(),
      surfaceAudit: () => scene.surfaceAudit(),
      wheelState: () => scene.wheelState(),
      roadCoverageAudit: (options: { spacing?: number; size?: number; timeoutMs?: number }) => scene.roadCoverageAudit(options),
      guidanceCoverageAudit: (options: { spacing?: number; size?: number; timeoutMs?: number }) => scene.guidanceCoverageAudit(options),
      topDownSnapshot: (options: { distance?: number; widthMeters?: number; title?: string }) => scene.topDownSnapshot(options),
      modelAudit: () => scene.modelAudit(),
      orthographicSnapshot: (view: OrthographicView, options: { widthMeters?: number; heightMeters?: number; title?: string; doorsOpen?: boolean } = {}) => scene.orthographicSnapshot(view, options),
      guidanceAudit: () => scene.guidanceAudit(),
      loadingAudit: () => ({ ...loadingAudit(), scene: scene.loadingAudit() }),
      setMarkingWidthScale: (scale: number) => { scene.setMarkingWidthScale(scale); return scene.getMarkingWidthScale(); },
      setFramePaused: (paused: boolean) => { framePaused = Boolean(paused); return framePaused; },
      resetPerformance: () => scene.resetPerformance(),
    };
    Object.defineProperty(window, '__CARRICK_BUS_SIM__', { value: debug, configurable: true });
  }
  window.addEventListener('pagehide', () => { cancelAnimationFrame(frameId); controls.dispose(); scene.dispose(); }, { once: true });
  void manualHeld;
}

try { startLoadingAudit() } catch { /* diagnostics must never block the game */ }
bootstrap().catch(showError);
