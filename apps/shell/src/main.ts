import {
  CATALOG_REVISION,
  GAME_GROUPS,
  GAME_INDEX,
  GAME_LIST_ORDER,
  getGameById,
  refreshCatalog,
  type CatalogIndexEntry,
  type GameInstance,
  type GameMeta,
} from './catalog.js';
export { GAMES } from './catalog.js';
import { assetResolver, prepareRelease, validateGame, ReleaseReloadRequiredError, type PreparedRelease } from './release-loader.js';
import { readPreference, savePreference } from './preferences.js';
import { version as shellVersion } from '../package.json';
import {
  getStoredRecord,
  isDarkTheme,
  isZhLang,
  type GameMenuAction,
  type GameViewport,
} from '@carrick/game-sdk/game';
import type { GameLifecycleState, LifecycleGameHost } from '@carrick/lifecycle';
import { GameCloseGate } from './lifecycle.js';
import { saveStoredRecord } from '@carrick/game-sdk/storage';
import { isPixelMode } from '@carrick/game-sdk/render';
import { normalizeKey } from './ui/keyboard-input.js';
import { guideHasMode, renderGuideMode, renderGuideNoteDisclosure, type GuideMode } from './ui/control-guide.js';
import { GameListRenderer, nextGridIndex, settleArtworkImage } from './ui/catalog-presentation.js';
import { renderLevelGridHTML, type LevelSelectState } from '@carrick/game-sdk/levelselect';

let currentGameName: string | null = null;
let currentGameInstance: GameInstance | null = null;
let currentRelease: GameMeta | null = null;
let currentStyles: (() => void) | undefined;
let currentActions: readonly GameMenuAction[] = [];
let activeHostToken = 0;
let hostSequence = 0;
let currentLifecycle: { state?: GameLifecycleState; inCall: boolean; intent: number } | undefined;
const closeGate = new GameCloseGate();
let loadController: AbortController | undefined;
let pendingGameName: string | null = null;
let previousGameName: string | null = null;
let loadOverlayActive = false;
let libraryOpen = false;
let menuOpen = false;
let helpOpen = false;
let isRunning = false;
let isLoadingGame = false;
let prepareGameToken = 0;
const getCurrentMeta = () => currentRelease ?? getGameById(currentGameName);
let shellOverlayOpen = false;
let gameOverlayOpen = false;
let overlayCaptureOwner: GameInstance | null = null;
let overlayBatchDepth = 0;
let overlaySyncPending = false;
let stageInert = false;
let canvasInert = false;
let helpInert = false;
let actionsInert = false;

const guideSheetQuery = '(max-width: 720px), (max-height: 480px), (pointer: coarse)';
const guideSheetMql = window.matchMedia(guideSheetQuery);
const coarsePointerMql = window.matchMedia('(pointer: coarse)');
const isGuideSheet = () => guideSheetMql.matches
  || (window.visualViewport?.width ?? window.innerWidth) <= 720
  || (window.visualViewport?.height ?? window.innerHeight) <= 480;
let guideModePreference: GuideMode | null = null;
let libraryCategory = 'all';
let previousLibraryQuery = '';
const libraryCards = new GameListRenderer();

// Cached fixed shell element references (resolved once after DOM parse).
const el = {
  gameApp: document.getElementById('gameApp'),
  stage: document.querySelector('main'),
  gameCanvas: document.getElementById('gameCanvas') as HTMLCanvasElement | null,
  loadingOverlay: document.getElementById('loadingOverlay'),
  loadingSpinner: document.getElementById('loadingSpinner'),
  loadingStatus: document.getElementById('loadingStatus'),
  loadError: document.getElementById('loadError'),
  loadErrorMessage: document.getElementById('loadErrorMessage'),
  loadActions: document.getElementById('loadActions'),
  retryLoadBtn: document.getElementById('retryLoadBtn') as HTMLButtonElement | null,
  resumePreviousBtn: document.getElementById('resumePreviousBtn'),
  chooseAnotherBtn: document.getElementById('chooseAnotherBtn'),
  reloadAppBtn: document.getElementById('reloadAppBtn'),
  headerActions: document.querySelector<HTMLElement>('.header-actions'),
  siteBrand: document.getElementById('siteBrand'),
  helpBtn: document.getElementById('helpBtn'),
  overflowBtn: document.getElementById('overflowBtn'),
  shellBackdrop: document.getElementById('shellBackdrop'),
  overflowMenu: document.getElementById('overflowMenu'),
  menuBody: document.querySelector<HTMLElement>('#overflowMenu .menu-body'),
  menuCloseBtn: document.getElementById('menuCloseBtn'),
  gameMenuGroupLabel: document.getElementById('gameMenuGroupLabel'),
  pageMenuGroupLabel: document.getElementById('pageMenuGroupLabel'),
  gamePickerBtn: document.getElementById('gamePickerBtn'),
  pickerMenuLabel: document.getElementById('pickerMenuLabel'),
  pickerCurrentLabel: document.getElementById('pickerCurrentLabel'),
  selectedGameLabel: document.getElementById('selectedGameLabel'),
  pickerShortcut: document.getElementById('pickerShortcut'),
  restartBtn: document.getElementById('restartBtn') as HTMLButtonElement | null,
  demoBtn: document.getElementById('demoBtn') as HTMLButtonElement | null,
  updateGameBtn: document.getElementById('updateGameBtn') as HTMLButtonElement | null,
  currentGameActions: document.getElementById('currentGameActions'),
  statsPanel: document.getElementById('statsPanel'),
  languageMenuLabel: document.getElementById('languageMenuLabel'),
  themeMenuLabel: document.getElementById('themeMenuLabel'),
  menuGameVersion: document.getElementById('menuGameVersion'),
  shellVersion: document.getElementById('shellVersion'),
  guideBackdrop: document.getElementById('guideBackdrop'),
  helpOverlay: document.getElementById('helpOverlay'),
  helpTitle: document.getElementById('helpTitle'),
  helpGameName: document.getElementById('helpGameName'),
  helpGameVersion: document.getElementById('helpGameVersion'),
  helpCloseBtn: document.getElementById('helpCloseBtn'),
  guideBody: document.getElementById('guideBody'),
  guideModes: document.getElementById('guideModes'),
  keyboardPanel: document.getElementById('keyboardPanel'),
  touchHelp: document.getElementById('touchHelp'),
  guideNotes: document.getElementById('guideNotes'),
  gameLibrary: document.getElementById('gameLibrary'),
  libraryBackdrop: document.querySelector<HTMLElement>('[data-library-close]'),
  libraryDialog: document.querySelector<HTMLElement>('.library-dialog'),
  libraryHeadingTitle: document.getElementById('libraryHeadingTitle'),
  librarySummary: document.getElementById('librarySummary'),
  searchInput: document.getElementById('searchInput') as HTMLInputElement | null,
  libraryCloseBtn: document.getElementById('libraryCloseBtn'),
  libraryContent: document.querySelector<HTMLElement>('.library-content'),
  libraryFilters: document.getElementById('libraryFilters'),
  gameList: document.getElementById('gameList'),
  libraryResultCount: document.getElementById('libraryResultCount'),
  libraryKeyboardHints: document.getElementById('libraryKeyboardHints'),
  langButtons: Array.from(document.querySelectorAll<HTMLButtonElement>('.lang-btn')),
  themeButtons: Array.from(document.querySelectorAll<HTMLButtonElement>('.theme-btn')),
  guideModeButtons: Array.from(document.querySelectorAll<HTMLButtonElement>('#guideModes [data-guide-mode]')),
};

let lastPresentationKey = '';
function updatePresentationControls() {
  const zh = isZhLang();
  const key = `${zh ? 1 : 0}:${helpOpen ? 1 : 0}`;
  if (key === lastPresentationKey) return;
  lastPresentationKey = key;
  const brandLabel = `Carrick Games — ${zh ? '选择游戏' : 'Choose a game'}`;
  el.siteBrand?.setAttribute('aria-label', brandLabel);
  el.siteBrand?.setAttribute('title', brandLabel);
  const helpLabel = helpOpen ? (zh ? '收起操作指南' : 'Close controls') : (zh ? '操作指南' : 'Controls');
  el.helpBtn?.setAttribute('aria-label', helpLabel);
  el.helpBtn?.setAttribute('title', `${helpLabel} (?)`);
  if (el.helpTitle) el.helpTitle.textContent = zh ? '操作指南' : 'Controls';
  const closeMenuLabel = zh ? '关闭菜单' : 'Close menu';
  el.menuCloseBtn?.setAttribute('aria-label', closeMenuLabel);
  el.shellBackdrop?.setAttribute('aria-label', closeMenuLabel);
  const closeHelpLabel = zh ? '关闭操作指南' : 'Close controls';
  el.helpCloseBtn?.setAttribute('aria-label', closeHelpLabel);
  el.guideBackdrop?.setAttribute('aria-label', closeHelpLabel);
  el.guideBody?.setAttribute('aria-label', zh ? '游戏操作指南，可滚动' : 'Game controls, scroll to read');
  el.helpCloseBtn?.setAttribute('title', zh ? '关闭 (Esc)' : 'Close (Esc)');
}

function runOverlayBatch(fn: () => void) {
  overlayBatchDepth++;
  try {
    fn();
  } finally {
    overlayBatchDepth--;
    if (overlayBatchDepth === 0 && overlaySyncPending) {
      syncShellOverlayState();
    }
  }
}

function syncShellOverlayState() {
  if (overlayBatchDepth > 0) {
    overlaySyncPending = true;
    return;
  }
  overlaySyncPending = false;
  const open = libraryOpen || menuOpen || helpOpen || loadOverlayActive;
  const canvas = el.gameCanvas;
  if (open && !gameOverlayOpen) {
    overlayCaptureOwner = document.pointerLockElement === canvas ? currentGameInstance : null;
  }
  const nextStageInert = libraryOpen || menuOpen || helpOpen;
  if (el.stage && stageInert !== nextStageInert) {
    el.stage.inert = nextStageInert;
    stageInert = nextStageInert;
  }
  if (canvas && canvasInert !== open) {
    canvas.inert = open;
    canvasInert = open;
  }
  const nextHelpInert = libraryOpen || menuOpen;
  if (el.helpOverlay && helpInert !== nextHelpInert) {
    el.helpOverlay.inert = nextHelpInert;
    helpInert = nextHelpInert;
  }
  if (el.headerActions && actionsInert !== libraryOpen) {
    el.headerActions.inert = libraryOpen;
    actionsInert = libraryOpen;
  }
  // Both protected reading panels keep the shared tools usable for direct switching.
  if (el.helpBtn && el.helpBtn.inert) el.helpBtn.inert = false;
  if (el.siteBrand && el.siteBrand.inert) el.siteBrand.inert = false;
  shellOverlayOpen = open;
  if (open !== gameOverlayOpen) {
    const resumingCapture = !open && isRunning && overlayCaptureOwner === currentGameInstance && !!currentGameInstance;
    if (open) releaseHeldInputs(); else overlayCaptureOwner = null;
    gameOverlayOpen = open;
    currentGameInstance?.setPresentationPaused?.(open);
    currentGameInstance?.onShellOverlayChange?.(open);
    if (open && document.pointerLockElement === canvas) document.exitPointerLock?.();
    // Flush controls on pause and the initial frame on mount. A game that
    // owned capture repaints on its next frame, leaving this user gesture
    // available to closeUiFromUser before an expensive synchronous draw.
    if (!resumingCapture) repaintCurrentFrame();
  }
}

