import { describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { createNativeModPlan, validateNativeModPlan, NATIVE_MOD_BINDING_ID, NATIVE_MOD_LIMITS, snapshotNativeModPlan,
  type NativeModSpec } from '../src/modPlan.js';
import { NativeModFileProvider } from '../src/modFiles.js';
import { NativeFileProvider } from '../src/files.js';
import { fingerprintInstallation } from '../src/installation.js';
import { sha256 } from '../src/artifacts.js';
import { decodeNativeSaveBackup, encodeNativeSaveBackup, type NativeSaveRecord } from '../src/saveBackup.js';

const bytes = (text: string) => new TextEncoder().encode(text);
const original = () => [
  { path: 'game.exe', file: new Blob([new Uint8Array([1, 2, 3])]) },
  { path: 'ALL01T.MAP', file: new Blob(['original synthetic map']) },
  { path: 'unit.sav', file: new Blob(['original old save']) },
  { path: 'RA2.INI', file: new Blob(['original settings']) },
];
type MutableSpec = { -readonly [K in keyof NativeModSpec]: NativeModSpec[K] };
const spec = (): MutableSpec => ({ recipe: { id: 'synthetic-map', version: '1', implementationSha256: '1'.repeat(64), options: { variant: 'synthetic', test: true } },
  sourceDigests: [{ kind: 'map', id: 'synthetic.map', size: 10, sha256: '2'.repeat(64) }],
  overlays: [{ path: 'all01t.map', bytes: bytes('derived synthetic map') }] });
const copy = <T>(value: T): T => structuredClone(value);

describe('native mod plans — synthetic data only, no original program', () => {
  it('has independent deterministic I, M, final domains and canonical ordering', async () => {
    const a = spec(); a.overlays = [a.overlays[0]!, { path: 'sov01t.map', bytes: bytes('second') }];
    a.sourceDigests = [...a.sourceDigests, { kind: 'rules', id: 'synthetic-rules', size: 4, sha256: '3'.repeat(64) }];
    const b = copy(a); b.overlays = [...b.overlays].reverse(); b.sourceDigests = [...b.sourceDigests].reverse();
    b.recipe = { ...b.recipe, options: { test: true, variant: 'synthetic' } };
    const first = await createNativeModPlan(original(), a), second = await createNativeModPlan(original().reverse(), b);
    expect(first).toEqual(second);
    expect(first.installation.sha256).toBe(await fingerprintInstallation(original()));
    expect(first.manifestSha256).toBe(createHash('sha256').update(JSON.stringify(first.manifest)).digest('hex'));
    expect(first.binding).toEqual({ id: 'cg-ra2-installation-mod-binding-v2', sha256: createHash('sha256').update(JSON.stringify([NATIVE_MOD_BINDING_ID, first.installation.sha256, first.manifestSha256])).digest('hex') });
    expect(first.manifest.overlayPolicy).toBe('root-map-overlay-first-v1'); expect(first.manifest.parserPolicy).toBe('opaque-map-bytes-v1');
    expect(first.binding.sha256).not.toBe(first.manifestSha256);
    expect(await validateNativeModPlan(original(), first)).toEqual(first);
  });
  it('binds recipe id/version/implementation, options, source references, path and actual overlay bytes', async () => {
    const base = await createNativeModPlan(original(), spec());
    const variants: NativeModSpec[] = [];
    for (const recipe of [{ id: 'other' }, { version: '2' }, { implementationSha256: '3'.repeat(64) }, { options: { variant: 'other' } }]) variants.push({ ...spec(), recipe: { ...spec().recipe, ...recipe } });
    for (const source of [{ kind: 'rules' as const }, { id: 'other.map' }, { size: 11 }, { sha256: '4'.repeat(64) }]) variants.push({ ...spec(), sourceDigests: [{ ...spec().sourceDigests[0]!, ...source }] });
    variants.push({ ...spec(), overlays: [{ path: 'all01t.map', bytes: bytes('changed') }] }, { ...spec(), overlays: [{ path: 'sov01t.map', bytes: spec().overlays[0]!.bytes }] });
    for (const input of variants) {
      const plan = await createNativeModPlan(original(), input);
      expect(plan.installation).toEqual(base.installation); expect(plan.manifestSha256).not.toBe(base.manifestSha256); expect(plan.binding.sha256).not.toBe(base.binding.sha256);
    }
    const empty = await createNativeModPlan(original(), { ...spec(), overlays: [] });
    expect(empty.binding.id).toBe(NATIVE_MOD_BINDING_ID); expect(empty.binding.sha256).not.toBe(empty.installation.sha256);
  });
  it('rehashes the entire original fingerprint selection and never hashes derived maps into I', async () => {
    const plan = await createNativeModPlan(original(), spec());
    const changed = original(); changed[1]!.file = new Blob(['changed original']);
    await expect(createNativeModPlan(changed, { ...spec(), expectedInstallationSha256: plan.installation.sha256 })).rejects.toThrow('installation-mismatch');
    await expect(validateNativeModPlan(changed, plan)).rejects.toThrow('installation-mismatch');
    const changedMutable = original(); changedMutable[2]!.file = new Blob(['new source save']); changedMutable[3]!.file = new Blob(['new source settings']);
    expect((await createNativeModPlan(changedMutable, spec())).installation).toEqual(plan.installation); // legacy exclusions stay legacy
  });
  it('checks original content beyond the first full fingerprint chunk', async () => {
    const payload = new Uint8Array(4 * 1024 ** 2 + 17), files = [...original(), { path: 'synthetic.mix', file: new Blob([payload]) }];
    const plan = await createNativeModPlan(files, spec()); payload[payload.length - 1] = 1;
    files[files.length - 1]!.file = new Blob([payload]);
    await expect(validateNativeModPlan(files, plan)).rejects.toThrow('installation-mismatch');
  });
  it('snapshots create/validate input bytes, original references and options before hashing awaits', async () => {
    const baseline = await createNativeModPlan(original(), spec()), files = original(), input = spec();
    const making = createNativeModPlan(files, input);
    files[1]!.file = new Blob(['swapped']); input.overlays[0]!.bytes.fill(0);
    (input.recipe.options as Record<string, unknown>).variant = 'swapped';
    expect(await making).toEqual(baseline);
    const supplied = copy(baseline), validating = validateNativeModPlan(original(), supplied);
    supplied.overlays[0]!.bytes.fill(0); (supplied.manifest.recipe.options as Record<string, unknown>).variant = 'swapped';
    expect(await validating).toEqual(baseline);
  });
  it('rejects fake output hashes, data, domains, policies and verified flags', async () => {
    const base = await createNativeModPlan(original(), spec());
    const patches = [
      (p: any) => { p.binding.sha256 = 'f'.repeat(64); }, (p: any) => { p.manifestSha256 = 'f'.repeat(64); },
      (p: any) => { p.manifest.overlays[0].sha256 = 'f'.repeat(64); }, (p: any) => { p.manifest.overlays[0].size++; },
      (p: any) => { p.overlays[0].bytes[0]++; }, (p: any) => { p.binding.id = 'selected-installation-chunk-chain-v1'; },
      (p: any) => { p.domainVersion = 'selected-installation-chunk-chain-v1'; }, (p: any) => { p.binding.sha256 = null; },
      (p: any) => { p.manifest.parserPolicy = 'other'; }, (p: any) => { p.manifest.overlayPolicy = 'other'; },
      (p: any) => { p.verified = true; }, (p: any) => { p.manifest.recipe.unknown = true; },
    ];
    for (const patch of patches) { const p = copy(base); patch(p); await expect(validateNativeModPlan(original(), p)).rejects.toThrow('native-mod-'); }
    expect(Object.isFrozen(base)).toBe(true); expect(Object.isFrozen(base.manifest.recipe.options)).toBe(true);
  });
  it.each(['ALL01T.MAP', './all01t.map', '../all01t.map', 'folder/all01t.map', 'c:/game/all01t.map', 'all01t.map ', 'all01t.map\0',
    'game.exe', 'other.dll', 'ra2.ini', 'rules.ini', 'art.ini', 'battle.ini', 'unit.sav', 'xwis.mmx', 'serial', 'license.lic', 'cdkey.key'])('protects root name %s', async path => {
    await expect(createNativeModPlan(original(), { ...spec(), overlays: [{ path, bytes: bytes('synthetic') }] } as NativeModSpec)).rejects.toThrow('overlay-path');
  });
  it('rejects duplicates, unknown/undefined/noncanonical options, accessors and nonfinite values', async () => {
    await expect(createNativeModPlan(original(), { ...spec(), overlays: [...spec().overlays, ...spec().overlays] })).rejects.toThrow('duplicate');
    await expect(createNativeModPlan(original(), { ...spec(), sourceDigests: [...spec().sourceDigests, ...spec().sourceDigests] })).rejects.toThrow('source-reference');
    for (const value of [undefined, NaN, Infinity, -0, {}, [], () => 1, '\ud800', 'a'.repeat(513)]) {
      await expect(createNativeModPlan(original(), { ...spec(), recipe: { ...spec().recipe, options: { invalid: value } } } as unknown as NativeModSpec)).rejects.toThrow('option-value');
    }
    await expect(createNativeModPlan(original(), { ...spec(), unknown: true } as NativeModSpec)).rejects.toThrow('schema');
    await expect(createNativeModPlan(original(), { ...spec(), expectedInstallationSha256: undefined })).rejects.toThrow('hash');
    const input = spec(); Object.defineProperty(input.recipe.options, 'test', { get: () => true });
    await expect(createNativeModPlan(original(), input)).rejects.toThrow('accessor');
  });
  it('bounds and snapshots budgets without user digest injection or shadowed byte-size bypass', async () => {
    for (const budget of [{ overlayBytes: NaN }, { overlayBytes: undefined }, { overlayBytes: Infinity }, { overlayBytes: -1 },
      { overlayBytes: NATIVE_MOD_LIMITS.overlayBytes + 1 }, { unknown: 1 }]) {
      await expect(createNativeModPlan(original(), spec(), { budget } as any)).rejects.toThrow('native-mod-');
    }
    await expect(createNativeModPlan(original(), spec(), { budget: { overlayBytes: 1 } })).rejects.toThrow('overlay-budget');
    await expect(createNativeModPlan(original(), spec(), { budget: { installationBytes: 1 } })).rejects.toThrow('installation-budget');
    await expect(createNativeModPlan(original(), spec(), { budget: { sources: 0 } })).rejects.toThrow('array-budget');
    await expect(createNativeModPlan(original(), spec(), { budget: { options: 0 } })).rejects.toThrow('options-budget');
    await expect(createNativeModPlan(original(), spec(), { budget: { manifestBytes: 1 } })).rejects.toThrow('manifest-budget');
    await expect(createNativeModPlan(original(), spec(), { sha256: async () => 'a'.repeat(64) } as any)).rejects.toThrow('schema');
    const input = spec(); Object.defineProperty(input.overlays[0]!.bytes, 'byteLength', { value: 0 });
    await expect(createNativeModPlan(original(), input, { budget: { overlayBytes: 1 } })).rejects.toThrow('overlay-budget');
    const budget = { overlayBytes: NATIVE_MOD_LIMITS.overlayBytes }, promise = createNativeModPlan(original(), spec(), { budget }); budget.overlayBytes = 0;
    expect((await promise).overlays).toHaveLength(1);
    const plan = await createNativeModPlan(original(), spec());
    expect(() => snapshotNativeModPlan(plan, { ...NATIVE_MOD_LIMITS, overlayBytes: Infinity })).toThrow('budget');
  });
  it('honors abort before and during hash operations', async () => {
    const a = new AbortController(); a.abort();
    await expect(createNativeModPlan(original(), spec(), { signal: a.signal })).rejects.toMatchObject({ name: 'AbortError' });
    const b = new AbortController(), pending = createNativeModPlan(original(), spec(), { signal: b.signal }); b.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    const plan = await createNativeModPlan(original(), spec()), c = new AbortController(), checking = validateNativeModPlan(original(), plan, { signal: c.signal }); c.abort();
    await expect(checking).rejects.toMatchObject({ name: 'AbortError' });
  });
  it('cancels an indefinitely held hash without waiting for the platform digest', async () => {
    let release!: (value: ArrayBuffer) => void;
    const spy = vi.spyOn(crypto.subtle, 'digest').mockImplementationOnce(() => new Promise<ArrayBuffer>(resolve => { release = resolve; }));
    try {
      const cancel = new AbortController(), pending = createNativeModPlan(original(), spec(), { signal: cancel.signal }); cancel.abort();
      await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
      release(new ArrayBuffer(32)); await Promise.resolve();
    } finally { spy.mockRestore(); }
  });
  it('keeps opaque-v1 legacy identities byte-format-compatible without encoding plan metadata', async () => {
    const base = await createNativeModPlan(original(), spec());
    const legacy = { game: 'ra2' as const, executable: { name: 'game.exe', sha256: 'a'.repeat(64) }, runtime: { id: 'unit', version: '1', sha256: 'b'.repeat(64) }, mod: { id: 'selected-installation-chunk-chain-v1', sha256: base.installation.sha256 } };
    for (const identity of [legacy, { ...legacy, mod: base.binding }]) {
      const record: NativeSaveRecord = { metadata: { format: 'opaque-native-v1', sessionId: '12345678-1234-4123-8123-123456789abc', revision: 0, createdAt: 1, updatedAt: 1, label: 'synthetic', parent: null, identity }, files: [] };
      const encoded = await encodeNativeSaveBackup(record), decoded = await decodeNativeSaveBackup(encoded);
      expect(decoded).toEqual(record); expect(Object.keys(decoded.metadata.identity).sort()).toEqual(['executable', 'game', 'mod', 'runtime']);
      expect(await encodeNativeSaveBackup(decoded)).toEqual(encoded); expect(new TextDecoder().decode(encoded)).not.toContain('implementationSha256');
    }
  });
});

describe('fixed read-only derived MAP provider', () => {
  it('separates original bytes, provides consistent reads/discovery/immutability, retains committed saves', async () => {
    const commits: string[] = [], originals = new NativeFileProvider('synthetic', original(), { durability: 'persistent', async commit(path) { commits.push(path); } }, new Map([['unit.sav', bytes('committed')], ['ra2.ini', bytes('committed settings')]]), true);
    const plan = await createNativeModPlan(original(), spec()), provider = new NativeModFileProvider(originals, plan.overlays);
    const derived = bytes('derived synthetic map'); plan.overlays[0]!.bytes.fill(0);
    expect(await originals.read('all01t.map')).toEqual(bytes('original synthetic map'));
    for (const path of ['all01t.map', 'ALL01T.MAP', 'C:\\game\\all01t.map', './all01t.map']) {
      expect(await provider.read(path)).toEqual(derived); expect(provider.hasKnownFile(path)).toBe(true); expect(provider.isSessionImmutable(path)).toBe(true);
      expect(await provider.readPrefix(path, 4)).toEqual({ bytes: derived.slice(0, 4), totalSize: derived.length }); expect(await provider.readRange(path, 2, 5)).toEqual(derived.slice(2, 7));
    }
    (await provider.read('all01t.map'))!.fill(0); expect(await provider.read('all01t.map')).toEqual(derived);
    expect((await provider.list('')).filter(p => p.toLowerCase() === 'all01t.map')).toEqual(['all01t.map']);
    expect(await provider.list('../')).toEqual([]); expect(await provider.read('../all01t.map')).toBeNull();
    expect(provider.isSessionImmutable('missing.map')).toBe(false); expect(provider.isSessionImmutable('unit.sav')).toBe(false); expect(provider.isSessionImmutable('xwis.mmx')).toBe(false);
    expect(await provider.read('unit.sav')).toEqual(bytes('committed')); expect(await provider.read('ra2.ini')).toEqual(bytes('committed settings'));
    await provider.write('unit.sav', bytes('new committed')); await provider.write('xwis.mmx', bytes('cache')); await provider.flush();
    expect(commits).toEqual(['unit.sav']); expect(await provider.read('unit.sav')).toEqual(bytes('new committed'));
    expect([...originals.exportWrites().keys()].sort()).toEqual(['ra2.ini', 'unit.sav']);
    expect(await provider.readRange('game.exe', 0, 2)).toEqual(new Uint8Array([1, 2]));
  });
  it('rejects map writes and retains all existing persistent-write failures without fallback', async () => {
    const originals = new NativeFileProvider('synthetic', original(), { durability: 'persistent', async commit() { throw new Error('CAS failed'); } }, new Map([['unit.sav', bytes('committed restore')]]));
    const provider = new NativeModFileProvider(originals, spec().overlays);
    await expect(provider.write('unit.sav', bytes('no commit'))).rejects.toThrow('CAS failed'); expect(await provider.read('unit.sav')).toEqual(bytes('committed restore'));
    await expect(provider.flush()).rejects.toThrow('not committed');
    await expect(provider.write('ALL01T.MAP', bytes('blocked'))).rejects.toThrow('read-only'); await expect(provider.flush()).rejects.toThrow('read-only');
    expect(originals.exportWrites()).toEqual(new Map([['unit.sav', bytes('committed restore')]]));
  });
});
