import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameHost } from '@carrick/game-sdk/game';
import type { LifecycleGameHost, GameLifecycleState } from '@carrick/lifecycle';
import type { NativeSessionOptions, NativeSaveIdentity, NativeModPlan } from '@carrick/ra2-native';

// Only this owning test substitutes the PUBLIC constructor. No Core/VM/IDB/game acceptance is claimed.
const injected = vi.hoisted(() => ({ construct: vi.fn() }));
vi.mock('@carrick/ra2-native', () => ({
  NativeSession: class { constructor(options: NativeSessionOptions) { return injected.construct(options); } },
}));
import { NativeSessionOwner, type NativeSessionConfiguration } from '../src/nativeSessionOwner.js';

function deferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void, reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
async function settle() { for (let i = 0; i < 12; i++) await Promise.resolve(); }
const identity = (): NativeSaveIdentity => ({
  game: 'ra2', executable: { name: 'game.exe', sha256: 'e'.repeat(64) },
  runtime: { id: 'synthetic-owner-test', version: '1', sha256: 'a'.repeat(64) },
  mod: { id: 'selected-installation-chunk-chain-v1', sha256: 'b'.repeat(64) },
});
function config(label = 'synthetic owner test'): NativeSessionConfiguration {
  return { label, files: [], runtimeIdentity: identity().runtime, mode: 'temporary' };
}
function host(base = 'release-a/'): LifecycleGameHost & { reports: GameLifecycleState[] } {
  const reports: GameLifecycleState[] = [];
  return {
    canvas: {} as HTMLCanvasElement, logicalWidth: 960, logicalHeight: 640,
    isDarkTheme: () => false, isZhLang: () => false, isPixelMode: () => false,
    getRecord: () => null, reportScore: () => {}, requestShellRender: () => {},
    assetUrl: path => `https://example.test/${base}${path}`, reports,
    lifecycle: { protocol: 'carrick-game-lifecycle', version: 1, awaitsDestroy: true, report: state => { reports.push(state); } },
  };
}
class FakeSession {
  options!: NativeSessionOptions;
  start = vi.fn((): Promise<void> => {
    this.options.onStatus?.({ phase: 'running', detail: 'Synthetic running event' });
    return Promise.resolve();
  });
  destroy = vi.fn((): Promise<void> => Promise.resolve());
  setPresentationPaused = vi.fn((_paused: boolean): Promise<void> => Promise.resolve());
  unlockAudio = vi.fn((): Promise<boolean> => Promise.resolve(true));
  draw = vi.fn((_ctx: CanvasRenderingContext2D, rect: { x: number; y: number; width: number; height: number }) => rect);
  input = {
    releaseAll: vi.fn(), setEnabled: vi.fn(), key: vi.fn(() => true), move: vi.fn(() => true),
    button: vi.fn(() => true), wheel: vi.fn(() => true),
  };
  status(phase: Parameters<NonNullable<NativeSessionOptions['onStatus']>>[0]['phase'], detail = phase) {
    this.options.onStatus?.({ phase, detail });
  }
}
const made: FakeSession[] = [], owners: NativeSessionOwner[] = [];
function owner(value = host()) { const next = new NativeSessionOwner(value); owners.push(next); return next; }
function nextSession(session: FakeSession) {
  injected.construct.mockImplementationOnce((options: NativeSessionOptions) => {
    session.options = options; made.push(session); return session;
  });
}
const ctx = {} as CanvasRenderingContext2D, rect = { x: 0, y: 64, width: 960, height: 576 };
const key = { code: 'KeyA', key: 'a', altKey: false, ctrlKey: false, metaKey: false };
beforeEach(() => {
  made.length = 0; owners.length = 0; injected.construct.mockReset();
  injected.construct.mockImplementation((options: NativeSessionOptions) => {
    const session = new FakeSession(); session.options = options; made.push(session); return session;
  });
});
afterEach(async () => { await Promise.allSettled(owners.map(value => value.destroy())); });

