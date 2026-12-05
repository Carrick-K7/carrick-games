// SPDX-License-Identifier: GPL-3.0-or-later
// Synthetic metadata/byte tests only: no persistence, original resources, VM or gameplay claim.
import { describe, expect, it, vi } from 'vitest';
import { createNativeModPlan, NATIVE_MOD_BINDING_ID } from '@carrick/ra2-native';
import type { NativeSaveIdentity } from '@carrick/ra2-native';
import { createNativeHomeConfiguration, encodeNativeHomeConfiguration, decodeNativeHomeConfiguration, matchNativeHomeConfiguration,
  NATIVE_HOME_CONFIGURATION_FORMAT, NATIVE_HOME_CONFIGURATION_LIMITS, type NativeHomeConfigurationCandidate } from '../src/nativeHomeConfiguration.js';
const bytes = (text: string) => new TextEncoder().encode(text);
const text = (input: Uint8Array) => new TextDecoder().decode(input);
async function fixture() {
  const plan = await createNativeModPlan([{ path: 'game.exe', file: new Blob(['SYNTHETIC-SOURCE-NOT-A-PE']) }], {
    recipe: { id: 'synthetic-config', version: '1', implementationSha256: '1'.repeat(64), options: { variant: 'synthetic', count: 2, enabled: true, optional: null } },
    sourceDigests: [{ kind: 'map', id: 'synthetic.map', size: 19, sha256: '2'.repeat(64) }, { kind: 'rules', id: 'synthetic-rules', size: 11, sha256: '3'.repeat(64) }],
    overlays: [{ path: 'all01t.map', bytes: bytes('SYNTHETIC-DERIVED-MAP-NEVER-EXPORTED') }, { path: 'sov01t.map', bytes: bytes('SECOND-MAP-NEVER-EXPORTED') }],
  });
  const identity: NativeSaveIdentity = { game: 'ra2', executable: { name: 'game.exe', sha256: 'e'.repeat(64) },
    runtime: { id: 'synthetic-runtime', version: '1', sha256: 'a'.repeat(64) }, mod: { ...plan.binding } };
  const candidate = await createNativeHomeConfiguration(plan, identity);
  return { plan, identity, candidate, encoded: await encodeNativeHomeConfiguration(candidate) };
}
function reversed(value: any): any {
  if (Array.isArray(value)) return value.map(reversed);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).reverse().map(([key, entry]) => [key, reversed(entry)]));
  return value;
}
function holdHash() {
  const real = crypto.subtle.digest.bind(crypto.subtle); let release!: () => void;
  const spy = vi.spyOn(crypto.subtle, 'digest').mockImplementationOnce((algorithm, data) => new Promise((resolve, reject) => {
    release = () => { void real(algorithm, data).then(resolve, reject); };
  }));
  return { release: () => release(), restore: () => spy.mockRestore() };
}

