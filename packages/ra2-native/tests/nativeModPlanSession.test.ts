import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import type { GameFileProvider } from '../src/upstream/resources/contracts.js';
const unit = vi.hoisted(() => ({ cores: 0, provider: null as GameFileProvider | null, wait: null as Promise<void> | null }));
vi.mock('../src/upstream/adapter/vmCore.js', () => ({ VmCore: class {
  constructor() { unit.cores++; } async start() {} async destroy() {} async stop() {} async flushFiles() {} async setPresentationPaused() {}
  setKeyState() {} postMessage() {} setCursorPosition() {}
} }));
vi.mock('../src/upstream/adapter/audio.js', () => ({ WebAudioPcmSink: class {
  setMasterVolume() {} async unlock() { return true; } async setPresentationPaused() {} async destroy() {}
} }));
vi.mock('../src/upstream/games/ra2/composition.js', () => ({
  prepareRa2Source: async (provider: GameFileProvider) => { unit.provider = provider; if (unit.wait) await unit.wait; return { files: provider, game: { id: 'ra2' }, executableBytes: await provider.read('game.exe') }; },
  createRa2VmPlatform: (host: unknown) => host,
}));
vi.mock('../src/artifacts.js', async () => ({
  ...await vi.importActual<typeof import('../src/artifacts.js')>('../src/artifacts.js'),
  loadNativeArtifacts: async () => ({ cpuUrl: 'http://localhost/native/cpu.wasm', firmwareUrl: 'http://localhost/native/boot.bin', workletUrl: 'http://localhost/native/pcmStreamWorklet.js', cpu: null, firmware: new Uint8Array() }),
}));
import { NativeSession, type NativeSessionOptions } from '../src/session.js';
import { createNativeModPlan, NATIVE_MOD_BINDING_ID, type NativeModPlan } from '../src/modPlan.js';
import { fingerprintInstallation } from '../src/installation.js';
import { sha256 } from '../src/artifacts.js';
import type { NativeSaveIdentity } from '../src/saveBackup.js';

const files = () => [{ path: 'game.exe', file: new Blob([new Uint8Array([1, 2, 3])]) }, { path: 'all01t.map', file: new Blob(['original synthetic map']) }, { path: 'unit.sav', file: new Blob(['original save']) }];
const runtime = { id: 'synthetic-runtime', version: '1', sha256: 'a'.repeat(64) };
const options = (): NativeSessionOptions => ({ label: 'Synthetic — no RA2 execution', files: files(), assetUrl: path => '/' + path, runtimeIdentity: runtime, mode: 'temporary' });
const makePlan = () => createNativeModPlan(files(), { recipe: { id: 'synthetic', version: '1', implementationSha256: '1'.repeat(64), options: { variant: 'synthetic' } }, sourceDigests: [], overlays: [{ path: 'all01t.map', bytes: new TextEncoder().encode('derived map') }] });
const restoreIdentity = async (plan?: NativeModPlan): Promise<NativeSaveIdentity> => ({ game: 'ra2', executable: { name: 'game.exe', sha256: await sha256(new Uint8Array([1, 2, 3])) }, runtime: { ...runtime }, mod: plan ? { ...plan.binding } : { id: 'selected-installation-chunk-chain-v1', sha256: await fingerprintInstallation(files()) } });
beforeEach(() => { unit.cores = 0; unit.provider = null; unit.wait = null; vi.stubGlobal('location', { href: 'http://localhost/', origin: 'http://localhost' }); vi.stubGlobal('cancelAnimationFrame', () => {}); });
afterEach(() => vi.unstubAllGlobals());

