import type { BusScene, ViewMode } from './scene';
import type { BusSimulation, BusSnapshot } from './simulation';
import type { BusLineInfo, BusRoadNames, BusSlope } from './data';
import { roadNameAt } from './data';
import { formatSlope, slopeAt } from './slope';
import { QUALITY_ORDER, qualityLabel, type QualityLevel } from './quality';
import { planLabels } from './label-plan';

const QUALITY_OPTIONS = QUALITY_ORDER.map(level => `<option value="${level}">${qualityLabel(level)}</option>`).join('');
/** 玩家语言，不写实现细节；与 quality.ts 的四档差异逐条对齐。 */
const QUALITY_NOTE: Record<QualityLevel, string> = {
  low: '最省性能；没有阴影和行道树，适合轻薄本。',
  medium: '均衡；有阴影和行道树，集显可玩。',
  high: '推荐；阴影更细，有车身反射，独显起步。',
  ultra: '最密街道细节与软阴影，高性能独显。',
};
const SIGNAL_TEXT: Record<string, string> = { green: '绿灯', amber: '黄灯', red: '红灯' };
const DOOR_STATE_LABEL: Record<BusSnapshot['doors']['state'], string> = {
  closed: 'closed', opening: 'opening', open: 'open', closing: 'closing',
};

/** Inline 16 px stroke icons; no icon dependency and no text inside the SVG. */
const ICONS = {
  play: '<path d="M8 5v14l11-7z" fill="currentColor" stroke="none"/>',
  pause: '<path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor" stroke="none"/>',
  follow: '<path d="M3 7h11v10H3z"/><path d="M14 10l6-3v10l-6-3"/>',
  street: '<path d="M3 21h18"/><path d="M6 21V9l5-3 5 3v12"/><path d="M9 13h4M9 17h4"/>',
  overview: '<circle cx="12" cy="12" r="8"/><path d="M4 12h16"/><path d="M12 4c3 3 3 13 0 16"/><path d="M12 4c-3 3-3 13 0 16"/>',
  auto: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.2"/><path d="M12 4v5.8M5.5 15.4l4.3-2.3M18.5 15.4l-4.3-2.3"/>',
  manual: '<path d="M8 13V6a1.8 1.8 0 0 1 3.6 0v6"/><path d="M11.6 12V5a1.8 1.8 0 0 1 3.6 0v7"/><path d="M15.2 12V7a1.8 1.8 0 0 1 3.6 0v8.5A6.5 6.5 0 0 1 12 22h-1.2a6 6 0 0 1-4.6-2.2L4 16.4a1.9 1.9 0 0 1 2.9-2.4L8 15.6"/>',
  quality: '<path d="M4 7h9M18 7h2M4 12h4M12 12h8M4 17h9M18 17h2"/><circle cx="15.5" cy="7" r="2"/><circle cx="9.5" cy="12" r="2"/><circle cx="15.5" cy="17" r="2"/>',
  reset: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>',
} as const;

