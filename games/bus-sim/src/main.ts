import './style.css';
import { loadBusData, type BusLineData } from './data';
import { BusScene, type ViewMode } from './scene';
import { setFacadeMode } from './road-details';
import { BusSimulation, type BusSnapshot } from './simulation';
import { BusControls } from './ui';
import { loadingAudit, startLoadingAudit } from './loading';
import type { OrthographicView } from './model-views';
import { lineHeader } from './line-title';
import { runDriveProbe, telemetryOf } from './probe';
import { shellRequestedFromQuery } from './shell-glb';

const app = document.querySelector<HTMLElement>('#app')!;
app.innerHTML = `
  <header class="topbar">
    <div><h1>Carrick Bus Sim</h1><p data-bus="line-subtitle">深圳公交 · K8 纯电动公交</p></div>
    <span class="preview-badge">v2 试玩</span>
  </header>
  <section class="stage" aria-label="深圳公交可试玩三维场景">
    <div id="scene" class="scene"></div>
    <progress id="loading" class="loading" max="1" value="0">正在加载沿途街区…</progress>
    <div id="error" class="error" role="alert" hidden></div>
  </section>
  <footer>
    <span>v2 增量试玩 · 数据离线冻结 · 红绿灯配时为推定</span>
    <span>© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a> · ODbL 1.0 · 线路与站点：高德地图</span>
  </footer>
  <ol id="station-list" class="visually-hidden" aria-label="公交站序"></ol>
  <div id="station-announcer" class="visually-hidden" aria-live="polite" aria-atomic="true"></div>
`;
const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!;

function showError(error: unknown) {
  byId('loading').hidden = true;
  const element = byId('error'); element.hidden = false;
  element.textContent = `预览遇到问题：${error instanceof Error ? error.message : String(error)}`;
}

let data: BusLineData | null = null;
let simulation: BusSimulation | null = null;
let scene: BusScene | null = null;
let controls: BusControls | null = null;
let switching = false;
let startAfterMount = false;
let previous = performance.now(), frameId = 0, lastHud = 0, announcedStop = '';
let pauseSource: 'button' | 'escape' | null = null;
const manualHeld = new Set<string>();
const previewParams = new URLSearchParams(window.location.search);
// Evidence hook: freeze the real-time loop so a script can advance exactly one
// simulation step per rendered frame (the software renderer is far below 60 fps).
let framePaused = false;

function updateHud(snapshot: BusSnapshot, force = false) {
  if (!controls) return;
  const now = performance.now();
  if (!force && now - lastHud < 80) return;
  lastHud = now; controls.update(snapshot);
  if (snapshot.currentStop.name !== announcedStop) {
    announcedStop = snapshot.currentStop.name;
    byId('station-announcer').textContent = `当前站：${snapshot.currentStop.name}；下一站：${snapshot.nextStop?.name || '无，线路已完成'}`;
  }
}
function frame(now: number) {
  if (document.hidden || !simulation || !scene) { frameId = 0; return; }
  const rawDt = Math.max(0, (now - previous) / 1000), dt = Math.min(0.1, rawDt); previous = now;
  if (!framePaused) simulation.update(dt);
  const snapshot = simulation.snapshot();
  scene.render(snapshot, framePaused ? 0 : dt, rawDt); updateHud(snapshot);
  frameId = requestAnimationFrame(frame);
}
function resumeRendering() { if (document.hidden || frameId) return; previous = performance.now(); frameId = requestAnimationFrame(frame); }
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { cancelAnimationFrame(frameId); frameId = 0; } else resumeRendering();
});

function togglePause(source: 'button' | 'escape') {
  if (!simulation) return;
  if (simulation.snapshot().running) { simulation.pause(); pauseSource = source; }
  else { simulation.start(); pauseSource = null; }
  updateHud(simulation.snapshot(), true);
}

