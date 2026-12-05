// SPDX-License-Identifier: GPL-3.0-or-later
import type { GameHost } from '@carrick/game-sdk/game';
import { hasGameLifecycle, type GameLifecycleState } from '@carrick/lifecycle';
import { NativeSession, type NativeSessionOptions, type NativeInputBridge, type ViewRect } from '@carrick/ra2-native';

/** The caller supplies local resources/identity and an explicit writer-adoption intent.
 * NativeSession, not this adapter, still performs every installation/mod/runtime check.
 */
export type NativeSessionConfiguration = Omit<NativeSessionOptions, 'assetUrl' | 'onStatus' | 'onError'>;
export type NativeOwnerStatus = Parameters<NonNullable<NativeSessionOptions['onStatus']>>[0];
type Input = Pick<NativeInputBridge, 'key' | 'move' | 'button' | 'wheel'>;
interface Intent {
  generation: number;
  controller: AbortController;
  detach: () => void;
  promise: Promise<void>;
  resolve: () => void;
  reject: (error: unknown) => void;
  session: NativeSession | null;
  closing: Promise<void> | null;
  pausePending: boolean;
  pauseRevision: number;
  pausePromise: Promise<void>;
  activations: Set<Promise<void>>;
}
function failure(error: unknown): Error { return error instanceof Error ? error : new Error(String(error)); }
function cancelled(): Error { return new DOMException('Native session intent cancelled', 'AbortError'); }
/** Observe internally too: event handlers may intentionally not await, but callers still get rejection. */
function observed<T>(promise: Promise<T>): Promise<T> { void promise.catch(() => {}); return promise; }
function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void, reject!: (error: unknown) => void;
  const promise = observed(new Promise<T>((yes, no) => { resolve = yes; reject = no; }));
  return { promise, resolve, reject };
}

/** Game-owned lifecycle only. No DOM, VM clock, replacement renderer, Save command or IDB implementation.
 * start() is idempotent for the current intent; replace() explicitly requests a new configuration.
 * stop() terminates the current VM (never pause/resume). destroy() permanently ends this owner.
 * A rejected close remains a fence: this owner cannot safely create another session afterwards.
 */
export class NativeSessionOwner {
  private readonly assetUrl: NonNullable<GameHost['assetUrl']>;
  private readonly report: (state: GameLifecycleState) => void;
  private intent: Intent | null = null;
  private generation = 0;
  private closeBarrier: Promise<void> | null = null;
  private closeFailure: Error | null = null;
  private destroyed = false;
  private destruction: Promise<void> | null = null;
  private presentationPaused = false;
  private manuallyPaused = false;
  private stateValue: GameLifecycleState = 'stopped';
  private statusValue: NativeOwnerStatus | null = null;
  private errorValue: Error | null = null;

  /** A stable, gated facade: retaining it never retains permission to address an old guest. */
  readonly input: Input = {
    key: (...args) => this.forward(input => input.key(...args)),
    move: (...args) => this.forward(input => input.move(...args)),
    button: (...args) => this.forward(input => input.button(...args)),
    wheel: (...args) => this.forward(input => input.wheel(...args)),
  };

  constructor(host: GameHost) {
    // These checks precede NativeSession construction, audio and writer activation in every mode.
    if (!hasGameLifecycle(host)) throw new Error('native-owner-lifecycle-required');
    if (typeof host.assetUrl !== 'function') throw new Error('native-owner-asset-url-required');
    this.assetUrl = host.assetUrl.bind(host);
    this.report = host.lifecycle.report.bind(host.lifecycle);
  }
  get state(): GameLifecycleState { return this.stateValue; }
  get status(): NativeOwnerStatus | null { return this.statusValue ? { ...this.statusValue } : null; }
  get error(): Error | null { return this.errorValue; }
  get paused(): boolean { return this.presentationPaused || this.manuallyPaused; }