function focusGameSurface() {
  if (gameOverlayOpen) return;
  // Games play immediately on entry, so keyboard focus returns to the canvas.
  el.gameCanvas?.focus({ preventScroll: true });
}

/** Close is the continuation action; no extra Return button or gameplay click. */
function closeUiFromUser(close: () => void, event?: Event) {
  const captureOwner = overlayCaptureOwner;
  close();
  if (gameOverlayOpen) return;
  focusGameSurface();
  // Escape deliberately leaves the cursor free. Only an explicit click/? can
  // restore a capture that this same game owned before opening the overlay.
  const canRecapture = event?.isTrusted && (event.type === 'click' || (event instanceof KeyboardEvent && event.key === '?'));
  if (!canRecapture || !captureOwner || captureOwner !== currentGameInstance || !isRunning) return;
  // Game-owned capture guards must be re-armed, not bypassed with a raw DOM call.
  currentGameInstance.restorePointerCapture?.();
}

// Routing helpers
function getHashGame(): string | null {
  const hash = window.location.hash;
  if (!hash) return null;
  const match = hash.match(/^#\/?([a-z0-9-]+)$/);
  return match ? match[1] : null;
}

function setHashGame(name: string) {
  const target = `#/${name}`;
  if (window.location.hash !== target) {
    // Commit successful play without synthesizing a new navigation intent.
    // Back/forward still emits hashchange; this write must not close newer UI.
    window.history.pushState(null, '', target);
  }
}

function updateActionButton() {
  const zh = isZhLang();
  const restart = el.restartBtn;
  if (restart) {
    const hidden = !currentGameInstance || !isRunning || isLoadingGame;
    if (restart.hidden !== hidden) restart.hidden = hidden;
    const text = zh ? '重新开始' : 'Restart';
    if (restart.textContent !== text) restart.textContent = text;
  }
  const demo = el.demoBtn;
  if (demo) {
    const canDemo = !!currentGameInstance && typeof currentGameInstance.startDemo === 'function' && !isLoadingGame;
    if (demo.hidden !== !canDemo) demo.hidden = !canDemo;
    if (demo.disabled !== !canDemo) demo.disabled = !canDemo;
    const text = zh ? '示例' : 'Demo';
    if (demo.textContent !== text) demo.textContent = text;
  }
}

function updateGameTitle() {
  const zh = isZhLang();
  const meta = getCurrentMeta();
  const label = meta ? (zh ? meta.nameZh : meta.name) : (zh ? '浏览全部游戏' : 'Browse all games');
  if (el.selectedGameLabel && el.selectedGameLabel.textContent !== label) {
    el.selectedGameLabel.textContent = label;
  }
  if (el.pickerCurrentLabel) {
    el.pickerCurrentLabel.hidden = !meta;
    const prefix = zh ? '当前：' : 'Current: ';
    if (el.pickerCurrentLabel.textContent !== prefix) el.pickerCurrentLabel.textContent = prefix;
  }
  if (el.gamePickerBtn) el.gamePickerBtn.title = zh ? '打开游戏库' : 'Open game library';
  if (el.gameCanvas && meta) {
    const gameName = zh ? meta.nameZh : meta.name;
    el.gameCanvas.setAttribute('aria-label', zh ? `${gameName}游戏画布` : `${gameName} game canvas`);
  }
}

// O(1) virtual keyboard keycap highlight index & alias lookup table.
const pressedKeys = new Set<string>();
const vkeyByKey = new Map<string, HTMLElement[]>();
const keyboardAliasMap = new Map<string, string[]>();
let aliasMapRelease: GameMeta | undefined;

function syncKeyboardAliasMap(meta: GameMeta | undefined) {
  if (meta === aliasMapRelease) return;
  aliasMapRelease = meta;
  keyboardAliasMap.clear();
  const panel = meta?.controls.keyboardPanel;
  if (!panel?.length) return;
  for (let i = 0; i < panel.length; i++) {
    const entry = panel[i]!;
    const canonical = normalizeKey(entry.key);
    const register = (raw: string) => {
      const alias = normalizeKey(raw);
      let list = keyboardAliasMap.get(alias);
      if (!list) {
        list = [];
        keyboardAliasMap.set(alias, list);
      }
      if (!list.includes(canonical)) list.push(canonical);
    };
    register(entry.key);
    if (entry.aliases) {
      for (let j = 0; j < entry.aliases.length; j++) register(entry.aliases[j]!);
    }
  }
}

function setVkeyPressed(key: string, pressed: boolean) {
  const elements = vkeyByKey.get(key);
  if (!elements) return;
  for (let i = 0; i < elements.length; i++) {
    elements[i]!.classList.toggle('pressed', pressed);
  }
}

function addPressedKey(key: string) {
  if (pressedKeys.has(key)) return;
  pressedKeys.add(key);
  setVkeyPressed(key, true);
}

function removePressedKey(key: string) {
  if (!pressedKeys.has(key)) return;
  pressedKeys.delete(key);
  setVkeyPressed(key, false);
}

function applyKeyEvent(e: KeyboardEvent, down: boolean) {
  const k = e.key;
  const isSpace = e.code === 'Space';
  const isSingle = k.length === 1;
  const lower = isSingle ? k.toLowerCase() : k;
  if (down && e.repeat && pressedKeys.has(k)) return;
  const apply = down ? addPressedKey : removePressedKey;
  apply(k);
  if (isSpace && k !== ' ') apply(' ');
  if (isSingle && lower !== k) apply(lower);
  if (keyboardAliasMap.size > 0) {
    const mappedA = keyboardAliasMap.get(k);
    if (mappedA) for (let i = 0; i < mappedA.length; i++) apply(mappedA[i]!);
    if (isSingle && lower !== k) {
      const mappedB = keyboardAliasMap.get(lower);
      if (mappedB) for (let i = 0; i < mappedB.length; i++) apply(mappedB[i]!);
    }
    if (isSpace && k !== ' ') {
      const mappedC = keyboardAliasMap.get(' ');
      if (mappedC) for (let i = 0; i < mappedC.length; i++) apply(mappedC[i]!);
    }
  }
}

function releaseHeldInputs() {
  if (pressedKeys.size > 0) {
    const held = Array.from(pressedKeys);
    for (let i = 0; i < held.length; i++) {
      window.dispatchEvent(new KeyboardEvent('keyup', { key: held[i] }));
    }
    for (const k of pressedKeys) setVkeyPressed(k, false);
    pressedKeys.clear();
  }
  for (const button of [0, 1, 2]) window.dispatchEvent(new MouseEvent('mouseup', { button }));
  // Some engines (WPE WebKit) expose TouchEvent yet throw when constructing
  // one; releasing held touches is best-effort and must never break a load.
  try {
    if (typeof TouchEvent !== 'undefined') el.gameCanvas?.dispatchEvent(new TouchEvent('touchcancel', { changedTouches: [] }));
  } catch {
    // best-effort only
  }
}

function getLevelSelectState(telemetryOnly = false): LevelSelectState | null {
  if (!currentGameInstance) return null;
  const telemetry = currentGameInstance.getFrameTelemetry();
  if (telemetry?.levelSelect) return telemetry.levelSelect;
  if (telemetryOnly) return null;
  return currentGameInstance.getShellSnapshot().levelSelect ?? null;
}

let lastStatsHasLevel = false;
let lastLevelCur = -1;
let lastLevelBest = -1;
let lastLevelUnlocked = -1;
let lastLevelSel = -1;
let lastLevelState = '';
let lastLevelZh: boolean | null = null;

function renderStats(lsInput?: LevelSelectState | null) {
  const container = el.statsPanel;
  if (!container) return;
  const ls = lsInput !== undefined ? lsInput : getLevelSelectState();
  if (!ls) {
    if (lastStatsHasLevel || !container.hidden) {
      container.hidden = true;
      container.replaceChildren();
      lastStatsHasLevel = false;
      lastLevelCur = -1;
      lastLevelState = '';
    }
    return;
  }

  const zh = isZhLang();
  if (
    lastStatsHasLevel
    && lastLevelCur === ls.currentLevel
    && lastLevelBest === ls.bestLevel
    && lastLevelUnlocked === ls.unlockedLevel
    && lastLevelSel === ls.selectedLevel
    && lastLevelState === ls.gameState
    && lastLevelZh === zh
  ) {
    return;
  }
  lastStatsHasLevel = true;
  lastLevelCur = ls.currentLevel;
  lastLevelBest = ls.bestLevel;
  lastLevelUnlocked = ls.unlockedLevel;
  lastLevelSel = ls.selectedLevel;
  lastLevelState = ls.gameState;
  lastLevelZh = zh;

  const driving = ls.gameState === 'playing' || ls.gameState === 'demo';
  const current = ls.currentLevel + 1;
  const selected = ls.selectedLevel + 1;
  container.hidden = false;
  container.innerHTML = `
    <details class="level-picker">
      <summary>
        <span>${zh ? '关卡' : 'Level'} ${driving ? current : selected}</span>
        <span class="level-picker-meta">${zh ? '最佳' : 'Best'} ${ls.bestLevel}</span>
      </summary>
      <div class="level-picker-grid">${renderLevelGridHTML(ls, ls.selectedLevel, zh)}</div>
    </details>
  `;
}

function updateLiveScoreDisplay(telemetryOnly = false) {
  const ls = getLevelSelectState(telemetryOnly);
  if (!ls) return;
  if (
    !lastStatsHasLevel
    || lastLevelCur !== ls.currentLevel
    || lastLevelBest !== ls.bestLevel
    || lastLevelUnlocked !== ls.unlockedLevel
    || lastLevelSel !== ls.selectedLevel
    || lastLevelState !== ls.gameState
  ) {
    renderStats(ls);
  }
}

function setLoadingOverlay(active: boolean) {
  loadOverlayActive = active;
  if (el.loadingOverlay) {
    el.loadingOverlay.classList.toggle('active', active);
    el.loadingOverlay.setAttribute('aria-busy', String(active && isLoadingGame));
  }
  syncShellOverlayState();
}

function updateRecoveryButton(closing = false) {
  const recovery = el.resumePreviousBtn;
  if (!recovery) return;
  const hidden = closing || el.loadActions?.hidden !== false || (!currentGameInstance && !previousGameName);
  if (recovery.hidden !== hidden) recovery.hidden = hidden;
  if (hidden) return;
  const zh = isZhLang();
  const label = currentGameInstance
    ? isRunning ? (zh ? '继续之前的游戏' : 'Resume previous game')
      : (zh ? '返回当前游戏' : 'Return to current game')
    : (zh ? '重新打开之前的游戏' : 'Restart previous game');
  if (recovery.textContent !== label) recovery.textContent = label;
}

function showLoadActions(mode: 'slow' | 'error' | 'closing' | null, reloadRequired = false) {
  if (el.loadActions) el.loadActions.hidden = !mode;
  updateRecoveryButton(mode === 'closing');
  if (!mode) return;
  const zh = isZhLang();
  if (el.retryLoadBtn) {
    el.retryLoadBtn.hidden = mode === 'slow';
    el.retryLoadBtn.textContent = zh ? '重试' : 'Retry';
    el.retryLoadBtn.disabled = reloadRequired || mode === 'closing';
  }
  if (el.chooseAnotherBtn) el.chooseAnotherBtn.textContent = zh ? '选择其他游戏' : 'Choose another game';
  if (el.reloadAppBtn) el.reloadAppBtn.textContent = zh ? '重新加载页面' : 'Reload application';
}

function setLoadError(message: string | null, reloadRequired = false) {
  // A newer discovery/preflight may clear its own error, but cannot hide the
  // still-unacknowledged close or its navigation/reload escape paths.
  const closing = message === null && closeGate.isClosing;
  if (closing) message = closingGameMessage();
  const hasMessage = message != null;
  if (el.loadError) el.loadError.hidden = !hasMessage;
  if (el.loadingSpinner) el.loadingSpinner.hidden = hasMessage;
  if (el.loadErrorMessage) el.loadErrorMessage.textContent = message ?? '';
  showLoadActions(closing ? 'closing' : hasMessage ? 'error' : null, reloadRequired);
  if (message && el.loadingStatus?.firstChild) el.loadingStatus.replaceChildren();
}

/** Live state marker for automated checks; not part of the game API. */
function setGameRunningFlag(running: boolean) {
  el.gameCanvas?.setAttribute('data-game-running', String(running));
}

let scorePollTimer: number | null = null;

function startScorePolling() {
  stopScorePolling();
  const ls = getLevelSelectState(true);
  if (!ls) return;
  updateLiveScoreDisplay(true);
  // Poll at low frequency only for games that actually publish frame-level telemetry,
  // avoiding a permanent 60fps requestAnimationFrame loop in the shell.
  const poll = () => {
    scorePollTimer = null;
    if (!currentGameInstance || !isRunning) return;
    updateLiveScoreDisplay(true);
    scorePollTimer = window.setTimeout(poll, 250);
  };
  scorePollTimer = window.setTimeout(poll, 250);
}

function stopScorePolling() {
  if (scorePollTimer != null) {
    window.clearTimeout(scorePollTimer);
    scorePollTimer = null;
  }
}

let lastKeyboardRenderKey = '';

function rebuildVkeyIndex() {
  vkeyByKey.clear();
  const panel = el.keyboardPanel;
  if (!panel) return;
  const nodes = panel.querySelectorAll<HTMLElement>('.vkey');
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i]!;
    const key = node.getAttribute('data-key') || '';
    let bucket = vkeyByKey.get(key);
    if (!bucket) {
      bucket = [];
      vkeyByKey.set(key, bucket);
    }
    bucket.push(node);
    if (pressedKeys.has(key)) node.classList.add('pressed');
  }
}