function mount(next: BusLineData) {
  data = next;
  startLoadingAudit();
  const header = lineHeader(next.line, next.manifest.title);
  document.title = header.title;
  document.querySelector('[data-bus="line-subtitle"]')!.textContent = header.subtitle;
  document.querySelector('.stage')?.setAttribute('aria-label', header.stageLabel);
  const list = byId<HTMLOListElement>('station-list');
  list.replaceChildren();
  list.setAttribute('aria-label', header.stationListLabel);
  for (const stop of next.route.stops) { const item = document.createElement('li'); item.textContent = `${stop.sequence}. ${stop.name}`; list.append(item); }
  simulation = new BusSimulation(next.route, next.driving);
  setFacadeMode(previewParams.get('facade') === '1');
  scene = new BusScene(byId('scene'), next.route, next.manifest, next.driving, showError, { loading: previewParams.get('loading') === 'legacy' ? 'legacy' : 'tiered', packs: previewParams.get('packs') === 'legacy' ? 'legacy' : 'bundles', parse: previewParams.get('parse') === 'worker' ? 'worker' : 'main', build: previewParams.get('build') === 'main' ? 'main' : 'worker', lod: previewParams.get('lod') === 'legacy' ? 'legacy' : 'layered', look: previewParams.get('look') === 'flat' ? 'flat' : 'rich', shadows: previewParams.get('shadows') === '0' ? false : undefined, roadNames: next.roadNames, shell: shellRequestedFromQuery(previewParams),
    loadingLabel: `${next.line.name} ${next.line.direction} · ${next.route.stops[0].name} → ${next.route.stops[next.route.stops.length - 1].name}` });
  controls = new BusControls(byId('scene'), simulation, scene, {
    lines: next.registry.lines,
    current: next.line.id,
    roadNames: next.roadNames,
    slope: next.slope,
    stops: next.route.stops,
    routePoints: next.route.points,
    previewUrl: new URL('ui/start-preview.png', new URL(import.meta.env.BASE_URL, window.location.origin)).href,
    onSelect: (id, options) => { void switchLine(id, options?.start === true); },
    onTogglePause: () => togglePause('button'),
    onExit: () => controls?.showStart(),
  });
  if (startAfterMount) { startAfterMount = false; controls.beginDriving(); }
  if (previewParams.get('bench') === '1') {
    void import('./bench-panel.js').then(({ installBenchPanel }) => installBenchPanel({
      getReport: () => scene?.benchReport() ?? { ready: false },
      isReady: () => Boolean(scene?.drivableAt() !== null),
      getFeel: () => scene?.feelProbe() ?? null,
      getLive: () => scene?.feelLive() ?? null,
    }));
  }
  announcedStop = '';
  byId('error').hidden = true;
  byId('loading').hidden = true;
  updateHud(simulation.snapshot(), true);
  resumeRendering();
}

async function switchLine(id: string, start = false) {
  if (!data || switching) return;
  if (id === data.line.id) { if (start) controls?.beginDriving(); return; }
  if (!data.registry.lines.some(line => line.id === id)) return;
  startAfterMount = start;
  switching = true;
  controls?.setLineBusy(true);
  try {
    const next = await loadBusData(id);
    cancelAnimationFrame(frameId); frameId = 0;
    controls?.dispose(); controls = null;
    scene?.dispose(); scene = null;
    simulation = null;
    mount(next);
  } catch (error) {
    controls?.setLineBusy(false);
    showError(error);
  } finally {
    switching = false;
  }
}