describe('native session owner (synthetic public-session lifecycle only)', () => {
  it('fails closed on legacy hosts before factory, audio or writer activation', () => {
    const value = host(), writer = vi.fn(); delete value.lifecycle;
    expect(() => new NativeSessionOwner(value).start({ ...config(), mode: 'persistent', activateWrites: writer })).toThrow('lifecycle-required');
    expect(injected.construct).not.toHaveBeenCalled(); expect(writer).not.toHaveBeenCalled();
  });
  it('rejects a malformed capability and missing asset resolver without creating resources', () => {
    const value = host(); Object.assign(value.lifecycle!, { awaitsDestroy: false });
    expect(() => new NativeSessionOwner(value)).toThrow('lifecycle-required');
    const missing = host(); delete missing.assetUrl;
    expect(() => new NativeSessionOwner(missing)).toThrow('asset-url-required');
    expect(injected.construct).not.toHaveBeenCalled();
  });
  it('constructs and starts on the first calling stack, once for an idempotent start', async () => {
    const value = host(), own = owner(value), settings = config();
    const starting = own.start(settings);
    expect(injected.construct).toHaveBeenCalledTimes(1); expect(made[0].start).toHaveBeenCalledTimes(1);
    expect(own.start(settings)).toBe(starting);
    await starting; expect(value.reports).toEqual(['loading', 'running']);
  });
  it('never infers running from start fulfillment or drawing', async () => {
    const session = new FakeSession(); session.start.mockResolvedValue(undefined); nextSession(session);
    const value = host(), own = owner(value); await own.start(config()); own.draw(ctx, rect);
    expect(own.state).toBe('loading'); expect(value.reports).not.toContain('running');
    session.status('ready'); expect(own.state).toBe('loading');
    session.status('running'); expect(own.state).toBe('running');
  });
  it('forwards caller resource/identity/ModPlan without inventing or bypassing preflight', async () => {
    const plan: NativeModPlan = {
      domainVersion: 'cg-ra2-installation-mod-binding-v2',
      installation: { algorithm: 'cg-native-installation-chunk-chain-v1', sha256: 'b'.repeat(64) },
      manifest: { version: 'cg-native-map-manifest-v1', overlayPolicy: 'root-map-overlay-first-v1', parserPolicy: 'opaque-map-bytes-v1',
        recipe: { id: 'synthetic-only', version: '1', implementationSha256: 'c'.repeat(64), options: {} }, sourceDigests: [], overlays: [] },
      manifestSha256: 'd'.repeat(64), overlays: [], binding: { id: 'cg-ra2-installation-mod-binding-v2', sha256: 'f'.repeat(64) },
    };
    const settings = { ...config(), files: [{ path: 'not-an-executable.txt', file: new Blob(['synthetic']) }], modPlan: plan,
      restore: { identity: identity(), files: new Map([['test.sav', new Uint8Array([1, 2])]]) } };
    const own = owner(); await own.start(settings);
    expect(made[0].options.modPlan).toEqual(plan); expect(made[0].options.modPlan).not.toBe(plan);
    expect(made[0].options.runtimeIdentity).toEqual(settings.runtimeIdentity);
    expect(made[0].options.restore).toEqual(settings.restore); expect(made[0].options.files[0].path).toBe(settings.files[0].path);
    // No real preflight ran here: the public NativeSession constructor is mocked for this whole test file.
  });
  it('leaves writer preflight to NativeSession and blocks its late activation callback after stop', async () => {
    const writer = vi.fn(async () => ({ durability: 'persistent' as const, commit: async () => {} }));
    const own = owner(); await own.start({ ...config(), mode: 'persistent', activateWrites: writer });
    expect(writer).not.toHaveBeenCalled();
    const nativeSignal = new AbortController().signal;
    await made[0].options.activateWrites!(identity(), nativeSignal);
    expect(writer).toHaveBeenCalledWith(identity(), nativeSignal);
    await own.stop();
    await expect(made[0].options.activateWrites!(identity(), nativeSignal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(writer).toHaveBeenCalledTimes(1);
  });
  it('drains an already started adoption before stop acknowledges without inventing rollback', async () => {
    const commit = deferred<{ durability: 'persistent'; commit: () => Promise<void> }>();
    const writer = vi.fn(() => commit.promise), own = owner();
    await own.start({ ...config(), mode: 'persistent', activateWrites: writer });
    const adoption = made[0].options.activateWrites!(identity(), new AbortController().signal);
    const stopping = own.stop(); let acknowledged = false; void stopping.then(() => { acknowledged = true; });
    const result = { durability: 'persistent' as const, commit: async () => {} };
    try {
      expect(made[0].destroy).toHaveBeenCalledTimes(1); // Native termination must not wait for adoption.
      await settle(); expect(acknowledged).toBe(false); expect(own.state).not.toBe('stopped');
    } finally { commit.resolve(result); }
    await stopping; expect(acknowledged).toBe(true);
    expect(await adoption).toBe(result); expect(writer).toHaveBeenCalledTimes(1);
  });
  it('does not construct a replacement until the predecessor adoption really settles', async () => {
    const commit = deferred<{ durability: 'persistent'; commit: () => Promise<void> }>(), own = owner();
    const writer = vi.fn(() => commit.promise);
    await own.start({ ...config(), mode: 'persistent', activateWrites: writer });
    const first = made[0], adoption = first.options.activateWrites!(identity(), new AbortController().signal);
    const replacement = own.replace(config('replacement')); let started = false;
    void replacement.then(() => { started = true; });
    const result = { durability: 'persistent' as const, commit: async () => {} };
    try {
      expect(first.destroy).toHaveBeenCalledTimes(1); await settle();
      expect(injected.construct).toHaveBeenCalledTimes(1); expect(started).toBe(false);
      await expect(first.options.activateWrites!(identity(), new AbortController().signal)).rejects.toMatchObject({ name: 'AbortError' });
      expect(writer).toHaveBeenCalledTimes(1);
    } finally { commit.resolve(result); }
    expect(await adoption).toBe(result); await replacement;
    expect(injected.construct).toHaveBeenCalledTimes(2); expect(made[1].options.label).toBe('replacement');
  });
  it.each([
    ['cancellation', new DOMException('native activation cancelled', 'AbortError')],
    ['failure', new Error('native adoption rejected')],
  ])('preserves adoption %s while draining without manufacturing a sticky close failure', async (_label, reason) => {
    const commit = deferred<{ durability: 'persistent'; commit: () => Promise<void> }>(), own = owner();
    await own.start({ ...config(), mode: 'persistent', activateWrites: () => commit.promise });
    const adoption = made[0].options.activateWrites!(identity(), new AbortController().signal);
    const outcome = adoption.then(value => ({ value }), error => ({ error }));
    const stopped = own.stop(); let acknowledged = false; void stopped.then(() => { acknowledged = true; });
    try {
      expect(made[0].destroy).toHaveBeenCalledTimes(1); await settle(); expect(acknowledged).toBe(false);
    } finally { commit.reject(reason); }
    expect(await outcome).toEqual({ error: reason }); await stopped; expect(own.state).toBe('stopped');
    await own.start(config('new explicit intent')); expect(injected.construct).toHaveBeenCalledTimes(2);
  });
  it('queued cancellation and destroy still drain the predecessor adoption', async () => {
    const commit = deferred<{ durability: 'persistent'; commit: () => Promise<void> }>(), own = owner();
    await own.start({ ...config(), mode: 'persistent', activateWrites: () => commit.promise });
    const adoption = made[0].options.activateWrites!(identity(), new AbortController().signal);
    const queuedSignal = new AbortController(), queuedWriter = vi.fn();
    const queued = own.replace({ ...config('queued'), mode: 'persistent', activateWrites: queuedWriter }, queuedSignal.signal);
    queuedSignal.abort(); const destroyed = own.destroy(); let acknowledged = false;
    void destroyed.then(() => { acknowledged = true; });
    const result = { durability: 'persistent' as const, commit: async () => {} };
    try {
      await expect(queued).rejects.toMatchObject({ name: 'AbortError' }); await settle();
      expect(acknowledged).toBe(false); expect(made[0].destroy).toHaveBeenCalledTimes(1);
      expect(injected.construct).toHaveBeenCalledTimes(1); expect(queuedWriter).not.toHaveBeenCalled();
    } finally { commit.resolve(result); }
    expect(await adoption).toBe(result); await destroyed; expect(own.state).toBe('stopped');
  });
  it('registers adoption receipt before a synchronously reentrant stop in the caller closure', async () => {
    const commit = deferred<{ durability: 'persistent'; commit: () => Promise<void> }>(), own = owner();
    let stopped!: Promise<void>, acknowledged = false;
    const writer = vi.fn(() => {
      stopped = own.stop(); void stopped.then(() => { acknowledged = true; }); return commit.promise;
    });
    await own.start({ ...config(), mode: 'persistent', activateWrites: writer });
    const adoption = made[0].options.activateWrites!(identity(), new AbortController().signal);
    const result = { durability: 'persistent' as const, commit: async () => {} };
    try {
      expect(made[0].destroy).toHaveBeenCalledTimes(1); await settle(); expect(acknowledged).toBe(false);
      expect(writer).toHaveBeenCalledTimes(1);
    } finally { commit.resolve(result); }
    expect(await adoption).toBe(result); await stopped; expect(own.state).toBe('stopped');
  });
  it('settles adoption receipt on synchronous throw while preserving the original throw', async () => {
    const reason = new Error('synchronous adoption failure'), own = owner(); let stopped!: Promise<void>;
    const writer = vi.fn(() => { stopped = own.stop(); throw reason; });
    await own.start({ ...config(), mode: 'persistent', activateWrites: writer });
    expect(() => made[0].options.activateWrites!(identity(), new AbortController().signal)).toThrow(reason);
    await stopped; expect(made[0].destroy).toHaveBeenCalledTimes(1);
    await own.start(config('explicit retry')); expect(injected.construct).toHaveBeenCalledTimes(2);
  });
  it('waits for adoption even when native destruction rejects, then retains that close failure', async () => {
    const commit = deferred<{ durability: 'persistent'; commit: () => Promise<void> }>(), own = owner();
    await own.start({ ...config(), mode: 'persistent', activateWrites: () => commit.promise });
    const adoption = made[0].options.activateWrites!(identity(), new AbortController().signal);
    const closeError = new Error('native destruction failed'); made[0].destroy.mockRejectedValue(closeError);
    const destroyed = own.destroy(); let settled = false;
    const closeOutcome = destroyed.then(value => { settled = true; return { value }; }, error => { settled = true; return { error }; });
    const result = { durability: 'persistent' as const, commit: async () => {} };
    try {
      expect(made[0].destroy).toHaveBeenCalledTimes(1); await settle(); expect(settled).toBe(false);
    } finally { commit.resolve(result); }
    expect(await adoption).toBe(result); expect(await closeOutcome).toEqual({ error: closeError });
    expect(own.state).toBe('failed'); await expect(own.destroy()).rejects.toBe(closeError);
  });
  it('rejects start failure, closes once and requires an explicit new intent to retry', async () => {
    const broken = new FakeSession(), closing = deferred(); broken.start.mockRejectedValue(new Error('startup-failed'));
    broken.destroy.mockReturnValue(closing.promise); nextSession(broken);
    const own = owner(); await expect(own.start(config())).rejects.toThrow('startup-failed');
    expect(own.state).toBe('failed'); expect(broken.destroy).toHaveBeenCalledTimes(1);
    await settle(); expect(injected.construct).toHaveBeenCalledTimes(1);
    const retry = own.start(config('explicit retry')); expect(injected.construct).toHaveBeenCalledTimes(1);
    closing.resolve(); await retry; expect(injected.construct).toHaveBeenCalledTimes(2);
    expect(own.state).toBe('running');
  });
  it('handles constructor and synchronous start errors without an unhandled rejection', async () => {
    injected.construct.mockImplementationOnce(() => { throw new Error('constructor-failed'); });
    const own = owner(); await expect(own.start(config())).rejects.toThrow('constructor-failed');
    const broken = new FakeSession(); broken.start.mockImplementation(() => { throw new Error('sync-start'); }); nextSession(broken);
    await expect(own.start(config())).rejects.toThrow('sync-start');
    await settle(); expect(broken.destroy).toHaveBeenCalledTimes(1); expect(own.state).toBe('failed');
  });
  it('does not replace the current session for an already-aborted candidate', async () => {
    const own = owner(); await own.start(config());
    const controller = new AbortController(); controller.abort();
    await expect(own.replace(config('cancelled'), controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(made[0].destroy).not.toHaveBeenCalled(); expect(injected.construct).toHaveBeenCalledTimes(1);
    expect(own.state).toBe('running');
  });
  it('does not construct any session for an already-aborted initial request', async () => {
    const controller = new AbortController(); controller.abort(); const own = owner();
    await expect(own.start(config(), controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(injected.construct).not.toHaveBeenCalled();
  });
  it('cancels pending start immediately and removes the external abort listener', async () => {
    const pending = deferred(), closing = deferred(), session = new FakeSession();
    session.start.mockReturnValue(pending.promise); session.destroy.mockReturnValue(closing.promise); nextSession(session);
    const controller = new AbortController(), remove = vi.spyOn(controller.signal, 'removeEventListener');
    const own = owner(), starting = own.start(config(), controller.signal); controller.abort();
    await expect(starting).rejects.toMatchObject({ name: 'AbortError' });
    expect(session.destroy).toHaveBeenCalledTimes(1); expect(remove).toHaveBeenCalledWith('abort', expect.any(Function));
    closing.resolve(); await settle(); expect(own.state).toBe('stopped');
    pending.reject(new Error('late aborted start')); session.status('running'); await settle(); expect(own.state).toBe('stopped');
  });
  it('destroy during start has one acknowledged close and permanently forbids reuse', async () => {
    const pending = deferred(), closing = deferred(), session = new FakeSession();
    session.start.mockReturnValue(pending.promise); session.destroy.mockReturnValue(closing.promise); nextSession(session);
    const own = owner(), starting = own.start(config()), first = own.destroy();
    expect(own.destroy()).toBe(first); expect(session.destroy).toHaveBeenCalledTimes(1);
    await expect(starting).rejects.toMatchObject({ name: 'AbortError' });
    await expect(own.start(config())).rejects.toThrow('owner-destroyed');
    await expect(own.replace(config())).rejects.toThrow('owner-destroyed');
    closing.resolve(); await first; pending.reject(new Error('late start')); await settle();
    expect(own.state).toBe('stopped');
  });
  it('rapid replacements wait for the old close and only the newest candidate is constructed', async () => {
    const closing = deferred(), first = new FakeSession(); first.destroy.mockReturnValue(closing.promise); nextSession(first);
    const own = owner(); await own.start(config('first'));
    const second = own.replace(config('superseded')), thirdSettings = config('third');
    const third = own.replace(thirdSettings); thirdSettings.label = 'mutated caller'; thirdSettings.runtimeIdentity.sha256 = '0'.repeat(64);
    await expect(second).rejects.toMatchObject({ name: 'AbortError' });
    expect(injected.construct).toHaveBeenCalledTimes(1); expect(first.destroy).toHaveBeenCalledTimes(1);
    closing.resolve(); await third;
    expect(injected.construct).toHaveBeenCalledTimes(2); expect(made[1].options.label).toBe('third');
    expect(made[1].options.runtimeIdentity.sha256).toBe('a'.repeat(64));
  });
  it('cancels a queued replacement without creating it or taking its writer', async () => {
    const closing = deferred(), first = new FakeSession(); first.destroy.mockReturnValue(closing.promise); nextSession(first);
    const own = owner(); await own.start(config());
    const writer = vi.fn(), controller = new AbortController();
    const next = own.replace({ ...config('pending'), mode: 'persistent', activateWrites: writer }, controller.signal);
    controller.abort(); closing.resolve(); await expect(next).rejects.toMatchObject({ name: 'AbortError' }); await settle();
    expect(injected.construct).toHaveBeenCalledTimes(1); expect(writer).not.toHaveBeenCalled(); expect(own.state).toBe('stopped');
  });
  it('destroy of a queued replacement still waits for its predecessor close', async () => {
    const closing = deferred(), first = new FakeSession(); first.destroy.mockReturnValue(closing.promise); nextSession(first);
    const own = owner(); await own.start(config()); const replacement = own.replace(config('queued'));
    const destroyed = own.destroy(); let acknowledged = false; void destroyed.then(() => { acknowledged = true; });
    await expect(replacement).rejects.toMatchObject({ name: 'AbortError' }); await settle();
    expect(acknowledged).toBe(false); expect(first.destroy).toHaveBeenCalledTimes(1);
    expect(injected.construct).toHaveBeenCalledTimes(1);
    closing.resolve(); await destroyed; expect(acknowledged).toBe(true); expect(own.state).toBe('stopped');
  });
  it('cancelled queued replacement propagates predecessor close failure to stop and destroy', async () => {
    const closing = deferred(), first = new FakeSession(); first.destroy.mockReturnValue(closing.promise); nextSession(first);
    const own = owner(); await own.start(config()); const replacement = own.replace(config('queued'));
    const stopped = own.stop(), destroyed = own.destroy();
    await expect(replacement).rejects.toMatchObject({ name: 'AbortError' }); await settle();
    expect(own.state).not.toBe('stopped'); closing.reject(new Error('predecessor-close-failed'));
    await expect(stopped).rejects.toThrow('predecessor-close-failed');
    await expect(destroyed).rejects.toThrow('predecessor-close-failed'); expect(own.state).toBe('failed');
    expect(injected.construct).toHaveBeenCalledTimes(1); expect(first.destroy).toHaveBeenCalledTimes(1);
  });
  it('retains a rejected close fence for every waiting or later intent', async () => {
    const closing = deferred(), first = new FakeSession(); first.destroy.mockReturnValue(closing.promise); nextSession(first);
    const own = owner(); await own.start(config()); const stop = own.stop(), next = own.replace(config('waiting'));
    closing.reject(new Error('close-write-failed'));
    await expect(stop).rejects.toThrow('close-write-failed'); await expect(next).rejects.toThrow('close-write-failed');
    expect(own.state).toBe('failed'); await expect(own.start(config('no automatic recovery'))).rejects.toThrow('close-write-failed');
    await expect(own.destroy()).rejects.toThrow('close-write-failed');
    expect(injected.construct).toHaveBeenCalledTimes(1); expect(first.destroy).toHaveBeenCalledTimes(1);
  });
  it('collects synchronous destruction failure instead of creating a replacement', async () => {
    const session = new FakeSession(); session.destroy.mockImplementation(() => { throw new Error('sync-close'); }); nextSession(session);
    const own = owner(); await own.start(config()); await expect(own.replace(config())).rejects.toThrow('sync-close');
    await expect(own.destroy()).rejects.toThrow('sync-close'); expect(session.destroy).toHaveBeenCalledTimes(1);
  });
  it('revokes draw, retained input and audio access as soon as closing begins', async () => {
    const closing = deferred(), session = new FakeSession(); session.destroy.mockReturnValue(closing.promise); nextSession(session);
    const own = owner(); await own.start(config()); const input = own.input;
    expect(input.key(key, true)).toBe(true); expect(own.draw(ctx, rect)).toEqual(rect); expect(await own.unlockAudio()).toBe(true);
    const ending = own.stop(); const snapshots = [session.draw.mock.calls.length, session.input.key.mock.calls.length, session.unlockAudio.mock.calls.length];
    expect(own.draw(ctx, rect)).toBeNull(); expect(input.key(key, true)).toBe(false); expect(await own.unlockAudio()).toBe(false);
    own.releaseInput(); await own.setPresentationPaused(true);
    expect([session.draw.mock.calls.length, session.input.key.mock.calls.length, session.unlockAudio.mock.calls.length]).toEqual(snapshots);
    expect(session.input.releaseAll).toHaveBeenCalledTimes(1); expect(own.state).not.toBe('stopped');
    closing.resolve(); await ending; expect(own.state).toBe('stopped');
  });
  it('releases input on host/manual pause changes without clearing the other owner', async () => {
    const own = owner(); await own.start(config()); const session = made[0];
    await own.setManualPaused(true); await own.setPresentationPaused(true); await own.setPresentationPaused(false);
    expect(own.paused).toBe(true); expect(own.input.move(1, 2)).toBe(false); expect(await own.unlockAudio()).toBe(false);
    await own.setManualPaused(false); expect(own.paused).toBe(false); expect(own.input.move(1, 2)).toBe(true);
    expect(session.setPresentationPaused.mock.calls.map(call => call[0])).toEqual([true, true, true, false]);
    expect(session.input.releaseAll).toHaveBeenCalledTimes(4);
  });
  it('inherits pause before start without deferring the actual first launch', async () => {
    const own = owner(); await own.setPresentationPaused(true);
    const waiting = deferred(), session = new FakeSession(); session.setPresentationPaused.mockReturnValue(waiting.promise); nextSession(session);
    const started = own.start(config());
    expect(session.setPresentationPaused).toHaveBeenCalledWith(true); expect(session.start).toHaveBeenCalledTimes(1);
    expect(session.setPresentationPaused.mock.invocationCallOrder[0]).toBeLessThan(session.start.mock.invocationCallOrder[0]);
    await started; expect(own.input.key(key, true)).toBe(false); waiting.resolve(); await settle();
  });
  it('fences input until the latest pause transition acknowledges and never waits behind an old resume', async () => {
    const own = owner(); await own.start(config()); const session = made[0]; await own.setManualPaused(true);
    const first = deferred(), second = deferred(); session.setPresentationPaused.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const resume = own.setManualPaused(false), pause = own.setPresentationPaused(true);
    expect(session.setPresentationPaused.mock.calls.slice(-2).map(call => call[0])).toEqual([false, true]);
    first.resolve(); await resume; expect(own.input.key(key, true)).toBe(false);
    own.draw(ctx, rect); expect(session.input.setEnabled).toHaveBeenLastCalledWith(false);
    second.resolve(); await pause; await own.setPresentationPaused(false); expect(own.input.key(key, true)).toBe(true);
  });
  it('destroys immediately despite an unresolved pause and consumes its late rejection', async () => {
    const own = owner(); await own.start(config()); const first = made[0], held = deferred();
    first.setPresentationPaused.mockReturnValue(held.promise); void own.setPresentationPaused(true);
    const stopped = own.stop(); expect(first.destroy).toHaveBeenCalledTimes(1); await stopped;
    await own.setPresentationPaused(false); await own.start(config('fresh')); held.reject(new Error('old pause failure'));
    await settle(); expect(own.state).toBe('running'); expect(made[1].destroy).not.toHaveBeenCalled();
  });
  it('handles asynchronous current errors once and ignores old status/error after replacement', async () => {
    const value = host(), own = owner(value); await own.start(config()); const first = made[0];
    first.options.onError!(new Error('async-audio-error')); first.status('error');
    expect(own.state).toBe('failed'); expect(first.destroy).toHaveBeenCalledTimes(1);
    await settle(); await own.replace(config('new')); const reports = value.reports.slice();
    first.status('running'); first.status('blocked'); first.options.onError!(new Error('late'));
    expect(value.reports).toEqual(reports); expect(own.state).toBe('running');
  });
  it('handles blocked/error native status as failure without manufacturing a successful start', async () => {
    const pending = deferred(), session = new FakeSession(); session.start.mockReturnValue(pending.promise); nextSession(session);
    const own = owner(), starting = own.start(config()); session.status('blocked', 'unsupported call');
    await expect(starting).rejects.toThrow('unsupported call'); pending.resolve(); await settle();
    expect(own.state).toBe('failed'); expect(session.destroy).toHaveBeenCalledTimes(1);
  });
  it('closes a naturally exited session and consumes a later start failure', async () => {
    const pending = deferred(), session = new FakeSession(); session.start.mockReturnValue(pending.promise); nextSession(session);
    const own = owner(), starting = own.start(config()); session.status('exited');
    await expect(starting).rejects.toMatchObject({ name: 'AbortError' }); await settle();
    pending.reject(new Error('late exit')); await settle(); expect(own.state).toBe('stopped');
  });
  it('still destroys when input release throws and retains the failed-close fence', async () => {
    const own = owner(); await own.start(config()); const session = made[0];
    session.input.releaseAll.mockImplementation(() => { throw new Error('release-failed'); });
    await expect(own.stop()).rejects.toThrow('release-failed'); expect(session.destroy).toHaveBeenCalledTimes(1);
    await expect(own.replace(config())).rejects.toThrow('release-failed'); expect(injected.construct).toHaveBeenCalledTimes(1);
  });
  it('catches draw and forwarded-input errors and closes the actual session', async () => {
    const own = owner(); await own.start(config()); made[0].draw.mockImplementation(() => { throw new Error('draw-failed'); });
    expect(own.draw(ctx, rect)).toBeNull(); expect(own.state).toBe('failed'); await settle();
    await own.start(config()); made[1].input.key.mockImplementation(() => { throw new Error('input-failed'); });
    expect(own.input.key(key, true)).toBe(false); expect(own.state).toBe('failed');
    expect(made[1].destroy).toHaveBeenCalledTimes(1);
  });
  it('consumes unawaited audio/pause errors and never addresses another instance', async () => {
    const own = owner(); await own.start(config()); made[0].unlockAudio.mockRejectedValue(new Error('audio-failed'));
    void own.unlockAudio(); await settle(); expect(own.state).toBe('failed');
    await own.start(config()); made[1].setPresentationPaused.mockRejectedValue(new Error('pause-failed'));
    void own.setManualPaused(true); await settle(); expect(own.state).toBe('failed');
    expect(made[1].destroy).toHaveBeenCalledTimes(1);
  });
  it('returns false for late audio unlock and isolates captured asset/report closures', async () => {
    const firstHost = host('one/'), secondHost = host('two/'), own = owner(firstHost), other = owner(secondHost);
    const originalReports = firstHost.reports;
    firstHost.assetUrl = () => 'https://wrong.test/'; firstHost.lifecycle = host().lifecycle;
    await own.start(config()); await other.start(config());
    expect(made[0].options.assetUrl('native/cpu.wasm')).toBe('https://example.test/one/native/cpu.wasm');
    expect(made[1].options.assetUrl('native/cpu.wasm')).toBe('https://example.test/two/native/cpu.wasm');
    const unlocking = deferred<boolean>(); made[0].unlockAudio.mockReturnValue(unlocking.promise); const unlocked = own.unlockAudio();
    await own.stop(); unlocking.resolve(true); expect(await unlocked).toBe(false);
    expect(originalReports).toContain('running'); expect(secondHost.reports).toEqual(['loading', 'running']);
    expect(other.state).toBe('running');
  });
  it('detaches live abort listeners on replacement and does not let an old signal stop the new session', async () => {
    const own = owner(), controller = new AbortController(), remove = vi.spyOn(controller.signal, 'removeEventListener');
    await own.start(config(), controller.signal); await own.replace(config('next'));
    expect(remove).toHaveBeenCalledWith('abort', expect.any(Function)); controller.abort();
    expect(made[1].destroy).not.toHaveBeenCalled(); expect(own.state).toBe('running');
  });
});