function renderKeyboard() {
  const container = el.keyboardPanel;
  if (!container) return;
  // Help describes the pinned running release, never a newer catalog candidate.
  const meta = getCurrentMeta();
  const zh = isZhLang();
  if (!meta) {
    const key = `empty:${zh ? 1 : 0}`;
    if (key === lastKeyboardRenderKey) return;
    lastKeyboardRenderKey = key;
    vkeyByKey.clear();
    container.hidden = false;
    container.innerHTML = `<p class="guide-section-notes">${zh ? '选择游戏后，这里会显示操作说明。' : 'Choose a game to see its controls.'}</p>`;
    if (el.touchHelp) el.touchHelp.textContent = '';
    if (el.guideNotes) el.guideNotes.textContent = '';
    if (el.helpGameName) el.helpGameName.textContent = '';
    if (el.guideModes) el.guideModes.hidden = true;
    return;
  }
  const preferred = guideModePreference ?? (coarsePointerMql.matches ? 'touch' : 'keyboard');
  const keyboardAvailable = guideHasMode(meta.controls, 'keyboard');
  const touchAvailable = guideHasMode(meta.controls, 'touch');
  const mode = guideHasMode(meta.controls, preferred) ? preferred : touchAvailable ? 'touch' : 'keyboard';
  const renderKey = `${meta.entry}|${zh ? 1 : 0}|${mode}`;
  if (renderKey === lastKeyboardRenderKey) return;
  lastKeyboardRenderKey = renderKey;
  if (el.helpOverlay) el.helpOverlay.dataset.inputMode = mode;
  container.innerHTML = renderGuideMode(meta.controls, zh, 'keyboard');
  container.hidden = mode !== 'keyboard';
  rebuildVkeyIndex();
  if (el.touchHelp) {
    el.touchHelp.innerHTML = renderGuideMode(meta.controls, zh, 'touch');
    el.touchHelp.hidden = mode !== 'touch';
  }
  if (el.guideNotes) el.guideNotes.innerHTML = renderGuideNoteDisclosure(meta.controls, zh, mode);
  if (el.guideModes) {
    el.guideModes.hidden = !(keyboardAvailable && touchAvailable);
    el.guideModes.setAttribute('aria-label', zh ? '操作方式' : 'Input method');
    for (let i = 0; i < el.guideModeButtons.length; i++) {
      const button = el.guideModeButtons[i]!;
      const keyboard = button.dataset.guideMode === 'keyboard';
      button.textContent = keyboard ? (zh ? '键盘与鼠标' : 'Keyboard & mouse') : (zh ? '触屏' : 'Touch');
      button.setAttribute('aria-pressed', String(button.dataset.guideMode === mode));
    }
  }
  if (el.helpGameName) el.helpGameName.textContent = zh ? meta.nameZh : meta.name;
}

function renderControls() {
  renderStats();
  renderKeyboard();
  renderGameActions();
}

// The shell reports host geometry only. Renderer details and QA commands live
// with their game, so a pinned shell never reaches into a newer game's internals.
(window as unknown as { __GAME_VIEWPORT_DEBUG__?: unknown }).__GAME_VIEWPORT_DEBUG__ = {
  info() {
    const canvas = el.gameCanvas;
    if (!currentGameInstance || !canvas) return null;
    return {
      ...currentGameInstance.getDiagnostics?.(),
      id: currentGameName,
      width: Number(canvas.dataset.logicalWidth),
      height: Number(canvas.dataset.logicalHeight),
      shellOverlayOpen,
    };
  },
};

function saveRecord(gameId: string, score: number) {
  saveStoredRecord(gameId, score);
}

function createGameHost(meta: GameMeta, canvas: HTMLCanvasElement, token: number): LifecycleGameHost {
  const ownsHost = () => activeHostToken === token;
  const lifecycle = currentLifecycle!;
  return {
    lifecycle: {
      protocol: 'carrick-game-lifecycle', version: 1, awaitsDestroy: true,
      report(state) {
        if (!ownsHost() || lifecycle.state === 'failed' || !['loading', 'running', 'stopped', 'failed'].includes(state)) return;
        lifecycle.state = state;
        isRunning = state === 'running';
        setGameRunningFlag(isRunning);
        if (!isRunning) stopScorePolling();
        // create/prepare/start/restart may report synchronously. Their caller
        // checks the result rather than later blindly declaring success.
        if (state === 'failed' && !lifecycle.inCall) void failCurrentGame(new Error('Game reported lifecycle failure'));
        else if (!lifecycle.inCall) {
          rememberRunningGame();
          updateLifecyclePresentation();
          updateActionButton();
          if (isRunning) startScorePolling();
        }
      },
    },
    canvas,
    logicalWidth: meta.canvasSize.width,
    logicalHeight: meta.canvasSize.height,
    assetUrl: assetResolver(meta),
    isDarkTheme,
    isZhLang,
    isPixelMode,
    getRecord: getStoredRecord,
    reportScore(score) {
      if (!ownsHost()) return;
      saveRecord(meta.id, score);
      window.dispatchEvent(new CustomEvent('carrick:score', { detail: score }));
      renderStats();
    },
    requestShellRender: () => { if (ownsHost()) renderControls(); },
    presentation: {
      openControls: () => { if (ownsHost()) setHelpOpen(true); },
      isControlsOpen: () => ownsHost() && helpOpen,
      setActions(actions) {
        if (!ownsHost()) return;
        currentActions = actions.filter(action => action && typeof action.id === 'string' && typeof action.label === 'string' && typeof action.labelZh === 'string' && typeof action.run === 'function').slice(0, 16);
        renderGameActions();
      },
    },
  };
}

let shellVersionRendered = false;

