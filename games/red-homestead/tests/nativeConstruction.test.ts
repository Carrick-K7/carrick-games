import { config, manifest, installation, sha } from './nativeConstructionMetadata.fixture.js';
import { readFile } from 'node:fs/promises';
import { describe, expect, it, vi } from 'vitest';
import { NATIVE_MOD_BINDING_ID, type NativeModManifest, type NativeModPlan } from '@carrick/ra2-native';
import type { LifecycleGameHost } from '@carrick/lifecycle';
import { appendGiGrizzlySlots } from '../src/nativeGiGrizzlySlots.js';
import { NATIVE_CONSTRUCTION as b, NATIVE_EXPERIMENT as a, requireApprovedNativeConfiguration, requireApprovedNativeManifest } from '../src/nativeResources.js';
import { encodeNativeHomeConfiguration, decodeNativeHomeConfiguration } from '../src/nativeHomeConfiguration.js';
import { NativeHomes } from '../src/nativeHomes.js';

// Synthetic row/sidecar only. Use the real bounded codec and approval policy; never open a real database or VM.
const stores = vi.hoisted(() => ({ native: vi.fn(), configs: vi.fn() }));
vi.mock('@carrick/ra2-native', async original => ({ ...await original<object>(), openNativeSaveDatabase: stores.native }));
vi.mock('../src/nativeHomeConfigurationStore.js', () => ({ openNativeHomeConfigurationStore: stores.configs }));
const host = { lifecycle: { protocol: 'carrick-game-lifecycle', version: 1, awaitsDestroy: true, report() {} } } as LifecycleGameHost;

