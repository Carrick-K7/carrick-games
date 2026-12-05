import { describe, expect, it, vi } from 'vitest';
import { NativeFileProvider, NATIVE_FILE_LIMITS, type NativeWriteStore } from '../src/files';
import { OverlayGameFileProvider } from '../src/upstream/resources/providers/overlay';
import { MemoryGameFileProvider } from '../src/upstream/resources/providers/memory';
import { RA2_RESOURCE_POLICY } from '../src/upstream/games/ra2/composition';

const bytes = (...values: number[]) => new Uint8Array(values);
const original = (path: string, value = 1) => ({ path, file: new Blob([bytes(value)]) });

describe('explicit per-instance original-Blob immutability', () => {
  it('requires an existing original, not a game policy or an extension allowlist', () => {
    const files = new NativeFileProvider('originals', [original('RA2.MIX'), original('odd.asset'), original('Sub/data')]);
    for (const path of ['ra2.mix', 'C:\\GAME\\RA2.MIX', './odd.asset', 'SUB/DATA']) expect(files.isSessionImmutable(path)).toBe(true);
    for (const path of ['missing.mix', '../ra2.mix', '/ra2.mix', 'C:\\Windows\\ra2.mix', '']) expect(files.isSessionImmutable(path)).toBe(false);
    expect(RA2_RESOURCE_POLICY.isSessionStatic('ra2.mix')).toBe(false);
    expect('isSessionImmutable' in new MemoryGameFileProvider()).toBe(false);
    files.invalidateCache();
    expect(files.isSessionImmutable('ra2.mix')).toBe(true); // no external Blob replacement API
    expect(NATIVE_FILE_LIMITS.readBytes).toBe(384 * 1024 ** 2);
  });

  it('never promises immutability for original SAV/INI or enabled root working-cache names', () => {
    const selected = ['slot.sav', 'sub/Slot.SAV', 'RA2.INI', 'xwis.mmx', 'sub/xwis.mmx'].map(path => original(path));
    const store: NativeWriteStore = { durability: 'volatile', async commit() {} };
    const enabled = new NativeFileProvider('selected', selected, store, new Map(), true);
    for (const path of ['slot.sav', 'sub/slot.sav', 'ra2.ini', 'xwis.mmx']) expect(enabled.isSessionImmutable(path)).toBe(false);
    expect(enabled.isSessionImmutable('sub/xwis.mmx')).toBe(true);
    const disabled = new NativeFileProvider('default', selected, store);
    expect(disabled.isSessionImmutable('xwis.mmx')).toBe(true);
    expect(disabled.isSessionImmutable('slot.sav')).toBe(false);
  });

  it('keeps mutable SAV/INI commit-visible, preserving old bytes on failure', async () => {
    let release!: () => void;
    let rejectWrite = false;
    const commit = vi.fn(async () => {
      if (rejectWrite) throw new Error('stale-tab-CAS');
      await new Promise<void>(resolve => { release = resolve; });
    });
    const selected = [original('slot.sav'), original('RA2.INI')];
    const files = new NativeFileProvider('selected', selected, { durability: 'persistent', commit });
    for (const path of ['slot.sav', 'ra2.ini']) {
      const pending = files.write(path, bytes(2));
      await Promise.resolve();
      expect(await files.read(path)).toEqual(bytes(1));
      expect(files.isSessionImmutable(path)).toBe(false);
      release(); await pending;
      expect(await files.read(path)).toEqual(bytes(2));
    }
    rejectWrite = true;
    await expect(files.write('slot.sav', bytes(3))).rejects.toThrow('stale-tab-CAS');
    expect(await files.read('slot.sav')).toEqual(bytes(2));
    await expect(files.flush()).rejects.toThrow('not committed');
    expect(new Uint8Array(await selected[0]!.file.arrayBuffer())).toEqual(bytes(1));
  });

  it('does not persist/export working bytes, widen writes, or turn misses into empty resources', async () => {
    const commit = vi.fn(async () => {});
    const selected = original('xwis.mmx');
    const files = new NativeFileProvider('selected', [selected], { durability: 'persistent', commit }, new Map(), true);
    expect(await files.read('absent.mix')).toBeNull();
    expect(files.isSessionImmutable('absent.mix')).toBe(false);
    await files.write('XWIS.MMX', bytes(7));
    expect(await files.read('xwis.mmx')).toEqual(bytes(7));
    expect(files.isSessionImmutable('xwis.mmx')).toBe(false);
    expect(commit).not.toHaveBeenCalled();
    expect(files.exportWrites().size).toBe(0);
    expect(new Uint8Array(await selected.file.arrayBuffer())).toEqual(bytes(1));
    await expect(files.write('other.mmx', bytes(9))).rejects.toThrow('read-only');
    await expect(files.flush()).rejects.toThrow();
  });

  it.each([false, true])('only forwards untouched immutable parent paths (parentFirst=%s)', async parentFirst => {
    const files = new NativeFileProvider('selected', [original('ra2.mix'), original('plain.bin'), original('ra2.ini')]);
    const overlay = new OverlayGameFileProvider(files, new Map([['RA2.MIX', bytes(9)]]), '+overlay', true, true, parentFirst);
    expect(overlay.isSessionImmutable('ra2.mix')).toBe(false);
    expect(overlay.isSessionImmutable('C:\\GAME\\PLAIN.BIN')).toBe(true);
    expect(overlay.isSessionImmutable('ra2.ini')).toBe(false);
    expect(overlay.isSessionImmutable('missing.mix')).toBe(false);
    await overlay.write('ra2.mix', bytes(8));
    expect(await overlay.read('ra2.mix')).toEqual(bytes(8));
    expect(overlay.isSessionImmutable('ra2.mix')).toBe(false);
    const generic = new OverlayGameFileProvider(new MemoryGameFileProvider(new Map([['ra2.mix', bytes(1)]])), new Map(), '+empty');
    expect(generic.isSessionImmutable('ra2.mix')).toBe(false);
  });
});
