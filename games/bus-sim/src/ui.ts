import type { BusScene, ViewMode } from './scene';
import type { BusSimulation, BusSnapshot } from './simulation';
import type { BusLineInfo, BusRoadNames, BusSlope } from './data';
import { roadNameAt } from './data';
import { formatSlope, slopeAt } from './slope';
import { QUALITY_ORDER, qualityLabel, type QualityLevel } from './quality';
import { planLabels } from './label-plan';
import { loadPreferences, savePreferences, type BusPreferences } from './preferences';
import { BusAudio } from './audio';

const QUALITY_OPTIONS = QUALITY_ORDER.map(level => `<option value="${level}">${qualityLabel(level)}</option>`).join('');
/** 玩家语言，不写实现细节；与 quality.ts 的四档差异逐条对齐。 */
const QUALITY_NOTE: Record<QualityLevel, string> = {
  low: '最省性能；没有阴影和行道树，适合轻薄本。',
  medium: '均衡；有阴影和行道树，集显可玩。',
  high: '推荐；阴影更细，有车身反射，独显起步。',
  ultra: '最密街道细节与软阴影，高性能独显。',
};
const SIGNAL_TEXT: Record<string, string> = { green: '绿灯', amber: '黄灯', red: '红灯' };
/** First five stops per line, copied from the frozen route packs for the start-screen expansion. */
const FIRST_STOPS: Record<string, string[]> = {
  m288: ['坂田旭景佳园总站', '五园小学', '大族云峰东', '珠江旭景佳园', '富豪花园'],
  'm288-inbound': ['文澜有轨电车站', '竹村地铁站', '格兰云天酒店', '中航格澜郡', '美中学校'],
  m198: ['平湖任屋村总站', '平吉大道辅歧路口', '信德学校', '山厦路口', '洋坑路口'],
  'm198-inbound': ['皇庭广场公交首末站', '岗厦地铁站', '福田中学', '上海宾馆西2', '华富路2'],
  m584: ['观景路中', '新田市场2', '新田老三村', '观湖沙博小区', '观澜建材市场'],
  'm584-inbound': ['科学馆地铁站', '市总工会', '通新岭地铁站', '市健研中心', '体育馆东'],
};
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
  camera: '<path d="M3 7h4l2-2.5h6L17 7h4v12H3z"/><circle cx="12" cy="13" r="3.2"/>',
  eye: '<path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="2.6"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M5.6 18.4l1.6-1.6M16.8 7.2l1.6-1.6"/>',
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
    lineHelp: HTMLButtonElement; helpPage: HTMLElement; helpBack: HTMLButtonElement; exitGame: HTMLButtonElement;
    imHud: HTMLElement; imCapsule: HTMLElement; imNext: HTMLElement; imNextDistance: HTMLElement;
    imSpeed: HTMLElement; imRemaining: HTMLElement; imRemainingStops: HTMLElement; imRemainingKm: HTMLElement; imFps: HTMLElement;
    turnLeft: HTMLElement; turnRight: HTMLElement;
    opsModeLabel: HTMLElement; opsModeButton: HTMLButtonElement; opsFrontLabel: HTMLElement;
    opsFrontButton: HTMLButtonElement; opsMiddleLabel: HTMLElement; opsMiddleButton: HTMLButtonElement;
    opsTurnLabel: HTMLElement; opsTurnButton: HTMLButtonElement; opsDock: HTMLElement;
    mapPanel: HTMLElement; mapTitle: HTMLElement; mapStops: SVGElement; mapRoute: SVGElement;
    mapTravelled: SVGElement; mapBus: SVGElement; mapBusDot: SVGElement; mapTravelledLabel: HTMLElement; mapRemainingLabel: HTMLElement;
    mapCollapse: HTMLButtonElement;
    startName: HTMLElement; startSubtitle: HTMLElement; startStops: HTMLElement; startKm: HTMLElement;
    pauseLine: HTMLElement; pauseNext: HTMLElement; pauseTrip: HTMLElement; pauseFoot: HTMLElement; startSelected: HTMLElement;
  };
  private held = new Set<string>();
  /** Which page opened 设置, so 返回 goes back there instead of guessing. */
  private settingsFrom: 'start' | 'pause' = 'start';
  private helpFrom: 'start' | 'pause' = 'start';
  private pendingLine: string;
  private readonly lines: BusLineInfo[];
  private readonly currentLine: string;
  private readonly stops: { name: string; routeDistance: number }[];
  private readonly audio: BusAudio;
  private screen: 'start' | 'drive' | 'pause' | 'settings' | 'help' = 'start';
  private leaving = false;
  private hudHidden = false;
  private currentView: ViewMode = 'follow';
  private capsuleTimer: ReturnType<typeof setTimeout> | null = null;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private toastUntil = 0;
  private toastLocked = false;
  private readonly onWindowMouseMove: (event: MouseEvent) => void;
  private lastLabelUpdate = 0;
  private readonly roadNames?: BusRoadNames;
  private readonly slope?: BusSlope;
  private readonly onSelect?: (id: string, options?: { start?: boolean }) => void;
  private readonly onTogglePause?: (source: 'button') => void;
  private readonly onExit?: () => void;
  private readonly prefs: BusPreferences;
  private lastArrivalStop: string | null = null;
  private fpsStamp = 0;
  private fpsFrames = 0;

  constructor(
    root: HTMLElement,
    simulation: BusSimulation,
    scene: BusScene,
    options: {
      lines?: BusLineInfo[]; current?: string; onSelect?: (id: string, options?: { start?: boolean }) => void;
      /** Frozen per-line road-name spans; the hidden diagnostics keep the OSM way at mileage. */
      roadNames?: BusRoadNames;
      /** Derived DEM profile; the hidden diagnostics keep the bounded display grade. */
      slope?: BusSlope;
      /** Esc and the primary button share one pause path so `pauseSource` stays truthful. */
      onTogglePause?: (source: 'button') => void;
      /** Start-screen preview image URL (immutable release asset or /bus public path). */
      previewUrl?: string;
      /** Pause → 退出: shell library picker, or start screen in the standalone preview. */
      onExit?: () => void;
      /** Current route stops/mileage; the minimap schematic places them by distance. */
      stops?: { name: string; routeDistance: number }[];
    } = {},
  ) {
    this.root = root; this.simulation = simulation; this.scene = scene;
    this.roadNames = options.roadNames;
    this.slope = options.slope;
    this.lines = options.lines ?? [];
    this.currentLine = options.current ?? (this.lines[0]?.id ?? '');
    this.stops = options.stops ?? [];
    this.onSelect = options.onSelect;
    this.onTogglePause = options.onTogglePause;
    this.onExit = options.onExit;
    this.prefs = loadPreferences();
    this.audio = new BusAudio({
      master: this.prefs.soundMaster, muted: this.prefs.soundMuted,
      engine: this.prefs.soundEngine, doors: this.prefs.soundDoors,
      chime: this.prefs.soundChime, ui: this.prefs.soundUi,
    });
    this.pendingLine = this.currentLine;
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
      const first = FIRST_STOPS[entry.id] ?? [];
      return `<li class="line-item${groupStart ? ' line-group-start' : ''}">
        <button type="button" class="line-row" data-bus-line-row="${entry.id}" aria-pressed="${entry.id === currentLine}">
          <span class="line-bar" aria-hidden="true"></span>
          <span class="line-no heading">${entry.name}</span>
          <span class="line-dir body">${entry.direction}</span>
          <span class="line-route"><span class="body">${entry.subtitle}</span>${mixed ? `<span class="line-mixed caption">${mixed}</span>` : ''}<span class="line-more" hidden><span class="line-more-stats"><span class="mono">${entry.stops}</span> 站 · <span class="mono">${km}</span> km</span><span class="line-more-stops">前 5 站：${first.join(' / ')}</span></span></span>
          <span class="line-meta caption"><span class="mono">${entry.stops}</span> 站 · <span class="mono">${km}</span> km</span>
        </button>
      </li>`;
    }).join('');
    const previewUrl = options.previewUrl ?? '';
    const mount = document.createElement('div');
    mount.className = 'bus-dashboard';
    mount.innerHTML = `
      <section class="hud ui-layer" aria-label="车辆状态" data-signal-state="none" data-door-state="closed">
        <!-- 常驻 HUD：严格三样，贴边、无卡片；中央 60% 留空 -->
        <div class="im-hud" data-im="hud" hidden>
          <div class="im-scrim im-scrim--tl" aria-hidden="true"></div>
          <div class="im-scrim im-scrim--bl" aria-hidden="true"></div>
          <div class="im-next" data-hud-item="next"><span class="im-station" data-im="next">—</span><span class="im-distance num" data-im="next-distance">—</span></div>
          <div class="im-speed" data-hud-item="speed"><span class="im-speed-value num" data-im="speed">0</span><span class="im-speed-unit">km/h</span></div>
          <div class="im-remaining" data-hud-item="remaining" data-im="remaining">剩余 <span class="num" data-im="remaining-stops">—</span> 站 · <span class="num" data-im="remaining-km">—</span> km</div>
          <div class="im-fps num" data-im="fps" hidden></div>
          <!-- 转向灯状态：常亮，不闪烁；左右互斥 -->
          <div class="im-turn" data-im="turn" aria-label="转向灯">
            <svg class="im-turn-arrow" data-im="turn-left" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 5 7 12l7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
            <svg class="im-turn-arrow" data-im="turn-right" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </div>
          <!-- 右下操作栏：唯一两块深色玻璃之一；可收起 -->
          <section class="ops-dock glass" data-im="ops" aria-label="车辆操作">
            <button type="button" class="ops-cell" data-ops="mode" aria-pressed="false">
              <svg class="ops-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 13V6a1.8 1.8 0 0 1 3.6 0v6"/><path d="M11.6 12V5a1.8 1.8 0 0 1 3.6 0v7"/><path d="M15.2 12V7a1.8 1.8 0 0 1 3.6 0v8.5A6.5 6.5 0 0 1 12 22h-1.2a6 6 0 0 1-4.6-2.2L4 16.4a1.9 1.9 0 0 1 2.9-2.4L8 15.6"/></svg>
              <span class="ops-label" data-im="ops-mode">自动</span>
            </button>
            <button type="button" class="ops-cell" data-ops="front" aria-pressed="false">
              <svg class="ops-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="9" height="16" rx="1"/><path d="M8 12h12M16 8l4 4-4 4"/></svg>
              <span class="ops-label" data-im="ops-front">前门 关</span>
            </button>
            <button type="button" class="ops-cell" data-ops="middle" aria-pressed="false">
              <svg class="ops-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="11" y="4" width="9" height="16" rx="1"/><path d="M16 12H4M8 8l-4 4 4 4"/></svg>
              <span class="ops-label" data-im="ops-middle">中门 关</span>
            </button>
            <button type="button" class="ops-cell" data-ops="turn" aria-pressed="false">
              <svg class="ops-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8l4 4-4 4M20 8l-4 4 4 4M8 12h8"/></svg>
              <span class="ops-label" data-im="ops-turn">转向 关</span>
            </button>
            <span class="ops-divider" aria-hidden="true"></span>
            <button type="button" class="ops-collapse" data-ops="collapse" aria-label="收起操作栏" aria-expanded="true">
              <svg class="ops-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>
            </button>
          </section>
          <!-- 右上小地图：线路示意；唯一两块深色玻璃之二；可收起 -->
          <section class="im-map glass" data-im="map" aria-label="小地图">
            <div class="im-map-head">
              <span class="im-map-title"><span data-im="map-title">线路</span><span class="im-map-kind">线路示意</span></span>
              <button type="button" class="im-map-collapse" data-im="map-collapse" aria-label="收起小地图" aria-expanded="true">
                <svg class="ops-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>
              </button>
            </div>
            <svg class="im-map-svg" viewBox="0 0 192 84" aria-hidden="true">
              <polyline class="im-map-route" data-im="map-route" fill="none" points=""/>
              <polyline class="im-map-travelled" data-im="map-travelled" fill="none" points=""/>
              <g data-im="map-stops"></g>
              <circle class="im-map-bus-ring" data-im="map-bus" r="5.2" cx="12" cy="66"/>
              <circle class="im-map-bus-dot" data-im="map-bus-dot" r="2.1" cx="12" cy="66"/>
            </svg>
            <div class="im-map-foot"><span data-im="map-travelled-label">已行 0.0 km</span><span data-im="map-remaining-label">剩余 0 站</span></div>
          </section>
        </div>
        <!-- 呼出层：鼠标下移 / Tab，204×44，四个线性图标 -->
        <nav class="im-capsule" data-im="capsule" hidden aria-label="呼出控件">
          <button type="button" data-im-capsule="pause" aria-label="暂停" title="暂停">${icon('pause', 'im-capsule-icon')}</button>
          <button type="button" data-im-capsule="view" aria-label="切换视角" title="切换视角">${icon('camera', 'im-capsule-icon')}</button>
          <button type="button" data-im-capsule="hud" aria-label="HUD 开关" title="HUD 开关">${icon('eye', 'im-capsule-icon')}</button>
          <button type="button" data-im-capsule="settings" aria-label="设置" title="设置">${icon('gear', 'im-capsule-icon')}</button>
        </nav>
        <div class="im-toast" data-bus="dock" hidden role="status" aria-live="polite"></div>

        <!-- 隐藏数据层：发布/诊断用，永不显示；保留原有 data-bus 选择器 -->
        <div class="legacy-hud" hidden aria-hidden="true">
          <span data-bus="current">—</span>
          <span data-bus="next">—</span>
          <span data-bus="next-distance">—</span>
          <span data-bus="speed">0</span>
          <span data-bus="mode">自动</span>
          <span data-bus="signal">无信号</span>
          <span data-bus="door">车门关闭</span>
          <span data-bus="road">无名路段</span>
          <span data-bus="slope" hidden></span>
          <span class="plate-route"><b class="hud-route-badge" data-bus="line-name">${currentEntry?.name ?? 'M288'}</b></span>
          <button type="button" data-bus="reset" aria-label="复位"></button>
        </div>
        <div class="controls legacy-controls" hidden aria-hidden="true">
          <button type="button" data-bus="toggle"><span data-bus="toggle-label">发车</span></button>
          <span class="dock-mode"><button type="button" data-bus-mode="auto">自动</button><button type="button" data-bus-mode="manual">手动</button></span>
          <span class="dock-views"><button type="button" data-bus-view="follow">跟车</button><button type="button" data-bus-view="street">街旁</button><button type="button" data-bus-view="overview">总览</button></span>
          <select data-bus-quality aria-label="画质档位">${QUALITY_OPTIONS}</select>
        </div>

        <div class="pause-overlay" data-bus="pause-overlay" hidden>
          <section class="pause-card" role="dialog" aria-modal="false" aria-labelledby="bus-pause-title">
            <p class="pause-eyebrow">PAUSED</p>
            <h2 class="pause-title" id="bus-pause-title">暂停</h2>
            <p class="pause-hint">按 Esc 或点「继续」恢复行驶</p>
            <div class="pause-summary">
              <p class="pause-line" data-im="pause-line">—</p>
              <p class="pause-next" data-im="pause-next">—</p>
              <p class="pause-trip" data-im="pause-trip">—</p>
            </div>
            <nav class="pause-menu" aria-label="暂停菜单">
              <button type="button" class="pause-item pause-item--resume" data-bus="resume"><span>继续</span><span class="pause-key">Esc</span></button>
              <button type="button" class="pause-item" data-bus="settings-open"><span>设置</span><span class="pause-sub">画面 · 操作 · 游戏</span></button>
              <button type="button" class="pause-item" data-bus="lines-open"><span>返回开始界面</span><span class="pause-sub">换线路</span></button>
              <button type="button" class="pause-item" data-bus="exit-game"><span>退出</span><span class="pause-sub">回到游戏库</span></button>
            </nav>
            <p class="pause-foot"><span>设置会自动保存</span><span data-im="pause-foot">—</span></p>
          </section>
        </div>
        <div class="settings-page" data-bus="settings-page" hidden>
          <section class="settings-card" role="dialog" aria-modal="false" aria-labelledby="bus-settings-title">
            <h2 class="settings-title" id="bus-settings-title">设置</h2>
            <p class="settings-auto">所有设置自动保存</p>
            <div class="settings-scroll">
              <section class="settings-section">
                <h3 class="settings-heading">画面</h3>
                <p class="settings-sub">画质</p>
                <ul class="settings-rows">
                  ${QUALITY_ORDER.map(level => `<li><button type="button" class="settings-row" data-bus-quality-option="${level}" aria-pressed="false"><span class="settings-dot" aria-hidden="true"></span><span class="settings-label">${qualityLabel(level)}</span><span class="settings-desc">${QUALITY_NOTE[level]}</span></button></li>`).join('')}
                </ul>
                <label class="settings-toggle"><span>下一站</span><input type="checkbox" data-pref="hud-next"></label>
                <label class="settings-toggle"><span>速度</span><input type="checkbox" data-pref="hud-speed"></label>
                <label class="settings-toggle"><span>剩余路程</span><input type="checkbox" data-pref="hud-remaining"></label>
                <label class="settings-toggle"><span>帧率显示</span><input type="checkbox" data-pref="show-fps"></label>
              </section>
              <section class="settings-section">
                <h3 class="settings-heading">声音</h3>
                <label class="settings-range"><span>总音量 <output data-sound-output="master">70%</output></span><input type="range" min="0" max="100" step="5" value="70" data-sound="master"></label>
                <label class="settings-toggle"><span>静音</span><input type="checkbox" data-sound="muted"></label>
                <label class="settings-range"><span>引擎 <output data-sound-output="engine">80%</output></span><input type="range" min="0" max="100" step="5" value="80" data-sound="engine"></label>
                <label class="settings-range"><span>车门 <output data-sound-output="doors">80%</output></span><input type="range" min="0" max="100" step="5" value="80" data-sound="doors"></label>
                <label class="settings-range"><span>到站提示 <output data-sound-output="chime">80%</output></span><input type="range" min="0" max="100" step="5" value="80" data-sound="chime"></label>
                <label class="settings-range"><span>界面 <output data-sound-output="ui">60%</output></span><input type="range" min="0" max="100" step="5" value="60" data-sound="ui"></label>
                <p class="settings-note">首次点击或按键后才启用（浏览器策略）；全部为合成音，无外部音频文件。</p>
              </section>
              <section class="settings-section">
                <h3 class="settings-heading">操作</h3>
                <dl class="settings-keys">
                  <div><dt>W / S</dt><dd>加速 / 刹车</dd></div>
                  <div><dt>A / D</dt><dd>转向</dd></div>
                  <div><dt>Q / E</dt><dd>左 / 右转向灯</dd></div>
                  <div><dt>O / P</dt><dd>开门 / 关门</dd></div>
                  <div><dt>空格</dt><dd>发车 / 暂停</dd></div>
                  <div><dt>Esc</dt><dd>暂停 / 继续</dd></div>
                  <div><dt>Tab</dt><dd>呼出 / 收起胶囊</dd></div>
                  <div><dt>H</dt><dd>HUD 全隐 / 全显</dd></div>
                  <div><dt>1 / 2 / 3</dt><dd>跟车 / 街旁 / 总览</dd></div>
                  <div><dt>R</dt><dd>回到线路起点</dd></div>
                </dl>
                <label class="settings-range"><span>视角灵敏度 <output data-pref-output="sensitivity">1.0×</output></span><input type="range" min="40" max="250" step="5" value="100" data-pref="sensitivity"></label>
                <label class="settings-toggle"><span>拖拽环视</span><input type="checkbox" data-pref="drag-look"></label>
              </section>
              <section class="settings-section">
                <h3 class="settings-heading">游戏</h3>
                <div class="settings-choice" role="group" aria-label="默认驾驶模式">
                  <span>默认驾驶模式</span>
                  <button type="button" data-pref="default-mode" data-mode-value="auto">自动</button>
                  <button type="button" data-pref="default-mode" data-mode-value="manual">手动</button>
                </div>
                <label class="settings-toggle"><span>到站提示</span><input type="checkbox" data-pref="arrival-prompt"></label>
                <label class="settings-toggle"><span>线路引导线</span><input type="checkbox" data-pref="guide-line"></label>
              </section>
            </div>
            <button type="button" class="settings-back" data-bus="settings-back">返回</button>
          </section>
        </div>

        <section class="start-screen" data-bus="line-page" hidden>
          <div class="start-top">CARRICK BUS SIM · 深圳公交 · 线路驾驶</div>
          <div class="start-band">
            <section class="start-lines">
              <h1 class="start-title">选择线路</h1>
              <p class="start-sub">3 条线路 · 6 个方向 · 中途不可换线</p>
              <ul class="line-list">${LINE_ROWS}</ul>
            </section>
            <figure class="start-preview">
              <img src="${previewUrl}" alt="线路预览">
              <figcaption class="start-caption">
                <b data-bus="start-line-name">${currentEntry?.name ?? 'M288'} ${currentEntry?.direction ?? '去程'}</b>
                <span data-bus="start-line-subtitle">${currentEntry?.subtitle ?? ''}</span>
                <small><span class="num" data-bus="start-line-stops">${currentEntry?.stops ?? 0}</span> 站 · <span class="num" data-bus="start-line-km">${((currentEntry?.sourceDistanceMeters ?? 0) / 1000).toFixed(1)}</span> km</small>
              </figcaption>
            </figure>
            <aside class="start-side">
              <div class="start-side-label">车型</div>
              <div class="start-vehicle"><b>K8 纯电动公交</b><span>10.49 × 2.50 × 3.20 m</span></div>
              <p class="start-mix">M198 混编：中通 H11E / 创维 6856·6108 / C8B / 海格 V11E</p>
              <div class="start-actions">
                <p class="start-selected">已选 <span data-bus="start-selected">${currentEntry?.name ?? 'M288'} ${currentEntry?.direction ?? '去程'}</span></p>
                <button type="button" class="start-go" data-bus="line-start">发车</button>
                <p class="start-note">发车后可在暂停菜单换线</p>
                <div class="start-links"><button type="button" data-bus="line-settings">设置</button><button type="button" data-bus="line-help">操作说明</button></div>
              </div>
            </aside>
          </div>
          <p class="start-foot">© OpenStreetMap contributors · ODbL · 线路与站点：高德地图 · 高程：Copernicus DEM 30m (DSM) · 由 DEM 推算，非实测纵断面</p>
        </section>

        <div class="help-page" data-bus="help-page" hidden>
          <div class="help-card">
            <h2 class="help-title">操作说明</h2>
            <p class="help-sub">只列已上线功能</p>
            <div class="help-cols">
              <section class="help-col">
                <h3>驾驶</h3>
                <dl class="help-list">
                  <div><dt>W / S</dt><dd>加速 / 刹车</dd></div>
                  <div><dt>A / D</dt><dd>转向</dd></div>
                  <div><dt>Q / E</dt><dd>左 / 右转向灯；同键回正，左右互斥</dd></div>
                  <div><dt>Space</dt><dd>发车 / 暂停</dd></div>
                  <div><dt>R</dt><dd>回到线路起点</dd></div>
                </dl>
              </section>
              <section class="help-col">
                <h3>车门与到站</h3>
                <dl class="help-list">
                  <div><dt>O / P</dt><dd>O 开门 · P 关门（两扇同时；停稳且在站台范围内才可开；自动模式可提前关）</dd></div>
                  <div><dt>前门 / 中门</dt><dd>右下操作栏可分别开关前门、中门；K8 没有后门</dd></div>
                  <div><dt>停稳</dt><dd>停稳且在站台范围内才可开门</dd></div>
                  <div><dt>自动 / 手动</dt><dd>自动模式到站自动开关门；手动模式需手动开/关；行驶中也可在操作栏切换</dd></div>
                  <div><dt>联锁</dt><dd>车门未关不能起步</dd></div>
                </dl>
              </section>
              <section class="help-col">
                <h3>视角与界面</h3>
                <dl class="help-list">
                  <div><dt>1 / 2 / 3</dt><dd>跟车 / 街旁 / 总览</dd></div>
                  <div><dt>拖拽 / 滚轮</dt><dd>环视 / 缩放</dd></div>
                  <div><dt>Tab</dt><dd>呼出 / 收起胶囊（暂停 / 视角 / HUD / 设置）</dd></div>
                  <div><dt>H</dt><dd>HUD 全隐 / 全显；到站、联锁、暂停提示不受影响</dd></div>
                  <div><dt>Esc</dt><dd>暂停 / 继续；暂停菜单可继续 / 设置 / 返回开始界面 / 退出</dd></div>
                </dl>
              </section>
            </div>
            <section class="help-new">
              <h3>新控件</h3>
              <div class="help-new-grid">
                <div><b>车辆操作栏</b><p>右下：手动 / 自动、前门、中门、转向灯（左 → 右 → 关循环）；点按切换，右下角箭头收起。</p></div>
                <div><b>小地图</b><p>右上：线路示意、已行 / 剩余与当前车位；点按右上角箭头收起。</p></div>
              </div>
            </section>
            <p class="help-foot">键位固定；视角灵敏度与拖拽环视在「设置 → 操作」中调整。</p>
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
      exitGame: q<HTMLButtonElement>('exit-game'),
      imHud: mount.querySelector<HTMLElement>('[data-im="hud"]')!,
      imCapsule: mount.querySelector<HTMLElement>('[data-im="capsule"]')!,
      imNext: mount.querySelector<HTMLElement>('[data-im="next"]')!,
      imNextDistance: mount.querySelector<HTMLElement>('[data-im="next-distance"]')!,
      imSpeed: mount.querySelector<HTMLElement>('[data-im="speed"]')!,
      imRemaining: mount.querySelector<HTMLElement>('[data-im="remaining"]')!,
      imRemainingStops: mount.querySelector<HTMLElement>('[data-im="remaining-stops"]')!,
      imRemainingKm: mount.querySelector<HTMLElement>('[data-im="remaining-km"]')!,
      imFps: mount.querySelector<HTMLElement>('[data-im="fps"]')!,
      turnLeft: mount.querySelector<HTMLElement>('[data-im="turn-left"]')!,
      turnRight: mount.querySelector<HTMLElement>('[data-im="turn-right"]')!,
      opsModeLabel: mount.querySelector<HTMLElement>('[data-im="ops-mode"]')!,
      opsModeButton: mount.querySelector<HTMLButtonElement>('[data-ops="mode"]')!,
      opsFrontLabel: mount.querySelector<HTMLElement>('[data-im="ops-front"]')!,
      opsFrontButton: mount.querySelector<HTMLButtonElement>('[data-ops="front"]')!,
      opsMiddleLabel: mount.querySelector<HTMLElement>('[data-im="ops-middle"]')!,
      opsMiddleButton: mount.querySelector<HTMLButtonElement>('[data-ops="middle"]')!,
      opsTurnLabel: mount.querySelector<HTMLElement>('[data-im="ops-turn"]')!,
      opsTurnButton: mount.querySelector<HTMLButtonElement>('[data-ops="turn"]')!,
      opsDock: mount.querySelector<HTMLElement>('[data-im="ops"]')!,
      mapPanel: mount.querySelector<HTMLElement>('[data-im="map"]')!,
      mapTitle: mount.querySelector<HTMLElement>('[data-im="map-title"]')!,
      mapStops: mount.querySelector<SVGElement>('[data-im="map-stops"]')!,
      mapRoute: mount.querySelector<SVGElement>('[data-im="map-route"]')!,
      mapTravelled: mount.querySelector<SVGElement>('[data-im="map-travelled"]')!,
      mapBus: mount.querySelector<SVGElement>('[data-im="map-bus"]')!,
      mapBusDot: mount.querySelector<SVGElement>('[data-im="map-bus-dot"]')!,
      mapTravelledLabel: mount.querySelector<HTMLElement>('[data-im="map-travelled-label"]')!,
      mapRemainingLabel: mount.querySelector<HTMLElement>('[data-im="map-remaining-label"]')!,
      mapCollapse: mount.querySelector<HTMLButtonElement>('[data-im="map-collapse"]')!,
      startName: q('start-line-name'), startSubtitle: q('start-line-subtitle'), startStops: q('start-line-stops'), startKm: q('start-line-km'),
      pauseLine: mount.querySelector<HTMLElement>('[data-im="pause-line"]')!,
      pauseNext: mount.querySelector<HTMLElement>('[data-im="pause-next"]')!,
      pauseTrip: mount.querySelector<HTMLElement>('[data-im="pause-trip"]')!,
      pauseFoot: mount.querySelector<HTMLElement>('[data-im="pause-foot"]')!,
      startSelected: q('start-selected'),
    };
    this.refs.quality.value = scene.getQuality();
    // 0.8.4 minimap: schematic curve, stop dots by real mileage, current bus by distance.
    this.refs.mapRoute.setAttribute('points', this.mapCurvePoints(0, 1));
    const mapLine = this.lines.find(line => line.id === this.currentLine) ?? this.lines[0];
    if (mapLine) this.refs.mapTitle.textContent = `${mapLine.name} · ${mapLine.direction}`;
    const mapTotal = this.mapTotal();
    for (const stop of this.stops) {
      const fraction = mapTotal > 0 ? Math.max(0, Math.min(1, (stop.routeDistance - this.mapFirst()) / mapTotal)) : 0;
      const point = this.mapPoint(fraction);
      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      const terminal = stop === this.stops[0] || stop === this.stops[this.stops.length - 1];
      dot.setAttribute('cx', point.x.toFixed(1)); dot.setAttribute('cy', point.y.toFixed(1));
      dot.setAttribute('r', terminal ? '1.6' : '1.15');
      dot.setAttribute('class', terminal ? 'im-map-stop im-map-stop--terminal' : 'im-map-stop');
      this.refs.mapStops.append(dot);
    }
    for (const button of mount.querySelectorAll<HTMLButtonElement>('[data-ops]')) {
      button.onclick = () => {
        const action = button.dataset.ops;
        if (action === 'mode') { this.toggleMode(); return; }
        if (action === 'front' || action === 'middle') { this.toggleDoor(action); return; }
        if (action === 'turn') { this.cycleTurnSignal(); return; }
        if (action === 'collapse') {
          const collapsed = this.refs.opsDock.classList.toggle('is-collapsed');
          button.setAttribute('aria-expanded', String(!collapsed));
          button.setAttribute('aria-label', collapsed ? '展开操作栏' : '收起操作栏');
        }
      };
    }
    this.refs.mapCollapse.onclick = () => {
      const collapsed = this.refs.mapPanel.classList.toggle('is-collapsed');
      this.refs.mapCollapse.setAttribute('aria-expanded', String(!collapsed));
      this.refs.mapCollapse.setAttribute('aria-label', collapsed ? '展开小地图' : '收起小地图');
    };
    // Hidden legacy controls stay wired for diagnostics/tests that still read them; the
    // visible UI is the immersive HUD, capsule and start screen below.
    this.refs.toggle.onclick = () => {
      if (this.onTogglePause) this.onTogglePause('button');
      else this.simulation.toggle();
      this.update(this.simulation.snapshot());
    };
    this.refs.reset.onclick = () => { this.simulation.reset(); this.scene.resetPerformance(); this.setView('follow'); this.update(this.simulation.snapshot()); };
    this.refs.resume.onclick = () => this.resumeDriving();
    this.refs.settingsOpen.onclick = () => this.openSettings('pause');
    this.refs.settingsBack.onclick = () => this.closeSettings();
    this.refs.linesOpen.onclick = () => this.showStart();
    this.refs.lineSettings.onclick = () => this.openSettings('start');
    this.refs.lineHelp.onclick = () => this.openHelp('start');
    this.refs.helpBack.onclick = () => this.closeHelp();
    this.refs.exitGame.onclick = () => this.exitGame();
    for (const row of mount.querySelectorAll<HTMLButtonElement>('[data-bus-line-row]')) {
      row.onclick = () => this.selectLine(row.dataset.busLineRow!);
    }
    this.refs.lineStart.onclick = () => {
      if (this.pendingLine !== this.currentLine) { this.onSelect?.(this.pendingLine, { start: true }); return; }
      this.beginDriving();
    };
    for (const row of mount.querySelectorAll<HTMLButtonElement>('[data-bus-quality-option]')) {
      row.onclick = () => {
        const level = row.dataset.busQualityOption as QualityLevel;
        this.scene.setQuality(level);
        this.prefs.quality = level;
        this.persist();
        this.syncSettings();
        this.update(this.simulation.snapshot());
      };
    }
    const prefBox = (name: string) => mount.querySelector<HTMLInputElement>(`[data-pref="${name}"]`)!;
    prefBox('hud-next').onchange = event => { this.prefs.hudNext = (event.target as HTMLInputElement).checked; this.applyHudVisibility(); this.persist(); };
    prefBox('hud-speed').onchange = event => { this.prefs.hudSpeed = (event.target as HTMLInputElement).checked; this.applyHudVisibility(); this.persist(); };
    prefBox('hud-remaining').onchange = event => { this.prefs.hudRemaining = (event.target as HTMLInputElement).checked; this.applyHudVisibility(); this.persist(); };
    prefBox('show-fps').onchange = event => { this.prefs.showFps = (event.target as HTMLInputElement).checked; this.applyHudVisibility(); this.persist(); };
    prefBox('sensitivity').oninput = event => {
      this.prefs.sensitivity = Number((event.target as HTMLInputElement).value) / 100;
      this.scene.setOrbitSensitivity(this.prefs.sensitivity);
      const output = mount.querySelector<HTMLOutputElement>('[data-pref-output="sensitivity"]');
      if (output) output.textContent = `${this.prefs.sensitivity.toFixed(1)}×`;
      this.persist();
    };
    prefBox('drag-look').onchange = event => { this.prefs.dragLook = (event.target as HTMLInputElement).checked; this.scene.setDragLook(this.prefs.dragLook); this.persist(); };
    prefBox('arrival-prompt').onchange = event => { this.prefs.arrivalPrompt = (event.target as HTMLInputElement).checked; this.persist(); };
    prefBox('guide-line').onchange = event => { this.prefs.guideLine = (event.target as HTMLInputElement).checked; this.scene.setGuidanceVisible(this.prefs.guideLine); this.persist(); };
    for (const button of mount.querySelectorAll<HTMLButtonElement>('[data-pref="default-mode"]')) {
      button.onclick = () => {
        this.prefs.defaultMode = button.dataset.modeValue === 'manual' ? 'manual' : 'auto';
        this.syncSettings();
        this.persist();
      };
    }
    this.syncSettings();
    for (const button of mount.querySelectorAll<HTMLButtonElement>('[data-bus-view]')) button.onclick = () => this.setView(button.dataset.busView as ViewMode);
    for (const button of mount.querySelectorAll<HTMLButtonElement>('[data-bus-mode]')) button.onclick = () => { this.simulation.setMode(button.dataset.busMode as 'auto' | 'manual'); this.update(this.simulation.snapshot()); };
    this.refs.quality.onchange = () => { this.scene.setQuality(this.refs.quality.value as QualityLevel); this.update(this.simulation.snapshot()); };
    this.refs.constraint.onchange = () => this.simulation.setSignalConstraint(this.refs.constraint.checked);
    for (const button of mount.querySelectorAll<HTMLButtonElement>('[data-manual]')) {
      const key = button.dataset.manual! as 'throttle' | 'brake' | 'left' | 'right';
      const set = (active: boolean) => { this.simulation.setManualInput({ [key]: active }); button.classList.toggle('held', active); };
      button.addEventListener('pointerdown', event => { event.preventDefault(); button.setPointerCapture(event.pointerId); set(true); });
      for (const type of ['pointerup', 'pointercancel', 'pointerleave']) button.addEventListener(type, () => set(false));
    }
    for (const button of mount.querySelectorAll<HTMLButtonElement>('[data-im-capsule]')) {
      button.onclick = () => {
        const action = button.dataset.imCapsule;
        if (action === 'pause') { this.pauseDriving(); return; }
        if (action === 'view') { this.cycleView(); this.showCapsule(); return; }
        if (action === 'hud') { this.toggleHud(); this.showCapsule(); return; }
        if (action === 'settings') { this.pauseDriving(); this.openSettings('pause'); return; }
      };
    }
    this.refs.imCapsule.addEventListener('pointerenter', () => { if (this.capsuleTimer) { clearTimeout(this.capsuleTimer); this.capsuleTimer = null; } });
    this.refs.imCapsule.addEventListener('pointerleave', () => { this.scheduleCapsuleHide(); });
    this.onWindowMouseMove = event => {
      if (this.screen !== 'drive') return;
      if (event.clientY >= window.innerHeight - 80) this.showCapsule();
    };
    window.addEventListener('mousemove', this.onWindowMouseMove);
    for (const element of mount.querySelectorAll<HTMLButtonElement>('button')) element.disabled = false;
    this.installAudio();
    this.selectLine(this.currentLine);
    this.setScreen('start');
    if (this.prefs.quality) this.scene.setQuality(this.prefs.quality);
    this.scene.setGuidanceVisible(this.prefs.guideLine);
    this.scene.setDragLook(this.prefs.dragLook);
    this.scene.setOrbitSensitivity(this.prefs.sensitivity);
    this.applyHudVisibility();
    this.update(simulation.snapshot());
  }
  private setScreen(screen: 'start' | 'drive' | 'pause' | 'settings' | 'help') {
    this.screen = screen;
    this.leaving = false;
    this.applyScreen();
  }
  private applyScreen() {
    this.root.dataset.screen = this.screen;
    document.body.classList.toggle('bus-sim-driving', this.screen === 'drive');
    this.refs.linePage.hidden = this.screen !== 'start' && !this.leaving;
    this.refs.pauseOverlay.hidden = this.screen !== 'pause';
    this.refs.settingsPage.hidden = this.screen !== 'settings';
    this.refs.helpPage.hidden = this.screen !== 'help';
    this.applyHudVisibility();
    if (this.screen !== 'drive') this.hideCapsule();
    this.refs.manualPad.hidden = this.screen !== 'drive' || this.simulation.snapshot().mode !== 'manual';
  }
  /** Start screen → drive, with the 300 ms fade required by the design. */
  beginDriving() {
    if (this.pendingLine !== this.currentLine) { this.onSelect?.(this.pendingLine, { start: true }); return; }
    this.screen = 'drive';
    this.leaving = true;
    this.lastArrivalStop = null;
    this.refs.linePage.classList.add('is-leaving');
    this.simulation.setMode(this.prefs.defaultMode);
    this.simulation.start();
    this.applyScreen();
    this.update(this.simulation.snapshot());
    setTimeout(() => {
      if (this.screen !== 'drive') return;
      this.leaving = false;
      this.refs.linePage.classList.remove('is-leaving');
      this.applyScreen();
    }, 300);
  }
  /** Pause → 返回开始界面: reset the drive and show the line/vehicle screen again. */
  showStart() {
    this.simulation.pause();
    this.simulation.reset();
    this.scene.resetPerformance();
    this.screen = 'start';
    this.leaving = false;
    this.lastArrivalStop = null;
    this.hudHidden = false;
    this.pendingLine = this.currentLine;
    this.currentView = 'follow';
    this.scene.setView('follow');
    this.refs.linePage.classList.remove('is-leaving');
    this.selectLine(this.currentLine);
    this.applyScreen();
    this.update(this.simulation.snapshot());
  }
  private pauseDriving() {
    if (this.screen !== 'drive') return;
    if (this.simulation.snapshot().running) {
      if (this.onTogglePause) this.onTogglePause('button'); else this.simulation.pause();
    }
    this.showPauseScreen();
    this.update(this.simulation.snapshot());
  }
  private resumeDriving() {
    if (this.screen !== 'pause') return;
    if (this.onTogglePause) this.onTogglePause('button'); else this.simulation.start();
    this.showDriveScreen();
    this.update(this.simulation.snapshot());
  }
  /** Called by the shell key handler after it pauses; the pause menu is explicit UI. */
  showPauseScreen() {
    if (this.screen !== 'drive') return;
    this.setScreen('pause');
    this.showToast('已暂停：按「继续」恢复行驶；暂停时油门和刹车不生效', 0, true);
  }
  showDriveScreen() {
    if (this.screen !== 'pause') return;
    this.setScreen('drive');
    this.hideToast();
  }
  private openSettings(from: 'start' | 'pause') {
    this.settingsFrom = from;
    this.syncSettings();
    this.setScreen('settings');
  }
  private closeSettings() {
    this.setScreen(this.settingsFrom);
  }
  private openHelp(from: 'start' | 'pause') {
    this.helpFrom = from;
    this.setScreen('help');
  }
  private closeHelp() {
    this.setScreen(this.helpFrom);
  }
  /** True when Escape belongs to a page (settings/help/start), not to pause/resume. */
  handleEscape(): boolean {
    if (this.screen === 'settings') { this.closeSettings(); return true; }
    if (this.screen === 'help') { this.closeHelp(); return true; }
    if (this.screen === 'start') return true;
    return false;
  }
  isStartScreenOpen(): boolean { return this.screen === 'start'; }
  isDriving(): boolean { return this.screen === 'drive'; }
  toggleCapsule() {
    if (this.screen !== 'drive') return;
    if (this.refs.imCapsule.hidden) this.showCapsule(); else this.hideCapsule();
  }
  private showCapsule() {
    if (this.screen !== 'drive') return;
    this.refs.imCapsule.hidden = false;
    this.scheduleCapsuleHide();
  }
  private hideCapsule() {
    if (this.capsuleTimer) { clearTimeout(this.capsuleTimer); this.capsuleTimer = null; }
    this.refs.imCapsule.hidden = true;
  }
  private scheduleCapsuleHide() {
    if (this.capsuleTimer) clearTimeout(this.capsuleTimer);
    this.capsuleTimer = setTimeout(() => { this.refs.imCapsule.hidden = true; this.capsuleTimer = null; }, 3000);
  }
  /** HUD 一键全隐/全显; notifications live outside `.im-hud` and stay visible. */
  toggleHud() {
    if (this.screen !== 'drive') return;
    this.hudHidden = !this.hudHidden;
    this.applyHudVisibility();
    this.showToast(this.hudHidden ? 'HUD 已隐藏 · 按 H 或胶囊眼睛恢复' : 'HUD 已显示', 1800);
  }
  notifyInterlock() {
    this.showToast('车门未关，不能起步（联锁）', 2200);
  }
  /** 0.8.x B: create/resume AudioContext from the first user gesture; wire sound controls. */
  private installAudio() {
    const unlock = () => { if (this.audio.unlock()) this.syncSound(); };
    this.root.addEventListener('pointerdown', unlock, { passive: true });
    this.audioKeydown = () => unlock();
    window.addEventListener('keydown', this.audioKeydown);
    this.audioClick = (event: Event) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('button, [data-bus-line-row]')) this.audio.click();
    };
    this.root.addEventListener('click', this.audioClick, { passive: true });
    for (const input of this.root.querySelectorAll<HTMLInputElement>('[data-sound]')) {
      const key = input.dataset.sound as 'master' | 'muted' | 'engine' | 'doors' | 'chime' | 'ui';
      const handler = () => {
        if (key === 'muted') this.prefs.soundMuted = input.checked;
        else this.prefs[`sound${key.charAt(0).toUpperCase()}${key.slice(1)}` as 'soundMaster' | 'soundEngine' | 'soundDoors' | 'soundChime' | 'soundUi'] = Number(input.value) / 100;
        this.audio.setPrefs({
          master: this.prefs.soundMaster, muted: this.prefs.soundMuted,
          engine: this.prefs.soundEngine, doors: this.prefs.soundDoors,
          chime: this.prefs.soundChime, ui: this.prefs.soundUi,
        });
        this.persist(); this.syncSound();
      };
      input.oninput = handler; input.onchange = handler;
    }
    this.syncSound();
    (window as unknown as { __CARRICK_BUS_SIM_AUDIO__?: () => unknown }).__CARRICK_BUS_SIM_AUDIO__ = () => this.audio.audit();
  }

  private syncSound() {
    const values: Record<string, number> = {
      master: this.prefs.soundMaster, engine: this.prefs.soundEngine,
      doors: this.prefs.soundDoors, chime: this.prefs.soundChime, ui: this.prefs.soundUi,
    };
    for (const input of this.root.querySelectorAll<HTMLInputElement>('[data-sound]')) {
      const key = input.dataset.sound!;
      if (key === 'muted') input.checked = this.prefs.soundMuted;
      else {
        input.value = String(Math.round((values[key] ?? 0) * 100));
        const out = this.root.querySelector<HTMLElement>(`[data-sound-output="${key}"]`);
        if (out) out.textContent = `${Math.round((values[key] ?? 0) * 100)}%`;
      }
    }
  }

  private audioKeydown!: () => void;
  private audioClick!: (event: Event) => void;

  /** 0.8.4: driving-mode switch is available on the operation bar while moving. */
  toggleMode() {
    if (this.screen !== 'drive') return;
    const next = this.simulation.snapshot().mode === 'auto' ? 'manual' : 'auto';
    this.simulation.setMode(next);
    this.showToast(next === 'manual' ? '已切换为手动驾驶' : '已切换为自动驾驶', 1800);
    this.update(this.simulation.snapshot());
  }
  /** Front/middle leaf toggle from the operation bar; K8 has no rear door. */
  toggleDoor(which: 'front' | 'middle') {
    if (this.screen !== 'drive') return;
    const doors = this.simulation.snapshot().doors;
    const open = (which === 'front' ? doors.frontTarget : doors.middleTarget) === 0;
    const result = this.simulation.operateDoor(which, open ? 'open' : 'close');
    if (!result.ok) {
      const text = result.reason === 'not-at-stop' ? '停稳到站后才能开门'
        : result.reason === 'moving' ? '车未停稳，先停稳再开门'
          : result.reason === 'closing' ? '车门正在动作中' : '车门已是这个状态';
      this.showToast(text, 2200);
    } else {
      this.showToast(`${which === 'front' ? '前门' : '中门'}${open ? '打开中' : '关闭中'}`, 1400);
    }
    this.update(this.simulation.snapshot());
  }
  /** Q / E: same key cancels; left/right are mutually exclusive. */
  turnSignal(direction: 'left' | 'right') {
    if (this.screen !== 'drive') return;
    const current = this.simulation.snapshot().turnSignal;
    const next = current === direction ? 'none' : direction;
    this.simulation.setTurnSignal(next);
    this.showToast(next === 'none' ? '转向灯：关' : next === 'left' ? '转向灯：左' : '转向灯：右', 1400);
    this.update(this.simulation.snapshot());
  }
  /** Operation bar turn cell: none → left → right → none. */
  cycleTurnSignal() {
    if (this.screen !== 'drive') return;
    const next = this.simulation.cycleTurnSignal();
    this.showToast(next === 'none' ? '转向灯：关' : next === 'left' ? '转向灯：左' : '转向灯：右', 1400);
    this.update(this.simulation.snapshot());
  }
  private mapFirst() { return this.stops[0]?.routeDistance ?? 0; }
  private mapTotal() { return this.stops.length > 1 ? this.stops[this.stops.length - 1].routeDistance - this.mapFirst() : 0; }
  /** A single schematic S-curve; the 216×152 panel is for legibility, not geography. */
  private mapPoint(t: number) {
    const clamped = Math.max(0, Math.min(1, t));
    return { x: 12 + 168 * clamped, y: 66 - 48 * clamped + 9 * Math.sin(clamped * Math.PI * 2) };
  }
  private mapCurvePoints(from: number, to: number) {
    const steps = Math.max(2, Math.round(Math.abs(to - from) * 60));
    return Array.from({ length: steps + 1 }, (_, index) => {
      const point = this.mapPoint(from + (to - from) * index / steps);
      return `${point.x.toFixed(1)},${point.y.toFixed(1)}`;
    }).join(' ');
  }
  private updateMinimap(snapshot: BusSnapshot) {
    const total = this.mapTotal();
    const fraction = total > 0 ? Math.max(0, Math.min(1, (snapshot.distance - this.mapFirst()) / total)) : 0;
    this.refs.mapTravelled.setAttribute('points', this.mapCurvePoints(0, fraction));
    const bus = this.mapPoint(fraction);
    for (const dot of [this.refs.mapBus, this.refs.mapBusDot]) {
      dot.setAttribute('cx', bus.x.toFixed(1)); dot.setAttribute('cy', bus.y.toFixed(1));
    }
    this.refs.mapTravelledLabel.textContent = `已行 ${(Math.max(0, snapshot.travelledMeters) / 1000).toFixed(1)} km`;
    this.refs.mapRemainingLabel.textContent = `剩余 ${snapshot.remainingStops} 站`;
  }
  private exitGame() {
    if (this.onExit) this.onExit(); else this.showStart();
  }
  private persist() { savePreferences(this.prefs); }
  private syncSettings() {
    const box = (name: string) => this.root.querySelector<HTMLInputElement>(`[data-pref="${name}"]`);
    const setBox = (name: string, value: boolean) => { const el = box(name); if (el) el.checked = value; };
    setBox('hud-next', this.prefs.hudNext);
    setBox('hud-speed', this.prefs.hudSpeed);
    setBox('hud-remaining', this.prefs.hudRemaining);
    setBox('show-fps', this.prefs.showFps);
    setBox('drag-look', this.prefs.dragLook);
    setBox('arrival-prompt', this.prefs.arrivalPrompt);
    setBox('guide-line', this.prefs.guideLine);
    const range = box('sensitivity');
    if (range) range.value = String(Math.round(this.prefs.sensitivity * 100));
    const output = this.root.querySelector<HTMLOutputElement>('[data-pref-output="sensitivity"]');
    if (output) output.textContent = `${this.prefs.sensitivity.toFixed(1)}×`;
    for (const button of this.root.querySelectorAll<HTMLButtonElement>('[data-pref="default-mode"]')) {
      button.setAttribute('aria-pressed', String(button.dataset.modeValue === this.prefs.defaultMode));
    }
    for (const row of this.root.querySelectorAll<HTMLButtonElement>('[data-bus-quality-option]')) {
      row.setAttribute('aria-pressed', String(row.dataset.busQualityOption === this.scene.getQuality()));
    }
  }
  private applyHudVisibility() {
    const drive = this.screen === 'drive';
    this.refs.imHud.hidden = !drive || this.hudHidden;
    this.refs.imNext.hidden = !drive || this.hudHidden || !this.prefs.hudNext;
    this.refs.imSpeed.hidden = !drive || this.hudHidden || !this.prefs.hudSpeed;
    this.refs.imRemaining.hidden = !drive || this.hudHidden || !this.prefs.hudRemaining;
    this.refs.imFps.hidden = !drive || this.hudHidden || !this.prefs.showFps;
  }
  private cycleView() {
    const views: ViewMode[] = ['follow', 'street', 'overview'];
    const index = views.indexOf(this.currentView);
    const next = views[(index + 1) % views.length];
    this.setView(next);
    this.showToast(`视角：${next === 'follow' ? '跟车' : next === 'street' ? '街旁' : '总览'}`, 1400);
  }
  private selectLine(id: string) {
    const entry = this.lines.find(line => line.id === id) ?? this.lines[0];
    if (!entry) return;
    this.pendingLine = entry.id;
    for (const row of this.root.querySelectorAll<HTMLButtonElement>('[data-bus-line-row]')) {
      const active = row.dataset.busLineRow === entry.id;
      row.setAttribute('aria-pressed', String(active));
      const more = row.querySelector<HTMLElement>('.line-more');
      if (more) more.hidden = !active;
    }
    this.refs.startName.textContent = `${entry.name} ${entry.direction}`;
    this.refs.startSelected.textContent = `${entry.name} ${entry.direction}`;
    this.refs.startSubtitle.textContent = entry.subtitle;
    this.refs.startStops.textContent = String(entry.stops);
    this.refs.startKm.textContent = (entry.sourceDistanceMeters / 1000).toFixed(1);
  }
  private showToast(text: string, ms = 2600, locked = false) {
    if (this.toastTimer) { clearTimeout(this.toastTimer); this.toastTimer = null; }
    this.refs.dock.textContent = text;
    this.refs.dock.hidden = false;
    this.toastLocked = locked;
    this.toastUntil = ms > 0 ? performance.now() + ms : Infinity;
    if (!locked) this.toastTimer = setTimeout(() => { this.refs.dock.hidden = true; this.toastTimer = null; this.toastUntil = 0; }, ms);
  }
  private hideToast() {
    if (this.toastTimer) { clearTimeout(this.toastTimer); this.toastTimer = null; }
    this.toastLocked = false;
    this.toastUntil = 0;
    this.refs.dock.hidden = true;
  }
  private lastRoadText = '';
  private lastRoadWidth = -1;
  private ref<T extends HTMLElement>(name: string) { return this.root.querySelector<T>(`[data-bus="${name}"]`)!; }
  setView(view: ViewMode) {
    this.currentView = view;
    this.scene.setView(view);
    for (const button of this.root.querySelectorAll<HTMLElement>('[data-bus-view]')) button.setAttribute('aria-pressed', String(button.dataset.busView === view));
  }
  setLineBusy(busy: boolean) {
    for (const button of this.root.querySelectorAll<HTMLButtonElement>('[data-bus-line-row], [data-bus="line-start"]')) button.disabled = busy;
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
    const nextLabel = snapshot.nextStop ? snapshot.nextStop.name : '终点已到';
    const nextDistance = snapshot.nextStop ? `${Math.max(0, Math.round(snapshot.nextStop.routeDistance - snapshot.distance))} m` : '';
    this.refs.imNext.textContent = nextLabel;
    this.refs.imNextDistance.textContent = nextDistance;
    this.refs.imSpeed.textContent = String(Math.round(snapshot.speedKmh));
    this.refs.imRemainingStops.textContent = String(snapshot.remainingStops);
    this.refs.imRemainingKm.textContent = (snapshot.remainingMeters / 1000).toFixed(1);
    if (this.screen === 'drive' && this.prefs.arrivalPrompt && snapshot.dwelling && this.lastArrivalStop !== snapshot.currentStop.id) {
      this.lastArrivalStop = snapshot.currentStop.id;
      this.showToast(`到站：${snapshot.currentStop.name}`, 2400);
    }
    if (this.prefs.showFps && this.screen === 'drive' && !this.hudHidden) {
      const now = performance.now();
      if (!this.fpsStamp) this.fpsStamp = now;
      this.fpsFrames += 1;
      if (now - this.fpsStamp >= 500) {
        this.refs.imFps.textContent = `${Math.round(this.fpsFrames * 1000 / (now - this.fpsStamp))} fps`;
        this.fpsFrames = 0;
        this.fpsStamp = now;
      }
    } else {
      this.fpsStamp = 0;
      this.fpsFrames = 0;
    }
    text('mode', snapshot.mode === 'manual' ? '手动' : '自动');
    this.refs.opsModeLabel.textContent = snapshot.mode === 'manual' ? '手动' : '自动';
    this.refs.opsModeButton.setAttribute('aria-pressed', String(snapshot.mode === 'manual'));
    this.refs.opsFrontLabel.textContent = `前门 ${snapshot.doors.frontTarget ? '开' : '关'}`;
    this.refs.opsMiddleLabel.textContent = `中门 ${snapshot.doors.middleTarget ? '开' : '关'}`;
    this.refs.opsFrontButton.setAttribute('aria-pressed', String(snapshot.doors.frontTarget === 1));
    this.refs.opsMiddleButton.setAttribute('aria-pressed', String(snapshot.doors.middleTarget === 1));
    this.refs.opsTurnLabel.textContent = `转向 ${snapshot.turnSignal === 'left' ? '左' : snapshot.turnSignal === 'right' ? '右' : '关'}`;
    this.refs.opsTurnButton.setAttribute('aria-pressed', String(snapshot.turnSignal !== 'none'));
    this.refs.turnLeft.classList.toggle('is-on', snapshot.turnSignal === 'left');
    this.refs.turnRight.classList.toggle('is-on', snapshot.turnSignal === 'right');
    this.updateMinimap(snapshot);
    this.audio.update(snapshot.speedKmh / 3.6, snapshot.doors.state, snapshot.currentStop.id, snapshot.dwelling);
    const pauseEntry = this.lines.find(line => line.id === this.currentLine) ?? this.lines[0];
    if (pauseEntry) {
      this.refs.pauseLine.textContent = `${pauseEntry.name} ${pauseEntry.direction}`;
      this.refs.pauseFoot.textContent = `${pauseEntry.name} · ${pauseEntry.stops} 站 · ${(pauseEntry.sourceDistanceMeters / 1000).toFixed(1)} km`;
    }
    if (snapshot.nextStop) {
      this.refs.pauseNext.textContent = `下一站 ${snapshot.nextStop.name} · ${Math.max(0, Math.round(snapshot.nextStop.routeDistance - snapshot.distance))} m`;
    } else {
      this.refs.pauseNext.textContent = `终点 ${snapshot.currentStop.name}`;
    }
    this.refs.pauseTrip.textContent = `已行驶 ${(Math.max(0, snapshot.travelledMeters) / 1000).toFixed(1)} km · 剩余 ${(snapshot.remainingMeters / 1000).toFixed(1)} km · ${snapshot.remainingStops} 站`;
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
    const pausedMidTrip = !snapshot.running && !snapshot.finished;
    this.hud.dataset.paused = String(pausedMidTrip);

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
    this.refs.manualPad.hidden = this.screen !== 'drive' || snapshot.mode !== 'manual';
    this.refs.constraint.checked = snapshot.signalConstraint;
    if (this.refs.quality.value !== this.scene.getQuality()) this.refs.quality.value = this.scene.getQuality();
    // Notifications are deliberately outside `.im-hud`: H hides the three HUD items but
    // arrival/interlock/pause prompts keep appearing. A timed capsule toast owns the slot
    // until it expires.
    if (this.screen === 'drive' && !this.toastLocked && performance.now() >= this.toastUntil) {
      let prompt = '';
      if (doors.state === 'opening' || doors.state === 'open' || doors.state === 'closing') {
        prompt = doors.state === 'open'
          ? `停站完成：${snapshot.currentStop.name}，车门已打开（${doorPercent}%）；关门后才能起步`
          : `车门动作中（${doorText}）；联锁生效，门未关不能起步`;
      } else if (snapshot.dwelling && snapshot.mode === 'manual') {
        prompt = '到站停稳：按 O 开门（手动模式）';
      } else if (doors.interlock) {
        prompt = '车门未关，禁止起步';
      } else if (snapshot.mode === 'manual') {
        const target = snapshot.nextStop ?? snapshot.currentStop;
        const distance = target.routeDistance - snapshot.distance;
        if (Math.abs(distance) <= 10) prompt = `停靠点：${target.name} · 已进入可开门范围（±10 m），停稳后开门`;
        else if (distance > 10) prompt = `停靠点：${target.name} · 还有 ${Math.round(distance)} m，靠右减速准备进站`;
        else prompt = `已过 ${target.name} 停靠范围，可起步再调或继续到下一站`;
      }
      if (prompt) { if (this.refs.dock.textContent !== prompt) this.refs.dock.textContent = prompt; this.refs.dock.hidden = false; }
      else this.refs.dock.hidden = true;
    }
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
    const remaining = this.refs.imRemainingStops.closest<HTMLElement>('.im-remaining');
    const blockers = [this.refs.imNext, this.refs.imSpeed, remaining, this.refs.imCapsule, this.refs.manualPad, this.refs.dock]
      .filter((element): element is HTMLElement => Boolean(element) && !element!.hidden && element!.getClientRects().length > 0)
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
  dispose() {
    window.removeEventListener('mousemove', this.onWindowMouseMove);
    window.removeEventListener('keydown', this.audioKeydown);
    this.root.removeEventListener('click', this.audioClick);
    document.body.classList.remove('bus-sim-driving');
    if (this.capsuleTimer) clearTimeout(this.capsuleTimer);
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.root.querySelector('.bus-dashboard')?.remove();
  }
}