describe('GI/Grizzly construction recipe — no game bytes, CPU or writer', () => {
  it('appends only the six M3 slots; all prefix bytes and prior outputs are independent and unchanged', () => {
    const source = Uint8Array.of(0xff, 0, 13, 10); // Opaque sentinel, NOT an original map.
    const first = appendGiGrizzlySlots(source); const second = appendGiGrizzlySlots(source);
    const suffix = first.subarray(source.length);
    expect(new TextDecoder().decode(suffix).split(/\r\n/).filter(Boolean)).toEqual([
      '[E1]', 'Primary=none', 'Secondary=none', 'ElitePrimary=none', 'EliteSecondary=none', '[MTNK]', 'Primary=none', 'ElitePrimary=none',
    ]);
    expect(suffix.length).toBe(121); expect(sha(suffix)).toBe('7ef489188ac926b855ff41fe9d1ff3560e7f775ef1022e1273b4411faea57392');
    expect(first.subarray(0, 4)).toEqual(source); first.fill(0); source[0] = 7;
    expect(second[0]).toBe(255); expect(second[4]).toBe(91); expect(() => appendGiGrizzlySlots(Uint8Array.of(10))).toThrow('prefix');
  });
  it('binds the composition to actual M0 and append implementation source, not M0’s old identity', async () => {
    const base = await readFile(new URL('../../../packages/ra2-native/src/scenario/experimentalSingleHouse.ts', import.meta.url));
    const step = await readFile(new URL('../src/nativeGiGrizzlySlots.ts', import.meta.url));
    expect(sha(base)).toBe(a.implementationSha256); expect(sha(`${sha(base)}\n${sha(step)}\n`)).toBe(b.implementationSha256);
    expect(config(manifest(false)).identity.mod.sha256).toBe('0baac23b6487a75fbfd87f25163a2933ff5111b76798ee49fa6960122ab6abff');
    expect(config().identity.mod).not.toEqual(config(manifest(false)).identity.mod);
  });
  it('resolves only exact profiles even when a sidecar is internally consistent; M0 remains separate', async () => {
    for (const [c, expected] of [[config(), b.profile], [config(manifest(false)), a.profile]] as const) {
      const decoded = await decodeNativeHomeConfiguration(await encodeNativeHomeConfiguration(c));
      expect(requireApprovedNativeConfiguration(decoded)).toBe(expected);
    }
    expect(() => requireApprovedNativeManifest(manifest(), undefined)).toThrow('not-approved');
    expect(() => requireApprovedNativeManifest(manifest(), installation, a.profile)).toThrow('not-approved');
    expect(() => requireApprovedNativeManifest(manifest(false), installation, b.profile)).toThrow('not-approved');
    const m = manifest(); const different: NativeModManifest[] = [
      { ...m, recipe: { ...m.recipe, id: 'gi' } }, { ...m, recipe: { ...m.recipe, version: '1' } },
      { ...m, recipe: { ...m.recipe, implementationSha256: a.implementationSha256 } },
      { ...m, recipe: { ...m.recipe, options: { ...m.recipe.options, profile: a.profile } } },
      { ...m, recipe: { ...m.recipe, options: { ...m.recipe.options, slots: 'gtnk' } } },
      { ...m, sourceDigests: [m.sourceDigests[0]!] }, { ...m, sourceDigests: [{ ...m.sourceDigests[0]!, sha256: '1'.repeat(64) }, b.rules] },
      { ...m, sourceDigests: [m.sourceDigests[0]!, { ...b.rules, id: 'rulesmd.ini' }] },
      { ...m, sourceDigests: [m.sourceDigests[0]!, { ...b.rules, sha256: '2'.repeat(64) }] },
      { ...m, overlays: [{ ...m.overlays[0]!, sha256: a.outputSha256 }] },
    ];
    for (const candidate of [...different.map(x => config(x)), config(m, { ...installation, sha256: '3'.repeat(64) })]) {
      const decoded = await decodeNativeHomeConfiguration(await encodeNativeHomeConfiguration(candidate));
      expect(() => requireApprovedNativeConfiguration(decoded)).toThrow('not-approved');
    }
  });
  it('restores profile from the checked sidecar, rejects a different installation before returning a launch or touching a writer', async () => {
    const own = new NativeHomes(host), good = config(), wrong = config(manifest(), { ...installation, sha256: '3'.repeat(64) });
    const readSnapshot = vi.fn(async () => ({ metadata: { identity: good.identity, revision: 13 }, files: new Map([['synthetic.sav', Uint8Array.of(1)]]) }));
    const put = vi.fn(), adoptWriter = vi.fn(), createSession = vi.fn(), importBackup = vi.fn();
    const get = vi.fn().mockResolvedValue(good); stores.native.mockResolvedValue({ readSnapshot, adoptWriter, createSession, importBackup, close() {} }); stores.configs.mockResolvedValue({ get, put, close() {} });
    try {
      const selected = await own.select('synthetic'); expect(selected.profile).toBe(b.profile);
      // Even a validly encoded old M0 config cannot be attached to a composite save by UUID or label.
      const m0 = await encodeNativeHomeConfiguration(config(manifest(false)));
      await expect(own.attachConfiguration(selected, new Blob([new Uint8Array(m0)]))).rejects.toThrow('configuration-mismatch');
      get.mockResolvedValue(wrong); await expect(own.select('synthetic')).rejects.toThrow('not-approved');
      const plan: NativeModPlan = { domainVersion: NATIVE_MOD_BINDING_ID, installation: wrong.installation, manifest: wrong.manifest,
        manifestSha256: wrong.manifestSha256, binding: wrong.identity.mod, overlays: [] }; // scalar metadata refusal, not a runnable fixture
      expect(() => own.configure({ profile: b.profile, files: [], modPlan: plan }, wrong.identity.runtime, 'persistent', 'test')).toThrow('not-approved');
      const matching = { ...plan, installation: good.installation, manifestSha256: good.manifestSha256, binding: good.identity.mod };
      for (const profile of [a.profile, undefined, 'GI'] as const) {
        expect(() => own.configure({ profile: profile as typeof a.profile, files: [], modPlan: matching }, good.identity.runtime, 'persistent', 'test')).toThrow('not-approved');
      }
      for (const write of [put, adoptWriter, createSession, importBackup]) expect(write).not.toHaveBeenCalled();
    } finally { await own.close(); }
  });
});