function icon(name: keyof typeof ICONS, className = 'ctl-icon') {
  return `<svg class="${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
}

/**
 * Dashboard markup. Class names are the integration points for style.css:
 * `.hud`, `.hud-head`, `.hud-route`, `.hud-mode`, `.hud-stations`, `.hud-readout`,
 * `.hud-meta`, `.hud-basis`, `.hud-lamp`, `.station-value`, `.speed-value`,
 * `.limit-value`, `.signal-value`, `.door-value`, `.dock-prompt`.
 * State hooks for CSS: `.hud[data-signal-state]`, `.hud[data-door-state]` and
 * `.hud[data-mode]`. `data-bus` names are kept stable for main.ts/game.ts and tests.
 * The persistent bottom bar is deliberately four groups only (start/pause, view,
 * mode, quality); reset lives in the HUD and the manual pad is a contextual row.
 */
export class BusControls {
  private readonly root: HTMLElement;
  private readonly simulation: BusSimulation;
  private readonly scene: BusScene;
  private readonly hud: HTMLElement;
  private readonly controls: HTMLElement;
  private readonly labelLayer: HTMLElement;
  private readonly labelPool: HTMLElement[] = [];
  private readonly refs: {
    current: HTMLElement; next: HTMLElement; nextDistance: HTMLElement; speed: HTMLElement;
    mode: HTMLElement; signal: HTMLElement; door: HTMLElement; road: HTMLElement; slope: HTMLElement;
    dock: HTMLElement; toggle: HTMLButtonElement; toggleLabel: HTMLElement; quality: HTMLSelectElement;
    constraint: HTMLInputElement; manualPad: HTMLElement; signalOption: HTMLElement; reset: HTMLButtonElement;
    pauseOverlay: HTMLElement; resume: HTMLButtonElement; settingsPage: HTMLElement;
    settingsOpen: HTMLButtonElement; settingsBack: HTMLButtonElement; linePage: HTMLElement;
    linesOpen: HTMLButtonElement; lineStart: HTMLButtonElement; lineSettings: HTMLButtonElement;
    lineHelp: HTMLButtonElement; helpPage: HTMLElement; helpBack: HTMLButtonElement;
  };
  private held = new Set<string>();
  /** Which page opened 设置, so 返回 goes back there instead of guessing. */
  private settingsFrom: 'pause' | 'lines' = 'pause';
  private pendingLine: string;
  private lastLabelUpdate = 0;
  private readonly roadNames?: BusRoadNames;
  private readonly slope?: BusSlope;

  constructor(
    root: HTMLElement,
    simulation: BusSimulation,
    scene: BusScene,
    options: {
      lines?: BusLineInfo[]; current?: string; onSelect?: (id: string) => void;
      /** Frozen per-line road-name spans; the HUD shows the OSM way at the bus mileage. */
      roadNames?: BusRoadNames;
      /** Derived DEM profile; the HUD shows the bounded display grade only. */
      slope?: BusSlope;
      /** Esc and the primary button share one pause path so `pauseSource` stays truthful. */
      onTogglePause?: (source: 'button') => void;
    } = {},
  ) {
    this.root = root; this.simulation = simulation; this.scene = scene;
    this.roadNames = options.roadNames;
    this.slope = options.slope;
    this.pendingLine = options.current ?? (options.lines?.[0]?.id ?? '');
    const entries = options.lines ?? [];
    const currentLine = options.current ?? entries[0]?.id ?? 'm288';
    const currentEntry = entries.find(line => line.id === currentLine) ?? entries[0];
    const currentBase = currentEntry?.lineId ?? currentEntry?.id ?? 'm288';
    const baseIds = [...new Set(entries.map(line => line.lineId ?? line.id))];
    const lineButtons = baseIds.length > 1
      ? `<span class="hud-lines" role="group" aria-label="线路切换">${baseIds.map(id => {
        const entry = entries.find(line => (line.lineId ?? line.id) === id)!;
        return `<button type="button" class="hud-line" data-bus-line="${id}" aria-pressed="${id === currentBase}" title="${entry.subtitle}">${entry.name}</button>`;
      }).join('')}</span>`
      : '';
    // 0.4.22：有切换按钮时当前线路只由按钮的高亮表示，不再额外渲染 badge，
    // 否则 HUD 里会出现两个高亮的 M288（0.4.18 的截图就是这样）。
    const routeBadge = lineButtons ? '' : `<b class="hud-route-badge" data-bus="line-name">${currentEntry?.name ?? 'M288'}</b>`;
    const directions = entries.filter(line => (line.lineId ?? line.id) === currentBase);
    const directionButtons = directions.length > 1
      ? `<span class="hud-lines" role="group" aria-label="方向切换">${directions.map(line => `<button type="button" class="hud-line" data-bus-dir="${line.directionKey ?? 'outbound'}" aria-pressed="${line.id === currentLine}" title="${line.subtitle}">${line.direction ?? '去程'}</button>`).join('')}</span>`
      : '';
    /** M198 混编：这版只展示真实车队构成，不做随机取车（取车等外壳接入那版）。 */
    const MIXED_TAG: Record<string, string> = {
      m198: '混编 · 5 车型：K8 / 中通 H11E / 创维 6856·6108 / C8B / 海格 V11E',
    };
    const LINE_ROWS = entries.map((entry, index) => {
      const groupStart = index === 0 || entries[index - 1].lineId !== entry.lineId;
      const km = (entry.sourceDistanceMeters / 1000).toFixed(1);
      const mixed = MIXED_TAG[entry.lineId];
      return `<li class="line-item${groupStart ? ' line-group-start' : ''}">
        <button type="button" class="line-row" data-bus-line-row="${entry.id}" aria-pressed="${entry.id === currentLine}">
          <span class="line-bar" aria-hidden="true"></span>
          <span class="line-no heading">${entry.name}</span>
          <span class="line-dir body">${entry.direction}</span>
          <span class="line-route"><span class="body">${entry.subtitle}</span>${mixed ? `<span class="line-mixed caption">${mixed}</span>` : ''}</span>
          <span class="line-meta caption"><span class="mono">${entry.stops}</span> 站 · <span class="mono">${km}</span> km</span>
        </button>
      </li>`;
    }).join('');
    const mount = document.createElement('div');
    mount.className = 'bus-dashboard';
    mount.innerHTML = `
      <section class="hud" aria-label="车辆状态" data-signal-state="none" data-door-state="closed">
        <!-- 区1：顶部状态条（线路/方向 · 当前道路 · 车门 · 复位） -->
        <div class="hud-bar">
          <span class="hud-route">${routeBadge}${lineButtons}${directionButtons}${directions.length > 1 ? '' : `<span class="hud-route-text" data-bus="line-direction">${currentEntry?.direction ?? '去程'}</span>`}</span>
          <span class="hud-sep" aria-hidden="true"></span>
          <span class="hud-road"><span data-bus="road" aria-label="当前道路">—</span><span class="hud-slope" data-bus="slope" hidden></span></span>
          <span class="hud-grow"></span>
          <span class="hud-door" data-bus="door">车门关闭</span>
          <button type="button" class="hud-reset" data-bus="reset" aria-label="复位" title="复位（R）">${icon('reset', 'hud-reset-icon')}</button>
        </div>
        <!-- 区2：右上「下一步动作」 -->
        <div class="hud-next-card">
          <span class="hud-label">下一站</span>
          <span class="hud-next-name" data-bus="next">—</span>
          <span class="hud-next-distance" data-bus="next-distance">—</span>
          <span class="hud-sig"><span class="hud-lamp" aria-hidden="true"></span><span data-bus="signal">无信号</span></span>
          <span class="hud-current">当前站 <b data-bus="current">—</b></span>
        </div>
        <!-- 区3：底部控制条 -->
        <div class="controls" aria-label="试玩控制">
          <div class="dock-row">
            <span class="dock-speed"><strong data-bus="speed">0</strong><span class="dock-unit">km/h</span></span>
            <span class="dock-mode" role="group" aria-label="驾驶模式">
              <button type="button" class="ctl" data-bus-mode="auto" aria-pressed="true" disabled>自动</button>
              <button type="button" class="ctl" data-bus-mode="manual" aria-pressed="false" disabled>手动</button>
            </span>
            <span class="dock-hints" aria-hidden="true"><span class="key">W</span> 加速 <span class="key">S</span> 刹车</span>
            <span class="hud-grow"></span>
            <span class="dock-views" role="group" aria-label="观察视角">
              <button type="button" class="ctl" data-bus-view="follow" aria-pressed="true" aria-label="跟车视角" disabled>跟车</button>
              <button type="button" class="ctl" data-bus-view="street" aria-pressed="false" aria-label="街旁视角" disabled>街旁</button>
              <button type="button" class="ctl" data-bus-view="overview" aria-pressed="false" aria-label="总览视角" disabled>总览</button>
            </span>
            <label class="dock-quality" aria-label="画质">画质<select data-bus-quality aria-label="画质档位">${QUALITY_OPTIONS}</select></label>
          </div>
          <div class="dock-row dock-actions">
            <span class="hud-grow"></span>
            <span class="visually-hidden" data-bus="mode" aria-hidden="true">自动</span>
            <button type="button" class="ctl ctl-primary" data-bus="toggle" aria-label="发车" disabled data-state="play">
              <span class="ctl-icon-pair">${icon('play', 'ctl-icon')}${icon('pause', 'ctl-icon')}</span>
              <span class="ctl-label" data-bus="toggle-label">发车</span>
            </button>
          </div>
        </div>
        <div class="pause-overlay" data-bus="pause-overlay" hidden>
          <section class="pause-card" role="dialog" aria-modal="false" aria-labelledby="bus-pause-title">
            <h2 class="pause-title" id="bus-pause-title">暂停</h2>
            <p class="pause-hint">按 Esc 或点「继续」恢复行驶</p>
            <button type="button" class="pause-resume" data-bus="resume">继续</button>
            <button type="button" class="pause-link" data-bus="lines-open">线路选择</button>
            <button type="button" class="pause-link" data-bus="settings-open">设置</button>
          </section>
        </div>
        <div class="settings-page" data-bus="settings-page" hidden>
          <section class="settings-card" role="dialog" aria-modal="false" aria-labelledby="bus-settings-title">
            <h2 class="settings-title" id="bus-settings-title">设置</h2>
            <p class="settings-group">画质</p>
            <ul class="settings-rows">
              ${QUALITY_ORDER.map(level => `<li><button type="button" class="settings-row" data-bus-quality-option="${level}" aria-pressed="false"><span class="settings-dot" aria-hidden="true"></span><span class="settings-label">${qualityLabel(level)}</span><span class="settings-desc">${QUALITY_NOTE[level]}</span></button></li>`).join('')}
            </ul>
            <button type="button" class="settings-back" data-bus="settings-back">返回</button>
          </section>
        </div>
        <div class="line-page" data-bus="line-page" hidden>
          <div class="line-page-inner">
            <h2 class="line-title">选择线路</h2>
            <p class="line-sub caption">深圳公交 · K8 纯电动公交 · 3 条线，去程与回程各一条</p>
            <ul class="line-list">${LINE_ROWS}</ul>
            <div class="line-actions">
              <span class="line-links">
                <button type="button" class="line-link" data-bus="line-settings">设置</button>
                <button type="button" class="line-link" data-bus="line-help">操作说明</button>
              </span>
              <button type="button" class="line-start" data-bus="line-start">开始行驶</button>
            </div>
            <p class="line-foot caption">© OpenStreetMap contributors · ODbL · 线路与站点：高德地图 · 高程：Copernicus DEM 30m（推算，非实测纵断面）</p>
          </div>
        </div>
        <div class="help-page" data-bus="help-page" hidden>
          <div class="help-card">
            <h2 class="help-title">操作说明</h2>
            <p class="help-sub caption">只列已上线功能</p>
            <dl class="help-list">
              <div><dt>驾驶</dt><dd>W 加速 · S 刹车 · A/D 转向；空格 发车/暂停；R 复位</dd></div>
              <div><dt>视角</dt><dd>1 跟车 · 2 街旁 · 3 总览；拖拽环视、滚轮缩放</dd></div>
              <div><dt>暂停</dt><dd>Esc 或底部主按钮；暂停时油门和刹车不生效</dd></div>
              <div><dt>到站</dt><dd>到站自动开关门；车门未关不能起步（联锁）</dd></div>
              <div><dt>画面</dt><dd>设置页可切低/中/高/极高四档</dd></div>
            </dl>
            <button type="button" class="help-back" data-bus="help-back">返回</button>
          </div>
        </div>
        <div class="manual-pad" hidden aria-label="手动驾驶">
          <button type="button" data-manual="left" aria-label="向左转向">←</button>
          <button type="button" data-manual="throttle" aria-label="加速（W）">加速 W</button>
          <button type="button" data-manual="brake" aria-label="刹车（S）">刹车 S</button>
          <button type="button" data-manual="right" aria-label="向右转向">→</button>
          <label class="signal-option"><input type="checkbox" data-bus-constraint checked> 遵守信号</label>
        </div>
        <div class="landmark-layer" aria-hidden="true"></div>
        <div class="dock-prompt" data-bus="dock" hidden></div>
        <div class="bus-attribution">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a> · ODbL · 线路与站点：高德地图<span class="hud-dem-note">高程：Copernicus DEM 30m (DSM) · 由 DEM 推算，非实测纵断面</span></div>
      </section>`;

    root.append(mount);
    const q = <T extends HTMLElement>(name: string) => mount.querySelector<T>(`[data-bus="${name}"]`)!;
    this.hud = mount.querySelector<HTMLElement>('.hud')!;
    this.controls = mount.querySelector<HTMLElement>('.controls')!;
    this.labelLayer = mount.querySelector<HTMLElement>('.landmark-layer')!;
    for (let index = 0; index < 6; index += 1) {
      const label = document.createElement('span');
      label.className = 'landmark-label';
      label.hidden = true;
      this.labelLayer.append(label);
      this.labelPool.push(label);
    }
    this.refs = {
      current: q('current'), next: q('next'), nextDistance: q('next-distance'), speed: q('speed'),
      mode: q('mode'), signal: q('signal'), door: q('door'), road: q('road'), slope: q('slope'),
      dock: q('dock'), toggle: q<HTMLButtonElement>('toggle'), toggleLabel: q('toggle-label'),
      quality: mount.querySelector<HTMLSelectElement>('[data-bus-quality]')!,
      constraint: mount.querySelector<HTMLInputElement>('[data-bus-constraint]')!,
      manualPad: mount.querySelector<HTMLElement>('.manual-pad')!,
      signalOption: mount.querySelector<HTMLElement>('.signal-option')!,
      reset: q<HTMLButtonElement>('reset'),
      pauseOverlay: q('pause-overlay'), resume: q<HTMLButtonElement>('resume'),
      settingsPage: q('settings-page'), settingsOpen: q<HTMLButtonElement>('settings-open'), settingsBack: q<HTMLButtonElement>('settings-back'),
      linePage: q('line-page'), linesOpen: q<HTMLButtonElement>('lines-open'),
      lineStart: q<HTMLButtonElement>('line-start'), lineSettings: q<HTMLButtonElement>('line-settings'),
      lineHelp: q<HTMLButtonElement>('line-help'), helpPage: q('help-page'), helpBack: q<HTMLButtonElement>('help-back'),
    };
    this.refs.quality.value = scene.getQuality();
    this.refs.toggle.onclick = () => {
      if (options.onTogglePause) options.onTogglePause('button');
      else this.simulation.toggle();
      this.update(this.simulation.snapshot());
    };
    this.refs.reset.onclick = () => { this.simulation.reset(); this.scene.resetPerformance(); this.setView('follow'); this.update(this.simulation.snapshot()); };
    this.refs.resume.onclick = () => {
      if (options.onTogglePause) options.onTogglePause('button');
      else this.simulation.start();
      this.update(this.simulation.snapshot());
    };
    this.refs.settingsOpen.onclick = () => { this.settingsFrom = 'pause'; this.refs.settingsPage.hidden = false; this.refs.pauseOverlay.hidden = true; };
    this.refs.settingsBack.onclick = () => {
      this.refs.settingsPage.hidden = true;
      if (this.settingsFrom === 'lines') this.refs.linePage.hidden = false;
      else this.update(this.simulation.snapshot());
    };
    const openSettings = () => {
      this.settingsFrom = 'lines'; this.refs.linePage.hidden = true;
      this.refs.settingsPage.hidden = false; this.refs.pauseOverlay.hidden = true;
    };
    this.refs.linesOpen.onclick = () => { this.refs.linePage.hidden = false; this.refs.pauseOverlay.hidden = true; };
    this.refs.lineSettings.onclick = openSettings;
    this.refs.lineHelp.onclick = () => { this.refs.helpPage.hidden = false; this.refs.linePage.hidden = true; };
    this.refs.helpBack.onclick = () => { this.refs.helpPage.hidden = true; this.refs.linePage.hidden = false; };
    for (const row of mount.querySelectorAll<HTMLButtonElement>('[data-bus-line-row]')) {
      row.onclick = () => {
        this.pendingLine = row.dataset.busLineRow!;
        for (const other of mount.querySelectorAll<HTMLElement>('[data-bus-line-row]')) other.setAttribute('aria-pressed', String(other === row));
      };
    }
    this.refs.lineStart.onclick = () => {
      if (this.pendingLine !== currentLine) { options.onSelect?.(this.pendingLine); return; }
      this.refs.linePage.hidden = true;
      this.simulation.start();
      this.update(this.simulation.snapshot());
    };
    for (const row of mount.querySelectorAll<HTMLButtonElement>('[data-bus-quality-option]')) {
      row.onclick = () => { this.scene.setQuality(row.dataset.busQualityOption as QualityLevel); this.update(this.simulation.snapshot()); };
    }
    for (const button of mount.querySelectorAll<HTMLButtonElement>('[data-bus-view]')) button.onclick = () => this.setView(button.dataset.busView as ViewMode);
    for (const button of mount.querySelectorAll<HTMLButtonElement>('[data-bus-mode]')) button.onclick = () => { this.simulation.setMode(button.dataset.busMode as 'auto' | 'manual'); this.update(this.simulation.snapshot()); };
    this.refs.quality.onchange = () => { this.scene.setQuality(this.refs.quality.value as QualityLevel); this.update(this.simulation.snapshot()); };
    const selectDirection = (lineId: string, directionKey: string) => {
      const entry = entries.find(line => (line.lineId ?? line.id) === lineId && (line.directionKey ?? 'outbound') === directionKey)
        ?? entries.find(line => (line.lineId ?? line.id) === lineId);
      if (entry) options.onSelect?.(entry.id);
    };
    const currentDirectionKey = currentEntry?.directionKey ?? 'outbound';
    for (const button of mount.querySelectorAll<HTMLButtonElement>('[data-bus-line]')) {
      button.onclick = () => { if (!button.disabled) selectDirection(button.dataset.busLine!, currentDirectionKey); };
    }
    for (const button of mount.querySelectorAll<HTMLButtonElement>('[data-bus-dir]')) {
      button.onclick = () => { if (!button.disabled) selectDirection(currentBase, button.dataset.busDir!); };
    }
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
  private lastRoadText = '';
  private lastRoadWidth = -1;
  private ref<T extends HTMLElement>(name: string) { return this.root.querySelector<T>(`[data-bus="${name}"]`)!; }
  setView(view: ViewMode) {
    this.scene.setView(view);
    for (const button of this.root.querySelectorAll<HTMLElement>('[data-bus-view]')) button.setAttribute('aria-pressed', String(button.dataset.busView === view));
  }
  setLineBusy(busy: boolean) {
    for (const button of this.root.querySelectorAll<HTMLButtonElement>('[data-bus-line], [data-bus-dir]')) button.disabled = busy;
  }
  manualKey(key: string, active: boolean) {
    if (this.held.has(key) === active) return;
    if (active) this.held.add(key); else this.held.delete(key);
    const map: Record<string, 'throttle' | 'brake' | 'left' | 'right'> = { w: 'throttle', s: 'brake', a: 'left', d: 'right' };
    const input = map[key.toLowerCase()];
    if (input) this.simulation.setManualInput({ [input]: active });
  }
  update(snapshot: BusSnapshot) {
    const text = (name: string, value: string) => { const element = this.ref(name); if (element) element.textContent = value; };
    text('current', snapshot.currentStop.name);
    // The road name follows the bus mileage; an unnamed way must clear the old name,
    // never carry the previous one into a new segmentation.
    const road = this.roadNames ? roadNameAt(this.roadNames, snapshot.distance) : null;
    const roadText = road?.name ?? '无名路段';
    text('road', roadText);
    this.refs.road.dataset.wayId = road?.wayId ?? '';
    this.refs.road.title = road ? `当前道路：${road.name ?? '无名路段'}（way ${road.wayId}）` : '当前道路';
    this.refs.road.setAttribute('aria-label', `当前道路：${roadText}`);
    // 0.4.26：窄屏下「无名路段」被挤成「无…」，可见文本不足 2 字——《DESIGN》口径是
    // 整块隐藏，不许留省略号。只在文本变化时量一次，避免每帧强制重排。
    if (this.lastRoadText !== roadText || this.lastRoadWidth !== this.root.clientWidth) {
      this.lastRoadText = roadText;
      this.lastRoadWidth = this.root.clientWidth;
      const cell = this.refs.road.closest<HTMLElement>('.hud-road');
      if (cell) {
        const truncated = this.refs.road.scrollWidth > this.refs.road.clientWidth + 1;
        const font = Number.parseFloat(getComputedStyle(this.refs.road).fontSize) || 12;
        // 无名路段是兜底文案、没有信息量：一旦被截断就整块隐藏。
        cell.hidden = truncated && (roadText === '无名路段' || this.refs.road.clientWidth < font * 2);
      }
    }
    const slope = this.slope ? slopeAt(this.slope, snapshot.distance) : null;
    this.refs.slope.hidden = !slope;
    if (slope) {
      const slopeText = `坡度 ${formatSlope(slope.displayPercent)}`;
      text('slope', slopeText);
      this.refs.slope.title = `${slopeText}（Copernicus DEM 30m (DSM) 推算，非实测纵断面）`;
      this.refs.slope.setAttribute('aria-label', slopeText);
    }
    text('next', snapshot.nextStop ? snapshot.nextStop.name : '终点已到');
    text('next-distance', snapshot.nextStop ? `${Math.max(0, Math.round(snapshot.nextStop.routeDistance - snapshot.distance))} m` : '');
    text('speed', String(Math.round(snapshot.speedKmh)));
    text('mode', snapshot.mode === 'manual' ? '手动' : '自动');
    const signal = snapshot.signal;
    text('signal', signal ? `${SIGNAL_TEXT[signal.state]} ${Math.ceil(signal.remainingSeconds)}s` : '无信号');
    const doors = snapshot.doors;
    const doorText = doors.state === 'closed' ? '车门关闭'
      : doors.state === 'opening' ? '开门中'
        : doors.state === 'open' ? '车门已开' : '关门中';
    text('door', doorText);
    const doorPercent = Math.round(Math.max(doors.front, doors.middle) * 100);
    this.hud.dataset.signalState = signal ? signal.state : 'none';
    this.hud.dataset.doorState = DOOR_STATE_LABEL[doors.state];
    this.hud.dataset.mode = snapshot.mode;
    // 暂停必须显性：0.4.18 及以前暂停后 HUD 仍显示上一帧车速、按钮仍写「开始」，
    // 玩家会以为车还在跑、按刹车没反应。起步过一次再暂停写「继续」，并给暂停提示。
    const pausedMidTrip = !snapshot.running && !snapshot.finished && snapshot.travelledMeters > 0.5;
    this.hud.dataset.paused = String(pausedMidTrip);
    this.refs.pauseOverlay.hidden = !pausedMidTrip;
    if (!pausedMidTrip) this.refs.settingsPage.hidden = true;
    for (const row of this.root.querySelectorAll<HTMLButtonElement>('[data-bus-quality-option]')) {
      const active = row.dataset.busQualityOption === this.scene.getQuality();
      row.setAttribute('aria-pressed', String(active));
    }
    const toggleText = snapshot.finished ? '已完成' : snapshot.running ? (doors.interlock ? '停站中' : '暂停') : pausedMidTrip ? '继续' : '发车';
    this.refs.toggleLabel.textContent = toggleText;
    this.refs.toggle.setAttribute('aria-label', toggleText);
    this.refs.toggle.dataset.state = snapshot.running ? 'pause' : 'play';
    this.refs.toggle.disabled = snapshot.finished;
    this.root.querySelectorAll<HTMLButtonElement>('[data-bus-mode]').forEach(button => {
      const active = button.dataset.busMode === snapshot.mode;
      button.setAttribute('aria-pressed', String(active));
      button.disabled = doors.interlock;
    });
    this.refs.signalOption.hidden = snapshot.mode !== 'manual';
    this.refs.manualPad.hidden = snapshot.mode !== 'manual';
    this.refs.constraint.checked = snapshot.signalConstraint;
    if (this.refs.quality.value !== this.scene.getQuality()) this.refs.quality.value = this.scene.getQuality();
    let prompt = '';
    if (doors.state === 'opening' || doors.state === 'open' || doors.state === 'closing') {
      prompt = doors.state === 'open'
        ? `停站完成：${snapshot.currentStop.name}，车门已打开（${doorPercent}%）；关门后才能起步`
        : `车门动作中（${doorText}）；联锁生效，门未关不能起步`;
    } else if (doors.interlock) {
      prompt = '车门未关，禁止起步';
    } else if (pausedMidTrip) {
      prompt = '已暂停：按「继续」恢复行驶；暂停时油门和刹车不生效';
    } else if (snapshot.mode === 'manual') {
      const target = snapshot.nextStop ?? snapshot.currentStop;
      const distance = target.routeDistance - snapshot.distance;
      if (Math.abs(distance) <= 10) prompt = `停靠点：${target.name} · 已进入可开门范围（±10 m），停稳后开门`;
      else if (distance > 10) prompt = `停靠点：${target.name} · 还有 ${Math.round(distance)} m，靠右减速准备进站`;
      else prompt = `已过 ${target.name} 停靠范围，可起步再调或继续到下一站`;
    }
    this.refs.dock.hidden = !prompt; this.refs.dock.textContent = prompt;
    this.updateLabels(snapshot);
  }
  /**
   * Named OSM buildings (from the loaded chunks), named main-class roads ahead and the
   * approaching named cross road become small DOM labels. All three kinds draw from one
   * budget (6 total, at most 4 buildings / 3 roads / 1 cross road) and never cover the
   * HUD, the bottom bar or each other. Priority is absolute by kind: cross > road >
   * building; `planLabels` also sorts buildings by distance then footprint area, so the
   * overlap pass hides the farther/smaller plate.
   */
  private updateLabels(snapshot: BusSnapshot) {
    // The label layer is DOM: reading/writing six rects per frame is measurable on a
    // software renderer. 20 Hz is well above HUD readability and independent of FPS.
    const now = performance.now();
    if (now - this.lastLabelUpdate < 50) return;
    this.lastLabelUpdate = now;
    const layerRect = this.labelLayer.getBoundingClientRect();
    if (!layerRect.width || !layerRect.height) return;
    const blockers = [this.root.querySelector<HTMLElement>('.hud-bar'), this.root.querySelector<HTMLElement>('.hud-next-card'), this.controls, this.refs.manualPad, this.refs.dock]
      .filter((element): element is HTMLElement => Boolean(element) && !element!.hidden)
      .map(element => element.getBoundingClientRect());
    const intersects = (a: DOMRect, b: DOMRect) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    const candidates = [
      ...this.scene.buildingLabels(snapshot).map(item => ({ ...item, kind: 'building' as const })),
      ...this.scene.roadLabels(snapshot).map(item => ({ ...item, kind: 'road' as const })),
      ...this.scene.crossLabels(snapshot).map(item => ({ ...item, kind: 'cross' as const })),
    ];
    // 0.4.20 readability rule plus the 0.4.25 kind priority/caps. Conflicts resolve by
    // kind, distance, main-road reach and footprint area instead of pool order.
    const planned = planLabels(candidates);
    const shownRects: DOMRect[] = [];
    let shown = 0;
    for (const item of planned) {
      const label = this.labelPool[shown];
      if (!label) break;
      label.className = item.kind === 'cross' ? 'cross-label' : item.kind === 'road' ? 'road-label' : 'landmark-label';
      label.dataset.kind = item.kind;
      label.textContent = item.text;
      label.title = item.kind === 'building'
        ? item.text
        : `${item.text}（way ${(item as { wayId?: string }).wayId ?? ''}）`;
      label.style.opacity = String(item.opacity);
      label.style.left = `${item.u * layerRect.width}px`;
      label.style.top = `${item.v * layerRect.height}px`;
      label.hidden = false;
      const rect = label.getBoundingClientRect();
      const blocked = blockers.some(block => intersects(rect, block)) || shownRects.some(other => intersects(rect, other));
      if (blocked) { label.hidden = true; continue; }
      shownRects.push(rect);
      shown += 1;
    }
    for (let index = shown; index < this.labelPool.length; index += 1) this.labelPool[index].hidden = true;
  }
  /**
   * 0.4.20/0.4.25 label gate: visible plates only, with their rendered text and screen
   * rect. The acceptance test asserts no visible text is shorter than two characters,
   * no two plates overlap, the shared six-plate budget holds and each kind stays inside
   * its cap. Reading the DOM is the only way to prove what the browser actually painted
   * — the planning function runs before the HUD-blocker/overlap rejection, which is
   * where a "…" plate used to sneak through.
   */
  labelAudit() {
    const visible = this.labelPool
      .filter(label => label && !label.hidden && label.textContent)
      .map(label => {
        const rect = label.getBoundingClientRect();
        return {
          text: label.textContent ?? '',
          kind: label.dataset.kind ?? '',
          x: Math.round(rect.x), y: Math.round(rect.y),
          width: Math.round(rect.width), height: Math.round(rect.height),
        };
      });
    const overlaps: Array<[string, string]> = [];
    for (let a = 0; a < visible.length; a += 1) {
      for (let b = a + 1; b < visible.length; b += 1) {
        const one = visible[a], two = visible[b];
        if (one.x < two.x + two.width && one.x + one.width > two.x
          && one.y < two.y + two.height && one.y + one.height > two.y) overlaps.push([one.text, two.text]);
      }
    }
    const kinds: Record<string, number> = { building: 0, road: 0, cross: 0 };
    for (const label of visible) kinds[label.kind] = (kinds[label.kind] ?? 0) + 1;
    return {
      visible,
      count: visible.length,
      kinds,
      tooShort: visible.filter(label => Array.from(label.text.trim()).length < 2).map(label => label.text),
      ellipsisOnly: visible.filter(label => /^[…\.·]+$/.test(label.text.trim())).map(label => label.text),
      overlaps,
    };
  }
  dispose() { this.root.querySelector('.bus-dashboard')?.remove(); }
}
