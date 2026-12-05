/**
 * 0.5.1 on-demand measurement entry (`?bench=1`).
 *
 * Why it exists: the release host has no GPU, so every number this repo collects is
 * SwiftShader software rendering. The captain's RTX 5070 is the only real-GPU path, and
 * this panel lets that machine report its own environment and timings without asking
 * anyone to guess.
 *
 * Rules it keeps (Sentinel, 2026-12-03):
 * - the module is only imported when `?bench=1` is present, so a normal load issues no
 *   extra request and attaches no hook;
 * - it only reads what the page already collected: no fetches, no writes, no storage;
 * - the output is one copy-pasteable JSON document that carries the environment identity
 *   (user agent, DPR, WebGL renderer, quality, network hints).
 *
 * 0.8.4 adds the feel evidence: a speed–time chart from the offline probe (imported only
 * after the 6 s performance sample, so it cannot inflate p95), plus a live pose/tail-lamp
 * readout for the 1280 screenshots.
 */
export interface BenchLiveReadout {
  speedKmh: number;
  pitchDeg: number;
  rollDeg: number;
  heaveM: number;
  tailLamp: { mode: 'day' | 'brake'; brake: boolean; position: boolean };
}

export interface BenchPanelOptions {
  getReport: () => unknown;
  /** True once the cold start has reached a drivable frame. */
  isReady: () => boolean;
  /** Offline 0.8.4 feel probe; runs after the performance sample is captured. */
  getFeel?: () => unknown | Promise<unknown>;
  /** Live values for the screenshot readout; read-only. */
  getLive?: () => BenchLiveReadout | null;
}

interface FeelCurvePoint { tSeconds: number; speedKmh: number }
interface FeelData {
  accel?: { curve?: FeelCurvePoint[]; t40Seconds?: number; segment40to60Seconds?: number; averageSlopeRatio?: number };
  brake?: { hardPeakDeg?: number; pitchAt04sDeg?: number; coastPeakDeg?: number };
  roll?: { targetRollDeg?: number; measuredRollDeg?: number; maxFrameDeltaDeg?: number };
  heave?: { maxAbsM?: number };
  tailLamp?: { brightness?: { brakeGain?: number } };
}

const SAMPLE_DELAY_MS = 6000;
const READY_TIMEOUT_MS = 180_000;
const SVG_NS = 'http://www.w3.org/2000/svg';