function renderGameActions() {
  const zh = isZhLang();
  const container = el.currentGameActions;
  if (container) {
    const focusedAction = menuOpen && document.activeElement instanceof HTMLElement && container.contains(document.activeElement)
      ? document.activeElement.dataset.actionId : undefined;
    if (currentActions.length === 0) {
      if (container.firstChild) container.replaceChildren();
      container.hidden = true;
    } else {
      const frag = document.createDocumentFragment();
      const owner = activeHostToken;
      let restoreButton: HTMLButtonElement | undefined;
      for (let i = 0; i < currentActions.length; i++) {
        const action = currentActions[i]!;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'menu-action';
        button.dataset.actionId = action.id;
        const label = zh ? action.labelZh : action.label;
        button.textContent = label;
        button.setAttribute('aria-label', label);
        button.disabled = !!action.disabled || isLoadingGame;
        if (action.checked !== undefined) button.setAttribute('aria-pressed', String(action.checked));
        button.addEventListener('click', () => {
          if (owner !== activeHostToken || button.disabled) return;
          // Opening a game-owned panel must not briefly re-capture the pointer.
          if (action.checked === undefined) setOverflowOpen(false);
          try {
            if (currentLifecycle) currentLifecycle.inCall = true;
            action.run();
            checkLifecycleReport();
            if (currentLifecycle) currentLifecycle.inCall = false;
            rememberRunningGame();
            updateLifecyclePresentation();
            updateActionButton();
            if (isRunning) startScorePolling();
            renderGameActions();
          } catch (error) { if (owner === activeHostToken) void failCurrentGame(error); }
        });
        if (focusedAction && action.id === focusedAction && !button.disabled) restoreButton = button;
        frag.appendChild(button);
      }
      container.replaceChildren(frag);
      container.hidden = false;
      restoreButton?.focus({ preventScroll: true });
    }
  }
  const versionText = currentRelease ? `v${currentRelease.version}` : '';
  const versionHidden = !currentRelease;
  if (el.menuGameVersion) {
    if (el.menuGameVersion.textContent !== versionText) el.menuGameVersion.textContent = versionText;
    if (el.menuGameVersion.hidden !== versionHidden) el.menuGameVersion.hidden = versionHidden;
  }
  if (el.helpGameVersion) {
    if (el.helpGameVersion.textContent !== versionText) el.helpGameVersion.textContent = versionText;
    if (el.helpGameVersion.hidden !== versionHidden) el.helpGameVersion.hidden = versionHidden;
  }
  if (!shellVersionRendered && el.shellVersion) {
    el.shellVersion.textContent = `Carrick Games ${shellVersion}`;
    el.shellVersion.hidden = false;
    shellVersionRendered = true;
  }
  const update = el.updateGameBtn;
  const latest = getGameById(currentGameName);
  if (update) {
    const hideUpdate = !currentRelease || !latest || latest.entry === currentRelease.entry;
    if (update.hidden !== hideUpdate) update.hidden = hideUpdate;
    if (update.disabled !== isLoadingGame) update.disabled = isLoadingGame;
    if (latest) {
      const updateText = zh ? `更新到 v${latest.version}（重新开始）` : `Update to v${latest.version} (restart)`;
      if (update.textContent !== updateText) update.textContent = updateText;
    }
  }
}

function closingGameMessage() {
  return isZhLang()
    ? '正在关闭之前的游戏，保存尚未确认。仍可选择其他游戏或重新加载页面。'
    : 'Closing the previous game; saving is not confirmed yet. You can choose another game or reload.';
}

function discardCurrentGame(): Promise<void> {
  const instance = currentGameInstance;
  const styles = currentStyles;
  const hadActive = !!(instance || styles || currentGameName !== null);
  // Revoke ownership synchronously, before calling any game code. Only the
  // captured instance/style lease may be touched by the eventual completion.
  activeHostToken = -1;
  currentLifecycle = undefined;
  currentGameInstance = null;
  currentGameName = null;
  currentRelease = null;
  currentStyles = undefined;
  currentActions = [];
  overlayCaptureOwner = null;
  isRunning = false;
  syncKeyboardAliasMap(undefined);
  stopScorePolling();
  setGameRunningFlag(false);
  if (hadActive) releaseHeldInputs();
  if (document.pointerLockElement === el.gameCanvas) document.exitPointerLock?.();
  const closed = closeGate.close(instance, styles);
  // Only show the closing banner when an async destroy is actually still pending.
  if ((instance || styles) && closeGate.isClosing) setLoadError(null);
  if (hadActive) updateLifecyclePresentation();
  return closed;
}

function checkLifecycleReport() {
  if (currentLifecycle?.state === 'failed') throw new Error('Game reported lifecycle failure');
}

function updateLifecyclePresentation() {
  updateRecoveryButton(closeGate.isClosing);
  // O(1) fast path: patch only the previous and next current cards in place.
  if (libraryCards.patchCurrent(currentGameName, isZhLang(), isRunning)) return;
  renderGameList(el.searchInput?.value || '');
}

function finishGameCall() {
  checkLifecycleReport();
  if (currentLifecycle) currentLifecycle.inCall = false;
  // No report is the legacy API-1 synchronous start contract. Once a game
  // reports, only its explicit running receipt can set the live marker.
  isRunning = currentLifecycle?.state === undefined || currentLifecycle.state === 'running';
  setGameRunningFlag(isRunning);
  updateLifecyclePresentation();
}

let lastRememberedGame = '';
function rememberRunningGame() {
  if (isRunning && currentGameName && currentGameName !== lastRememberedGame) {
    lastRememberedGame = currentGameName;
    savePreference('cg-last-game', currentGameName);
  }
}

function cancelPendingLoad() {
  ++prepareGameToken;
  loadController?.abort();
  loadController = undefined;
  pendingGameName = null;
  isLoadingGame = false;
  setLoadError(null);
  setLoadingOverlay(false);
  updateActionButton();
  renderGameActions();
}

export async function prepareGame(name: string, preserveUi = false, closeSinceIntent = closeGate.checkpoint()): Promise<boolean> {
  const token = ++prepareGameToken;
  loadController?.abort();
  const controller = new AbortController();
  loadController = controller;
  pendingGameName = name;
  isLoadingGame = true;
  const meta = getGameById(name);
  // Start module & stylesheet network preflight immediately before DOM updates.
  const preflight = meta ? prepareRelease(meta, controller.signal) : undefined;
  runOverlayBatch(() => {
    setLoadingOverlay(true);
    if (!preserveUi && helpOpen) setHelpOpen(false, false);
  });
  setLoadError(null);
  updateActionButton();
  renderGameActions();
  const zh = isZhLang();
  const title = meta ? (zh ? meta.nameZh : meta.name) : name;
  const status = el.loadingStatus;
  if (status) status.textContent = zh ? `正在加载 ${title}…` : `Loading ${title}…`;
  let prepared: PreparedRelease | undefined;
  let mountedHostToken: number | undefined;
  let awaitingClose = false;
  const slow = window.setTimeout(() => {
    if (token !== prepareGameToken || !isLoadingGame || closeGate.isClosing) return;
    if (status) status.textContent = isZhLang() ? `仍在加载 ${title}…` : `Still loading ${title}…`;
    showLoadActions('slow');
  }, 5000);
  try {
    if (!meta || !preflight) throw new Error('Game is not available in the current catalog');
    // The old simulation remains paused and intact until the complete ESM/CSS preflight succeeds.
    prepared = await preflight;
    if (token !== prepareGameToken) return false;
    window.clearTimeout(slow);
    previousGameName = currentGameName ?? previousGameName;
    awaitingClose = true;
    await discardCurrentGame();
    await closeSinceIntent();
    awaitingClose = false;
    if (token !== prepareGameToken) return false;
    if (controller.signal.aborted) throw new DOMException('Cancelled', 'AbortError');
    setLoadError(null);
    const canvas = el.gameCanvas!;
    canvas.tabIndex = 0;
    canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    delete canvas.dataset.parkingState;
    canvas.dataset.gameId = meta.id;
    canvas.dataset.gameVersion = meta.version;
    canvas.dataset.gameRevision = meta.revision;
    canvas.dataset.gameAssetBase = meta.assetBase;
    activeHostToken = mountedHostToken = ++hostSequence;
    currentLifecycle = { inCall: true, intent: token };
    currentRelease = meta;
    currentGameName = name;
    currentStyles = prepared.releaseStyles;
    syncKeyboardAliasMap(meta);
    const module = prepared.module;
    prepared = undefined; // Ownership transferred to this host, not the load intent.
    const next = validateGame(module.create(createGameHost(meta, canvas, mountedHostToken)));
    currentGameInstance = next;
    checkLifecycleReport();
    next.prepare();
    checkLifecycleReport();
    resetViewportFitCache();
    fitGameCanvas();
    next.setPresentationPaused?.(gameOverlayOpen);
    next.onShellOverlayChange?.(gameOverlayOpen);
    checkLifecycleReport();
    next.start();
    finishGameCall();
    if (token !== prepareGameToken) {
      if (activeHostToken === mountedHostToken) await discardCurrentGame();
      return false;
    }
    isLoadingGame = false;
    pendingGameName = null;
    rememberRunningGame();
    setLoadingOverlay(false);
    if (isRunning) startScorePolling();
    updateActionButton();
    updateGameTitle();
    renderControls();
    fitGameCanvas();
    focusGameSurface();
    return true;
  } catch (error) {
    // A failed partial mount is ours to retire even if game code synchronously
    // issued a newer intent. Never dispose an unrelated current host.
    if (mountedHostToken !== undefined && activeHostToken === mountedHostToken) {
      try { await discardCurrentGame(); } catch (cleanupError) { console.error('Game cleanup failed', cleanupError); }
    }
    if (token !== prepareGameToken) return false;
    isLoadingGame = false;
    const unavailable = !meta;
    const reloadRequired = error instanceof ReleaseReloadRequiredError;
    const isZh = isZhLang();
    setLoadError(awaitingClose
      ? (isZh ? '游戏关闭失败，保存尚未确认。可以选择其他游戏或重新加载页面。' : 'The game could not close; saving is not confirmed. Choose another game or reload.')
      : reloadRequired
      ? (isZh ? '浏览器未能恢复此游戏资源。请重新加载页面，或返回之前的游戏。' : 'The browser could not recover this game resource. Reload the application or return to your previous game.')
      : isZh
        ? (unavailable ? '此游戏暂不可用，请选择其他游戏。' : '游戏加载失败，可以重试或选择其他游戏。')
        : (unavailable ? 'This game is unavailable. Please choose another game.' : 'The game could not load. Retry or choose another game.'), reloadRequired);
    setLoadingOverlay(true);
    updateActionButton();
    renderGameActions();
    console.error('Game load failed:', error);
    return false;
  } finally {
    prepared?.releaseStyles();
    window.clearTimeout(slow);
    if (loadController === controller) loadController = undefined;
  }
}

/** Viewport ownership belongs to the app; no shell controls reserve game space. */
let lastRootW = -1;
let lastRootH = -1;
let lastRootL = Number.NaN;
let lastRootT = Number.NaN;
let lastSafeW = -1;
let lastSafeH = -1;
let cachedSafeTop = 0;
let cachedSafeRight = 0;
let cachedSafeBottom = 0;
let cachedSafeLeft = 0;