describe('bounded native home configuration sidecar candidates', () => {
  it('roundtrips canonical six-key metadata, never binary resources or storage identifiers', async () => {
    const { candidate, encoded, identity } = await fixture(), decoded = await decodeNativeHomeConfiguration(encoded);
    expect(decoded).toEqual(candidate); expect(await matchNativeHomeConfiguration(decoded, identity)).toBe(true);
    expect(await encodeNativeHomeConfiguration(decoded)).toEqual(encoded);
    expect(Object.keys(decoded)).toEqual(['format', 'version', 'identity', 'installation', 'manifest', 'manifestSha256']);
    expect(decoded.format).toBe(NATIVE_HOME_CONFIGURATION_FORMAT); expect(decoded.version).toBe(1);
    expect(decoded.identity.mod.id).toBe(NATIVE_MOD_BINDING_ID); expect(encoded.length).toBeLessThan(64 * 1024);
    const serialized = text(encoded);
    for (const forbidden of ['SYNTHETIC-SOURCE-NOT-A-PE', 'SYNTHETIC-DERIVED-MAP', 'SECOND-MAP', 'sessionId', 'revision', 'label', '"bytes"']) expect(serialized).not.toContain(forbidden);
    expect(Object.isFrozen(decoded)).toBe(true); expect(Object.isFrozen(decoded.identity.runtime)).toBe(true); expect(Object.isFrozen(decoded.manifest.recipe.options)).toBe(true);
  });
  it('canonicalizes JSON key order and native manifest collection order without changing binding', async () => {
    const { candidate, encoded } = await fixture(), shuffled = reversed(candidate);
    shuffled.manifest.overlays.reverse(); shuffled.manifest.sourceDigests.reverse();
    expect(await encodeNativeHomeConfiguration(shuffled)).toEqual(encoded);
    expect(await decodeNativeHomeConfiguration(bytes(JSON.stringify(shuffled, null, 2)))).toEqual(candidate);
  });
  it('copies plan metadata and actual identity before a held hash without reading any payload', async () => {
    const f = await fixture(), plan: any = structuredClone(f.plan), identity = structuredClone(f.identity);
    const access = vi.fn(() => { throw new Error('Resource bytes must never be read by the codec'); });
    Object.defineProperty(plan.overlays[0], 'bytes', { get: access });
    const gate = holdHash();
    try {
      const pending = createNativeHomeConfiguration(plan, identity);
      plan.manifest.recipe.options.variant = 'changed'; plan.installation.sha256 = 'f'.repeat(64); identity.runtime.sha256 = 'b'.repeat(64);
      gate.release(); expect(await pending).toEqual(f.candidate); expect(access).not.toHaveBeenCalled();
    } finally { gate.restore(); }
  });
  it('copies encode/decode and match inputs before a held hash, with no output alias', async () => {
    const f = await fixture();
    for (const kind of ['encode', 'decode', 'match']) {
      const mutable: any = structuredClone(f.candidate), input = f.encoded.slice(), identity = structuredClone(f.identity), gate = holdHash();
      try {
        const pending = kind === 'encode' ? encodeNativeHomeConfiguration(mutable) : kind === 'decode' ? decodeNativeHomeConfiguration(input) : matchNativeHomeConfiguration(mutable, identity);
        mutable.identity.runtime.version = 'changed'; mutable.manifest.overlays[0].sha256 = 'f'.repeat(64); input.fill(0); identity.runtime.sha256 = 'f'.repeat(64);
        gate.release(); const result = await pending;
        if (kind === 'encode') expect(result).toEqual(f.encoded);
        else if (kind === 'decode') expect(result).toEqual(f.candidate);
        else expect(result).toBe(true);
      } finally { gate.restore(); }
    }
    const output = await encodeNativeHomeConfiguration(f.candidate); output.fill(0);
    expect(await encodeNativeHomeConfiguration(f.candidate)).toEqual(f.encoded);
  });
  it.each(['I', 'M', 'final', 'recipe', 'implementation', 'option', 'source', 'overlayHash', 'overlaySize'])('rejects tampered %s metadata before encoding or matching', async field => {
    const f = await fixture(), changed: any = structuredClone(f.candidate);
    if (field === 'I') changed.installation.sha256 = 'f'.repeat(64);
    if (field === 'M') changed.manifestSha256 = 'f'.repeat(64);
    if (field === 'final') changed.identity.mod.sha256 = 'f'.repeat(64);
    if (field === 'recipe') changed.manifest.recipe.version = '2';
    if (field === 'implementation') changed.manifest.recipe.implementationSha256 = 'f'.repeat(64);
    if (field === 'option') changed.manifest.recipe.options.count++;
    if (field === 'source') changed.manifest.sourceDigests[0].sha256 = 'f'.repeat(64);
    if (field === 'overlayHash') changed.manifest.overlays[0].sha256 = 'f'.repeat(64);
    if (field === 'overlaySize') changed.manifest.overlays[0].size++;
    await expect(encodeNativeHomeConfiguration(changed)).rejects.toThrow('binding-mismatch');
    await expect(decodeNativeHomeConfiguration(bytes(JSON.stringify(changed)))).rejects.toThrow('binding-mismatch');
    await expect(matchNativeHomeConfiguration(changed, f.identity)).rejects.toThrow('binding-mismatch');
  });
  it('checks actual identity.mod against the actual plan rather than overwriting it', async () => {
    const f = await fixture(), different = { ...f.identity, mod: { ...f.identity.mod, sha256: 'f'.repeat(64) } };
    await expect(createNativeHomeConfiguration(f.plan, different)).rejects.toThrow('identity-binding-mismatch');
  });
  it.each(['exe-name', 'exe-hash', 'runtime-id', 'runtime-version', 'runtime-hash', 'mod-hash'])('matches the full selected identity, not just binding: %s', async field => {
    const f = await fixture(), selected = structuredClone(f.identity);
    if (field === 'exe-name') selected.executable.name = 'GAME.EXE'; // exact, no silent normalization
    if (field === 'exe-hash') selected.executable.sha256 = 'f'.repeat(64);
    if (field === 'runtime-id') selected.runtime.id = 'other-runtime';
    if (field === 'runtime-version') selected.runtime.version = '2';
    if (field === 'runtime-hash') selected.runtime.sha256 = 'f'.repeat(64);
    if (field === 'mod-hash') selected.mod.sha256 = 'f'.repeat(64);
    expect(await matchNativeHomeConfiguration(f.candidate, selected)).toBe(false);
    if (field !== 'mod-hash') {
      // No signature/authentication claim: the untrusted candidate may claim another EXE/R.
      const changed = { ...f.candidate, identity: selected } as NativeHomeConfigurationCandidate;
      const decoded = await decodeNativeHomeConfiguration(await encodeNativeHomeConfiguration(changed));
      expect(await matchNativeHomeConfiguration(decoded, f.identity)).toBe(false);
    }
  });
  it('ignores import-generated UUIDs by accepting only identity as the matching key', async () => {
    const f = await fixture(), before = { sessionId: 'old-uuid', identity: f.identity }, imported = { sessionId: 'new-uuid', identity: structuredClone(f.identity) };
    expect(before.sessionId).not.toBe(imported.sessionId);
    expect(await matchNativeHomeConfiguration(f.candidate, before.identity)).toBe(true);
    expect(await matchNativeHomeConfiguration(f.candidate, imported.identity)).toBe(true);
    await expect(encodeNativeHomeConfiguration({ ...f.candidate, sessionId: imported.sessionId } as any)).rejects.toThrow('schema');
  });
  it('explicitly refuses legacy identity in create/decode/match instead of migrating it', async () => {
    const f = await fixture(), identity = { ...f.identity, mod: { id: 'selected-installation-chunk-chain-v1', sha256: f.plan.installation.sha256 } };
    await expect(createNativeHomeConfiguration(f.plan, identity)).rejects.toThrow('unsupported-legacy-identity');
    await expect(decodeNativeHomeConfiguration(bytes(JSON.stringify({ ...f.candidate, identity })))).rejects.toThrow('unsupported-legacy-identity');
    await expect(matchNativeHomeConfiguration(f.candidate, identity)).rejects.toThrow('unsupported-legacy-identity');
  });
  it.each(['ALL01T.MAP', './all01t.map', '../all01t.map', 'c:/game/all01t.map', 'all01t.map ', 'game.exe', 'library.dll', 'ra2.ini', 'keyboard.ini', 'rules.ini', 'slot.sav', 'license.key'])('rejects unapproved overlay path %s', async path => {
    const f = await fixture(), input: any = structuredClone(f.candidate); input.manifest.overlays[0].path = path;
    await expect(decodeNativeHomeConfiguration(bytes(JSON.stringify(input)))).rejects.toThrow('overlay-path');
  });
  it('rejects unknown fields, invalid policy/schema, duplicates, invalid sizes/hashes and payload embedding', async () => {
    const f = await fixture();
    const patches: Array<(input: any) => void> = [
      x => { x.version = 2; }, x => { x.format = 'opaque-native-v1'; }, x => { x.trusted = true; }, x => { x.identity.extra = true; },
      x => { x.identity.runtime.sha256 = 'A'.repeat(64); }, x => { x.identity.mod.sha256 = null; }, x => { x.identity.mod.id = 'other'; },
      x => { x.identity.game = 'other'; }, x => { x.identity.executable.name = '../game.exe'; }, x => { x.identity.runtime.id = ''; },
      x => { x.installation.algorithm = 'other'; }, x => { x.manifest.parserPolicy = 'other'; }, x => { x.manifest.overlays[0].bytes = [1, 2]; },
      x => { x.manifest.overlays[0].sha256 = 'bad'; }, x => { x.manifest.overlays[0].size = -1; }, x => { x.manifest.overlays[0].size = 0.5; },
      x => { x.manifest.overlays[1].path = x.manifest.overlays[0].path; }, x => { x.manifest.sourceDigests[1].id = x.manifest.sourceDigests[0].id; },
      x => { x.manifest.sourceDigests[0].size = 2 ** 32; }, x => { x.manifest.recipe.options = { bad: [] }; },
      x => { x.manifest.recipe.options = { constructor: 'bad' }; },
    ];
    for (const patch of patches) { const input = structuredClone(f.candidate); patch(input); await expect(decodeNativeHomeConfiguration(bytes(JSON.stringify(input)))).rejects.toThrow(); }
    const unknownUndefined: any = { ...f.candidate, unknown: undefined };
    await expect(encodeNativeHomeConfiguration(unknownUndefined)).rejects.toThrow('schema');
    for (const invalid of [undefined, NaN, Infinity, -Infinity, -0]) {
      const input: any = structuredClone(f.candidate); input.manifest.recipe.options.count = invalid;
      await expect(encodeNativeHomeConfiguration(input)).rejects.toThrow('option-value');
    }
  });
  it('rejects duplicate JSON keys including escaped aliases, not last-value-wins parsing', async () => {
    const f = await fixture(), json = text(f.encoded);
    for (const changed of [json.replace('"version":1', '"version":1,"version":1'),
      json.replace('"version":1', '"version":1,"vers\\u0069on":1'),
      json.replace('"variant":"synthetic"', '"variant":"synthetic","var\\u0069ant":"other"')]) {
      expect(changed).not.toBe(json); await expect(decodeNativeHomeConfiguration(bytes(changed))).rejects.toThrow('duplicate-key');
    }
  });
  it('rejects malformed UTF-8/JSON, NaN/Infinity/-0 and trailing material', async () => {
    const f = await fixture(), json = text(f.encoded);
    await expect(decodeNativeHomeConfiguration(new Uint8Array([0xc3, 0x28]))).rejects.toThrow('utf8');
    for (const malformed of ['\ufeff' + json, json + ' true', json.slice(0, -1) + ',}', '{"x":"\\q"}', '[1,]',
      json.replace('"count":2', '"count":NaN'), json.replace('"count":2', '"count":1e999'), json.replace('"count":2', '"count":-0')]) {
      await expect(decodeNativeHomeConfiguration(bytes(malformed))).rejects.toThrow();
    }
  });
  it('bounds raw bytes, strings, nesting, collections and the canonical native manifest', async () => {
    await expect(decodeNativeHomeConfiguration(new Uint8Array(64 * 1024 + 1))).rejects.toThrow('byte-budget');
    await expect(decodeNativeHomeConfiguration(new Uint8Array())).rejects.toThrow('byte-budget');
    await expect(decodeNativeHomeConfiguration(bytes('['.repeat(300) + '0' + ']'.repeat(300)))).rejects.toThrow('json-budget');
    await expect(decodeNativeHomeConfiguration(bytes('[' + Array(33).fill('0').join(',') + ']'))).rejects.toThrow('json-budget');
    await expect(decodeNativeHomeConfiguration(bytes(JSON.stringify(Array.from({ length: 32 }, () => Array(32).fill(0)))))).rejects.toThrow('json-budget');
    await expect(decodeNativeHomeConfiguration(bytes('{' + Array.from({ length: 65 }, (_, i) => `"a${i}":0`).join(',') + '}'))).rejects.toThrow('json-budget');
    await expect(decodeNativeHomeConfiguration(bytes('"' + 'x'.repeat(513) + '"'))).rejects.toThrow('string-budget');
    const f = await fixture(), huge: any = structuredClone(f.candidate);
    huge.manifest.recipe.options = Object.fromEntries(Array.from({ length: 32 }, (_, i) => ['opt' + i, '中'.repeat(512)]));
    await expect(encodeNativeHomeConfiguration(huge)).rejects.toThrow('manifest-budget');
    expect(NATIVE_HOME_CONFIGURATION_LIMITS.bytes).toBe(65536); expect(NATIVE_HOME_CONFIGURATION_LIMITS.manifestBytes).toBe(32768);
    expect(Object.isFrozen(NATIVE_HOME_CONFIGURATION_LIMITS)).toBe(true);
  });
  it('rejects shared bytes and uses native size/buffer accessors against shadowing', async () => {
    const f = await fixture();
    await expect(decodeNativeHomeConfiguration(new Uint8Array(new SharedArrayBuffer(10)))).rejects.toThrow('shared-bytes');
    const oversized = new Uint8Array(65537); Object.defineProperty(oversized, 'byteLength', { value: 1 });
    await expect(decodeNativeHomeConfiguration(oversized)).rejects.toThrow('byte-budget');
    const access = vi.fn(() => { throw new Error('shadow getter ran'); }), input = f.encoded.slice();
    Object.defineProperty(input, 'buffer', { get: access });
    expect(await decodeNativeHomeConfiguration(input)).toEqual(f.candidate); expect(access).not.toHaveBeenCalled();
  });
  it('rejects own/nested accessors without invoking them, and refuses hash-function injection', async () => {
    const f = await fixture(), access = vi.fn(() => { throw new Error('getter ran'); });
    const input: any = structuredClone(f.candidate); Object.defineProperty(input, 'identity', { get: access });
    await expect(encodeNativeHomeConfiguration(input)).rejects.toThrow('schema-property');
    const nested: any = structuredClone(f.candidate); Object.defineProperty(nested.manifest.recipe.options, 'count', { get: access });
    await expect(encodeNativeHomeConfiguration(nested)).rejects.toThrow('accessor');
    const identity = structuredClone(f.identity); Object.defineProperty(identity.runtime, 'sha256', { get: access });
    await expect(createNativeHomeConfiguration(f.plan, identity)).rejects.toThrow('schema-property');
    await expect(encodeNativeHomeConfiguration({ ...f.candidate, sha256: () => 'f'.repeat(64) } as any)).rejects.toThrow('schema');
    const symbolic = { ...f.candidate, [Symbol('hidden')]: true };
    await expect(encodeNativeHomeConfiguration(symbolic)).rejects.toThrow('schema');
    const hidden = { ...f.candidate }; Object.defineProperty(hidden, 'identity', { value: f.identity, enumerable: false });
    await expect(encodeNativeHomeConfiguration(hidden)).rejects.toThrow('schema-property');
    expect(access).not.toHaveBeenCalled();
  });
});