export function installBenchPanel(options: BenchPanelOptions) {
  if (typeof document === 'undefined') return;
  const panel = document.createElement('div');
  panel.setAttribute('data-bus', 'bench-panel');
  panel.innerHTML = `
    <div class="bench-panel-head"><strong>性能与手感测量</strong><span data-bench="status">等待可驾驶…</span></div>
    <div class="bench-live" data-bench="live">手感：等待可驾驶…</div>
    <div class="bench-feel" data-bench="feel" hidden>
      <div class="bench-feel-title"><span>速度–时间曲线（0→60 km/h）</span><span data-bench="feel-status"></span></div>
      <svg data-bench="chart" viewBox="0 0 640 210" role="img" aria-label="速度-时间曲线"></svg>
      <div class="bench-feel-numbers" data-bench="feel-numbers"></div>
    </div>
    <pre data-bench="output" spellcheck="false"></pre>
    <div class="bench-panel-actions">
      <button type="button" data-bench="copy">复制 JSON</button>
      <button type="button" data-bench="again">重新测量</button>
    </div>`;
  const style = document.createElement('style');
  style.textContent = `
    [data-bus="bench-panel"]{position:fixed;right:12px;bottom:12px;z-index:2147483000;width:min(660px,calc(100vw - 24px));max-height:86vh;display:flex;flex-direction:column;gap:8px;padding:10px 12px;border:1px solid rgba(255,255,255,.16);border-radius:10px;background:rgba(7,26,38,.94);color:#d9fbff;font:12px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;box-shadow:0 8px 24px rgba(0,0,0,.4)}
    [data-bus="bench-panel"] .bench-panel-head{display:flex;justify-content:space-between;gap:10px;color:#3ce6c4}
    [data-bus="bench-panel"] .bench-live{color:#ffd479;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    [data-bus="bench-panel"] .bench-feel{display:flex;flex-direction:column;gap:4px;border-top:1px solid rgba(60,230,196,.24);padding-top:6px}
    [data-bus="bench-panel"] .bench-feel[hidden]{display:none}
    [data-bus="bench-panel"] .bench-feel-title{display:flex;justify-content:space-between;gap:10px;color:#3ce6c4}
    [data-bus="bench-panel"] [data-bench="chart"]{width:100%;height:auto;min-height:150px;background:rgba(255,255,255,.025);border-radius:6px}
    [data-bus="bench-panel"] .bench-feel-numbers{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:3px 10px;color:#b8d3d8}
    [data-bus="bench-panel"] .bench-feel-numbers b{color:#d9fbff;font-weight:600}
    [data-bus="bench-panel"] pre{margin:0;overflow:auto;max-height:24vh;white-space:pre-wrap;word-break:break-word;color:#b8d3d8}
    [data-bus="bench-panel"] .bench-panel-actions{display:flex;gap:8px}
    [data-bus="bench-panel"] button{min-height:32px;padding:4px 10px;border-radius:6px;border:1px solid rgba(255,255,255,.2);background:#0d3440;color:#d9fbff;font:inherit;cursor:pointer}
    [data-bus="bench-panel"] button:hover{border-color:#3ce6c4}
  `;
  document.head.append(style);
  document.body.append(panel);
  const status = panel.querySelector('[data-bench="status"]') as HTMLElement;
  const output = panel.querySelector('[data-bench="output"]') as HTMLElement;
  const live = panel.querySelector('[data-bench="live"]') as HTMLElement;
  const feelBox = panel.querySelector('[data-bench="feel"]') as HTMLElement;
  const feelStatus = panel.querySelector('[data-bench="feel-status"]') as HTMLElement;
  const chart = panel.querySelector('[data-bench="chart"]') as SVGSVGElement;
  const feelNumbers = panel.querySelector('[data-bench="feel-numbers"]') as HTMLElement;
  const copy = panel.querySelector('[data-bench="copy"]') as HTMLButtonElement;
  const again = panel.querySelector('[data-bench="again"]') as HTMLButtonElement;

  let collected: string | null = null;
  let reportObject: Record<string, unknown> | null = null;
  let timer: number | null = null;
  let feelTimer: number | null = null;
  let feelToken = 0;

  const number = (value: unknown, digits = 2, suffix = '') =>
    typeof value === 'number' && Number.isFinite(value) ? `${value.toFixed(digits)}${suffix}` : '—';

  const renderChart = (feel: FeelData) => {
    const points = feel.accel?.curve ?? [];
    chart.replaceChildren();
    if (points.length < 2) return;
    const width = 640, height = 210, left = 46, right = 16, top = 14, bottom = 30;
    const maxT = Math.max(16, Math.ceil(points[points.length - 1].tSeconds));
    const maxSpeed = 60;
    const x = (t: number) => left + (t / maxT) * (width - left - right);
    const y = (speed: number) => height - bottom - (speed / maxSpeed) * (height - top - bottom);
    const add = <K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string>, text?: string) => {
      const element = document.createElementNS(SVG_NS, tag);
      for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
      if (text !== undefined) element.textContent = text;
      chart.append(element);
      return element;
    };
    for (const speed of [0, 20, 40, 60]) {
      add('line', { x1: String(left), x2: String(width - right), y1: String(y(speed)), y2: String(y(speed)), stroke: 'rgba(184,211,216,.18)', 'stroke-width': '1' });
      add('text', { x: String(left - 8), y: String(y(speed) + 4), fill: '#8fb3b9', 'font-size': '11', 'text-anchor': 'end' }, String(speed));
    }
    for (const second of Array.from({ length: Math.floor(maxT / 4) + 1 }, (_, index) => index * 4)) {
      add('line', { x1: String(x(second)), x2: String(x(second)), y1: String(top), y2: String(height - bottom), stroke: 'rgba(184,211,216,.12)', 'stroke-width': '1' });
      add('text', { x: String(x(second)), y: String(height - 10), fill: '#8fb3b9', 'font-size': '11', 'text-anchor': 'middle' }, `${second}s`);
    }
    add('text', { x: String(left - 8), y: String(top - 2), fill: '#8fb3b9', 'font-size': '10', 'text-anchor': 'end' }, 'km/h');
    const polyline = points.map(point => `${x(point.tSeconds).toFixed(1)},${y(point.speedKmh).toFixed(1)}`).join(' ');
    add('polyline', { points: polyline, fill: 'none', stroke: '#3ce6c4', 'stroke-width': '2.2', 'stroke-linejoin': 'round' });
    // Mark the 40 km/h crossing at the probe's measured t40 so the chart and the
    // acceptance numbers cannot disagree by a sampling interval.
    const crossing = points.find(point => point.speedKmh >= 40);
    if (crossing) {
      const t40 = typeof feel.accel?.t40Seconds === 'number' ? feel.accel.t40Seconds : crossing.tSeconds;
      add('line', { x1: String(left), x2: String(x(t40)), y1: String(y(40)), y2: String(y(40)), stroke: 'rgba(255,212,121,.6)', 'stroke-dasharray': '4 4', 'stroke-width': '1' });
      add('circle', { cx: String(x(t40)), cy: String(y(40)), r: '3.5', fill: '#ffd479' });
      add('text', { x: String(x(t40) + 7), y: String(y(40) - 7), fill: '#ffd479', 'font-size': '11' }, `40 km/h @ ${t40.toFixed(2)} s`);
    }
  };

  const renderFeel = (feel: FeelData) => {
    feelBox.hidden = false;
    renderChart(feel);
    const items: Array<[string, string]> = [
      ['0–40', number(feel.accel?.t40Seconds, 2, ' s')],
      ['40–60', number(feel.accel?.segment40to60Seconds, 2, ' s')],
      ['坡度比', number(feel.accel?.averageSlopeRatio, 2)],
      ['急刹点头', number(feel.brake?.hardPeakDeg, 2, '°')],
      ['停稳 0.4s', number(feel.brake?.pitchAt04sDeg, 2, '°')],
      ['缓刹点头', number(feel.brake?.coastPeakDeg, 2, '°')],
      ['60/R200 侧倾', number(feel.roll?.targetRollDeg, 2, '°')],
      ['实测侧倾', number(feel.roll?.measuredRollDeg, 2, '°')],
      ['帧间侧倾', number(feel.roll?.maxFrameDeltaDeg, 3, '°')],
      ['颠簸峰值', number(feel.heave?.maxAbsM === undefined ? undefined : feel.heave.maxAbsM * 1000, 1, ' mm')],
      ['尾灯增益', number(feel.tailLamp?.brightness?.brakeGain === undefined ? undefined : feel.tailLamp.brightness.brakeGain * 100, 0, '%')],
    ];
    feelNumbers.innerHTML = items.map(([label, value]) => `<span>${label}</span><b>${value}</b>`).join('');
  };

  const collect = () => {
    const token = ++feelToken;
    const report = options.getReport();
    reportObject = report && typeof report === 'object' ? report as Record<string, unknown> : null;
    collected = JSON.stringify(report, null, 2);
    output.textContent = collected;
    status.textContent = '完成，可复制';
    if (!options.getFeel) return;
    if (feelTimer !== null) window.clearTimeout(feelTimer);
    feelStatus.textContent = '测手感…';
    // Deliberately after the 6 s performance sample: the offline probe is ~75 ms on the
    // software renderer and must not become part of the p95 frame-interval evidence.
    feelTimer = window.setTimeout(() => {
      feelTimer = null;
      void Promise.resolve(options.getFeel!()).then(feel => {
        if (token !== feelToken) return; // a newer "重新测量" owns the panel
        if (reportObject) reportObject.feel = feel;
        renderFeel(feel as FeelData);
        collected = JSON.stringify(reportObject ?? {}, null, 2);
        output.textContent = collected;
        feelStatus.textContent = '已测';
        status.textContent = '完成，可复制';
      }).catch((error: unknown) => {
        feelStatus.textContent = `失败：${String(error).slice(0, 80)}`;
      });
    }, 600);
  };

  const schedule = () => {
    feelToken++;
    if (timer !== null) window.clearTimeout(timer);
    if (feelTimer !== null) { window.clearTimeout(feelTimer); feelTimer = null; }
    status.textContent = '等待可驾驶…';
    output.textContent = '';
    feelBox.hidden = true;
    const started = performance.now();
    timer = window.setTimeout(function wait() {
      if (options.isReady()) {
        status.textContent = `采样 ${Math.round(SAMPLE_DELAY_MS / 1000)} 秒…`;
        timer = window.setTimeout(() => { timer = null; collect(); }, SAMPLE_DELAY_MS);
        return;
      }
      if (performance.now() - started > READY_TIMEOUT_MS) { status.textContent = '超时：游戏未进入可驾驶状态'; return; }
      timer = window.setTimeout(wait, 500);
    }, 0);
  };

  const updateLive = () => {
    const value = options.getLive?.();
    if (!value) { live.textContent = '手感：等待可驾驶…'; return; }
    const lamp = value.tailLamp;
    live.textContent = `${value.speedKmh.toFixed(1)} km/h · 点头 ${value.pitchDeg.toFixed(2)}° · 侧倾 ${value.rollDeg.toFixed(2)}° · 起伏 ${(value.heaveM * 1000).toFixed(1)} mm · 尾灯 ${lamp.mode === 'brake' ? '刹车（亮）' : '日间（暗）'}`;
  };
  window.setInterval(updateLive, 250);

  copy.addEventListener('click', () => {
    if (!collected) return;
    void navigator.clipboard?.writeText(collected).then(
      () => { copy.textContent = '已复制'; window.setTimeout(() => { copy.textContent = '复制 JSON'; }, 1500); },
      () => { status.textContent = '复制失败：请手动选中文本'; },
    );
  });
  again.addEventListener('click', schedule);
  schedule();
}
