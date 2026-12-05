// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { NATIVE_FILE_LIMITS } from '../src/files.js';
import {
  NATIVE_BACKUP_LIMITS, canonicalNativeSavePath, decodeNativeSaveBackup, encodeNativeSaveBackup,
  nativeSaveSha256, validateNativeIdentity, validateNativeRecord, validateNativeRecordShape,
  type NativeSaveIdentity, type NativeSaveRecord,
} from '../src/saveBackup.js';

// SYNTHETIC opaque bytes. These are NOT saves produced by the original game.
const bytes = new Uint8Array([0, 255, 1, 128, 83, 65, 86]);
const identity: NativeSaveIdentity = { game: 'ra2', executable: { name: 'game.exe', sha256: '1'.repeat(64) }, runtime: { id: 'synthetic-test-runtime', version: 'fixture-1', sha256: '2'.repeat(64) }, mod: { id: 'none', sha256: null } };
async function fixture(): Promise<NativeSaveRecord> {
  return { metadata: { format: 'opaque-native-v1', sessionId: '00000000-0000-4000-8000-000000000001', revision: 2, createdAt: 1, updatedAt: 2, label: 'SYNTHETIC bytes; not original game evidence', identity: structuredClone(identity), parent: null }, files: [{ path: 'save/synthetic.sav', bytes: new Uint8Array(bytes), sha256: await nativeSaveSha256(bytes) }] };
}
async function forge(manifest: unknown, payload = new Uint8Array()): Promise<Uint8Array> {
  const json = new TextEncoder().encode(JSON.stringify(manifest));
  const result = new Uint8Array(12 + json.length + payload.length + 32);
  result.set(new TextEncoder().encode('CGRANV1\n')); new DataView(result.buffer).setUint32(8, json.length, true);
  result.set(json, 12); result.set(payload, 12 + json.length);
  result.set(new Uint8Array(await crypto.subtle.digest('SHA-256', result.subarray(0, -32))), result.length - 32);
  return result;
}
describe('opaque-native-v1 metadata/backup codec, NOT RA2 gameplay or Windows interoperability', () => {
  it('retains bytes, identity and provenance without reconstructing a city', async () => {
    const original = await fixture(); const encoded = await encodeNativeSaveBackup(original);
    const decoded = await decodeNativeSaveBackup(encoded);
    expect(decoded).toEqual(original); expect(decoded.files[0]!.bytes).not.toBe(original.files[0]!.bytes);
    expect(new TextDecoder().decode(encoded.subarray(0, 8))).toBe('CGRANV1\n');
  });
  it('checks standard SHA-256 rather than inventing a checksum', async () => {
    expect(await nativeSaveSha256(new TextEncoder().encode('abc'))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
  it('normalizes guest paths before storing, while rejecting noncanonical backup paths', async () => {
    expect(canonicalNativeSavePath('C:\\GAME\\Save\\Slot.SAV')).toBe('save/slot.sav');
    expect(canonicalNativeSavePath('RA2.INI')).toBe('ra2.ini');
    const data = await fixture(); data.files[0]!.path = 'Save/Slot.SAV';
    await expect(encodeNativeSaveBackup(data)).rejects.toThrow('path');
  });
  it.each(['../x.sav', './x.sav', '/x.sav', 'c:/outside/x.sav', 'save//x.sav', 'save/../x.sav', 'save/x.sav ', 'save/con.sav', 'save/x\u0000.sav', 'save/x\u007f.sav', 'game.exe', 'blowfish.dll', 'ra2.mix', 'ra2.lcf', 'rules.ini', 'save/ra2.ini', 'license.sav', 'game.exe.sav', 'assets.mix/x.sav', '.sav'])('rejects unsafe/protected path %s', path => {
    expect(() => canonicalNativeSavePath(path)).toThrow('path');
  });
  it('rejects an executable disguised as a SAV', async () => {
    const data = await fixture(); data.files[0]!.bytes = new Uint8Array([0x4d, 0x5a]);
    await expect(encodeNativeSaveBackup(data)).rejects.toThrow('executable');
  });
  it('requires executable/runtime/mod identity and rejects added opaque metadata', () => {
    expect(() => validateNativeIdentity({ ...identity, city: {} })).toThrow('schema');
    expect(() => validateNativeIdentity({ ...identity, runtime: { ...identity.runtime, sha256: 'bad' } })).toThrow('identity');
    expect(() => validateNativeIdentity({ ...identity, mod: undefined })).toThrow('schema');
  });
  it('rejects legacy city JSON and upstream JSON packages', async () => {
    for (const json of [{ city: {}, version: 1 }, { format: 'ra2-vm-save', version: 1, files: [] }]) await expect(decodeNativeSaveBackup(new TextEncoder().encode(JSON.stringify(json)))).rejects.toThrow();
  });
  it('checks byte and metadata integrity, trailing data, truncated input and per-file digest', async () => {
    const record = await fixture(); const encoded = await encodeNativeSaveBackup(record);
    for (const index of [15, encoded.length - 33, encoded.length - 1]) {
      const corrupt = encoded.slice(); corrupt[index] ^= 1; await expect(decodeNativeSaveBackup(corrupt)).rejects.toThrow('checksum');
    }
    await expect(decodeNativeSaveBackup(encoded.subarray(0, -1))).rejects.toThrow();
    const manifest = { metadata: record.metadata, files: [{ path: record.files[0]!.path, size: bytes.length, sha256: '0'.repeat(64) }] };
    await expect(decodeNativeSaveBackup(await forge(manifest, bytes))).rejects.toThrow('checksum');
    manifest.files[0]!.size = 0; await expect(decodeNativeSaveBackup(await forge(manifest, bytes))).rejects.toThrow('trailing');
  });
  it('rejects duplicates, >128 files and overlarge declared lengths before allocating payloads', async () => {
    const source = await fixture(); const file = { path: 'x.sav', size: 0, sha256: await nativeSaveSha256(new Uint8Array()) };
    for (const files of [[file, file], Array.from({ length: 129 }, (_, index) => ({ ...file, path: `${index}.sav` })), [{ ...file, size: NATIVE_FILE_LIMITS.writeBytes + 1 }]]) {
      await expect(decodeNativeSaveBackup(await forge({ metadata: source.metadata, files }))).rejects.toThrow();
    }
    const encoded = await encodeNativeSaveBackup(source); new DataView(encoded.buffer).setUint32(8, NATIVE_BACKUP_LIMITS.manifestBytes + 1, true);
    await expect(decodeNativeSaveBackup(encoded)).rejects.toThrow('manifest-size');
  });
  it('enforces 32MiB per file and 64MiB total, including in synchronous transaction checks', async () => {
    const source = await fixture(), large = new Uint8Array(NATIVE_FILE_LIMITS.writeBytes), sha256 = '0'.repeat(64);
    source.files = [{ path: 'a.sav', bytes: large, sha256 }, { path: 'b.sav', bytes: large, sha256 }];
    expect(() => validateNativeRecordShape(source)).not.toThrow();
    source.files.push({ path: 'c.sav', bytes: new Uint8Array([1]), sha256 });
    expect(() => validateNativeRecordShape(source)).toThrow('budget');
    source.files = [{ path: 'a.sav', bytes: new Uint8Array(NATIVE_FILE_LIMITS.writeBytes + 1), sha256 }];
    expect(() => validateNativeRecordShape(source)).toThrow('size');
  });
  it('rejects incomplete or impossible session metadata', async () => {
    for (const change of [{ format: 'city-json-v1' }, { revision: Number.MAX_SAFE_INTEGER }, { revision: -1 }, { sessionId: '../session' }, { createdAt: 3, updatedAt: 2 }, { label: 'x'.repeat(121) }, { extra: 'not-metadata' }]) {
      const source = await fixture(); Object.assign(source.metadata, change);
      await expect(encodeNativeSaveBackup(source)).rejects.toThrow();
    }
  });
  it('copies shared byte backing stores before asynchronous checksum validation', async () => {
    const source = await fixture(); const shared = new Uint8Array(new SharedArrayBuffer(bytes.length)); shared.set(bytes);
    source.files[0]!.bytes = shared;
    const pending = validateNativeRecord(source); shared[0] = 42;
    const checked = await pending; expect(checked.files[0]!.bytes[0]).toBe(0); expect(checked.files[0]!.bytes.buffer).toBeInstanceOf(ArrayBuffer);
  });
  it('bounds serialized input before parsing and preserves caller byte ownership', async () => {
    await expect(decodeNativeSaveBackup(new Uint8Array(NATIVE_BACKUP_LIMITS.bytes + 1))).rejects.toThrow('backup-size');
    const source = await fixture(), pending = validateNativeRecord(source); source.files[0]!.bytes[0] = 99;
    expect((await pending).files[0]!.bytes[0]).toBe(0);
  });
});
