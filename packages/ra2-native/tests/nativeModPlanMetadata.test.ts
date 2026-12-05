// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { createNativeModPlan, validateNativeModPlan, validateNativeModBindingMetadata, NATIVE_MOD_BINDING_ID, NATIVE_MOD_LIMITS,
  type NativeModBindingMetadata } from '../src/modPlan.js';
const bytes = (text: string) => new TextEncoder().encode(text);
const files = () => [{ path: 'game.exe', file: new Blob(['synthetic, not an executable']) }];
async function plan() {
  return createNativeModPlan(files(), { recipe: { id: 'synthetic', version: '1', implementationSha256: '1'.repeat(64), options: { variant: 'synthetic', enabled: true } },
    sourceDigests: [{ kind: 'map', id: 'synthetic.map', size: 7, sha256: '2'.repeat(64) }],
    overlays: [{ path: 'all01t.map', bytes: bytes('invented map') }, { path: 'sov01t.map', bytes: bytes('invented soviet map') }] });
}
async function metadata(): Promise<NativeModBindingMetadata> {
  const p = await plan(); return structuredClone({ installation: p.installation, manifest: p.manifest, manifestSha256: p.manifestSha256, binding: p.binding });
}
const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

describe('public native mod METADATA consistency only, never resource authentication', () => {
  it('agrees with real plan metadata without reading files or payload bytes', async () => {
    const input = await metadata();
    const read = vi.spyOn(Blob.prototype, 'arrayBuffer').mockRejectedValue(new Error('Must not read original assets'));
    const slice = vi.spyOn(Blob.prototype, 'slice').mockImplementation(() => { throw new Error('Must not slice original assets'); });
    try {
      const result = await validateNativeModBindingMetadata(input);
      expect(result).toEqual(input); expect(result.manifestSha256).toBe(digest(result.manifest));
      expect(result.binding.sha256).toBe(digest([NATIVE_MOD_BINDING_ID, result.installation.sha256, result.manifestSha256]));
      expect(Object.keys(result)).toEqual(['installation', 'manifest', 'manifestSha256', 'binding']);
      expect(read).not.toHaveBeenCalled(); expect(slice).not.toHaveBeenCalled();
    } finally { read.mockRestore(); slice.mockRestore(); }
  });
  it('reuses native canonical key, source and overlay ordering and snapshots before hash awaits', async () => {
    const input = await metadata(), expected = structuredClone(input);
    (input.manifest as any).overlays.reverse(); (input.manifest.recipe as any).options = { enabled: true, variant: 'synthetic' };
    const pending = validateNativeModBindingMetadata(input);
    (input.manifest.recipe.options as any).variant = 'mutated'; (input.binding as any).sha256 = 'f'.repeat(64);
    const checked = await pending; expect(checked).toEqual(expected); expect(Object.isFrozen(checked.manifest.recipe.options)).toBe(true);
  });
  it.each(['I', 'M', 'final', 'recipe', 'source', 'overlayHash', 'overlaySize', 'policy', 'legacy', 'unknown', 'bytes'])('rejects altered %s claims', async kind => {
    const m: any = await metadata();
    if (kind === 'I') m.installation.sha256 = 'f'.repeat(64);
    if (kind === 'M') m.manifestSha256 = 'f'.repeat(64);
    if (kind === 'final') m.binding.sha256 = 'f'.repeat(64);
    if (kind === 'recipe') m.manifest.recipe.version = '2';
    if (kind === 'source') m.manifest.sourceDigests[0].sha256 = 'f'.repeat(64);
    if (kind === 'overlayHash') m.manifest.overlays[0].sha256 = 'f'.repeat(64);
    if (kind === 'overlaySize') m.manifest.overlays[0].size++;
    if (kind === 'policy') m.manifest.parserPolicy = 'other';
    if (kind === 'legacy') m.binding.id = 'selected-installation-chunk-chain-v1';
    if (kind === 'unknown') m.verified = true;
    if (kind === 'bytes') m.manifest.overlays[0].bytes = bytes('forbidden');
    await expect(validateNativeModBindingMetadata(m)).rejects.toThrow('native-mod-');
  });
  it('applies the same path/source/option and summed overlay budgets with no override injection', async () => {
    for (const path of ['ALL01T.MAP', '../all01t.map', 'rules.ini', 'keyboard.ini', 'unit.sav', 'game.exe']) {
      const m: any = await metadata(); m.manifest.overlays[0].path = path;
      await expect(validateNativeModBindingMetadata(m)).rejects.toThrow('overlay-path');
    }
    const m: any = await metadata(); m.manifest.overlays.forEach((entry: any) => { entry.size = NATIVE_MOD_LIMITS.overlayBytes; });
    await expect(validateNativeModBindingMetadata(m)).rejects.toThrow('overlay-budget');
    const base = await metadata();
    await expect(validateNativeModBindingMetadata(base, { budget: { manifestBytes: 1 } })).rejects.toThrow('manifest-budget');
    await expect(validateNativeModBindingMetadata(base, { budget: { manifestBytes: Infinity } })).rejects.toThrow('budget');
    await expect(validateNativeModBindingMetadata(base, { sha256: () => 'f'.repeat(64) } as any)).rejects.toThrow('schema');
    const accessor: any = await metadata(); Object.defineProperty(accessor.manifest.recipe.options, 'enabled', { get() { throw new Error('getter ran'); } });
    await expect(validateNativeModBindingMetadata(accessor)).rejects.toThrow('accessor');
  });
  it('cancels even a held metadata hash, with no delayed resource work', async () => {
    const m = await metadata(), cancel = new AbortController();
    let release!: (value: ArrayBuffer) => void;
    const spy = vi.spyOn(crypto.subtle, 'digest').mockImplementationOnce(() => new Promise(resolve => { release = resolve; }));
    try {
      const pending = validateNativeModBindingMetadata(m, { signal: cancel.signal }); cancel.abort();
      await expect(pending).rejects.toMatchObject({ name: 'AbortError' }); release(new ArrayBuffer(32));
    } finally { spy.mockRestore(); }
  });
  it('rejects malformed platform hash results and accessor budgets without trusting caller flags', async () => {
    const input = await metadata();
    const spy = vi.spyOn(crypto.subtle, 'digest').mockResolvedValueOnce(new ArrayBuffer(31));
    try { await expect(validateNativeModBindingMetadata(input)).rejects.toThrow('hash'); } finally { spy.mockRestore(); }
    const access = vi.fn(() => NATIVE_MOD_LIMITS.manifestBytes), budget = {};
    Object.defineProperty(budget, 'manifestBytes', { enumerable: true, get: access });
    await expect(validateNativeModBindingMetadata(input, { budget })).rejects.toThrow('accessor'); expect(access).not.toHaveBeenCalled();
  });
  it('valid metadata is NOT a resource check: fabricated consistent references still fail the real plan gate', async () => {
    const p = await plan(), m: any = { installation: { ...p.installation, sha256: 'f'.repeat(64) }, manifest: p.manifest, manifestSha256: p.manifestSha256,
      binding: { id: NATIVE_MOD_BINDING_ID, sha256: digest([NATIVE_MOD_BINDING_ID, 'f'.repeat(64), p.manifestSha256]) } };
    expect((await validateNativeModBindingMetadata(m)).installation.sha256).toBe('f'.repeat(64));
    await expect(validateNativeModPlan(files(), { ...p, installation: m.installation, binding: m.binding })).rejects.toThrow('installation-mismatch');
  });
});