let fitGameId: string | null = null;
let fitW = -1;
let fitH = -1;
let fitDpr = -1;
let fitST = -1;
let fitSR = -1;
let fitSB = -1;
let fitSL = -1;
let fitLogicalW = -1;
let fitLogicalH = -1;

function resetViewportFitCache() {
  fitGameId = null;
  fitW = -1;
}

function fitGameCanvas() {
  const root = el.gameApp;
  const canvas = el.gameCanvas;
  if (!root || !canvas) return;
  // Browser chrome fullscreen (F11) is just another viewport resize.
  const visual = window.visualViewport;
  const width = visual?.width ?? window.innerWidth;
  const height = visual?.height ?? window.innerHeight;
  if (!(width > 0 && height > 0)) return;
  const offsetLeft = visual?.offsetLeft ?? 0;
  const offsetTop = visual?.offsetTop ?? 0;

  const meta = getCurrentMeta();
  // Read safe-area CSS custom properties BEFORE mutating root geometry to avoid forced reflow,
  // and skip entirely when no game is mounted yet.
  if (currentGameInstance && meta && (width !== lastSafeW || height !== lastSafeH)) {
    const style = getComputedStyle(root);
    cachedSafeTop = Math.max(0, parseFloat(style.getPropertyValue('--safe-top')) || 0);
    cachedSafeRight = Math.max(0, parseFloat(style.getPropertyValue('--safe-right')) || 0);
    cachedSafeBottom = Math.max(0, parseFloat(style.getPropertyValue('--safe-bottom')) || 0);
    cachedSafeLeft = Math.max(0, parseFloat(style.getPropertyValue('--safe-left')) || 0);
    lastSafeW = width;
    lastSafeH = height;
  }

  if (width !== lastRootW) { root.style.width = `${width}px`; lastRootW = width; }
  if (height !== lastRootH) { root.style.height = `${height}px`; lastRootH = height; }
  if (offsetLeft !== lastRootL) { root.style.left = `${offsetLeft}px`; lastRootL = offsetLeft; }
  if (offsetTop !== lastRootT) { root.style.top = `${offsetTop}px`; lastRootT = offsetTop; }

  if (!currentGameInstance || !meta) return;
  const dpr = window.devicePixelRatio || 1;
  if (
    fitGameId === currentGameName
    && fitW === width && fitH === height && fitDpr === dpr
    && fitST === cachedSafeTop && fitSR === cachedSafeRight
    && fitSB === cachedSafeBottom && fitSL === cachedSafeLeft
    && fitLogicalW === meta.canvasSize.width && fitLogicalH === meta.canvasSize.height
  ) {
    return;
  }
  fitGameId = currentGameName;
  fitW = width; fitH = height; fitDpr = dpr;
  fitST = cachedSafeTop; fitSR = cachedSafeRight; fitSB = cachedSafeBottom; fitSL = cachedSafeLeft;
  fitLogicalW = meta.canvasSize.width; fitLogicalH = meta.canvasSize.height;
  const viewport: GameViewport = {
    width, height, dpr,
    safeArea: { top: cachedSafeTop, right: cachedSafeRight, bottom: cachedSafeBottom, left: cachedSafeLeft },
  };
  if (currentGameInstance.setViewport) currentGameInstance.setViewport(viewport);
  else currentGameInstance.setDisplayScale?.(Math.min(width, height * meta.canvasSize.width / meta.canvasSize.height));
}

function scheduleViewportFit() {
  if (fitCanvasScheduled) return;
  fitCanvasScheduled = true;
  requestAnimationFrame(() => { fitCanvasScheduled = false; fitGameCanvas(); });
}

async function failCurrentGame(error: unknown): Promise<void> {
  const failedName = currentGameName;
  // A live instance can fail while a newer selection is preflighting. Revoke
  // that instance, but do not cancel the player's already newer selection.
  // null is a real default-route target during discovery, not absence of intent.
  const selecting = isLoadingGame && prepareGameToken !== currentLifecycle?.intent;
  const token = selecting ? prepareGameToken : ++prepareGameToken;
  if (!selecting) {
    loadController?.abort();
    loadController = undefined;
    pendingGameName = failedName;
  }
  previousGameName = failedName ?? previousGameName;
  const closed = discardCurrentGame();
  if (!selecting) {
    runOverlayBatch(() => {
      if (menuOpen) setOverflowOpen(false);
      if (helpOpen) setHelpOpen(false, false);
      if (libraryOpen) setGameLibraryOpen(false, false);
      isLoadingGame = false;
      setLoadError(isZhLang()
        ? '游戏操作未能完成。可以重新打开游戏，或选择其他游戏。'
        : 'The game action could not finish. Restart the game or choose another game.');
      setLoadingOverlay(true);
    });
    updateActionButton();
    renderControls();
  }
  console.error('Game action failed', error);
  try { await closed; }
  catch (cleanupError) {
    console.error('Game cleanup failed', cleanupError);
    if (token !== prepareGameToken) return;
    setLoadError(isZhLang()
      ? '游戏关闭失败，保存尚未确认。可以选择其他游戏或重新加载页面。'
      : 'The game could not close; saving is not confirmed. Choose another game or reload.');
    setLoadingOverlay(true);
  }
}

function startPreparedGame() {
  if (!currentGameInstance || isLoadingGame) return;
  try {
    if (currentLifecycle) currentLifecycle.inCall = true;
    if (isRunning) {
      currentGameInstance.restart();
    } else {
      currentGameInstance.start();
    }
    finishGameCall();
    rememberRunningGame();
    updateActionButton();
    if (isRunning) startScorePolling();
  } catch (error) {
    void failCurrentGame(error);
  }
}

function startDemoForCurrentGame() {
  if (!currentGameInstance || isLoadingGame) return;
  const demoStarter = currentGameInstance.startDemo;
  if (typeof demoStarter !== 'function') return;
  try {
    if (currentLifecycle) currentLifecycle.inCall = true;
    demoStarter.call(currentGameInstance);
    finishGameCall();
    rememberRunningGame();
    updateActionButton();
    if (isRunning) startScorePolling();
  } catch (error) {
    void failCurrentGame(error);
  }
}

export async function loadGame(name: string, replace = false, preserveUi = false, closeSinceIntent = closeGate.checkpoint()) {
  if (!replace && name === currentGameName && currentGameInstance) {
    cancelPendingLoad();
    closeGameLibrary();
    focusGameSurface();
    return;
  }
  let preparing!: Promise<boolean>;
  runOverlayBatch(() => {
    if (!preserveUi && libraryOpen) setGameLibraryOpen(false, false);
    preparing = prepareGame(name, preserveUi, closeSinceIntent);
  });
  const intent = prepareGameToken;
  if (await preparing && intent === prepareGameToken) {
    setHashGame(name);
    focusGameSurface();
  }
}

/** Refresh discovery in the background without replacing the running release. */
async function refreshLibraryCatalog() {
  const beforeRevision = CATALOG_REVISION;
  try {
    await refreshCatalog();
    if (CATALOG_REVISION !== beforeRevision) {
      libraryCards.prunePool(new Set(GAME_LIST_ORDER));
      renderGameActions();
      if (libraryOpen) {
        renderGameList(el.searchInput?.value || '');
      }
    }
  } catch (error) {
    // Discovery is optional while cached entries remain usable; never turn it into a game failure.
    console.warn('Could not refresh the game library; keeping cached entries.', error);
  }
}

function setGameLibraryOpen(open: boolean, restoreFocus = true) {
  const library = el.gameLibrary;
  const trigger = el.gamePickerBtn;
  if (!library || !trigger) return;
  if (libraryOpen === open) return;
  libraryOpen = open;
  library.classList.toggle('open', open);
  trigger.setAttribute('aria-expanded', String(open));
  el.siteBrand?.setAttribute('aria-expanded', String(open));
  if (open) {
    runOverlayBatch(() => {
      if (helpOpen) setHelpOpen(false, false);
      if (menuOpen) setOverflowOpen(false);
      library.setAttribute('aria-hidden', 'false');
      syncShellOverlayState();
    });
    renderGameList(el.searchInput?.value || '');
    // Keep the full touch grid visible: focusing search would open the phone's
    // software keyboard before the player has chosen to type.
    const focusTarget = coarsePointerMql.matches ? el.libraryDialog : el.searchInput;
    focusTarget?.focus({ preventScroll: true });
    void refreshLibraryCatalog();
  } else {
    library.setAttribute('aria-hidden', 'true');
    syncShellOverlayState();
    if (restoreFocus) focusGameSurface();
  }
}

function closeGameLibrary() {
  setGameLibraryOpen(false);
}

/** Reveal focused panel controls without scrolling or refitting the game viewport. */
function focusOverlayTarget(target: HTMLElement | undefined, scroller: HTMLElement | null) {
  if (!target) return;
  target.focus({ preventScroll: true });
  if (!scroller?.contains(target) || target === scroller) return;
  const bounds = scroller.getBoundingClientRect();
  const item = target.getBoundingClientRect();
  if (item.top < bounds.top) scroller.scrollTop += item.top - bounds.top;
  else if (item.bottom > bounds.bottom) scroller.scrollTop += item.bottom - bounds.bottom;
}

function setOverflowOpen(open: boolean) {
  const menu = el.overflowMenu;
  const trigger = el.overflowBtn;
  if (!menu || !trigger) return;
  if (menuOpen === open) return;
  const hadFocus = menuOpen && menu.contains(document.activeElement);
  menuOpen = open;
  menu.hidden = !open;
  const presentation = isGuideSheet() ? 'sheet' : 'reference';
  if (menu.dataset.presentation !== presentation) menu.dataset.presentation = presentation;
  if (open) menu.setAttribute('aria-owns', 'siteBrand helpBtn overflowBtn');
  else menu.removeAttribute('aria-owns');
  if (el.shellBackdrop) el.shellBackdrop.hidden = !open;
  trigger.setAttribute('aria-expanded', String(open));
  runOverlayBatch(() => {
    if (open && helpOpen) setHelpOpen(false, false);
    syncShellOverlayState();
  });
  if (open) {
    updateLiveScoreDisplay();
    el.gamePickerBtn?.focus({ preventScroll: true });
  } else if (hadFocus) {
    focusGameSurface();
  }
}

