import { isZhLang, isDarkTheme, type Game, type GameMenuAction, type GameViewport } from '@carrick/game-sdk/game';
import { parseGameMeta, releaseResource, type GameModule, type GameMeta } from '@carrick/game-sdk/catalog';
import { isPixelMode } from '@carrick/game-sdk/render';
import { readPreference, savePreference } from './preferences.js';
import { normalizeKey } from './ui/keyboard-input.js';
import { guideHasMode, renderGuideMode, renderGuideNoteDisclosure, type GuideMode } from './ui/control-guide.js';
import markup from './page.html?raw';
import logo from './logo.svg?inline';
import './page.css';

/** One document owns one game. No discovery, remote imports or instance switching. */
export function mountGame(metadata: unknown, game: GameModule, assetBase: string) {
  const meta = parseGameMeta(metadata);
  if (meta.id !== game.id || game.apiVersion !== 1) throw Error('Unexpected game identity');
  const root = document.getElementById('gameApp')!;
  root.innerHTML = markup;
  for (const img of root.querySelectorAll<HTMLImageElement>('[data-logo]')) img.src = logo;
  const currentGameName = game.id;
  let currentGameInstance: Game | null = null;
  let currentActions: readonly GameMenuAction[] = [];
  let loadOverlayActive = true;
  let menuOpen = false;
  let helpOpen = false;
  let isRunning = false;
  let closed = false;
  let suspended = false;
  const getCurrentMeta = () => meta;
  const key = (name: string) => 'cg:' + game.id + ':' + name;
  function record() {
    const score = readPreference(key('score'));
    if (score !== null && Number.isFinite(Number(score))) return Number(score);
    try {
      const old = JSON.parse(readPreference('cg-records') || '{}')[game.id];
      return Number.isFinite(old) ? Number(old) : null;
    } catch {
      return null;
    }
  }
  let shellOverlayOpen = false;
  let gameOverlayOpen = false;
  let overlayCaptureOwner: Game | null = null;
  let overlayBatchDepth = 0;
  let overlaySyncPending = false;
  let stageInert = false;
  let canvasInert = false;
  let helpInert = false;
  const guideSheetQuery = '(max-width: 720px), (max-height: 480px), (pointer: coarse)';
  const guideSheetMql = window.matchMedia(guideSheetQuery);
  const coarsePointerMql = window.matchMedia('(pointer: coarse)');
  const isGuideSheet = () =>
    guideSheetMql.matches ||
    (window.visualViewport?.width ?? window.innerWidth) <= 720 ||
    (window.visualViewport?.height ?? window.innerHeight) <= 480;
  let guideModePreference: GuideMode | null = null;
  const el = {
    gameApp: document.getElementById('gameApp'),
    stage: document.querySelector('main'),
    gameCanvas: document.getElementById('gameCanvas') as HTMLCanvasElement | null,
    loadingOverlay: document.getElementById('loadingOverlay'),
    loadingStatus: document.getElementById('loadingStatus'),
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
    currentGameActions: document.getElementById('currentGameActions'),
    languageMenuLabel: document.getElementById('languageMenuLabel'),
    themeMenuLabel: document.getElementById('themeMenuLabel'),
    menuGameVersion: document.getElementById('menuGameVersion'),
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
    const brandLabel = zh ? '返回 Carrick Games' : 'Back to Carrick Games';
    el.siteBrand?.setAttribute('aria-label', brandLabel);
    el.siteBrand?.setAttribute('title', brandLabel);
    const helpLabel = helpOpen ? (zh ? '收起操作指南' : 'Close controls') : zh ? '操作指南' : 'Controls';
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
    const open = suspended || menuOpen || helpOpen || loadOverlayActive;
    const canvas = el.gameCanvas;
    if (open && !gameOverlayOpen) {
      overlayCaptureOwner = document.pointerLockElement === canvas ? currentGameInstance : null;
    }
    const nextStageInert = menuOpen || helpOpen;
    if (el.stage && stageInert !== nextStageInert) {
      el.stage.inert = nextStageInert;
      stageInert = nextStageInert;
    }
    if (canvas && canvasInert !== open) {
      canvas.inert = open;
      canvasInert = open;
    }
    const nextHelpInert = menuOpen;
    if (el.helpOverlay && helpInert !== nextHelpInert) {
      el.helpOverlay.inert = nextHelpInert;
      helpInert = nextHelpInert;
    }
    // Both protected reading panels keep the shared tools usable for direct switching.
    if (el.helpBtn && el.helpBtn.inert) el.helpBtn.inert = false;
    if (el.siteBrand && el.siteBrand.inert) el.siteBrand.inert = false;
    shellOverlayOpen = open;
    if (open !== gameOverlayOpen) {
      const resumingCapture =
        !open && isRunning && overlayCaptureOwner === currentGameInstance && !!currentGameInstance;
      if (open) releaseHeldInputs();
      else overlayCaptureOwner = null;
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
    const canRecapture =
      event?.isTrusted && (event.type === 'click' || (event instanceof KeyboardEvent && event.key === '?'));
    if (!canRecapture || !captureOwner || captureOwner !== currentGameInstance || !isRunning) return;
    // Game-owned capture guards must be re-armed, not bypassed with a raw DOM call.
    currentGameInstance.restorePointerCapture?.();
  }
  function updateActionButton() {
    const zh = isZhLang();
    const restart = el.restartBtn;
    if (restart) {
      const hidden = !currentGameInstance || !isRunning;
      if (restart.hidden !== hidden) restart.hidden = hidden;
      const text = zh ? '重新开始' : 'Restart';
      if (restart.textContent !== text) restart.textContent = text;
    }
  }
  function updateGameTitle() {
    const zh = isZhLang();
    const meta = getCurrentMeta();
    const label = meta ? (zh ? meta.nameZh : meta.name) : zh ? '浏览全部游戏' : 'Browse all games';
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
      if (typeof TouchEvent !== 'undefined')
        el.gameCanvas?.dispatchEvent(new TouchEvent('touchcancel', { changedTouches: [] }));
    } catch {
      // best-effort only
    }
  }
  function setLoadingOverlay(active: boolean) {
    loadOverlayActive = active;
    if (el.loadingOverlay) {
      el.loadingOverlay.classList.toggle('active', active);
      el.loadingOverlay.setAttribute('aria-busy', String(active));
    }
    syncShellOverlayState();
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
    const preferred = guideModePreference ?? (coarsePointerMql.matches ? 'touch' : 'keyboard');
    const keyboardAvailable = guideHasMode(meta.controls, 'keyboard');
    const touchAvailable = guideHasMode(meta.controls, 'touch');
    const mode = guideHasMode(meta.controls, preferred) ? preferred : touchAvailable ? 'touch' : 'keyboard';
    const renderKey = `${meta.id}|${zh ? 1 : 0}|${mode}`;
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
        button.textContent = keyboard ? (zh ? '键盘与鼠标' : 'Keyboard & mouse') : zh ? '触屏' : 'Touch';
        button.setAttribute('aria-pressed', String(button.dataset.guideMode === mode));
      }
    }
    if (el.helpGameName) el.helpGameName.textContent = zh ? meta.nameZh : meta.name;
  }

  function renderControls() {
    renderKeyboard();
    renderGameActions();
  }
  // Only expose the game-owned JSON snapshot and page geometry.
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

  function renderGameActions() {
    const zh = isZhLang();
    const container = el.currentGameActions!;
    const focus =
      menuOpen && document.activeElement instanceof HTMLElement && container.contains(document.activeElement)
        ? document.activeElement.dataset.actionId
        : undefined;
    container.hidden = currentActions.length === 0;
    container.replaceChildren(
      ...currentActions.map((action) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'menu-action';
        button.dataset.actionId = action.id;
        button.textContent = zh ? action.labelZh : action.label;
        button.setAttribute('aria-label', button.textContent);
        button.disabled = !!action.disabled;
        if (action.checked !== undefined) button.setAttribute('aria-pressed', String(action.checked));
        button.onclick = () => {
          if (closed || button.disabled || !button.isConnected) return;
          if (action.checked === undefined) setOverflowOpen(false);
          try {
            action.run();
            renderGameActions();
          } catch (error) {
            fail(error);
          }
        };
        return button;
      }),
    );
    if (focus)
      Array.from(container.children)
        .find((b): b is HTMLButtonElement => b instanceof HTMLButtonElement && b.dataset.actionId === focus)
        ?.focus({ preventScroll: true });
    for (const node of [el.helpGameVersion, el.menuGameVersion]) {
      if (node) {
        node.textContent = 'v' + game.version;
        node.hidden = false;
      }
    }
  }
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

    if (width !== lastRootW) {
      root.style.width = `${width}px`;
      lastRootW = width;
    }
    if (height !== lastRootH) {
      root.style.height = `${height}px`;
      lastRootH = height;
    }
    if (offsetLeft !== lastRootL) {
      root.style.left = `${offsetLeft}px`;
      lastRootL = offsetLeft;
    }
    if (offsetTop !== lastRootT) {
      root.style.top = `${offsetTop}px`;
      lastRootT = offsetTop;
    }

    if (!currentGameInstance || !meta) return;
    const dpr = window.devicePixelRatio || 1;
    if (
      fitGameId === currentGameName &&
      fitW === width &&
      fitH === height &&
      fitDpr === dpr &&
      fitST === cachedSafeTop &&
      fitSR === cachedSafeRight &&
      fitSB === cachedSafeBottom &&
      fitSL === cachedSafeLeft &&
      fitLogicalW === meta.canvasSize.width &&
      fitLogicalH === meta.canvasSize.height
    ) {
      return;
    }
    fitGameId = currentGameName;
    fitW = width;
    fitH = height;
    fitDpr = dpr;
    fitST = cachedSafeTop;
    fitSR = cachedSafeRight;
    fitSB = cachedSafeBottom;
    fitSL = cachedSafeLeft;
    fitLogicalW = meta.canvasSize.width;
    fitLogicalH = meta.canvasSize.height;
    const viewport: GameViewport = {
      width,
      height,
      dpr,
      safeArea: { top: cachedSafeTop, right: cachedSafeRight, bottom: cachedSafeBottom, left: cachedSafeLeft },
    };
    if (currentGameInstance.setViewport) currentGameInstance.setViewport(viewport);
    else
      currentGameInstance.setDisplayScale?.(Math.min(width, (height * meta.canvasSize.width) / meta.canvasSize.height));
  }

  function scheduleViewportFit() {
    if (fitCanvasScheduled) return;
    fitCanvasScheduled = true;
    requestAnimationFrame(() => {
      fitCanvasScheduled = false;
      fitGameCanvas();
    });
  }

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
  let activeLang: 'en' | 'zh' | null = null;
  let activeTheme: 'light' | 'dark' | 'system' | null = null;

  function setLang(lang: 'en' | 'zh', initialBoot = false) {
    savePreference(key('lang'), lang);
    const changed = activeLang !== lang || document.documentElement.getAttribute('data-lang') !== lang;
    activeLang = lang;
    document.documentElement.setAttribute('data-lang', lang);
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    if (!changed && !initialBoot) return;
    updateActionButton();
    updateGameTitle();
    if (!initialBoot) {
      renderControls();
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
    el.keyboardPanel?.setAttribute('aria-label', zh ? '键盘与鼠标操作' : 'Keyboard and mouse mapping');
    const themeLabels = zh
      ? { light: '浅色', dark: '深色', system: '跟随系统' }
      : { light: 'Light', dark: 'Dark', system: 'System' };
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
    savePreference(key('theme'), mode);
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
      if (target?.closest('a, button, summary') && (e.key === ' ' || e.key === 'Enter')) return;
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

  function closeGame() {
    if (closed) return;
    closed = true;
    isRunning = false;
    el.gameCanvas!.dataset.gameRunning = 'false';
    canvasFitObserver.disconnect();
    const instance = currentGameInstance;
    currentGameInstance = null;
    try {
      instance?.stop();
    } finally {
      instance?.destroy();
    }
  }
  function fail(error: unknown) {
    try {
      closeGame();
    } finally {
      window.dispatchEvent(new ErrorEvent('error', { error, message: String(error) }));
    }
  }
  function goToPortal() {
    if (document.pointerLockElement) document.exitPointerLock?.();
    location.assign('/');
  }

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
    query.addEventListener(
      'change',
      () => {
        scheduleViewportFit();
        watchDensity();
      },
      { once: true },
    );
  };
  watchDensity();
  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === el.gameCanvas;
    // A pending game capture must not steal the cursor after a menu opened.
    if (locked && gameOverlayOpen) {
      document.exitPointerLock?.();
      return;
    }
    root?.classList.toggle('pointer-locked', locked);
  });
  fitGameCanvas();

  el.siteBrand!.onclick = () => {
    if (document.pointerLockElement) document.exitPointerLock?.();
  };
  el.gamePickerBtn!.onclick = goToPortal;
  el.overflowBtn!.onclick = (event) => {
    event.stopPropagation();
    if (menuOpen) closeUiFromUser(() => setOverflowOpen(false), event);
    else setOverflowOpen(true);
  };
  document.addEventListener('click', (event) => {
    if (!menuOpen) return;
    // A game action may synchronously replace its own button while bubbling.
    // The dispatch path, unlike target.closest(), retains the original menu.
    if (!event.composedPath().some((node) => node instanceof Element && node.matches('.header-actions')))
      setOverflowOpen(false);
  });
  document.addEventListener('keydown', (event) => {
    const k = event.key;
    if ((event.metaKey || event.ctrlKey) && (k === 'k' || k === 'K')) {
      event.preventDefault();
      event.stopPropagation();
      goToPortal();
      return;
    }
    // Fast path during active gameplay on canvas: zero DOM queries or .closest() walks.
    const onCanvas = event.target === el.gameCanvas;
    if (k === '?' && !event.ctrlKey && !event.metaKey && !event.altKey && !event.isComposing) {
      const editing =
        !onCanvas &&
        event.target instanceof Element &&
        event.target.closest('input, textarea, [contenteditable="true"]');
      if (!editing) {
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) {
          if (helpOpen) closeUiFromUser(() => setHelpOpen(false), event);
          else setHelpOpen(true);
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
      if (k === 'Escape') {
        event.preventDefault();
        closeUiFromUser(() => setOverflowOpen(false), event);
      } else if (k === 'Tab') {
        const buttons = [
          ...el.overflowMenu.querySelectorAll<HTMLElement>('button:not([disabled]), summary'),
          el.siteBrand!,
          el.helpBtn!,
          el.overflowBtn!,
        ].filter((node) => node.getClientRects().length > 0);
        const index = buttons.indexOf(document.activeElement as HTMLElement);
        const next =
          index < 0
            ? event.shiftKey
              ? buttons.length - 1
              : 0
            : (index + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length;
        event.preventDefault();
        focusOverlayTarget(buttons[next], el.menuBody);
      }
    } else if (helpOpen) {
      event.stopPropagation();
      if (k === 'Escape') {
        event.preventDefault();
        closeUiFromUser(() => setHelpOpen(false), event);
      } else if (k === 'Tab' && el.helpOverlay) {
        const targets = [
          ...el.helpOverlay.querySelectorAll<HTMLElement>('button:not([disabled]), summary, [tabindex="0"]'),
          el.siteBrand!,
          el.helpBtn!,
          el.overflowBtn!,
        ].filter((node) => node.getClientRects().length > 0);
        const index = targets.indexOf(document.activeElement as HTMLElement);
        const next =
          index < 0
            ? event.shiftKey
              ? targets.length - 1
              : 0
            : (index + (event.shiftKey ? -1 : 1) + targets.length) % targets.length;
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
    if (
      event.target !== el.gameCanvas &&
      event.target instanceof Element &&
      event.target.closest('.header-actions, .help-overlay')
    ) {
      event.stopPropagation();
    }
  });

  window.visualViewport?.addEventListener('resize', updateGuidePresentation);
  el.guideModes?.addEventListener('click', (event) => {
    const mode =
      event.target instanceof Element
        ? event.target.closest<HTMLButtonElement>('[data-guide-mode]')?.dataset.guideMode
        : undefined;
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

  const savedLang = readPreference(key('lang')) ?? readPreference('cg-lang');
  const savedTheme = readPreference(key('theme')) ?? readPreference('cg-theme');
  setLang(savedLang === 'en' ? 'en' : 'zh', true);
  setTheme(savedTheme === 'light' || savedTheme === 'dark' ? savedTheme : 'system', true);
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (!document.documentElement.hasAttribute('data-theme')) repaintCurrentFrame();
  });

  el.restartBtn!.onclick = () => {
    if (closed || !currentGameInstance) return;
    try {
      setOverflowOpen(false);
      currentGameInstance.restart();
      renderControls();
      focusGameSurface();
    } catch (error) {
      fail(error);
    }
  };
  el.menuCloseBtn?.addEventListener('click', (event) => closeUiFromUser(() => setOverflowOpen(false), event));
  el.shellBackdrop?.addEventListener('click', (event) => closeUiFromUser(() => setOverflowOpen(false), event));
  el.helpBtn?.addEventListener('click', (event) => {
    event.stopPropagation();
    if (helpOpen) closeUiFromUser(() => setHelpOpen(false), event);
    else setHelpOpen(true);
  });
  el.helpCloseBtn?.addEventListener('click', (event) => closeUiFromUser(() => setHelpOpen(false), event));
  el.guideBackdrop?.addEventListener('click', (event) => closeUiFromUser(() => setHelpOpen(false), event));

  window.addEventListener('pagehide', (event) => {
    if (event.persisted) {
      suspended = true;
      syncShellOverlayState();
    } else closeGame();
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      suspended = false;
      syncShellOverlayState();
      scheduleViewportFit();
    }
  });
  const canvas = el.gameCanvas!;
  canvas.tabIndex = 0;
  Object.assign(canvas.dataset, {
    gameId: game.id,
    gameVersion: game.version,
    gameAssetBase: assetBase,
    gameRevision: assetBase.split('/').slice(-2)[0],
  });
  el.loadingStatus!.textContent = document.title + '…';
  syncKeyboardAliasMap(meta);
  try {
    const instance = game.create({
      canvas,
      logicalWidth: meta.canvasSize.width,
      logicalHeight: meta.canvasSize.height,
      assetUrl: (path) => releaseResource(path, assetBase, location.origin),
      isDarkTheme,
      isZhLang,
      isPixelMode,
      getRecord: record,
      reportScore(score) {
        if (closed || !Number.isFinite(score)) return;
        if (score > (record() ?? -Infinity)) savePreference(key('score'), String(score));
        window.dispatchEvent(new CustomEvent('carrick:score', { detail: score }));
      },
      requestShellRender: () => {
        if (!closed) renderControls();
      },
      presentation: {
        openControls: () => {
          if (!closed) setHelpOpen(true);
        },
        isControlsOpen: () => helpOpen,
        setActions(actions) {
          if (!closed) {
            currentActions = actions;
            renderGameActions();
          }
        },
      },
    });
    currentGameInstance = instance;
    instance.prepare();
    fitGameCanvas();
    instance.setPresentationPaused?.(gameOverlayOpen);
    instance.onShellOverlayChange?.(gameOverlayOpen);
    instance.start();
    isRunning = true;
    canvas.dataset.gameRunning = 'true';
    setLoadingOverlay(false);
    updateActionButton();
    updateGameTitle();
    renderControls();
    focusGameSurface();
    window.dispatchEvent(new Event('carrick:ready'));
  } catch (error) {
    fail(error);
  }
}
