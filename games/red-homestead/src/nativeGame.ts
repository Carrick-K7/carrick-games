// SPDX-License-Identifier: GPL-3.0-or-later
import { BaseGame, type GameHost, type GameViewport } from '@carrick/game-sdk/game';
import { hasGameLifecycle, hasLocalInputPreparation, type LocalInputPreparationAttempt, type LocalInputPreparationCapability } from '@carrick/lifecycle';
import type { InstallationFile, ViewRect } from '@carrick/ra2-native';
import { NativeSessionOwner } from './nativeSessionOwner.js';
import { NativeHomes, type NativeHomeSelection } from './nativeHomes.js';
import { NativeGameUi } from './nativeGameUi.js';
import { prepareNativeResources, selectNativeInstallation, type NativeProfile, type PreparedNativeResources } from './nativeResources.js';
import { loadNativeRuntimeAssets, type PreparedNativeRuntime } from './nativeRuntimeAssets.js';
import './nativeGame.css';

/** The owning release entry runs the original program only after a trusted local-file Run. */
export class NativeGame extends BaseGame {
  private readonly root: HTMLElement;
  private readonly owner: NativeSessionOwner | null;
  private readonly homes: NativeHomes | null;
  private readonly resolveAsset: GameHost['assetUrl'];
  private readonly beginInput?: LocalInputPreparationCapability['begin'];
  private readonly reportLocal?: (state: 'loading' | 'stopped') => void;
  private inputAttempt: LocalInputPreparationAttempt | null = null;
  private presentationStarted = false;
  private localCheckPending = false;
  private ui: NativeGameUi | null = null;
  private runtime: PreparedNativeRuntime | null = null;
  private resources: PreparedNativeResources | null = null;
  private files: InstallationFile[] = [];
  private reselectDirectoryAfterClose = false;
  private profile: NativeProfile | null = 'original'; // null: restore selected, verified recipe still unknown
  private mode: 'temporary' | 'persistent' = 'temporary';
  private sessionMode: 'temporary' | 'persistent' | null = null;
  private selection: NativeHomeSelection | null = null;
  private selectionEpoch = 0;
  private preparation: AbortController | null = null;
  private readonly runtimeAbort = new AbortController();
  private runtimeEpoch = 0;
  private lifeEpoch = 0;
  private disposed = false;
  private destruction: Promise<void> | null = null;
  private stopping: Promise<void> | null = null;
  private managerOpen = true;
  private overlayOpen = false;
  private hidden = false;
  private manualPause = false;
  private preparing = false;
  private runtimeLoading = false;
  private runtimeError: string | null = null;
  private active = false;
  private launching = false;
  private closing = false;
  private closeFailed = false;
  private exportable = false;
  private message = '';
  private note: { zh: string; en: string } | null = null;
  private failed = false;
  private language = '';
  private dark: boolean | null = null;
  private observedState = '';
  private content: ViewRect = { x: 0, y: 64, width: 960, height: 576 };
  private heldMouse = new Set<number>();
  private heldKeys = new Set<string>();
  private touch: number | null = null;
  private lastTouchTime = -Infinity;
  private readonly mouseUps = new WeakSet<Event>();
  private readonly urls = new Set<string>();
  constructor(host: GameHost) {
    super(host);
    const root = this.canvas.closest<HTMLElement>('#gameApp'); if (!root) throw new Error('native-game-root-required'); this.root = root;
    // No DB, resource preflight, NativeSession/audio or writer before the capability gate.
    if (!hasLocalInputPreparation(host) || typeof host.assetUrl !== 'function') {
      this.owner = null; this.homes = null; this.resolveAsset = undefined;
      this.notice('此宿主不支持所需的本地文件准备或安全关闭。未启动原程序，也不会写入存档。',
        'This host does not support local file preparation or safe close. No VM or writer was started.');
      this.failed = true;
      // An older reporting host must not mark this compatibility page as a successful start.
      if (hasGameLifecycle(host)) host.lifecycle.report('stopped');
    } else {
      this.resolveAsset = host.assetUrl.bind(host);
      this.beginInput = host.preparation.begin.bind(host.preparation);
      this.reportLocal = host.lifecycle.report.bind(host.lifecycle);
      this.owner = new NativeSessionOwner(host); this.homes = new NativeHomes(host); this.reportLocal('loading');
    }
  }
  private text(zh: string, en: string) { return this.isZhLang() ? zh : en; }
  private notice(zh: string, en: string) { this.note = { zh, en }; this.message = this.text(zh, en); }
  init(): void {
    if (this.disposed || this.ui) return;
    this.ui = new NativeGameUi(this.root, {
      files: files => this.replaceInstallation(files),
      inputPresentationChanged: () => this.reportInputIfReady(),
      profile: profile => { if (this.busy()) return; this.profile = profile; this.selection = null; if (profile === 'original') this.mode = 'temporary'; this.prepareSelection(); },
      mode: mode => { if (this.busy() || !this.profile) return; this.mode = this.profile === 'original' ? 'temporary' : mode; this.refreshUi(); },
      backup: file => this.choose(() => this.homes!.importCandidate(file)),
      configuration: file => { if (this.selection) this.choose(() => this.homes!.attachConfiguration(this.selection!, file)); },
      select: id => this.choose(() => this.homes!.select(id)), refresh: () => this.refreshHomes(),
      clear: () => { if (this.busy()) return; this.selection = null; if (!this.profile) { this.profile = 'original'; this.mode = 'temporary'; } this.prepareSelection(); },
      run: event => this.runNative(event), stop: () => { void this.finishSession().catch(error => this.error(error)); },
      resume: () => { if (!this.active || this.launching || this.closing) return; this.managerOpen = false; this.syncPause(); this.refreshUi(); this.canvas.focus(); },
      export: () => this.exportCommitted(), retry: () => { if (!this.active && !this.busy()) void this.loadRuntime(); },
    });
    this.refreshUi(); if (this.owner) void this.loadRuntime();
  }
  protected onStart(): void {
    if (this.disposed) return;
    // start() may be called again after the host fenced the earlier preparation attempt.
    const alreadyStarted = this.presentationStarted;
    if (!this.files.length && !this.failed && (alreadyStarted || !this.localCheckPending)) this.beginLocalCheck();
    this.presentationStarted = true; this.hidden = document.hidden; this.refreshUi();
    // BaseGame.start() can restart its RAF without running the stop() cleanups. Keep one listener set.
    if (alreadyStarted) return;
    const release = () => this.releaseInput();
    const visibility = () => {
      this.hidden = document.hidden; this.releaseInput(); this.syncPause();
      if (this.hidden && this.inputAttempt) this.endLocalCheck();
      else if (!this.hidden) this.returnToInput();
    };
    const wheel = (event: WheelEvent) => {
      if (!this.canInput()) return;
      const point = this.canvasPoint(event.clientX, event.clientY);
      const delta = -event.deltaY * (event.deltaMode === 1 ? 40 : event.deltaMode === 2 ? this.height : 1);
      if (this.owner!.input.wheel(delta, point.x, point.y, event)) { event.preventDefault(); this.unlock(event); }
    };
    const context = (event: Event) => { if (this.active) event.preventDefault(); };
    this.canvas.addEventListener('wheel', wheel, { passive: false }); this.canvas.addEventListener('contextmenu', context);
    this.canvas.addEventListener('touchcancel', release); window.addEventListener('blur', release); document.addEventListener('visibilitychange', visibility);
    this.registerCleanup(() => {
      this.canvas.removeEventListener('wheel', wheel); this.canvas.removeEventListener('contextmenu', context);
      this.canvas.removeEventListener('touchcancel', release); window.removeEventListener('blur', release); document.removeEventListener('visibilitychange', visibility);
    });
    this.host.presentation?.setActions?.([
      { id: 'native-management', label: 'Local resources & native homes', labelZh: '本地资源与原生家园', run: () => this.openManager() },
      { id: 'native-pause', label: 'Toggle host pause', labelZh: '切换宿主暂停', run: () => { this.manualPause = !this.manualPause; this.syncPause(); } },
    ]);
  }
  update(_dt: number): void {
    // Only presentation state. Native CPU/EXE owns every gameplay clock and mechanic.
    if (this.disposed) return;
    const state = this.owner?.state;
    if (state && state !== this.observedState) {
      this.observedState = state;
      if (state === 'running') this.launching = false;
      if (state === 'failed') { this.launching = false; this.active = false; this.managerOpen = true; this.error(this.owner?.error ?? new Error('native-session-failed')); this.drainOwnerBeforeRetry(); }
      if (state === 'stopped' && this.active && !this.closing) void this.finishSession().catch(error => this.error(error));
      this.refreshUi();
    }
    const language = this.isZhLang() ? 'zh' : 'en'; if (language !== this.language) {
      this.language = language; this.ui?.language(language === 'zh');
      if (this.note) this.message = this.text(this.note.zh, this.note.en); this.refreshUi();
    }
    const dark = this.isDarkTheme(); if (dark !== this.dark) { this.dark = dark; this.ui?.theme(dark); }
  }
  draw(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = this.isDarkTheme() ? '#101916' : '#e6eae7'; ctx.fillRect(0, 0, this.width, this.height);
    if (!this.disposed) this.owner?.draw(ctx, this.content);
  }
  setViewport(viewport: GameViewport): void {
    const safe = viewport.safeArea;
    this.content = { x: safe.left, y: safe.top + 64, width: Math.max(1, viewport.width - safe.left - safe.right), height: Math.max(1, viewport.height - safe.top - safe.bottom - 64) };
    this.ui?.safeArea(safe); this.resizeLogicalViewport(viewport); this.reportInputIfReady();
  }
  setPresentationPaused(paused: boolean): void {
    super.setPresentationPaused(paused); this.releaseInput();
    void this.owner?.setPresentationPaused(paused).catch(error => this.error(error));
  }
  onShellOverlayChange(open: boolean): void {
    this.overlayOpen = open; this.releaseInput(); this.refreshUi();
    if (!open) this.returnToInput();
  }
  restart(): void { this.openManager(); this.returnToInput(); } // Never use BaseGame.restart to silently replace a persistent VM.
  private openManager(): void {
    if (this.disposed) return;
    this.managerOpen = true; this.releaseInput(); this.syncPause();
    if (this.active && !this.launching && !this.closing && !this.failed) {
      this.notice('结束当前会话后才能更换安装、场景或家园。持久家园请先用原版菜单保存；临时会话结束后不保留。',
        'End the current session before changing installation, profile or home. Save persistent homes in the original menu first; temporary sessions are discarded.');
    }
    this.refreshUi();
  }
  private syncPause(): void {
    if (this.disposed) return;
    void this.owner?.setManualPaused(this.manualPause || this.hidden || this.managerOpen && this.active && !this.launching).catch(error => this.error(error));
  }
  private releaseInput(): void { this.heldMouse.clear(); this.heldKeys.clear(); this.touch = null; this.owner?.releaseInput(); }
  private forwardKey(event: KeyboardEvent, down: boolean): boolean {
    return this.owner!.input.key({ code: event.code, key: event.key, altKey: event.altKey, ctrlKey: event.ctrlKey, metaKey: event.metaKey,
      shiftKey: event.shiftKey, repeat: event.repeat, isComposing: event.isComposing }, down);
  }
  private canInput(): boolean { return !this.disposed && this.active && !this.launching && !this.closing && !this.managerOpen && !this.overlayOpen && !this.presentationPaused && !this.hidden; }
  private unlock(event: Event): void { if (event.isTrusted) void this.owner?.unlockAudio().catch(error => this.error(error)); }
  handleInput(event: KeyboardEvent | TouchEvent | MouseEvent): void {
    if (!this.canInput()) return;
    // Terminate accepted game gestures before filtering their NEW target. SDK also listens on
    // window: a canvas press may end over a Shell button/field without any overlay or window blur.
    if (event instanceof MouseEvent && event.type === 'mouseup') {
      if (this.mouseUps.has(event) || !this.heldMouse.delete(event.button)) return;
      this.mouseUps.add(event);
      const point = this.canvasPoint(event.clientX, event.clientY);
      this.owner!.input.button(event.button, false, point.x, point.y, event);
      return;
    }
    if (event instanceof KeyboardEvent && event.type === 'keyup') {
      // NativeInputBridge.key(false) can mutate guest key state even for an unowned key.
      // Only a keydown actually accepted by this game establishes termination ownership.
      if (this.heldKeys.delete(event.code) && this.forwardKey(event, false)) event.preventDefault();
      return;
    }
    const target = event.target instanceof Element ? event.target : null;
    if (target && target !== this.canvas && target.closest('button,input,select,textarea,a,[contenteditable],.rh-native-ui')) return;
    if (event instanceof KeyboardEvent) {
      if (event.type === 'keydown' && this.forwardKey(event, true)) { this.heldKeys.add(event.code); event.preventDefault(); this.unlock(event); }
      return;
    }
    if (typeof TouchEvent !== 'undefined' && event instanceof TouchEvent) {
      this.lastTouchTime = event.timeStamp;
      if (event.touches.length > 1) { this.releaseInput(); event.preventDefault(); return; }
      const changed = [...event.changedTouches].find(item => this.touch === null || item.identifier === this.touch); if (!changed) return;
      const point = this.canvasPoint(changed.clientX, changed.clientY);
      if (event.type === 'touchstart') { this.touch = changed.identifier; this.owner!.input.button(0, true, point.x, point.y); this.unlock(event); }
      else if (this.touch !== changed.identifier) return;
      else if (event.type === 'touchmove') this.owner!.input.move(point.x, point.y);
      else if (event.type === 'touchend') { this.owner!.input.button(0, false, point.x, point.y); this.touch = null; }
      event.preventDefault(); return;
    }
    const mouse = event as MouseEvent;
    if (mouse.timeStamp - this.lastTouchTime < 800 || this.touch !== null) return;
    const point = this.canvasPoint(mouse.clientX, mouse.clientY);
    if (mouse.type === 'mousedown') {
      if (target !== this.canvas) return;
      if (this.owner!.input.button(mouse.button, true, point.x, point.y, mouse, mouse.detail)) { this.heldMouse.add(mouse.button); mouse.preventDefault(); this.unlock(mouse); }
    } else if (mouse.type === 'mousemove' && target === this.canvas) this.owner!.input.move(point.x, point.y, mouse);
  }
  // Applies to setup changes, not guest input, Resume or Stop. A paused live session still owns its original home.
  private busy(): boolean { return this.disposed || !this.owner || this.active || this.launching || this.closing; }
  private inLocalSetup(): boolean { return !this.busy() && !this.active && !this.closeFailed; }
  /** UI preflight only; NativeHomes and NativeSession still enforce the full identity before writes. */
  private otherRuntime(): boolean {
    const expected = this.selection?.snapshot.metadata.identity.runtime, runtime = this.runtime?.runtime;
    return !!expected && !!runtime && (expected.id !== runtime.id || expected.version !== runtime.version || expected.sha256 !== runtime.sha256);
  }
  private beginLocalCheck(): void {
    this.inputAttempt = null;
    if (!this.inLocalSetup()) return;
    this.localCheckPending = true;
    // A missing restore sidecar cannot be satisfied by choosing the installation folder.
    if (this.profile === null || this.otherRuntime()) { this.endLocalCheck(); return; }
    const input = this.ui?.installation;
    if (!this.files.length && input && this.root.contains(input) && input.ownerDocument.getElementById(input.id) === input) {
      this.inputAttempt = this.beginInput!(input.id);
    } else this.reportLocal?.('loading'); // Withdraw an existing receipt before validating another selection.
  }
  private endLocalCheck(): void {
    this.inputAttempt = null;
    if (!this.localCheckPending) return;
    this.localCheckPending = false;
    if (this.inLocalSetup()) this.reportLocal?.('stopped');
  }
  private reportInputIfReady(): void {
    if (!this.inLocalSetup() || !this.localCheckPending || !this.presentationStarted || this.runtimeLoading || this.preparing) return;
    if (this.profile === null || this.otherRuntime() || this.failed || this.runtimeError || this.files.length) { this.endLocalCheck(); return; }
    if (this.runtime && !this.hidden && !this.overlayOpen && !this.presentationPaused && this.managerOpen) {
      this.inputAttempt?.report('awaiting-input'); // Only the current host can accept this specific input.
    }
  }
  private returnToInput(): void {
    if (this.presentationStarted && this.inLocalSetup() && !this.files.length && !this.failed && !this.runtimeError && !this.preparing) {
      this.beginLocalCheck(); this.reportInputIfReady();
    }
  }
  private replaceInstallation(list: FileList): void {
    if (this.busy()) {
      // Do not retarget the live owner if an old chooser delivers a late change. After close its DOM FileList
      // can no longer represent the prepared bytes, so the next Run must require an explicit new choice.
      if (!this.disposed && (this.active || this.launching || this.closing)) this.reselectDirectoryAfterClose = true;
      return;
    }
    try { this.files = list.length ? selectNativeInstallation(list) : []; }
    catch (error) {
      // A rejected replacement must not keep a valid old directory (or its in-flight result) runnable.
      ++this.selectionEpoch; this.preparation?.abort(); this.files = []; this.resources = null; this.preparing = false;
      this.endLocalCheck(); this.error(error); return;
    }
    this.prepareSelection();
  }
  private requestMissingConfiguration(): void {
    this.notice('缺少匹配配置，请选择配置文件以识别原场景。', 'Select the matching configuration file to identify the saved profile.');
  }
  private prepareSelection(): void {
    const ticket = ++this.selectionEpoch; this.preparation?.abort(); const controller = new AbortController(); this.preparation = controller;
    this.resources = null; this.preparing = !!this.files.length; this.beginLocalCheck();
    this.notice('正在本地准备资源；不会启动原程序或取得写入权。', 'Preparing local resources; no VM or writer is started.'); this.failed = false; this.refreshUi();
    if (this.otherRuntime()) { this.preparing = false; this.refreshUi(); return; }
    if (!this.profile) { this.preparing = false; this.requestMissingConfiguration(); this.refreshUi(); return; }
    if (!this.files.length) { this.preparing = false; this.notice('请选择本地完整安装。', 'Choose a complete local installation.'); this.refreshUi(); return; }
    void prepareNativeResources(this.files, this.profile, controller.signal).then(resources => {
      if (this.disposed || ticket !== this.selectionEpoch) return;
      this.resources = resources;
      if (resources.profile === 'experimental-soviet-isle-construction') {
        this.notice('新局在原版 Single Player → New Campaign 选 Soviet；恢复请用原 Load。地图设置了动员兵/犀牛四个武器槽。仅验证了临时建设，未验证苏军存档恢复或禁火。',
          'New game: Single Player → New Campaign → Soviet. For a restore, use the original Load menu. The map changes four Conscript/Rhino slots. Only temporary construction was tested; Soviet save/restore and firing behavior remain unverified.');
      } else this.notice('本地准备完成。运行时还会严格验证；实验单人场景不等于全面和平。', 'Local preparation ready. Runtime validation remains required; experimental single-house is not fully peaceful.');
    }, error => { if (!this.disposed && ticket === this.selectionEpoch) this.error(error); }).finally(() => {
      if (!this.disposed && ticket === this.selectionEpoch) { this.preparing = false; this.refreshUi(); }
    });
  }
  private async loadRuntime(): Promise<void> {
    if (!this.owner || this.disposed || this.active || this.runtimeLoading) return;
    const ticket = ++this.runtimeEpoch; this.runtimeLoading = true; this.runtime = null; this.runtimeError = null; this.failed = false;
    this.beginLocalCheck();
    this.notice('正在验证本游戏的固定运行工件…', 'Checking this game’s immutable runtime artifacts…'); this.refreshUi();
    try {
      const runtime = await loadNativeRuntimeAssets(this.resolveAsset!, this.runtimeAbort.signal);
      if (this.disposed || ticket !== this.runtimeEpoch) return; this.runtime = runtime;
      if (!this.failed && this.profile === null) this.requestMissingConfiguration();
      else if (!this.failed && !this.files.length) this.notice('运行工件已校验。请选择本地原版安装目录，文件不会上传。', 'Runtime files verified. Choose your local original installation folder; no files are uploaded.');
    } catch (error) { if (!this.disposed && ticket === this.runtimeEpoch) { this.runtimeError = error instanceof Error ? error.message : String(error); this.error(error); } }
    finally { if (!this.disposed && ticket === this.runtimeEpoch) { this.runtimeLoading = false; this.refreshUi(); } }
  }
  private choose(operation: () => Promise<NativeHomeSelection>): void {
    if (this.busy() || !this.homes) return;
    const ticket = ++this.selectionEpoch; this.preparation?.abort(); this.resources = null; this.preparing = true;
    this.beginLocalCheck(); this.refreshUi();
    void operation().then(selection => {
      if (this.disposed || ticket !== this.selectionEpoch) return;
      this.selection = selection; this.profile = selection.profile; this.mode = 'persistent'; this.prepareSelection();
    }, error => { if (!this.disposed && ticket === this.selectionEpoch) this.error(error); }).finally(() => {
      if (!this.disposed && ticket === this.selectionEpoch) { this.preparing = false; this.refreshUi(); }
    });
  }
  private refreshHomes(): void {
    if (!this.homes || this.busy()) return; const ticket = this.lifeEpoch;
    void this.homes.list().then(rows => { if (!this.disposed && ticket === this.lifeEpoch) this.ui?.setHomes(rows); }, error => this.error(error));
  }
  private ready(): boolean {
    return !!this.owner && !!this.runtime && !!this.resources && !this.active && !this.preparing && !this.runtimeLoading && !this.closeFailed && !this.busy()
      && !this.otherRuntime() && (!this.selection || !!this.selection.configuration);
  }
  private runNative(event: MouseEvent): void {
    if (!event.isTrusted || !this.ready() || !this.homes) return;
    const ticket = ++this.lifeEpoch;
    this.endLocalCheck();
    try {
      const configuration = this.homes.configure(this.resources!, this.runtime!.runtime, this.mode, this.ui!.label, this.selection);
      this.sessionMode = this.mode;
      this.managerOpen = false; this.active = true; this.launching = true; this.exportable = false; this.failed = false;
      this.syncPause(); this.refreshUi();
      // No await here: resources/recipe are prepared, and configuration storage is inside activation.
      const started = this.owner!.start(configuration);
      void started.then(() => {
        if (this.disposed || ticket !== this.lifeEpoch) return;
        if (this.owner!.state === 'running') this.launching = false;
        this.refreshUi(); this.canvas.focus({ preventScroll: true });
      }, error => { if (!this.disposed && ticket === this.lifeEpoch) { this.launching = false; this.active = false; this.managerOpen = true; this.error(error); this.drainOwnerBeforeRetry(); } });
    } catch (error) { this.active = false; this.launching = false; this.managerOpen = true; this.error(error); }
  }
  private drainOwnerBeforeRetry(): void {
    if (!this.owner || this.disposed || this.stopping || this.closeFailed) return;
    // Native failure starts its own async close. Do not enable a new Run until that receipt settles:
    // otherwise owner would correctly queue it, but the original trusted audio gesture would be lost.
    this.closing = true; this.exportable = false; this.releaseInput(); this.refreshUi();
    const task = this.owner.stop().catch(error => { this.closeFailed = true; this.error(error); throw error; })
      .finally(() => { this.closing = false; this.stopping = null; this.refreshUi(); });
    this.stopping = task; void task.catch(() => {});
  }
  private finishSession(): Promise<void> {
    if (this.stopping) return this.stopping;
    if (!this.owner || !this.homes || this.disposed) return Promise.resolve();
    if (this.preparing && !this.active) {
      ++this.selectionEpoch; this.preparation?.abort(); this.preparing = false; this.resources = null;
      this.notice('准备已取消。重新选择资源后才能运行；没有创建 VM 或 writer。', 'Preparation cancelled. Reselect resources before Run; no VM or writer was created.');
      this.refreshUi(); return Promise.resolve();
    }
    ++this.lifeEpoch; this.closing = true; this.launching = false; this.active = false; this.managerOpen = true; this.exportable = false;
    this.releaseInput(); this.refreshUi();
    const task = this.homes.stop(this.owner).then(() => {
      if (this.disposed) return; this.exportable = this.sessionMode === 'persistent';
      this.notice('执行已停止。Stop 不是 Save，不证明多笔 Save 完成；只能导出已提交的文件。', 'Execution stopped. Stop is not Save and does not prove a complete multi-write world; only committed files can be exported.');
    }, error => { this.closeFailed = true; this.error(error); throw error; }).finally(() => { this.closing = false; this.stopping = null; this.refreshUi(); });
    this.stopping = task; void task.catch(() => {}); return task;
  }
  private exportCommitted(): void {
    if (!this.homes || !this.exportable || this.busy()) return; const ticket = this.lifeEpoch;
    void this.homes.exportStopped().then(result => {
      if (this.disposed || ticket !== this.lifeEpoch) return;
      for (const url of this.urls) URL.revokeObjectURL(url); this.urls.clear();
      const links = [{ label: 'Native SAV backup / 原生备份', bytes: result.backup, suffix: 'cgrsav' }, { label: 'Configuration / 配置', bytes: result.configuration, suffix: 'configuration.json' }].map(file => {
        const url = URL.createObjectURL(new Blob([new Uint8Array(file.bytes)], { type: 'application/octet-stream' })); this.urls.add(url);
        return { label: file.label, url, name: `native-${result.sessionId}.${file.suffix}` };
      }); this.ui?.downloadsReady(links);
      this.notice('请分别下载两份文件；不含源资源。导出不是原版 Load 成功证明。', 'Download both files; source resources are excluded. Export is not proof of native Load.'); this.refreshUi();
    }, error => this.error(error));
  }
  private error(error: unknown): void { if (!this.disposed) { this.failed = true; this.note = null; this.message = error instanceof Error ? error.message : String(error); this.refreshUi(); } }
  private refreshUi(): void {
    if (this.disposed) return;
    const resetDirectory = this.reselectDirectoryAfterClose && !this.busy();
    if (resetDirectory) {
      this.reselectDirectoryAfterClose = false; ++this.selectionEpoch; this.preparation?.abort();
      this.files = []; this.resources = null; this.preparing = false;
      if (this.ui) this.ui.installation.value = '';
      if (!this.failed && !this.runtimeError) this.notice('运行期间收到的目录变更未应用。请在下次运行前重新选择安装目录。',
        'The directory change during this session was not applied. Reselect the installation before the next Run.');
    }
    const incompatible = this.otherRuntime();
    const message = incompatible && !this.failed ? this.text('这个存档由另一运行版本创建，不能在此版本打开。原存档未改；请使用对应版本，或清除待恢复选择。',
      'This home was saved with a different runtime. The save is unchanged. Use its matching version or clear the restore selection.') : this.message;
    this.ui?.update({ open: this.managerOpen || !this.active || this.launching || this.closing, hidden: this.overlayOpen,
      busy: this.busy(), run: this.ready(), stop: (this.active || this.preparing) && !this.closing, resume: this.active && !this.launching && !this.closing,
      export: this.exportable && !this.busy(), profile: this.profile, mode: this.mode, selectedId: this.selection?.snapshot.metadata.sessionId ?? null, message: this.runtimeError ?? message, error: incompatible || this.failed || this.runtimeError !== null });
    if (resetDirectory && this.presentationStarted && !this.failed && !this.runtimeError) this.beginLocalCheck();
    this.reportInputIfReady();
  }
  stop(): void {
    this.presentationStarted = false; this.endLocalCheck();
    super.stop(); this.releaseInput();
    if (!this.disposed && this.owner && (this.active || this.launching || this.closing)) {
      ++this.lifeEpoch; this.active = false; this.launching = false;
      this.drainOwnerBeforeRetry();
    }
  }
  destroy(): Promise<void> {
    if (this.destruction) return this.destruction;
    let resolve!: () => void, reject!: (error: unknown) => void;
    this.destruction = new Promise<void>((yes, no) => { resolve = yes; reject = no; }); void this.destruction.catch(() => {});
    this.disposed = true; ++this.lifeEpoch; ++this.selectionEpoch; ++this.runtimeEpoch;
    this.preparation?.abort(); this.runtimeAbort.abort(); this.ui?.destroy(); this.ui = null;
    for (const url of this.urls) URL.revokeObjectURL(url); this.urls.clear(); this.host.presentation?.setActions?.([]);
    super.destroy();
    const native = this.owner?.destroy() ?? Promise.resolve();
    void (async () => { let error: unknown; try { await native; } catch (cause) { error = cause; }
      try { await this.homes?.close(); } catch (cause) { error ??= cause; } if (error) throw error;
    })().then(resolve, reject);
    return this.destruction;
  }
  getDiagnostics() {
    return { kind: 'internal-native-adapter', state: this.owner?.state ?? 'unsupported', profile: this.profile, mode: this.mode,
      resourcesReady: !!this.resources, runtimeReady: !!this.runtime, active: this.active, preparing: this.preparing,
      launching: this.launching, closing: this.closing, managerOpen: this.managerOpen, paused: this.owner?.paused ?? true,
      error: this.runtimeError ?? (this.failed ? this.message : null), content: { ...this.content }, selection: this.selection?.snapshot.metadata.sessionId ?? null };
  }
}