function updateGuidePresentation() {
  const help = el.helpOverlay;
  if (!help) return;
  const presentation = isGuideSheet() ? 'sheet' : 'reference';
  if (help.dataset.presentation !== presentation) help.dataset.presentation = presentation;
  if (el.overflowMenu && el.overflowMenu.dataset.presentation !== presentation) {
    el.overflowMenu.dataset.presentation = presentation;
  }
  if (helpOpen) help.setAttribute('aria-owns', 'siteBrand helpBtn overflowBtn');
  else help.removeAttribute('aria-owns');
  if (el.guideBackdrop) el.guideBackdrop.hidden = !helpOpen;
  syncShellOverlayState();
}

function setHelpOpen(open: boolean, restoreFocus = true) {
  const help = el.helpOverlay;
  if (!help) return;
  if (helpOpen === open) return;
  const wasOpen = helpOpen;
  if (wasOpen && !open) {
    releaseHeldInputs();
    if (el.guideBody && el.guideBody.scrollTop !== 0) el.guideBody.scrollTop = 0;
  }
  helpOpen = open;
  help.hidden = !open;
  el.helpBtn?.setAttribute('aria-expanded', String(open));
  el.gameApp?.classList.toggle('controls-open', open);
  runOverlayBatch(() => {
    if (open) {
      // Set the guide state first: swapping menu → guide must not briefly resume
      // the game or reacquire the pointer between the two overlays.
      if (menuOpen) setOverflowOpen(false);
      renderKeyboard();
    }
    updateGuidePresentation();
  });
  updatePresentationControls();
  if (open) el.helpCloseBtn?.focus({ preventScroll: true });
  else if (wasOpen && restoreFocus) focusGameSurface();
}

interface FilterButtonHandle {
  btn: HTMLButtonElement;
  labelEl: HTMLSpanElement;
  countEl: HTMLSpanElement;
  pressed: boolean;
  label: string;
  count: number;
}

const filterButtons = new Map<string, FilterButtonHandle>();
let lastFilterGroupSignature = '';
let lastLibraryChromeZh: boolean | null = null;
let catalogGroupRev = -1;
const catalogPopulatedGroups = new Set<string>();

function ensureCatalogPopulatedGroups() {
  if (catalogGroupRev === CATALOG_REVISION) return;
  catalogGroupRev = CATALOG_REVISION;
  catalogPopulatedGroups.clear();
  for (let i = 0; i < GAME_INDEX.length; i++) {
    catalogPopulatedGroups.add(GAME_INDEX[i]!.group);
  }
}

function renderLibraryFilters(zh: boolean, matches: readonly CatalogIndexEntry[]) {
  if (lastLibraryChromeZh !== zh) {
    lastLibraryChromeZh = zh;
    if (el.libraryHeadingTitle) el.libraryHeadingTitle.textContent = zh ? '选择游戏' : 'Choose a game';
    if (el.librarySummary) el.librarySummary.textContent = zh ? '留一点时间，玩点喜欢的。' : 'A little space to play.';
    if (el.searchInput) {
      el.searchInput.placeholder = zh ? '找一款想玩的游戏…' : 'Find your next game…';
      el.searchInput.setAttribute('aria-label', zh ? '搜索游戏' : 'Search games');
    }
    if (el.libraryFilters) el.libraryFilters.setAttribute('aria-label', zh ? '游戏分类' : 'Game category');
    if (el.libraryKeyboardHints) {
      el.libraryKeyboardHints.innerHTML = `<span><kbd>↑</kbd><kbd>↓</kbd> ${zh ? '浏览' : 'Browse'}</span><span><kbd>↵</kbd> ${zh ? '开始玩' : 'Play'}</span><span><kbd>Esc</kbd> ${zh ? '关闭' : 'Close'}</span>`;
    }
  }

  const filters = el.libraryFilters;
  if (!filters) return;
  ensureCatalogPopulatedGroups();

  // Single O(N) pass to compute counts for every category.
  const counts = new Map<string, number>();
  for (let i = 0; i < matches.length; i++) {
    const g = matches[i]!.group;
    counts.set(g, (counts.get(g) ?? 0) + 1);
  }

  // A removed category remains selectable until the player deliberately clears it.
  const groups: Array<{ id: string; name: string; nameZh: string }> = [{ id: 'all', name: 'All games', nameZh: '全部' }];
  let signature = 'all';
  for (let i = 0; i < GAME_GROUPS.length; i++) {
    const group = GAME_GROUPS[i]!;
    if (group.id === libraryCategory || catalogPopulatedGroups.has(group.id)) {
      groups.push(group);
      signature += `|${group.id}`;
    }
  }

  if (signature !== lastFilterGroupSignature) {
    const focusedCategory = document.activeElement instanceof HTMLElement && filters.contains(document.activeElement)
      ? document.activeElement.dataset.category : undefined;
    filterButtons.clear();
    const frag = document.createDocumentFragment();
    let restoreBtn: HTMLButtonElement | undefined;
    for (let i = 0; i < groups.length; i++) {
      const group = groups[i]!;
      const count = group.id === 'all' ? matches.length : (counts.get(group.id) ?? 0);
      const label = zh ? group.nameZh : group.name;
      const pressed = libraryCategory === group.id;
      const btn = document.createElement('button');
      btn.className = 'library-filter';
      btn.type = 'button';
      btn.dataset.category = group.id;
      btn.setAttribute('aria-pressed', String(pressed));
      btn.setAttribute('aria-controls', 'gameList');
      const labelEl = document.createElement('span');
      if (group.id !== 'all') labelEl.className = 'game-list-group';
      labelEl.textContent = label;
      const countEl = document.createElement('span');
      countEl.className = 'game-group-count';
      countEl.setAttribute('aria-hidden', 'true');
      countEl.textContent = String(count);
      btn.append(labelEl, countEl);
      filterButtons.set(group.id, { btn, labelEl, countEl, pressed, label, count });
      if (focusedCategory && group.id === focusedCategory) restoreBtn = btn;
      frag.appendChild(btn);
    }
    filters.replaceChildren(frag);
    lastFilterGroupSignature = signature;
    restoreBtn?.focus({ preventScroll: true });
    return;
  }

  // Fast in-place patch: zero DOM rebuilds, zero focus loss.
  for (let i = 0; i < groups.length; i++) {
    const group = groups[i]!;
    const handle = filterButtons.get(group.id)!;
    const count = group.id === 'all' ? matches.length : (counts.get(group.id) ?? 0);
    const label = zh ? group.nameZh : group.name;
    const pressed = libraryCategory === group.id;
    if (handle.pressed !== pressed) {
      handle.btn.setAttribute('aria-pressed', String(pressed));
      handle.pressed = pressed;
    }
    if (handle.label !== label) {
      handle.labelEl.textContent = label;
      handle.label = label;
    }
    if (handle.count !== count) {
      handle.countEl.textContent = String(count);
      handle.count = count;
    }
  }
}

let libraryRenderedOnce = false;
let lastRenderedCatalogRev = -1;
let lastRenderedTerm = '';
let lastRenderedCategory = '';
let lastRenderedZh: boolean | null = null;
let lastResultCountText = '';

const listScrolledState = { list: false, content: false };

function renderGameList(filter = '') {
  const list = el.gameList;
  if (!list) return;
  const zh = isZhLang();
  const term = filter.trim().toLowerCase();

  // Fast skip when catalog, query, category and language are unchanged.
  if (
    libraryRenderedOnce
    && CATALOG_REVISION === lastRenderedCatalogRev
    && term === lastRenderedTerm
    && libraryCategory === lastRenderedCategory
    && zh === lastRenderedZh
  ) {
    libraryCards.patchCurrent(currentGameName, zh, isRunning);
    return;
  }

  const sameQuery = term === previousLibraryQuery;
  const content = el.libraryContent;
  // Only read scrollTop when needed: reading scrollTop in a rapid typing loop
  // forces Blink to synchronously lay out all cards on every keystroke.
  const scrollTop = libraryOpen && sameQuery && listScrolledState.list ? list.scrollTop : 0;
  const contentScrollTop = libraryOpen && sameQuery && content && listScrolledState.content ? content.scrollTop : 0;
  previousLibraryQuery = term;
  if (libraryOpen && !sameQuery) {
    if (listScrolledState.list) { list.scrollTop = 0; listScrolledState.list = false; }
    if (content && listScrolledState.content) { content.scrollTop = 0; listScrolledState.content = false; }
  }

  const activeEl = document.activeElement;
  const focused = activeEl instanceof HTMLElement && list.contains(activeEl) ? activeEl : null;
  let focusedId: string | undefined;
  let focusedIndex = -1;
  if (focused) {
    const focusedCard = focused.closest<HTMLButtonElement>('.game-list-item');
    focusedId = focusedCard?.dataset.id;
    if (focusedCard) {
      const children = list.children;
      for (let i = 0; i < children.length; i++) {
        if (children[i] === focusedCard) { focusedIndex = i; break; }
      }
    }
  }

  // GAME_INDEX is pre-sorted and pre-lowercased once per catalog update.
  let matches: readonly CatalogIndexEntry[];
  if (!term) {
    matches = GAME_INDEX;
  } else {
    const found: CatalogIndexEntry[] = [];
    for (let i = 0; i < GAME_INDEX.length; i++) {
      const entry = GAME_INDEX[i]!;
      if (entry.searchHaystack.includes(term)) found.push(entry);
    }
    matches = found;
  }

  renderLibraryFilters(zh, matches);

  let filtered: readonly CatalogIndexEntry[];
  if (libraryCategory === 'all') {
    filtered = matches;
  } else {
    const subset: CatalogIndexEntry[] = [];
    for (let i = 0; i < matches.length; i++) {
      const entry = matches[i]!;
      if (entry.group === libraryCategory) subset.push(entry);
    }
    filtered = subset;
  }

  const countText = zh ? `${filtered.length} 款游戏` : `${filtered.length} ${filtered.length === 1 ? 'game' : 'games'}`;
  if (el.libraryResultCount && lastResultCountText !== countText) {
    el.libraryResultCount.textContent = countText;
    lastResultCountText = countText;
  }

  libraryCards.renderItems(list, filtered, currentGameName, zh, isRunning);
  libraryRenderedOnce = true;
  lastRenderedCatalogRev = CATALOG_REVISION;
  lastRenderedTerm = term;
  lastRenderedCategory = libraryCategory;
  lastRenderedZh = zh;

  if (focused && document.activeElement !== focused) {
    if (focused.isConnected) {
      focused.focus({ preventScroll: true });
    } else {
      const cards = list.querySelectorAll<HTMLButtonElement>('.game-list-item');
      let target: HTMLElement | null = null;
      if (focusedId) {
        for (let i = 0; i < cards.length; i++) {
          if (cards[i]!.dataset.id === focusedId) { target = cards[i]!; break; }
        }
      }
      if (!target && cards.length > 0) {
        target = cards[Math.min(Math.max(focusedIndex, 0), cards.length - 1)]!;
      }
      if (!target) target = list.querySelector<HTMLElement>('[data-clear-search]');
      target?.focus({ preventScroll: true });
    }
  }

  // display:none reads as zero. Never write scrollTop = 0 after DOM mutations
  // because Blink forces a full synchronous layout pass to clamp scroll offsets.
  if (libraryOpen && sameQuery) {
    if (scrollTop !== 0) list.scrollTop = scrollTop;
    if (content && contentScrollTop !== 0) content.scrollTop = contentScrollTop;
  }
}