  start(configuration: NativeSessionConfiguration, signal?: AbortSignal): Promise<void> {
    if (this.destroyed) return observed(Promise.reject(new Error('native-owner-destroyed')));
    if (this.intent) return this.intent.promise;
    return this.request(configuration, signal);
  }
  replace(configuration: NativeSessionConfiguration, signal?: AbortSignal): Promise<void> {
    return this.request(configuration, signal);
  }
  private request(configuration: NativeSessionConfiguration, signal?: AbortSignal): Promise<void> {
    if (this.destroyed) return observed(Promise.reject(new Error('native-owner-destroyed')));
    if (this.closeFailure) return observed(Promise.reject(this.closeFailure));
    // A cancelled candidate cannot terminate the still-live current session.
    if (signal?.aborted) return observed(Promise.reject(signal.reason ?? cancelled()));
    let options: NativeSessionConfiguration;
    try {
      const { activateWrites, ...data } = configuration;
      // A request may wait for an old close. Snapshot now, not later at construction.
      options = { ...structuredClone(data), activateWrites };
    } catch (error) { return observed(Promise.reject(error)); }
    const previous = this.intent;
    this.intent = null;
    if (previous) this.close(previous);
    const completion = deferred<void>();
    const intent: Intent = {
      generation: ++this.generation, controller: new AbortController(), detach: () => {},
      ...completion, session: null, closing: null, pausePending: false, pauseRevision: 0,
      pausePromise: Promise.resolve(), activations: new Set(),
    };
    this.intent = intent;
    this.errorValue = null;
    this.statusValue = null;
    if (signal) {
      const abort = () => { if (this.live(intent)) void this.stop(); };
      signal.addEventListener('abort', abort, { once: true });
      intent.detach = () => signal.removeEventListener('abort', abort);
      if (signal.aborted) { abort(); return intent.promise; }
    }
    this.publish('loading');
    // Do not defer a first launch: NativeSession.start preserves the caller's actual audio gesture.
    if (this.closeBarrier) {
      void this.closeBarrier.then(() => this.launch(intent, options), error => this.fail(intent, error));
    } else this.launch(intent, options);
    return intent.promise;
  }
  private live(intent: Intent): boolean {
    return !this.destroyed && this.intent === intent && intent.generation === this.generation
      && !intent.controller.signal.aborted && !intent.closing;
  }
  private launch(intent: Intent, options: NativeSessionConfiguration): void {
    if (!this.live(intent)) return;
    if (this.closeFailure) { this.fail(intent, this.closeFailure); return; }
    try {
      const activate = options.activateWrites;
      intent.session = new NativeSession({
        ...options, assetUrl: this.assetUrl,
        activateWrites: activate ? (identity, signal) => {
          if (!this.live(intent) || signal.aborted) return observed(Promise.reject(cancelled()));
          // Native cancellation can stop awaiting adoption before the underlying transaction settles.
          // Register first: the caller's closure may synchronously reenter stop/destroy.
          const receipt = deferred<void>();
          intent.activations.add(receipt.promise);
          const settled = () => { intent.activations.delete(receipt.promise); receipt.resolve(); };
          try {
            const adoption = activate(identity, signal);
            // Drain completion only. Preserve the original writer/error and never undo/rebase a CAS.
            void Promise.resolve(adoption).then(settled, settled);
            return adoption;
          } catch (error) { settled(); throw error; }
        } : undefined,
        onStatus: status => this.onStatus(intent, status),
        onError: error => this.fail(intent, error),
      });
      // Also handle a synchronously reentrant factory/callback without leaking its returned session.
      if (!this.live(intent)) { this.close(intent); return; }
      if (this.paused) this.applyPause(intent);
      if (!this.live(intent)) return;
      const starting = intent.session.start();
      void Promise.resolve(starting).then(() => {
        if (this.live(intent)) intent.resolve();
        // Fulfillment is not proof of phase=running. Only onStatus supplies that observation.
      }, error => this.fail(intent, error));
    } catch (error) { this.fail(intent, error); }
  }
  private onStatus(intent: Intent, status: NativeOwnerStatus): void {
    if (!this.live(intent)) return;
    this.statusValue = { ...status };
    switch (status.phase) {
      case 'blocked': case 'error': this.fail(intent, new Error(status.detail)); return;
      case 'exited': case 'stopped': void this.stop(); return;
      case 'running': this.publish('running'); return;
      case 'loading': case 'ready': this.publish('loading'); return;
    }
  }
  private publish(state: GameLifecycleState): void {
    this.stateValue = state;
    try { this.report(state); }
    catch (error) {
      this.stateValue = 'failed'; this.errorValue = failure(error);
      if (this.intent) this.fail(this.intent, error);
    }
  }
  private fail(intent: Intent, error: unknown): void {
    if (!this.live(intent)) return;
    this.errorValue = failure(error);
    intent.reject(this.errorValue);
    this.intent = null;
    const ticket = ++this.generation;
    const closing = this.close(intent);
    this.publish('failed');
    void closing.catch(closeError => {
      if (this.generation !== ticket) return;
      this.errorValue = failure(closeError); this.publish('failed');
    });
  }
  /** Revoke synchronously, then acknowledge NativeSession.destroy exactly once. */
  private close(intent: Intent): Promise<void> {
    if (intent.closing) return intent.closing;
    intent.detach(); intent.controller.abort(); intent.reject(cancelled());
    // A queued intent may own no session yet, but cancelling it must still observe
    // the predecessor's close. Otherwise destroy could acknowledge before that VM's writes settle.
    if (!intent.session) return this.closeBarrier ?? Promise.resolve();
    const completion = deferred<void>();
    intent.closing = completion.promise;
    this.closeBarrier = completion.promise;
    let releaseError: unknown;
    try { intent.session.input.releaseAll(); } catch (error) { releaseError = error; }
    let closing: Promise<void>;
    // Do not wait for pending start/audio/pause promises before installing the native terminal fence.
    try { closing = intent.session.destroy(); } catch (error) { closing = Promise.reject(error); }
    // Termination was requested above without waiting for adoption. A close receipt must still
    // drain every admitted activation, even when native destruction fails. No new one can enter.
    void Promise.allSettled([closing, ...intent.activations]).then(results => {
      const nativeClose = results[0]!;
      if (nativeClose.status === 'rejected') throw nativeClose.reason;
      if (releaseError !== undefined) throw releaseError;
    }).then(() => {
      if (this.closeBarrier === completion.promise) this.closeBarrier = null;
      completion.resolve();
    }, error => {
      this.closeFailure = failure(error);
      completion.reject(this.closeFailure);
    });
    return completion.promise;
  }
  stop(): Promise<void> {
    if (this.destruction) return this.destruction;
    const ticket = ++this.generation, intent = this.intent;
    this.intent = null;
    const closing = intent ? this.close(intent) : this.closeBarrier ?? Promise.resolve();
    this.publish(this.closeFailure ? 'failed' : 'loading');
    return observed(closing.then(() => {
      if (this.generation === ticket) this.publish('stopped');
    }, error => {
      if (this.generation === ticket) { this.errorValue = failure(error); this.publish('failed'); }
      throw error;
    }));
  }
  destroy(): Promise<void> {
    if (this.destruction) return this.destruction;
    const completion = deferred<void>();
    this.destruction = completion.promise;
    this.destroyed = true;
    const ticket = ++this.generation, intent = this.intent;
    this.intent = null;
    const closing = intent ? this.close(intent) : this.closeBarrier ?? Promise.resolve();
    this.publish(this.closeFailure ? 'failed' : 'loading');
    void closing.then(() => {
      if (this.generation === ticket) this.publish('stopped');
      completion.resolve();
    }, error => {
      this.errorValue = failure(error); this.publish('failed'); completion.reject(error);
    });
    return this.destruction;
  }