async function bootstrap() {
  const keyboard = (event: KeyboardEvent, down: boolean) => {
    if (event.key === 'Escape') {
      if (!down || event.repeat) return;
      if (controls?.handleEscape()) return;
      event.preventDefault();
      togglePause('escape');
      return;
    }
    if (event.key === 'Tab') {
      if (!down || event.repeat) return;
      if (controls?.isDriving()) { event.preventDefault(); controls.toggleCapsule(); }
      return;
    }
    if (event.key.toLowerCase() === 'h') {
      if (!down || event.repeat) return;
      if (controls?.isDriving()) { event.preventDefault(); controls.toggleHud(); }
      return;
    }
    const target = event.target as HTMLElement | null;
    if (target && (target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement || target.isContentEditable)) return;
    if (event.repeat && down) return;
    const key = event.key.toLowerCase();
    if (['w', 's', 'a', 'd'].includes(key)) {
      if (key === 'w' && down && simulation?.snapshot().doors.interlock && !simulation.snapshot().running) controls?.notifyInterlock();
      if (down) manualHeld.add(key); else manualHeld.delete(key);
      controls?.manualKey(key, down);
      return;
    }
    if (!down) return;
    if (event.key === ' ') {
      event.preventDefault();
      if (controls?.isStartScreenOpen()) { controls.beginDriving(); if (simulation) updateHud(simulation.snapshot(), true); return; }
      if (simulation?.snapshot().doors.interlock && !simulation.snapshot().running) controls?.notifyInterlock();
      simulation?.toggle();
      if (simulation?.snapshot().running) controls?.showDriveScreen(); else controls?.showPauseScreen();
      if (simulation) updateHud(simulation.snapshot(), true);
    }
    else if (key === 'r') { simulation?.reset(); scene?.resetPerformance(); controls?.setView('follow'); if (simulation) updateHud(simulation.snapshot(), true); }
    else if (key === 'o' || key === 'p') { event.preventDefault(); simulation?.operateDoors(key === 'o' ? 'open' : 'close'); if (simulation) updateHud(simulation.snapshot(), true); }
    else if (key === 'q' || key === 'e') { event.preventDefault(); controls?.turnSignal(key === 'q' ? 'left' : 'right'); }
    else if (['1', '2', '3'].includes(event.key)) controls?.setView(({ '1': 'follow', '2': 'street', '3': 'overview' })[event.key] as ViewMode);
  };
  window.addEventListener('keydown', event => keyboard(event, true));
  window.addEventListener('keyup', event => keyboard(event, false));

  const localPreview = ['127.0.0.1', 'localhost', '::1'].includes(window.location.hostname);
  if (import.meta.env.DEV || localPreview) {
    const debug = {
      getState: () => (simulation && scene ? { ...simulation.snapshot(), ...scene.diagnostics(), performance: scene.performanceSnapshot(), drivingBasis: data?.driving.basis, signalTiming: data?.driving.signalTiming, line: data?.line.id, paused: !simulation.snapshot().running && !simulation.snapshot().finished, pauseSource } : null),
      landmarkLabels: () => (scene && simulation ? scene.landmarkLabels(simulation.snapshot()) : null),
      roadLabels: () => (scene && simulation ? scene.roadLabels(simulation.snapshot()) : null),
      buildingLabels: () => (scene && simulation ? scene.buildingLabels(simulation.snapshot()) : null),
      crossLabels: () => (scene && simulation ? scene.crossLabels(simulation.snapshot()) : null),
      step(seconds: number) {
        if (!simulation || !scene) throw new Error('bus not ready');
        if (!Number.isFinite(seconds) || seconds < 0 || seconds > 7200) throw new Error('Step must be within 0–7200 seconds');
        for (let elapsed = 0; elapsed < seconds; elapsed += 0.1) simulation.update(Math.min(0.1, seconds - elapsed));
        const snapshot = simulation.snapshot(); scene.render(snapshot, 0.1); updateHud(snapshot, true); return debug.getState();
      },
      advance(seconds: number) {
        if (!simulation) throw new Error('bus not ready');
        if (!Number.isFinite(seconds) || seconds < 0 || seconds > 7200) throw new Error('Advance must be within 0–7200 seconds');
        for (let elapsed = 0; elapsed < seconds; elapsed += 0.1) simulation.update(Math.min(0.1, seconds - elapsed));
        return debug.getState();
      },
      setMode: (mode: 'auto' | 'manual') => { simulation?.setMode(mode); return debug.getState(); },
      setManualInput: (input: Partial<{ throttle: boolean; brake: boolean; left: boolean; right: boolean }>) => { simulation?.setManualInput(input); return debug.getState(); },
      setSignalConstraint: (enabled: boolean) => { simulation?.setSignalConstraint(enabled); return debug.getState(); },
      setQuality: (level: 'low' | 'medium' | 'high' | 'ultra') => { scene?.setQuality(level); return debug.getState(); },
      setView: (view: ViewMode) => { controls?.setView(view); return debug.getState(); },
      setDistance: (distance: number) => { simulation?.jumpTo(distance); const state = simulation?.snapshot(); if (state && scene) { scene.render(state, 0.1); updateHud(state, true); } return debug.getState(); },
      setOrbit: (yaw: number, pitch: number, zoom: number) => { scene?.setOrbit(yaw, pitch, zoom); const state = simulation?.snapshot(); if (state && scene) { scene.render(state, 0.1); updateHud(state, true); } return scene?.getOrbit() ?? null; },
      getOrbit: () => scene?.getOrbit() ?? null,
      surfaceAudit: () => scene?.surfaceAudit() ?? null,
      wheelState: () => scene?.wheelState() ?? null,
      roadCoverageAudit: (options: { spacing?: number; size?: number; timeoutMs?: number }) => scene ? scene.roadCoverageAudit(options) : Promise.reject(new Error('bus not ready')),
      mapCoverageAudit: (points: Array<{ x: number; y: number }>, options: { detail?: 'medium' | 'full'; tileSize?: number } = {}) => scene ? scene.mapCoverageAudit(points, options) : Promise.reject(new Error('bus not ready')),
      auditSnapshot: (options: { x: number; y: number; widthMeters?: number; title?: string }) => scene ? scene.auditSnapshot(options) : Promise.reject(new Error('bus not ready')),
      guidanceCoverageAudit: (options: { spacing?: number; size?: number; timeoutMs?: number }) => scene ? scene.guidanceCoverageAudit(options) : Promise.reject(new Error('bus not ready')),
      topDownSnapshot: (options: { distance?: number; widthMeters?: number; title?: string }) => scene?.topDownSnapshot(options) ?? null,
      modelAudit: () => scene?.modelAudit() ?? null,
      shellState: () => scene?.shellState() ?? null,
      setShellDoors: (front: number, middle: number) => scene?.setShellDoors(front, middle),
      terminalAudit: () => scene?.terminalAudit() ?? null,
      terminalFacadeAudit: () => scene?.terminalFacadeAudit() ?? null,
      terminalSnapshot: (view: 'top' | 'entry') => scene?.terminalSnapshot(view) ?? null,
      interiorView: () => scene?.interiorView() ?? null,
      interiorAudit: () => scene?.interiorAudit() ?? null,
      orthographicSnapshot: (view: OrthographicView, options: { widthMeters?: number; heightMeters?: number; title?: string; doorsOpen?: boolean; face?: 'door' | 'far' } = {}) => {
        if (!scene) throw new Error('bus not ready');
        return scene.orthographicSnapshot(view, options);
      },
      guidanceAudit: () => scene?.guidanceAudit() ?? null,
      loadingAudit: () => ({ ...loadingAudit(), scene: scene?.loadingAudit() ?? null }),
      /** 0.8.4 手感证据：离线四判据探针 / 实时姿态 / 尾灯屏幕矩形。 */
      feelProbe: () => scene?.feelProbe() ?? Promise.reject(new Error('bus not ready')),
      feelLive: () => scene?.feelLive() ?? null,
      tailLampAudit: () => scene?.tailLampAudit() ?? null,
      setMarkingWidthScale: (scale: number) => { const value = scene?.setMarkingWidthScale(scale) ?? null; return value; },
      /** 验收遥测：车速、位置、踏板、门状态直接可读，不依赖 DOM 文本。 */
      telemetry: () => (simulation ? telemetryOf(simulation.snapshot()) : null),
      /** 固定验车脚本（见 probe.ts）：探针期间冻结实时帧循环，结束后恢复现场。 */
      driveProbe: (options: { targetKmh?: number; stepSeconds?: number } = {}) => {
        if (!simulation || !scene) throw new Error('bus not ready');
        const previousFramePaused = framePaused;
        framePaused = true;
        try {
          return runDriveProbe(simulation, options);
        } finally {
          framePaused = previousFramePaused;
          const restored = simulation.snapshot();
          scene.render(restored, 0.1);
          updateHud(restored, true);
        }
      },
      setFramePaused: (paused: boolean) => { framePaused = Boolean(paused); return framePaused; },
      resetPerformance: () => scene?.resetPerformance(),
      switchLine: (id: string) => { void switchLine(id); return id; },
    };
    Object.defineProperty(window, '__CARRICK_BUS_SIM__', { value: debug, configurable: true });
  }
  window.addEventListener('pagehide', () => { cancelAnimationFrame(frameId); controls?.dispose(); scene?.dispose(); }, { once: true });
  void manualHeld;

  mount(await loadBusData());
}

try { startLoadingAudit() } catch { /* diagnostics must never block the game */ }
bootstrap().catch(showError);