let activeLang: 'en' | 'zh' | null = null;
let activeTheme: 'light' | 'dark' | 'system' | null = null;

function setLang(lang: 'en' | 'zh', initialBoot = false) {
  savePreference('cg-lang', lang);
  const changed = activeLang !== lang || document.documentElement.getAttribute('data-lang') !== lang;
  activeLang = lang;
  document.documentElement.setAttribute('data-lang', lang);
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  if (!changed && !initialBoot) return;
  updateActionButton();
  updateGameTitle();
  if (!initialBoot) {
    renderControls();
    renderGameList(el.searchInput?.value || '');
  } else {
    renderGameActions();
  }
  const zh = lang === 'zh';
  if (el.languageMenuLabel) el.languageMenuLabel.textContent = zh ? '语言' : 'Language';
  if (el.themeMenuLabel) el.themeMenuLabel.textContent = zh ? '主题' : 'Theme';
  // The menu keeps this game's own controls apart from the page's settings.
  if (el.gameMenuGroupLabel) el.gameMenuGroupLabel.textContent = zh ? '本游戏' : 'This game';
  if (el.pageMenuGroupLabel) el.pageMenuGroupLabel.textContent = zh ? '页面设置' : 'Page settings';
  if (el.pickerMenuLabel) el.pickerMenuLabel.textContent = zh ? '选择游戏' : 'Choose a game';
  const menuLabel = zh ? '游戏菜单与设置' : 'Game menu and settings';
  el.overflowBtn?.setAttribute('aria-label', menuLabel);
  el.overflowBtn?.setAttribute('title', menuLabel);
  updatePresentationControls();
  el.libraryCloseBtn?.setAttribute('aria-label', zh ? '关闭' : 'Close');
  el.libraryBackdrop?.setAttribute('aria-label', zh ? '关闭游戏库' : 'Close game library');
  el.keyboardPanel?.setAttribute('aria-label', zh ? '键盘与鼠标操作' : 'Keyboard and mouse mapping');
  const themeLabels = zh ? { light: '浅色', dark: '深色', system: '跟随系统' } : { light: 'Light', dark: 'Dark', system: 'System' };
  for (let i = 0; i < el.themeButtons.length; i++) {
    const button = el.themeButtons[i]!;
    button.textContent = themeLabels[button.dataset.set as keyof typeof themeLabels];
  }
  for (let i = 0; i < el.langButtons.length; i++) {
    const button = el.langButtons[i]!;
    const active = button.dataset.lang === lang;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  }
  if (!initialBoot) repaintCurrentFrame();
}

function setTheme(mode: 'light' | 'dark' | 'system', initialBoot = false) {
  savePreference('cg-theme', mode);
  const changed = activeTheme !== mode;
  activeTheme = mode;
  const root = document.documentElement;
  if (mode === 'light' || mode === 'dark') {
    root.setAttribute('data-theme', mode);
  } else {
    root.removeAttribute('data-theme');
  }
  if (!changed && !initialBoot) return;
  for (let i = 0; i < el.themeButtons.length; i++) {
    const button = el.themeButtons[i]!;
    const active = button.dataset.set === mode;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  }
  if (!initialBoot) repaintCurrentFrame();
}

// Repaint static (non-looping) scenes after theme or language changes.
function repaintCurrentFrame() {
  if (!currentGameInstance) return;
  try {
    currentGameInstance.renderFrame?.();
  } catch {
    // A failed repaint is harmless; the next frame will pick the change up.
  }
}

// Global keyboard highlight listener (O(1) hot path during active gameplay).
window.addEventListener('keydown', (e) => {
  const isCanvas = e.target === el.gameCanvas;
  if (!isCanvas) {
    const target = e.target instanceof Element ? e.target : null;
    if (target?.closest('input, [contenteditable="true"]')) return;
    if (target?.closest('button, summary') && (e.key === ' ' || e.key === 'Enter')) return;
  }
  // Prevent page scrolling from arrow keys and Space
  const k = e.key;
  if (k === 'ArrowUp' || k === 'ArrowDown' || k === 'ArrowLeft' || k === 'ArrowRight' || k === ' ') {
    e.preventDefault();
  }
  applyKeyEvent(e, true);
});
window.addEventListener('keyup', (e) => {
  applyKeyEvent(e, false);
});
window.addEventListener('blur', () => {
  if (pressedKeys.size === 0) return;
  for (const k of pressedKeys) setVkeyPressed(k, false);
  pressedKeys.clear();
});

let fitCanvasScheduled = false;
const canvasFitObserver = new ResizeObserver(scheduleViewportFit);