describe('NativeSession plan preflight with mocked Core, never executes original RA2', () => {
  it('keeps original files separate from fixed derived reads, before explicit writer activation', async () => {
    const plan = await makePlan(), commits: string[] = [];
    const activate = vi.fn(async (identity: NativeSaveIdentity) => {
      expect(unit.cores).toBe(0); expect(identity.mod).toEqual(plan.binding);
      return { durability: 'persistent' as const, async commit(path: string) { commits.push(path); } };
    });
    const session = new NativeSession({ ...options(), modPlan: plan, mode: 'persistent', activateWrites: activate,
      restore: { identity: await restoreIdentity(plan), files: new Map([['unit.sav', new TextEncoder().encode('committed restore')]]) } });
    await session.start(); expect(activate).toHaveBeenCalledTimes(1); expect(unit.cores).toBe(1);
    expect(session.identity?.mod.id).toBe(NATIVE_MOD_BINDING_ID);
    expect(new TextDecoder().decode(await session.files.read('all01t.map') as Uint8Array)).toBe('original synthetic map');
    expect(new TextDecoder().decode(await unit.provider!.read('all01t.map') as Uint8Array)).toBe('derived map');
    expect(new TextDecoder().decode(await unit.provider!.read('unit.sav') as Uint8Array)).toBe('committed restore');
    await unit.provider!.write('unit.sav', new Uint8Array([9])); await session.flushNativeWrites(); expect(commits).toEqual(['unit.sav']);
    expect([...session.files.exportWrites().keys()]).toEqual(['unit.sav']); await session.destroy();
  });
  it('leaves legacy identity exactly unchanged when no plan is supplied', async () => {
    const expected = await restoreIdentity(), session = new NativeSession({ ...options(), restore: { identity: expected, files: new Map() } });
    await session.start(); expect(session.identity).toEqual(expected); expect(unit.provider).toBe(session.files); await session.destroy();
  });
  it('snapshots constructor plan bytes/options/files/restore/runtime before async preflight', async () => {
    const baseline = await makePlan(), plan = structuredClone(baseline), source = files(), restored = new Uint8Array([7]);
    const supplied: NativeSessionOptions = { ...options(), files: source, modPlan: plan, restore: { identity: await restoreIdentity(plan), files: new Map([['unit.sav', restored]]) }, runtimeIdentity: { ...runtime } };
    let release!: () => void; unit.wait = new Promise(resolve => { release = resolve; });
    const session = new NativeSession(supplied), starting = session.start();
    plan.overlays[0]!.bytes.fill(0); (plan.manifest.recipe.options as Record<string, unknown>).variant = 'changed';
    source[0]!.file = new Blob(['changed exe']); supplied.runtimeIdentity.sha256 = 'b'.repeat(64); restored.fill(0); supplied.modPlan = undefined;
    release(); await starting; expect(session.identity).toEqual(await restoreIdentity(baseline));
    expect(new TextDecoder().decode(await unit.provider!.read('all01t.map') as Uint8Array)).toBe('derived map'); expect(await unit.provider!.read('unit.sav')).toEqual(new Uint8Array([7]));
    await session.destroy();
  });
  it.each(['runtime-id', 'runtime-version', 'runtime-hash', 'exe', 'mod-hash', 'legacy-into-plan', 'plan-into-legacy'])('rejects restore mismatch %s before activation/Core', async kind => {
    const plan = await makePlan(), expected = await restoreIdentity(plan);
    let selectedPlan: NativeModPlan | undefined = plan;
    if (kind === 'runtime-id') expected.runtime.id = 'other';
    if (kind === 'runtime-version') expected.runtime.version = '2';
    if (kind === 'runtime-hash') expected.runtime.sha256 = 'b'.repeat(64);
    if (kind === 'exe') expected.executable.sha256 = 'b'.repeat(64);
    if (kind === 'mod-hash') expected.mod.sha256 = 'b'.repeat(64);
    if (kind === 'legacy-into-plan') expected.mod = (await restoreIdentity()).mod;
    if (kind === 'plan-into-legacy') selectedPlan = undefined;
    const activate = vi.fn(), session = new NativeSession({ ...options(), modPlan: selectedPlan, activateWrites: activate, restore: { identity: expected, files: new Map() } });
    await expect(session.start()).rejects.toThrow('mismatch'); expect(activate).not.toHaveBeenCalled(); expect(unit.cores).toBe(0); expect(session.files.exportWrites().size).toBe(0); await session.destroy();
  });
  it('rechecks claimed overlay hash and current original I instead of trusting a plan', async () => {
    for (const kind of ['overlay', 'I', 'M', 'binding']) {
      const plan = structuredClone(await makePlan()), source = files();
      if (kind === 'overlay') plan.overlays[0]!.bytes[0]++;
      if (kind === 'I') source[1]!.file = new Blob(['changed original map']);
      if (kind === 'M') (plan as any).manifestSha256 = 'f'.repeat(64);
      if (kind === 'binding') (plan.binding as any).sha256 = 'f'.repeat(64);
      const activate = vi.fn(), session = new NativeSession({ ...options(), files: source, modPlan: plan, activateWrites: activate });
      await expect(session.start()).rejects.toThrow('mismatch'); expect(activate).not.toHaveBeenCalled(); expect(unit.cores).toBe(0); await session.destroy();
    }
  });
  it('aborts during hashing without activating storage or creating even a late Core', async () => {
    const plan = await makePlan(), activate = vi.fn(), session = new NativeSession({ ...options(), modPlan: plan, activateWrites: activate });
    const starting = session.start().catch(error => error); await session.destroy();
    expect(await starting).toMatchObject({ name: 'AbortError' }); expect(activate).not.toHaveBeenCalled(); expect(unit.cores).toBe(0); expect(session.files.exportWrites().size).toBe(0);
  });
  it('rejects malformed/null plans synchronously instead of falling back to legacy', async () => {
    const activate = vi.fn(), plan = structuredClone(await makePlan());
    (plan as any).domainVersion = 'selected-installation-chunk-chain-v1';
    expect(() => new NativeSession({ ...options(), modPlan: plan, activateWrites: activate })).toThrow('domain');
    expect(() => new NativeSession({ ...options(), modPlan: null as any, activateWrites: activate })).toThrow('schema');
    expect(activate).not.toHaveBeenCalled(); expect(unit.cores).toBe(0);
  });
  it('an empty plan still uses its new composite domain with no legacy fallback', async () => {
    const old = await makePlan(), plan = await createNativeModPlan(files(), { recipe: old.manifest.recipe, sourceDigests: [], overlays: [] });
    const session = new NativeSession({ ...options(), modPlan: plan }); await session.start(); expect(session.identity?.mod).toEqual(plan.binding); await session.destroy();
  });
});
