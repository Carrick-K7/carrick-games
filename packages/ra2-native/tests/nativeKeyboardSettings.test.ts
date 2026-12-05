import { describe, expect, it } from 'vitest';
import { NativeFileProvider, NATIVE_FILE_LIMITS } from '../src/files.js';
import { NativeWriteError } from '../src/nativeWriteError.js';
import { fingerprintInstallation } from '../src/installation.js';
import { canonicalNativeSavePath, decodeNativeSaveBackup, encodeNativeSaveBackup, nativeSaveSha256, type NativeSaveRecord } from '../src/saveBackup.js';

const bytes = (value: string) => new TextEncoder().encode(value);
const original = bytes('[Keyboard]\r\nDeployObject=68\r\n');
const changed = bytes('[Keyboard]\r\nDeployObject=69\r\n');
const entries = () => [{ path: 'KEYBOARD.INI', file: new Blob([original]) }];
const store = () => ({ durability: 'volatile' as const, async commit() {} });
async function record(path = 'keyboard.ini', value = changed): Promise<NativeSaveRecord> {
  return {
    metadata: {
      format: 'opaque-native-v1', sessionId: '11111111-1111-4111-8111-111111111111', revision: 1,
      createdAt: 1, updatedAt: 2, label: 'Synthetic keyboard settings', parent: null,
      identity: { game: 'ra2', executable: { name: 'game.exe', sha256: 'a'.repeat(64) },
        runtime: { id: 'test', version: '1', sha256: 'b'.repeat(64) }, mod: { id: 'test', sha256: 'c'.repeat(64) } },
    },
    files: [{ path, bytes: value, sha256: await nativeSaveSha256(value) }],
  };
}

describe('native root keyboard settings stay in the isolated committed overlay', () => {
  it('does not mount keyboard.ini as immutable or publish its bytes before actual commit', async () => {
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    const input = entries();
    const provider = new NativeFileProvider('keyboard', input, { durability: 'persistent', commit: () => pending });
    expect(provider.isSessionImmutable('keyboard.ini')).toBe(false);
    const written = provider.write('C:\\game\\KEYBOARD.INI', changed);
    expect(await provider.read('keyboard.ini')).toEqual(original);
    expect(provider.exportWrites().size).toBe(0);
    release(); await written; await provider.flush();
    expect(await provider.read('keyboard.ini')).toEqual(changed);
    expect(await provider.readRange('keyboard.ini', 0, changed.length)).toEqual(changed);
    expect((await provider.readPrefix('keyboard.ini', 5))?.bytes).toEqual(changed.slice(0, 5));
    expect(provider.exportWrites().get('keyboard.ini')).toEqual(changed);
    expect(new Uint8Array(await input[0].file.arrayBuffer())).toEqual(original);
  });

  it('keeps failed settings private and allows an explicit later successful write', async () => {
    const failure = new NativeWriteError('io', 'synthetic keyboard store failure'); let fail = true;
    const provider = new NativeFileProvider('keyboard', entries(), { durability: 'persistent', async commit() { if (fail) throw failure; } });
    await expect(provider.write('keyboard.ini', changed)).rejects.toBe(failure);
    expect(provider.exportWrites().size).toBe(0);
    expect(await provider.read('keyboard.ini')).toEqual(original);
    await expect(provider.flush()).rejects.toThrow('not committed');
    fail = false; await provider.write('keyboard.ini', changed); await provider.flush();
    expect(provider.exportWrites().get('keyboard.ini')).toEqual(changed);
  });

  it('supports bounded restoration and backup roundtrip without touching selected originals', async () => {
    expect(canonicalNativeSavePath('C:\\game\\KEYBOARD.INI')).toBe('keyboard.ini');
    const source = await record();
    const decoded = await decodeNativeSaveBackup(await encodeNativeSaveBackup(source));
    expect(decoded).toEqual(source);
    const input = entries(), provider = new NativeFileProvider('restored', input, store(), new Map(decoded.files.map(f => [f.path, f.bytes])));
    expect(await provider.read('keyboard.ini')).toEqual(changed);
    expect(new Uint8Array(await input[0].file.arrayBuffer())).toEqual(original);
    expect(await provider.list('')).toEqual(['KEYBOARD.INI']);
  });

  it('does not broaden writes to arbitrary settings, subdirectories or protected installation files', async () => {
    for (const path of ['sub/keyboard.ini', 'keyboard.ini.bak', 'keyboard.ini.exe', 'rules.ini', 'art.ini', 'ddraw.ini', 'language.mix', 'game.exe', 'woldata.key']) {
      const provider = new NativeFileProvider('protected', [], store());
      await expect(provider.write(path, changed)).rejects.toMatchObject({ kind: 'readonly' });
      expect(provider.exportWrites().size).toBe(0);
      expect(() => canonicalNativeSavePath(path)).toThrow('native-save-path');
    }
    for (const path of ['../keyboard.ini', 'C:/outside/keyboard.ini', 'keyboard.ini:stream']) {
      const provider = new NativeFileProvider('outside', [], store());
      await expect(provider.write(path, changed)).rejects.toThrow();
      expect(provider.exportWrites().size).toBe(0);
      expect(() => canonicalNativeSavePath(path)).toThrow('native-save-path');
    }
  });

  it('keeps existing per-file byte limits and executable-payload backup rejection', async () => {
    const provider = new NativeFileProvider('bounded', [], store());
    await expect(provider.write('keyboard.ini', new Uint8Array(NATIVE_FILE_LIMITS.writeBytes + 1))).rejects.toMatchObject({ kind: 'quota' });
    expect(provider.exportWrites().size).toBe(0);
    await expect(encodeNativeSaveBackup(await record('keyboard.ini', new Uint8Array([0x4d, 0x5a, 0])))).rejects.toThrow('executable-payload');
  });

  it('does not reinterpret the original installation fingerprint algorithm', async () => {
    const input = entries(), before = await fingerprintInstallation(input);
    const provider = new NativeFileProvider('fingerprint', input, store());
    await provider.write('keyboard.ini', changed);
    expect(await fingerprintInstallation(input)).toBe(before);
    // Selected original INI bytes still participate as before; only session writes are isolated.
    expect(await fingerprintInstallation([{ path: 'KEYBOARD.INI', file: new Blob([changed]) }])).not.toBe(before);
  });
});
