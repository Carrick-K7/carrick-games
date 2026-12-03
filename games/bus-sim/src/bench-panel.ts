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
 */
export interface BenchPanelOptions {
  getReport: () => unknown;
  /** True once the cold start has reached a drivable frame. */
  isReady: () => boolean;
}

const SAMPLE_DELAY_MS = 6000;
const READY_TIMEOUT_MS = 180_000;

export function installBenchPanel(options: BenchPanelOptions) {
  if (typeof document === 'undefined') return;
  const panel = document.createElement('div');
  panel.setAttribute('data-bus', 'bench-panel');
  panel.innerHTML = `
    <div class="bench-panel-head"><strong>性能测量</strong><span data-bench="status">等待可驾驶…</span></div>
    <pre data-bench="output" spellcheck="false"></pre>
    <div class="bench-panel-actions">
      <button type="button" data-bench="copy">复制 JSON</button>
      <button type="button" data-bench="again">重新测量</button>
    </div>`;
  const style = document.createElement('style');
  style.textContent = `
    [data-bus="bench-panel"]{position:fixed;right:12px;bottom:12px;z-index:2147483000;width:min(560px,calc(100vw - 24px));max-height:60vh;display:flex;flex-direction:column;gap:8px;padding:10px 12px;border:1px solid rgba(255,255,255,.16);border-radius:10px;background:rgba(7,26,38,.94);color:#d9fbff;font:12px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;box-shadow:0 8px 24px rgba(0,0,0,.4)}
    [data-bus="bench-panel"] .bench-panel-head{display:flex;justify-content:space-between;gap:10px;color:#3ce6c4}
    [data-bus="bench-panel"] pre{margin:0;overflow:auto;max-height:40vh;white-space:pre-wrap;word-break:break-word;color:#b8d3d8}
    [data-bus="bench-panel"] .bench-panel-actions{display:flex;gap:8px}
    [data-bus="bench-panel"] button{min-height:32px;padding:4px 10px;border-radius:6px;border:1px solid rgba(255,255,255,.2);background:#0d3440;color:#d9fbff;font:inherit;cursor:pointer}
    [data-bus="bench-panel"] button:hover{border-color:#3ce6c4}
  `;
  document.head.append(style);
  document.body.append(panel);
  const status = panel.querySelector('[data-bench="status"]') as HTMLElement;
  const output = panel.querySelector('[data-bench="output"]') as HTMLElement;
  const copy = panel.querySelector('[data-bench="copy"]') as HTMLButtonElement;
  const again = panel.querySelector('[data-bench="again"]') as HTMLButtonElement;

  let collected: string | null = null;
  let timer: number | null = null;

  const collect = () => {
    const report = options.getReport();
    collected = JSON.stringify(report, null, 2);
    output.textContent = collected;
    status.textContent = '完成，可复制';
  };

  const schedule = () => {
    if (timer !== null) window.clearTimeout(timer);
    status.textContent = '等待可驾驶…';
    output.textContent = '';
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
