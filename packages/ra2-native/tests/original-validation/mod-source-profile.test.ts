// SPDX-License-Identifier: GPL-3.0-or-later
// Synthetic data-flow unit tests only. Module doubles NEVER enter a browser/VM
// run; actual source/derivation/I/M are independently checked by mod-original.mjs.
import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ opened: vi.fn(), readEntry: vi.fn(), dispose: vi.fn(), derive: vi.fn(), fingerprint: vi.fn(), plan: vi.fn(), constructed: vi.fn() }));
vi.mock('../../src/index.js', () => ({
  MixSession: class { stats = Object.freeze({ archives: 1, entries: 1, requestedBytes: 10, readCalls: 1 }); constructor(...args: unknown[]) { mocks.constructed(...args); } open(...args: unknown[]) { return mocks.opened(...args); } dispose() { mocks.dispose(); } },
  NativeFileProvider: class { constructor(_label: string, readonly files: { path: string }[]) {} hasKnownFile(path: string) { return this.files.some(f => f.path.toLowerCase() === path); } },
  mixBlobSource: (file: Blob) => ({ localBlob: file }), mixFilenameId: (name: string) => { expect(name).toBe('mp02t2.map'); return 0xca3f74ac; },
  deriveExperimentalSingleHouseScenario: mocks.derive, fingerprintInstallation: mocks.fingerprint, createNativeModPlan: mocks.plan,
}));
import { prepareValidationScenario, EXPERIMENTAL_ISLE_PROFILE as profile } from '../../validation/scenario-profile.js';
const original = () => [{ path: 'game.exe', file: new Blob(['synthetic exe, never executed']) }, { path: 'multi.mix', file: new Blob(['synthetic local archive']) }];
const result = () => Object.freeze({ bytes: new Uint8Array([1, 2, 3]), manifest: Object.freeze({ recipe: { id: 'experimental-ra2-mp02t2-single-house', version: 1 }, source: { bytes: profile.sourceBytes, sha256: profile.sourceSha256 }, output: { bytes: profile.outputBytes, sha256: profile.outputSha256 } }) });
beforeEach(() => {
  vi.clearAllMocks(); mocks.opened.mockImplementation(async () => ({ readEntry: mocks.readEntry })); mocks.readEntry.mockResolvedValue(new Uint8Array([5, 6])); mocks.derive.mockImplementation(async () => result());
  mocks.fingerprint.mockResolvedValue('1'.repeat(64)); mocks.plan.mockImplementation(async () => Object.freeze({ installation: { sha256: '1'.repeat(64) }, manifestSha256: '2'.repeat(64), binding: { id: 'synthetic', sha256: '3'.repeat(64) } }));
});
it('default original profile performs no MIX/derive/fingerprint/plan operation', async () => {
  expect(await prepareValidationScenario([], 'original')).toEqual({ profile: 'original', modPlan: undefined, evidence: null });
  for (const spy of [mocks.opened, mocks.derive, mocks.fingerprint, mocks.plan]) expect(spy).not.toHaveBeenCalled();
});
it('uses only public stages with pinned source and explicit omit policy', async () => {
  const files = original(), prepared = await prepareValidationScenario(files, profile.id);
  expect(mocks.readEntry).toHaveBeenCalledWith(0xca3f74ac);
  expect(mocks.derive).toHaveBeenCalledWith(new Uint8Array([5, 6]), expect.objectContaining({ expectedSource: { bytes: 204050, sha256: profile.sourceSha256 }, variant: 'mcv', digestPolicy: 'omit-authored' }));
  const [planFiles, spec] = mocks.plan.mock.calls[0]!;
  expect(planFiles.map((f: { path: string }) => f.path)).toEqual(['game.exe', 'multi.mix']);
  expect(spec.expectedInstallationSha256).toBe('1'.repeat(64)); expect(spec.recipe.implementationSha256).toBe(profile.implementationSha256);
  expect(spec.recipe.options.digest).toBe('omit-authored'); expect(spec.overlays).toEqual([{ path: 'all01t.map', bytes: new Uint8Array([1, 2, 3]) }]);
  expect(prepared.evidence!.originalFiles).toBe(2); expect(mocks.dispose).toHaveBeenCalledTimes(1); expect(files.map(f => f.path)).toEqual(['game.exe', 'multi.mix']);
});
it('snapshots original references before the first await', async () => {
  let release!: (value: unknown) => void; mocks.opened.mockImplementation(() => new Promise(resolve => { release = resolve; }));
  const files = original(), firstBlob = files[0]!.file, pending = prepareValidationScenario(files, profile.id);
  files[0]!.path = 'swapped.exe'; files[0]!.file = new Blob(['swapped']); files.push({ path: 'extra.map', file: new Blob(['extra']) });
  release({ readEntry: mocks.readEntry }); await pending;
  const passed = mocks.plan.mock.calls[0]![0]; expect(passed.map((f: { path: string }) => f.path)).toEqual(['game.exe', 'multi.mix']);
  expect(await passed[0].file.text()).toBe(await firstBlob.text()); expect(passed[0].file).not.toBe(firstBlob);
});
it('rejects a source that already mixes a loose campaign MAP into originals', async () => {
  await expect(prepareValidationScenario([...original(), { path: 'ALL01T.MAP', file: new Blob(['derived']) }], profile.id)).rejects.toThrow('originals-only');
  expect(mocks.opened).not.toHaveBeenCalled(); expect(mocks.plan).not.toHaveBeenCalled();
});
it('rejects unknown profile and missing/ambiguous archive without fallback', async () => {
  await expect(prepareValidationScenario(original(), 'bogus' as never)).rejects.toThrow('unknown');
  await expect(prepareValidationScenario([], profile.id)).rejects.toThrow('missing-or-ambiguous');
  await expect(prepareValidationScenario([...original(), { path: 'MULTI.MIX', file: new Blob() }], profile.id)).rejects.toThrow('missing-or-ambiguous');
  expect(mocks.plan).not.toHaveBeenCalled();
});
it.each(['reader', 'derive', 'fingerprint', 'plan'])('propagates %s failure, always disposes MIX, never falls back', async stage => {
  const spy = stage === 'reader' ? mocks.readEntry : stage === 'derive' ? mocks.derive : stage === 'fingerprint' ? mocks.fingerprint : mocks.plan;
  spy.mockRejectedValueOnce(new Error(stage + ' failure'));
  await expect(prepareValidationScenario(original(), profile.id)).rejects.toThrow(stage + ' failure'); expect(mocks.dispose).toHaveBeenCalledTimes(1);
  if (stage !== 'plan') expect(mocks.plan).not.toHaveBeenCalled();
});
it('rejects an unexpected derived digest instead of silently choosing retained Digest', async () => {
  mocks.derive.mockResolvedValueOnce({ ...result(), manifest: { ...result().manifest, output: { bytes: profile.outputBytes, sha256: 'f'.repeat(64) } } });
  await expect(prepareValidationScenario(original(), profile.id)).rejects.toThrow('unexpected-derived-output'); expect(mocks.plan).not.toHaveBeenCalled(); expect(mocks.dispose).toHaveBeenCalledOnce();
});
it('rejects I mismatch between independent fingerprint and constructed plan', async () => {
  mocks.plan.mockResolvedValueOnce({ installation: { sha256: 'f'.repeat(64) } });
  await expect(prepareValidationScenario(original(), profile.id)).rejects.toThrow('independent-installation-mismatch'); expect(mocks.dispose).toHaveBeenCalledOnce();
});
it('pre-abort prevents any preparation', async () => {
  const controller = new AbortController(); controller.abort();
  await expect(prepareValidationScenario(original(), profile.id, controller.signal)).rejects.toMatchObject({ name: 'AbortError' }); expect(mocks.opened).not.toHaveBeenCalled();
});
it('aborted late MIX result never reaches derivation', async () => {
  let release!: (value: unknown) => void; mocks.opened.mockImplementation(() => new Promise(resolve => { release = resolve; }));
  const controller = new AbortController(), pending = prepareValidationScenario(original(), profile.id, controller.signal);
  controller.abort(); release({ readEntry: mocks.readEntry }); await expect(pending).rejects.toMatchObject({ name: 'AbortError' }); expect(mocks.derive).not.toHaveBeenCalled(); expect(mocks.dispose).toHaveBeenCalledOnce();
});
it('cancels held original fingerprint promptly and discards its late completion', async () => {
  let release!: (value: string) => void; mocks.fingerprint.mockImplementation(() => new Promise<string>(resolve => { release = resolve; }));
  const controller = new AbortController(), pending = prepareValidationScenario(original(), profile.id, controller.signal);
  await vi.waitFor(() => expect(mocks.fingerprint).toHaveBeenCalledOnce()); controller.abort(); await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  release('1'.repeat(64)); await Promise.resolve(); expect(mocks.plan).not.toHaveBeenCalled(); expect(mocks.dispose).toHaveBeenCalledOnce();
});