  setPresentationPaused(paused: boolean): Promise<void> {
    this.presentationPaused = paused; return this.pauseChanged();
  }
  setManualPaused(paused: boolean): Promise<void> {
    this.manuallyPaused = paused; return this.pauseChanged();
  }
  private pauseChanged(): Promise<void> {
    const intent = this.intent;
    if (!intent || !this.live(intent) || !intent.session) return Promise.resolve();
    return this.applyPause(intent);
  }
  private applyPause(intent: Intent): Promise<void> {
    const revision = ++intent.pauseRevision;
    intent.pausePending = true;
    try {
      intent.session!.input.releaseAll();
      // Invoke immediately, not behind an old resume: NativeSession installs the pause fence synchronously.
      const operation = intent.session!.setPresentationPaused(this.paused);
      intent.pausePromise = observed(Promise.resolve(operation).then(() => {
        if (this.live(intent) && revision === intent.pauseRevision) intent.pausePending = false;
      }, error => {
        this.fail(intent, error); throw error;
      }));
    } catch (error) {
      this.fail(intent, error); intent.pausePromise = observed(Promise.reject(error));
    }
    return intent.pausePromise;
  }
  releaseInput(): void {
    const intent = this.intent;
    if (!intent || !this.live(intent) || !intent.session) return;
    try { intent.session.input.releaseAll(); } catch (error) { this.fail(intent, error); }
  }
  private forward(action: (input: Input) => boolean): boolean {
    const intent = this.intent;
    if (!intent || !this.live(intent) || !intent.session || this.paused || intent.pausePending || this.statusValue?.phase !== 'running') return false;
    try { return action(intent.session.input); } catch (error) { this.fail(intent, error); return false; }
  }
  draw(ctx: CanvasRenderingContext2D, content: ViewRect): ViewRect | null {
    const intent = this.intent;
    if (!intent || !this.live(intent) || !intent.session) return null;
    try {
      const rect = intent.session.draw(ctx, content);
      if (this.paused || intent.pausePending) intent.session.input.setEnabled(false);
      return rect;
    } catch (error) { this.fail(intent, error); return null; }
  }
  unlockAudio(): Promise<boolean> {
    const intent = this.intent;
    if (!intent || !this.live(intent) || !intent.session || this.paused || intent.pausePending) return Promise.resolve(false);
    try {
      return observed(intent.session.unlockAudio().then(unlocked => this.live(intent) && unlocked, error => {
        this.fail(intent, error); throw error;
      }));
    } catch (error) { this.fail(intent, error); return observed(Promise.reject(error)); }
  }
}