// Init UI
(async function init() {
  const root = el.gameApp;
  if (root) canvasFitObserver.observe(root);
  guideSheetMql.addEventListener('change', () => {
    updateGuidePresentation();
    renderKeyboard();
  });
  window.addEventListener('resize', scheduleViewportFit);
  window.visualViewport?.addEventListener('resize', scheduleViewportFit);
  window.visualViewport?.addEventListener('scroll', scheduleViewportFit);
  const watchDensity = () => {
    const query = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    query.addEventListener('change', () => { scheduleViewportFit(); watchDensity(); }, { once: true });
  };
  watchDensity();
  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === el.gameCanvas;
    // A pending game capture must not steal the cursor after a menu opened.
    if (locked && gameOverlayOpen) { document.exitPointerLock?.(); return; }
    root?.classList.toggle('pointer-locked', locked);
  });
  fitGameCanvas();

  // Delegated level-picker click handler (registered once instead of per-render).
  el.statsPanel?.addEventListener('click', (event) => {
    const btn = event.target instanceof Element ? event.target.closest<HTMLElement>('.level-cell') : null;
    if (!btn) return;
    const idx = parseInt(btn.getAttribute('data-level') || '', 10);
    if (isNaN(idx)) return;
    currentGameInstance?.selectLevel?.(idx);
    const details = el.statsPanel?.querySelector('details');
    if (details instanceof HTMLDetailsElement) details.open = false;
    updateLiveScoreDisplay();
  });

  const toggleLibrary = () => setGameLibraryOpen(!libraryOpen);
  el.siteBrand?.addEventListener('click', toggleLibrary);
  el.gamePickerBtn?.addEventListener('click', toggleLibrary);
  el.libraryCloseBtn?.addEventListener('click', event => closeUiFromUser(closeGameLibrary, event));
  el.libraryBackdrop?.addEventListener('click', event => closeUiFromUser(closeGameLibrary, event));
  el.overflowBtn?.addEventListener('click', (event) => {
    event.stopPropagation();
    const shouldOpen = !menuOpen;
    if (shouldOpen) {
      runOverlayBatch(() => {
        if (libraryOpen) setGameLibraryOpen(false, false);
        setOverflowOpen(true);
      });
    } else {
      closeUiFromUser(() => {
        runOverlayBatch(() => {
          if (libraryOpen) setGameLibraryOpen(false, false);
          setOverflowOpen(false);
        });
      }, event);
    }
  });
  document.addEventListener('click', (event) => {
    if (!menuOpen) return;
    // A game action may synchronously replace its own button while bubbling.
    // The dispatch path, unlike target.closest(), retains the original menu.
    if (!event.composedPath().some(node => node instanceof Element && node.matches('.header-actions'))) setOverflowOpen(false);
  });
  document.addEventListener('keydown', (event) => {
    const k = event.key;
    if ((event.metaKey || event.ctrlKey) && (k === 'k' || k === 'K')) {
      event.preventDefault();
      event.stopPropagation();
      if (libraryOpen) closeUiFromUser(closeGameLibrary, event); else setGameLibraryOpen(true);
      return;
    }
    if (libraryOpen && el.gameLibrary) {
      // Palette typing/navigation must never reach the active game's window
      // input listeners. Native button activation and search editing still work.
      event.stopPropagation();
      // IME candidate confirmation/navigation is editing, not game selection.
      if (event.isComposing || event.keyCode === 229) return;
      if (k === 'Escape') {
        event.preventDefault();
        closeUiFromUser(closeGameLibrary, event);
        return;
      }
      const rows = Array.from(el.gameLibrary.querySelectorAll<HTMLButtonElement>('.game-list-item'));
      const activeIndex = rows.indexOf(document.activeElement as HTMLButtonElement);
      const searching = event.target === el.searchInput;
      const cardNavigation = activeIndex >= 0 && (k === 'ArrowDown' || k === 'ArrowUp' || k === 'ArrowLeft' || k === 'ArrowRight' || k === 'Home' || k === 'End');
      if (cardNavigation || (searching && (k === 'ArrowDown' || k === 'ArrowUp'))) {
        event.preventDefault();
        const firstTop = rows[0]?.offsetTop;
        let columns = 0;
        for (let i = 0; i < rows.length && rows[i]!.offsetTop === firstTop; i++) columns++;
        const next = nextGridIndex(activeIndex, rows.length, columns || 1, k);
        rows[next]?.focus({ preventScroll: true });
        rows[next]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      } else if (k === 'Enter' && searching) {
        event.preventDefault();
        rows[0]?.click();
      } else if (k === 'Tab') {
        const focusable = Array.from(el.gameLibrary.querySelectorAll<HTMLElement>('.library-dialog button:not([disabled]), .library-dialog input')).filter(element => element.getClientRects().length > 0);
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (document.activeElement === el.libraryDialog) {
          event.preventDefault();
          (event.shiftKey ? last : first)?.focus();
        } else if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
      return;
    }

    // Fast path during active gameplay on canvas: zero DOM queries or .closest() walks.
    const onCanvas = event.target === el.gameCanvas;
    if (k === '?' && !event.ctrlKey && !event.metaKey && !event.altKey && !event.isComposing) {
      const editing = !onCanvas && event.target instanceof Element && event.target.closest('input, textarea, [contenteditable="true"]');
      if (!editing) {
        event.preventDefault(); event.stopPropagation();
        if (!event.repeat) {
          if (helpOpen) closeUiFromUser(() => setHelpOpen(false), event); else setHelpOpen(true);
        }
        return;
      }
    }
    if (!menuOpen && !helpOpen) {
      if (!onCanvas && event.target instanceof Element && event.target.closest('.header-actions, .help-overlay')) {
        // Arrow/Space scrolling inside the guide is native, never game input.
        event.stopPropagation();
      }
      return;
    }
    if (menuOpen && el.overflowMenu) {
      event.stopPropagation();
      if (k === 'Escape') { event.preventDefault(); closeUiFromUser(() => setOverflowOpen(false), event); }
      else if (k === 'Tab') {
        const buttons = [...el.overflowMenu.querySelectorAll<HTMLElement>('button:not([disabled]), summary'), el.siteBrand!, el.helpBtn!, el.overflowBtn!]
          .filter(node => node.getClientRects().length > 0);
        const index = buttons.indexOf(document.activeElement as HTMLElement);
        const next = index < 0 ? (event.shiftKey ? buttons.length - 1 : 0) : (index + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length;
        event.preventDefault();
        focusOverlayTarget(buttons[next], el.menuBody);
      }
    } else if (helpOpen) {
      event.stopPropagation();
      if (k === 'Escape') {
        event.preventDefault(); closeUiFromUser(() => setHelpOpen(false), event);
      } else if (k === 'Tab' && el.helpOverlay) {
        const targets = [...el.helpOverlay.querySelectorAll<HTMLElement>('button:not([disabled]), summary, [tabindex="0"]'), el.siteBrand!, el.helpBtn!, el.overflowBtn!]
          .filter(node => node.getClientRects().length > 0);
        const index = targets.indexOf(document.activeElement as HTMLElement);
        const next = index < 0 ? (event.shiftKey ? targets.length - 1 : 0) : (index + (event.shiftKey ? -1 : 1) + targets.length) % targets.length;
        event.preventDefault();
        focusOverlayTarget(targets[next], el.guideBody);
      }
    }
  });
  document.addEventListener('keyup', (event) => {
    if (shellOverlayOpen) {
      event.stopPropagation();
      return;
    }
    if (event.target !== el.gameCanvas && event.target instanceof Element && event.target.closest('.header-actions, .help-overlay')) {
      event.stopPropagation();
    }
  });
  if (el.pickerShortcut) el.pickerShortcut.textContent = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K';

  window.visualViewport?.addEventListener('resize', updateGuidePresentation);
  el.guideModes?.addEventListener('click', event => {
    const mode = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-guide-mode]')?.dataset.guideMode : undefined;
    if (mode !== 'keyboard' && mode !== 'touch') return;
    guideModePreference = mode;
    renderKeyboard();
    if (el.guideBody) el.guideBody.scrollTop = 0;
  });
  for (let i = 0; i < el.langButtons.length; i++) {
    const button = el.langButtons[i]!;
    button.addEventListener('click', () => {
      setLang(button.dataset.lang === 'en' ? 'en' : 'zh');
    });
  }
  for (let i = 0; i < el.themeButtons.length; i++) {
    const button = el.themeButtons[i]!;
    button.addEventListener('click', () => {
      const mode = button.dataset.set;
      if (mode === 'light' || mode === 'dark' || mode === 'system') setTheme(mode);
    });
  }
  const savedLang = readPreference('cg-lang');
  const savedTheme = readPreference('cg-theme');
  setLang(savedLang === 'en' ? 'en' : 'zh', true);
  setTheme(savedTheme === 'light' || savedTheme === 'dark' ? savedTheme : 'system', true);
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (!document.documentElement.hasAttribute('data-theme')) repaintCurrentFrame();
  });

  const search = el.searchInput;
  if (search) {
    search.addEventListener('input', () => renderGameList(search.value));
  }

  el.libraryFilters?.addEventListener('click', event => {
    const category = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-category]')?.dataset.category : undefined;
    if (!category || category === libraryCategory) return;
    libraryCategory = category;
    if (el.gameList && listScrolledState.list) { el.gameList.scrollTop = 0; listScrolledState.list = false; }
    if (el.libraryContent && listScrolledState.content) { el.libraryContent.scrollTop = 0; listScrolledState.content = false; }
    renderGameList(search?.value || '');
  });
  const gameList = el.gameList;
  el.libraryContent?.addEventListener('scroll', () => {
    listScrolledState.content = (el.libraryContent?.scrollTop ?? 0) !== 0;
  }, { passive: true });
  if (gameList) {
    gameList.addEventListener('scroll', () => {
      listScrolledState.list = gameList.scrollTop !== 0;
    }, { passive: true });
    const getGameId = (target: EventTarget | null) =>
      target instanceof Element ? target.closest<HTMLButtonElement>('.game-list-item')?.dataset.id : undefined;
    for (const type of ['load', 'error']) gameList.addEventListener(type, event => {
      const target = event.target;
      if (target instanceof HTMLImageElement) settleArtworkImage(target, type === 'load' && target.naturalWidth > 0);
    }, true);
    // Discovery never imports game code; selection alone enters the release preflight.
    gameList.addEventListener('click', (event) => {
      if (event.target instanceof Element && event.target.closest('[data-clear-search]')) {
        libraryCategory = 'all';
        if (search) search.value = '';
        if (listScrolledState.list) { gameList.scrollTop = 0; listScrolledState.list = false; }
        if (el.libraryContent && listScrolledState.content) { el.libraryContent.scrollTop = 0; listScrolledState.content = false; }
        renderGameList();
        search?.focus({ preventScroll: true });
        return;
      }
      const id = getGameId(event.target);
      if (!id) return;
      if (id === currentGameName && currentGameInstance) {
        closeUiFromUser(() => { cancelPendingLoad(); closeGameLibrary(); }, event);
      } else void loadGame(id);
    });
  }

  el.restartBtn?.addEventListener('click', () => {
    setOverflowOpen(false);
    startPreparedGame();
  });
  el.menuCloseBtn?.addEventListener('click', event => closeUiFromUser(() => setOverflowOpen(false), event));
  el.shellBackdrop?.addEventListener('click', event => closeUiFromUser(() => setOverflowOpen(false), event));
  el.helpBtn?.addEventListener('click', event => {
    event.stopPropagation();
    if (helpOpen) closeUiFromUser(() => setHelpOpen(false), event); else setHelpOpen(true);
  });
  el.helpCloseBtn?.addEventListener('click', event => closeUiFromUser(() => setHelpOpen(false), event));
  el.guideBackdrop?.addEventListener('click', event => closeUiFromUser(() => setHelpOpen(false), event));

  el.demoBtn?.addEventListener('click', () => {
    setOverflowOpen(false);
    startDemoForCurrentGame();
  });

  const initialChoice = () => {
    const hash = getHashGame();
    if (hash) return hash;
    if (window.location.hash) return null;
    const last = readPreference('cg-last-game');
    return (last && getGameById(last) ? last : null)
      ?? (getGameById('gacha') ? 'gacha' : GAME_LIST_ORDER[0]);
  };
  const catalogFailure = (error: unknown) => {
    isLoadingGame = false;
    setLoadError(isZhLang() ? '暂时无法获取游戏库，请重试。' : 'The game library is unavailable. Please retry.');
    setLoadingOverlay(true);
    console.error(error);
  };
  const loadFromCatalog = (requested: string | null, replace = false) => {
    // Reserve intent before discovery, not after it: a slow refresh must never
    // undo a newer card, hash, retry, or explicit current-game resume.
    const token = ++prepareGameToken;
    const closeSinceIntent = closeGate.checkpoint();
    loadController?.abort();
    loadController = undefined;
    pendingGameName = requested;
    isLoadingGame = true;
    setLoadError(null);
    setLoadingOverlay(true);
    const beforeRev = CATALOG_REVISION;
    void refreshCatalog().then(async () => {
      if (CATALOG_REVISION !== beforeRev) {
        libraryCards.prunePool(new Set(GAME_LIST_ORDER));
        renderGameActions();
        if (libraryOpen) renderGameList(el.searchInput?.value || '');
      }
      if (token !== prepareGameToken) return;
      const target = requested ?? initialChoice();
      if (!target) throw new Error('No available game for this link');
      await loadGame(target, replace, false, closeSinceIntent);
    }).catch(error => { if (token === prepareGameToken) catalogFailure(error); });
  };
  el.retryLoadBtn?.addEventListener('click', () => loadFromCatalog(pendingGameName, true));
  el.chooseAnotherBtn?.addEventListener('click', () => setGameLibraryOpen(true));
  el.reloadAppBtn?.addEventListener('click', () => window.location.reload());
  el.resumePreviousBtn?.addEventListener('click', event => {
    // Presence owns recovery; loading/stopped scenes still have state to keep.
    // Only a retired instance needs reconstruction from previousGameName.
    if (currentGameInstance) {
      closeUiFromUser(cancelPendingLoad, event);
      if (currentGameName) setHashGame(currentGameName);
    } else if (previousGameName) void loadGame(previousGameName, true);
  });
  el.updateGameBtn?.addEventListener('click', () => {
    if (!currentGameName) return;
    setOverflowOpen(false);
    void loadGame(currentGameName, true);
  });

  window.addEventListener('hashchange', () => {
    const target = getHashGame();
    if (target && target === currentGameName && currentGameInstance) {
      cancelPendingLoad(); closeGameLibrary();
      return; // Hash/history navigation is never a pointer-capture gesture.
    }
    loadFromCatalog(target);
  });

  const initialToken = ++prepareGameToken;
  isLoadingGame = true;
  setLoadingOverlay(true);
  if (el.loadingStatus) el.loadingStatus.textContent = isZhLang() ? '正在获取游戏库…' : 'Loading the game library…';
  try {
    await refreshCatalog();
    if (initialToken !== prepareGameToken) return;
    const initialGame = initialChoice();
    if (!initialGame) throw new Error('No available game for this link');
    // Start downloading the initial game BEFORE building hidden library DOM so
    // the browser dispatches entry.js + CSS immediately while library cards mount.
    const loading = loadGame(initialGame, false, true);
    renderGameList(el.searchInput?.value || '');
    await loading;
  } catch (error) { if (initialToken === prepareGameToken) catalogFailure(error); }
})().catch(error => {
  isLoadingGame = false;
  setLoadError(isZhLang() ? '暂时无法打开游戏，请重试或选择其他游戏。' : 'The game could not open. Retry or choose another game.');
  setLoadingOverlay(true);
  console.error(error);
});
