// SPDX-License-Identifier: GPL-3.0-or-later
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { decodeCompoundStorage, encodeCompoundStorage, isCompoundStorage, type CompoundStorage } from '../src/compoundStorage';
import { decodePropertySetStream, encodePropertySetStream } from '../src/propertyStorage';
import { Win32Shim } from '../src/upstream/games/win32Shim';
import type { GuestMemory, Win32Call } from '../src/upstream/vm86/win32';

const hex = (s: string) => Uint8Array.from(s.match(/../g)!, pair => parseInt(pair, 16));
const summary = hex('e0859ff2f94f6810ab9108002b27b3d9');
function fixture(files?: Map<string, Uint8Array>) {
  const data = new Uint8Array(32 * 1024 * 1024), view = new DataView(data.buffer);
  const memory: GuestMemory = { read_memory: (offset, length) => data.subarray(offset, offset + length), write_memory: (bytes, offset) => { data.set(bytes, offset); } };
  const writes = vi.fn(), shim = new Win32Shim(memory, { files, onFileWrite: writes });
  const u32 = (at: number) => view.getUint32(at, true);
  const w32 = (at: number, n: number) => view.setUint32(at, n, true);
  const wide = (at: number, text: string) => { for (let i = 0; i <= text.length; i++) view.setUint16(at + i * 2, text.charCodeAt(i) || 0, true); return at; };
  const call = (name: string, args: number[]) => {
    const key = `OLE32.DLL!${name}`;
    const request: Win32Call = { imported: { id: 1, dll: 'OLE32.DLL', name, key, slot: 0, stub: 0, argBytes: args.length * 4 }, stack: 0x80000, args };
    return shim.dispatch(request)?.eax;
  };
  const create = () => { expect(call('StgCreateDocfile', [wide(0x10000, 'SYNTHETIC.SAV'), 0x1012, 0, 0x20000])).toBe(0); return u32(0x20000); };
  const open = () => { expect(call('StgOpenStorage', [wide(0x10000, 'SYNTHETIC.SAV'), 0, 0x12, 0, 0, 0x20000])).toBe(0); return u32(0x20000); };
  const stream = (storage: number, name: string, create = true) => {
    expect(call(`IStorage.${create ? 'CreateStream' : 'OpenStream'}`, [storage, wide(0x11000, name), create ? 0x1012 : 0, create ? 0 : 0x12, 0, 0x20004])).toBe(0);
    return u32(0x20004);
  };
  const propertyStorage = (storage: number, create = true, flags = 0) => {
    data.set(hex('3a01000000000000c000000000000046'), 0x12000);
    expect(call('IStorage.QueryInterface', [storage, 0x12000, 0x20008])).toBe(0);
    data.set(summary, 0x12100);
    const ps = u32(0x20008);
    expect(call(`IPropertySetStorage.${create ? 'Create' : 'Open'}`, create ? [ps, 0x12100, 0, flags, 0x12, 0x2000c] : [ps, 0x12100, 0x12, 0x2000c])).toBe(0);
    return u32(0x2000c);
  };
  return { data, view, shim, writes, u32, w32, wide, call, create, open, stream, propertyStorage };
}

describe('synthetic IStorage -> standard CFB (no guest game execution)', () => {
  it('rejects high-DWORD Seek values without moving the pointer or overwriting low-offset data', () => {
    const f = fixture(), root = f.create(), stream = f.stream(root, 'Data');
    f.data.set([1, 2, 3], 0x30000);
    expect(f.call('IStream.Write', [stream, 0x30000, 3, 0x20100])).toBe(0);
    expect(f.call('IStorage.Commit', [root, 0])).toBe(0);
    const before = f.shim.getMountedFileBytes('synthetic.sav')!;
    for (const [low, high, origin] of [
      [1, 1, 0], [1, 1, 1], [1, 1, 2], [1, 0x00200000, 0], // 4GiB+1 and >Number.MAX_SAFE_INTEGER
      [1, 0xfffffffe, 1], [0, 0x80000000, 2], [0xffffffff, 0xffffffff, 0],
    ]) {
      f.view.setBigUint64(0x20108, 0xfeedface_deadbeefn, true);
      expect(f.call('IStream.Seek', [stream, low!, high!, origin!, 0x20108])).toBe(0x80030001);
      expect(f.view.getBigUint64(0x20108, true)).toBe(0xfeedface_deadbeefn);
      expect(f.call('IStream.Seek', [stream, 0, 0, 1, 0x20108])).toBe(0);
      expect(f.view.getBigUint64(0x20108, true)).toBe(3n);
      expect(f.shim.getMountedFileBytes('synthetic.sav')).toEqual(before);
    }
    f.data[0x30010] = 9;
    expect(f.call('IStream.Write', [stream, 0x30010, 1, 0x20100])).toBe(0);
    expect(f.call('IStorage.Commit', [root, 0])).toBe(0);
    expect((decodeCompoundStorage(f.shim.getMountedFileBytes('synthetic.sav')!).children[0] as { data: Uint8Array }).data).toEqual(Uint8Array.of(1, 2, 3, 9));
  });
  it('computes signed CUR/END displacements and writes the complete 64-bit new-position output', () => {
    const f = fixture(), root = f.create(), stream = f.stream(root, 'Data');
    expect(f.call('IStream.SetSize', [stream, 128, 0])).toBe(0);
    const seek = (low: number, high: number, origin: number, expected: bigint) => {
      f.view.setBigUint64(0x20108, 0xffff_ffff_ffff_ffffn, true);
      expect(f.call('IStream.Seek', [stream, low, high, origin, 0x20108])).toBe(0);
      expect(f.view.getBigUint64(0x20108, true)).toBe(expected);
    };
    seek(100, 0, 0, 100n);
    seek(0xfffffffd, 0xffffffff, 1, 97n); // CUR -3
    seek(0xffffffe0, 0xffffffff, 2, 96n); // END -32
    seek(5, 0, 1, 101n);
    seek(3, 0, 2, 131n); // past EOF is legal inside the bounded profile
    expect(f.call('IStream.Seek', [stream, 0xfffffffd, 0xffffffff, 1, 0])).toBe(0); // NULL output is legal
    seek(0, 0, 1, 128n);
    expect(f.call('IStream.Stat', [stream, 0x14000, 1])).toBe(0);
    expect(f.u32(0x14008)).toBe(128); // seeking alone never changes the stream length
  });
  it('rejects negative results, invalid origins and out-of-profile Seek without state changes', () => {
    const f = fixture(), root = f.create(), stream = f.stream(root, 'Data');
    expect(f.call('IStream.SetSize', [stream, 20, 0])).toBe(0);
    expect(f.call('IStream.Seek', [stream, 10, 0, 0, 0])).toBe(0);
    for (const [low, high, origin] of [[0xfffffff5, 0xffffffff, 1], [0xffffffeb, 0xffffffff, 2], [0, 0, 3], [0x04000001, 0, 0]]) {
      expect(f.call('IStream.Seek', [stream, low!, high!, origin!, 0])).toBe(0x80030001);
      expect(f.call('IStream.Seek', [stream, 0, 0, 1, 0x20108])).toBe(0);
      expect(f.view.getBigUint64(0x20108, true)).toBe(10n);
    }
    expect(f.call('IStream.Seek', [stream, 0x04000000, 0, 0, 0x20108])).toBe(0);
    expect(f.view.getBigUint64(0x20108, true)).toBe(0x04000000n);
    expect(f.call('IStream.Seek', [stream, 1, 0, 1, 0])).toBe(0x80030001);
    expect(f.call('IStream.Seek', [stream, 0, 0, 1, 0x20108])).toBe(0);
    expect(f.view.getBigUint64(0x20108, true)).toBe(0x04000000n);
    expect(f.call('IStream.Stat', [stream, 0x14000, 1])).toBe(0); expect(f.u32(0x14008)).toBe(20);
  });
  it('requires STGM_CREATE before replacing an existing stream and preserves bytes on FAILIFTHERE', () => {
    const f = fixture(), root = f.create(), stream = f.stream(root, 'Data');
    f.data.set([1, 2, 3], 0x30000);
    expect(f.call('IStream.Write', [stream, 0x30000, 3, 0x20100])).toBe(0);
    expect(f.call('IStorage.Commit', [root, 0])).toBe(0);
    const before = f.shim.getMountedFileBytes('synthetic.sav')!;
    f.w32(0x20004, 0xdeadbeef);
    // args: this, name, grfMode, reserved1, reserved2, out.
    expect(f.call('IStorage.CreateStream', [root, f.wide(0x11000, 'DATA'), 0x12, 0, 0, 0x20004])).toBe(0x80030050);
    expect(f.u32(0x20004)).toBe(0);
    expect(f.shim.getMountedFileBytes('synthetic.sav')).toEqual(before);
    expect(f.call('IStorage.Commit', [root, 0])).toBe(0);
    expect((decodeCompoundStorage(f.shim.getMountedFileBytes('synthetic.sav')!).children[0] as { data: Uint8Array }).data).toEqual(Uint8Array.of(1, 2, 3));
    expect(f.call('IStorage.CreateStream', [root, f.wide(0x11000, 'Data'), 0x1012, 0, 0, 0x20004])).toBe(0);
    expect(f.call('IStorage.Commit', [root, 0])).toBe(0);
    expect((decodeCompoundStorage(f.shim.getMountedFileBytes('synthetic.sav')!).children[0] as { data: Uint8Array }).data.length).toBe(0);
  });
  it('requires STGM_CREATE before replacing a cached or mounted docfile', () => {
    const original = encodeCompoundStorage({ kind: 'storage', name: 'Root Entry', children: [{ kind: 'stream', name: 'Data', data: Uint8Array.of(1, 2, 3) }] });
    for (const mounted of [false, true]) {
      const f = fixture(mounted ? new Map([['synthetic.sav', original]]) : undefined);
      if (!mounted) {
        const root = f.create(), stream = f.stream(root, 'Data');
        f.data.set([1, 2, 3], 0x30000);
        expect(f.call('IStream.Write', [stream, 0x30000, 3, 0x20100])).toBe(0);
        // Cached document exists even before its first Commit/mounted-file write.
      }
      f.w32(0x20000, 0xdeadbeef);
      // args: name, grfMode, reserved, out (no COM this parameter).
      expect(f.call('StgCreateDocfile', [f.wide(0x10000, 'SYNTHETIC.SAV'), 0x12, 0, 0x20000])).toBe(0x80030050);
      expect(f.u32(0x20000)).toBe(0); expect(f.writes).not.toHaveBeenCalled();
      expect(f.call('StgCreateDocfile', [f.wide(0x10000, 'SYNTHETIC.SAV'), 0x20012, 0, 0x20000])).toBe(0x80030001);
      expect(f.u32(0x20000)).toBe(0); expect(f.writes).not.toHaveBeenCalled();
      if (mounted) expect(f.shim.getMountedFileBytes('synthetic.sav')).toEqual(original);
      const root = f.open(); expect(f.call('IStorage.Commit', [root, 0])).toBe(0);
      expect((decodeCompoundStorage(f.shim.getMountedFileBytes('synthetic.sav')!).children[0] as { data: Uint8Array }).data).toEqual(Uint8Array.of(1, 2, 3));
      const replacement = f.create(); expect(f.call('IStorage.Commit', [replacement, 0])).toBe(0);
      expect(decodeCompoundStorage(f.shim.getMountedFileBytes('synthetic.sav')!).children).toEqual([]);
    }
  });
  it.each(['document', 'user'] as const)('deletes the %s section with correct paired-section and wrapper invalidation semantics', which => {
    const doc = hex('02d5cdd59c2e1b10939708002b2cf9ae'), user = hex('05d5cdd59c2e1b10939708002b2cf9ae');
    const values = () => new Map([['id:2', { type: 3, data: [7, 0, 0, 0, 0, 0, 0, 0] }]]);
    const paired = encodePropertySetStream([{ fmtid: doc, values: values() }, { fmtid: user, values: values() }]);
    const unrelated = encodePropertySetStream([{ fmtid: summary, values: values() }]);
    const original = encodeCompoundStorage({ kind: 'storage', name: 'Root Entry', children: [
      { kind: 'stream', name: '\u0005DocumentSummaryInformation', data: paired },
      { kind: 'stream', name: '\u0005SummaryInformation', data: unrelated },
    ] });
    const f = fixture(new Map([['synthetic.sav', original]])), root = f.open();
    f.data.set(hex('3a01000000000000c000000000000046'), 0x12000);
    expect(f.call('IStorage.QueryInterface', [root, 0x12000, 0x20008])).toBe(0);
    const sets = f.u32(0x20008);
    const openProperty = (fmtid: Uint8Array) => {
      f.data.set(fmtid, 0x12100);
      expect(f.call('IPropertySetStorage.Open', [sets, 0x12100, 0x12, 0x2000c])).toBe(0);
      return f.u32(0x2000c);
    };
    const docObject = openProperty(doc), docAgain = openProperty(doc), userObject = openProperty(user), summaryObject = openProperty(summary);
    f.data.set(which === 'document' ? doc : user, 0x12100);
    expect(f.call('IPropertySetStorage.Delete', [sets, 0x12100])).toBe(0);
    expect(f.call('IStorage.Commit', [root, 0])).toBe(0);
    const result = decodeCompoundStorage(f.shim.getMountedFileBytes('synthetic.sav')!);
    const remaining = result.children.find(child => child.name === '\u0005DocumentSummaryInformation');
    if (which === 'document') expect(remaining).toBeUndefined();
    else {
      expect(remaining?.kind).toBe('stream');
      expect(decodePropertySetStream((remaining as { data: Uint8Array }).data).map(set => set.fmtid)).toEqual([doc]);
    }
    expect(f.call('IPropertyStorage.Stat', [summaryObject, 0x14000])).toBe(0);
    expect(f.call('IPropertyStorage.Stat', [docObject, 0x14000])).toBe(which === 'document' ? 0x80030102 : 0);
    expect(f.call('IPropertyStorage.Stat', [docAgain, 0x14000])).toBe(which === 'document' ? 0x80030102 : 0);
    expect(f.call('IPropertyStorage.Stat', [userObject, 0x14000])).toBe(0x80030102);
    expect(f.call('IPropertyStorage.Commit', [userObject, 0])).toBe(0x80030102);
    expect(f.writes).toHaveBeenCalledTimes(1);
    f.data.set(user, 0x12100);
    expect(f.call('IPropertySetStorage.Open', [sets, 0x12100, 0x12, 0x2000c])).toBe(0x80030002);
    if (which === 'document') {
      f.data.set(doc, 0x12100);
      expect(f.call('IPropertySetStorage.Create', [sets, 0x12100, 0, 0, 0x1012, 0x2000c])).toBe(0);
      // Recreating the FMTID must not revive a handle to the deleted old section.
      expect(f.call('IPropertyStorage.Commit', [docObject, 0])).toBe(0x80030102);
    }
    expect(f.call('IPropertyStorage.Release', [userObject])).toBe(0);
    expect(f.call('IPropertyStorage.Release', [docObject])).toBe(0);
    expect(f.call('IPropertyStorage.Release', [docAgain])).toBe(0);
  });
  it('keeps an IStorage pointer live until its own final AddRef/QueryInterface reference is released', () => {
    const f = fixture(), root = f.create();
    expect(f.call('IStorage.AddRef', [root])).toBe(2);
    expect(f.call('IStorage.Release', [root])).toBe(1);
    expect(f.call('IStorage.Stat', [root, 0x14000, 1])).toBe(0);
    expect(f.call('IStorage.Commit', [root, 0])).toBe(0);
    for (const iid of ['0b00000000000000c000000000000046', '0000000000000000c000000000000046']) {
      f.data.set(hex(iid), 0x12000);
      expect(f.call('IStorage.QueryInterface', [root, 0x12000, 0x20008])).toBe(0);
      expect(f.u32(0x20008)).toBe(root);
      expect(f.call('IStorage.Release', [f.u32(0x20008)])).toBe(1);
      expect(f.call('IStorage.Stat', [root, 0x14000, 1])).toBe(0);
      expect(f.call('IStorage.Commit', [root, 0])).toBe(0);
    }
    expect(f.call('IStorage.Release', [root])).toBe(0);
    expect(f.call('IStorage.Stat', [root, 0x14000, 1])).toBe(0x80030008);
    expect(f.call('IStorage.Commit', [root, 0])).toBe(0x80030008);
  });
  it('does not share COM reference counts between independently opened root storage objects', () => {
    const f = fixture(), first = f.create(), second = f.open();
    expect(second).not.toBe(first);
    expect(f.call('IStorage.AddRef', [first])).toBe(2);
    expect(f.call('IStorage.Release', [second])).toBe(0);
    expect(f.call('IStorage.Stat', [second, 0x14000, 1])).toBe(0x80030008);
    expect(f.call('IStorage.Release', [first])).toBe(1);
    expect(f.call('IStorage.Commit', [first, 0])).toBe(0);
    expect(f.call('IStorage.Release', [first])).toBe(0);
    const reopened = f.open();
    expect(f.call('IStorage.Stat', [reopened, 0x14000, 1])).toBe(0);
    expect(f.call('IStorage.Release', [reopened])).toBe(0);
  });
  it('gives independently opened nested storage pointers their own reference lifetimes', () => {
    const f = fixture(), root = f.create();
    expect(f.call('IStorage.CreateStorage', [root, f.wide(0x11000, 'Nested'), 0x12, 0, 0, 0x20010])).toBe(0);
    const first = f.u32(0x20010);
    expect(f.call('IStorage.OpenStorage', [root, f.wide(0x11000, 'Nested'), 0, 0x12, 0, 0, 0x20010])).toBe(0);
    const second = f.u32(0x20010);
    expect(second).not.toBe(first);
    expect(f.call('IStorage.Release', [first])).toBe(0);
    expect(f.call('IStorage.Stat', [first, 0x14000, 1])).toBe(0x80030008);
    expect(f.call('IStorage.Stat', [second, 0x14000, 1])).toBe(0);
    expect(f.call('IStorage.Commit', [second, 0])).toBe(0);
    expect(f.call('IStorage.Release', [second])).toBe(0);
    expect(f.call('IStorage.Commit', [root, 0])).toBe(0);
  });
  it('preserves the seek position across SetSize and writes at that position with a zero-filled gap', () => {
    // Microsoft IStream::SetSize: the seek pointer is not affected by size changes.
    const f = fixture(), root = f.create(), stream = f.stream(root, 'NativeBytes');
    f.data.fill(0x7b, 0x30000, 0x30080);
    expect(f.call('IStream.Write', [stream, 0x30000, 128, 0x20100])).toBe(0);
    expect(f.call('IStream.Seek', [stream, 100, 0, 0, 0x20108])).toBe(0);
    expect(f.call('IStream.SetSize', [stream, 10, 0])).toBe(0);
    expect(f.call('IStream.Seek', [stream, 0, 0, 1, 0x20108])).toBe(0);
    expect(f.u32(0x20108)).toBe(100);
    expect(f.call('IStream.Read', [stream, 0x30100, 1, 0x20100])).toBe(1);
    expect(f.u32(0x20100)).toBe(0);
    f.data[0x30200] = 0xa5;
    expect(f.call('IStream.Write', [stream, 0x30200, 1, 0x20100])).toBe(0);
    expect(f.u32(0x20100)).toBe(1);
    expect(f.call('IStorage.Commit', [root, 0])).toBe(0);
    const entry = decodeCompoundStorage(f.shim.getMountedFileBytes('synthetic.sav')!).children[0]!;
    expect(entry.kind).toBe('stream');
    if (entry.kind !== 'stream') return;
    expect(entry.data.length).toBe(101);
    expect(entry.data.slice(0, 10)).toEqual(new Uint8Array(10).fill(0x7b));
    expect(entry.data.slice(10, 100)).toEqual(new Uint8Array(90));
    expect(entry.data[100]).toBe(0xa5);
    expect(f.call('IStream.SetSize', [stream, 200, 0])).toBe(0);
    expect(f.call('IStream.Seek', [stream, 0, 0, 1, 0x20108])).toBe(0);
    expect(f.u32(0x20108)).toBe(101);
    expect(f.call('IStream.SetSize', [stream, 0, 0])).toBe(0);
    expect(f.call('IStream.Seek', [stream, 0, 0, 1, 0x20108])).toBe(0);
    expect(f.u32(0x20108)).toBe(101);
  });
  it('commits opaque guest bytes, nested storage, CLSID, flags and times; cold reopens case-insensitively', () => {
    const f = fixture(), storage = f.create();
    const clsid = hex('78563412341278569abcdef001234567'); f.data.set(clsid, 0x12500);
    expect(f.call('IStorage.SetClass', [storage, 0x12500])).toBe(0);
    expect(f.call('IStorage.SetStateBits', [storage, 0x81234567, 0xffffffff])).toBe(0);
    expect(f.call('IStorage.CreateStorage', [storage, f.wide(0x11000, 'Nested'), 0x12, 0, 0, 0x20010])).toBe(0);
    const nested = f.u32(0x20010), stream = f.stream(nested, 'NativeBytes');
    const opaque = Uint8Array.from({ length: 4097 }, (_, i) => i % 251); opaque.set(clsid);
    f.data.set(opaque, 0x30000);
    expect(f.call('IStream.Write', [stream, 0x30000, opaque.length, 0x20100])).toBe(0);
    f.view.setBigUint64(0x12600, 132000000000000001n, true);
    expect(f.call('IStorage.SetElementTimes', [storage, f.wide(0x11000, 'Nested'), 0x12600, 0, 0x12600])).toBe(0);
    expect(f.call('IStorage.Commit', [nested, 0])).toBe(0);
    expect(f.writes).toHaveBeenCalledTimes(1);
    const bytes = f.shim.getMountedFileBytes('synthetic.sav')!;
    expect(isCompoundStorage(bytes)).toBe(true);
    const parsed = decodeCompoundStorage(bytes); expect(parsed.clsid).toEqual(clsid); expect(parsed.stateBits).toBe(0x81234567);
    const child = parsed.children[0] as CompoundStorage; expect(child.created).toBe(132000000000000001n);
    expect(child.children[0]).toMatchObject({ kind: 'stream', name: 'NativeBytes', data: opaque });
    const cold = fixture(new Map([['synthetic.sav', bytes]])), reopened = cold.open();
    expect(cold.call('IStorage.OpenStorage', [reopened, cold.wide(0x11000, 'NESTED'), 0, 0x12, 0, 0, 0x20010])).toBe(0);
    const read = cold.stream(cold.u32(0x20010), 'NATIVEBYTES', false);
    expect(cold.call('IStream.Read', [read, 0x30000, opaque.length, 0x20100])).toBe(0);
    expect(cold.data.slice(0x30000, 0x30000 + opaque.length)).toEqual(opaque);
  });
  it('reads a pinned unmodified independent writer fixture through both codec and shim', () => {
    const bytes = new Uint8Array(readFileSync(new URL('./fixtures/cfb/independent-sheetjs-v3.cfb', import.meta.url)));
    expect(createHash('sha256').update(bytes).digest('hex')).toBe('2309d161e2d754af3bf87b9bac64464ddeccf5921f9494d2a6cd95ab2faae622');
    const f = fixture(new Map([['synthetic.sav', bytes]])), root = f.open(), stream = f.stream(root, 'MINI', false);
    expect(f.call('IStream.Read', [stream, 0x30000, 4095, 0x20100])).toBe(0);
    expect(f.data.slice(0x30000, 0x30000 + 4095)).toEqual(Uint8Array.from({ length: 4095 }, (_, i) => (i * 17 + 4095) % 251));
  });
  it('serializes actual property APIs into MS-OLEPS and cold reads numeric/named values', () => {
    const f = fixture(), root = f.create(), property = f.propertyStorage(root);
    f.w32(0x13000, 1); f.w32(0x13004, 2); // PROPSPEC numeric
    f.w32(0x13008, 0); f.w32(0x1300c, f.wide(0x13200, '地图名')); // named
    f.w32(0x13100, 3); f.w32(0x13108, 123456);
    f.w32(0x13110, 31); f.w32(0x13118, f.wide(0x13300, '海岛😀'));
    expect(f.call('IPropertyStorage.WriteMultiple', [property, 2, 0x13000, 0x13100, 20])).toBe(0);
    expect(f.call('IPropertyStorage.Commit', [property, 0])).toBe(0);
    const bytes = f.shim.getMountedFileBytes('synthetic.sav')!, parsed = decodeCompoundStorage(bytes);
    const stream = parsed.children.find(entry => entry.name === '\u0005SummaryInformation')!;
    expect(stream.kind).toBe('stream');
    if (stream.kind !== 'stream') return;
    const set = decodePropertySetStream(stream.data)[0]!;
    expect(set.names).toEqual(new Map([[20, '地图名']])); expect(set.values.get('id:2')?.data.slice(0, 4)).toEqual([64, 226, 1, 0]);
    const cold = fixture(new Map([['synthetic.sav', bytes]])), p = cold.propertyStorage(cold.open(), false);
    cold.data.set(f.data.subarray(0x13000, 0x13010), 0x13000); cold.wide(0x13200, '地图名');
    expect(cold.call('IPropertyStorage.ReadMultiple', [p, 2, 0x13000, 0x13400])).toBe(0);
    expect(cold.u32(0x13408)).toBe(123456); expect(cold.u32(0x13410)).toBe(31);
    expect(cold.data.slice(cold.u32(0x13418), cold.u32(0x13418) + 10)).toEqual(f.data.slice(0x13300, 0x13300 + 10));
    expect(cold.call('IStorage.Commit', [cold.u32(0x20000), 0])).toBe(0);
    expect(decodePropertySetStream((decodeCompoundStorage(cold.shim.getMountedFileBytes('synthetic.sav')!).children[0] as { data: Uint8Array }).data)[0]!.names).toEqual(set.names);
  });
  it('uses actual ACP950 for ANSI BSTR/names and Unicode-set LPSTR, without replacement characters', () => {
    for (const flags of [0, 2]) {
      const f = fixture(), root = f.create(), property = f.propertyStorage(root, true, flags);
      f.w32(0x13000, 1); f.w32(0x13004, 2);
      f.w32(0x13008, 0); f.w32(0x1300c, f.wide(0x13200, '中文'));
      f.w32(0x13100, 30); f.w32(0x13108, 0x13300); f.data.set([0xa4, 0xa4, 0xa4, 0xe5, 0], 0x13300);
      f.w32(0x13110, 8); f.w32(0x13118, f.wide(0x13400, '中文')); f.w32(0x133fc, 4);
      expect(f.call('IPropertyStorage.WriteMultiple', [property, 2, 0x13000, 0x13100, 20])).toBe(0);
      expect(f.call('IStorage.Commit', [root, 0])).toBe(0);
      const cold = fixture(new Map([['synthetic.sav', f.shim.getMountedFileBytes('synthetic.sav')!]])), p = cold.propertyStorage(cold.open(), false);
      cold.data.set(f.data.subarray(0x13000, 0x13010), 0x13000); cold.wide(0x13200, '中文');
      expect(cold.call('IPropertyStorage.ReadMultiple', [p, 2, 0x13000, 0x13500])).toBe(0);
      expect(cold.data.slice(cold.u32(0x13508), cold.u32(0x13508) + 5)).toEqual(Uint8Array.of(0xa4, 0xa4, 0xa4, 0xe5, 0));
      expect(cold.data.slice(cold.u32(0x13518), cold.u32(0x13518) + 6)).toEqual(f.data.slice(0x13400, 0x13406));
      expect(cold.u32(cold.u32(0x13518) - 4)).toBe(4);
      expect(cold.call('IPropertyStorage.Stat', [p, 0x13600])).toBe(0); expect(cold.u32(0x13620)).toBe(flags);
    }
  });
  it('returns a real failure on unsupported property variants, atomically preserving previous bytes', () => {
    const f = fixture(), root = f.create(), property = f.propertyStorage(root);
    expect(f.call('IStorage.Commit', [root, 0])).toBe(0);
    const before = f.shim.getMountedFileBytes('synthetic.sav')!;
    f.w32(0x13000, 1); f.w32(0x13004, 2); f.w32(0x13100, 0x1003);
    expect(f.call('IPropertyStorage.WriteMultiple', [property, 1, 0x13000, 0x13100, 2])).toBe(0x80030057);
    expect(f.shim.getMountedFileBytes('synthetic.sav')).toEqual(before); expect(f.writes).toHaveBeenCalledTimes(1);
    expect(f.call('IPropertyStorage.ReadMultiple', [property, 1, 0x13000, 0x13400])).toBe(1);
  });
  it('keeps unsupported imported property streams opaque and refuses property access without data loss', () => {
    const ps = encodePropertySetStream([{ fmtid: summary, values: new Map([['id:2', { type: 3, data: [1, 0, 0, 0, 0, 0, 0, 0] }]]) }]);
    const v = new DataView(ps.buffer), start = v.getUint32(44, true), value = start + v.getUint32(start + 20, true);
    v.setUint32(value, 0x1003, true);
    const bytes = encodeCompoundStorage({ kind: 'storage', name: 'Root Entry', children: [{ kind: 'stream', name: '\u0005SummaryInformation', data: ps }] });
    const f = fixture(new Map([['synthetic.sav', bytes]])), root = f.open();
    f.data.set(hex('3a01000000000000c000000000000046'), 0x12000); f.data.set(summary, 0x12100);
    expect(f.call('IStorage.QueryInterface', [root, 0x12000, 0x20008])).toBe(0);
    expect(f.call('IPropertySetStorage.Open', [f.u32(0x20008), 0x12100, 0x12, 0x2000c])).toBe(0x80030001);
    expect(f.call('IStorage.Commit', [root, 0])).toBe(0);
    expect((decodeCompoundStorage(f.shim.getMountedFileBytes('synthetic.sav')!).children[0] as { data: Uint8Array }).data).toEqual(ps);
  });
  it('keeps clean legacy reads unchanged and upgrades only after an explicit mutation', () => {
    const name = new TextEncoder().encode('native'), opaque = Uint8Array.of(3, 1, 4, 1, 5), legacy = new Uint8Array(12 + 8 + name.length + opaque.length + 6);
    legacy.set(new TextEncoder().encode('SGBYSTG1')); const view = new DataView(legacy.buffer);
    view.setUint32(8, 1, true); view.setUint32(12, name.length, true); view.setUint32(16, opaque.length, true);
    legacy.set(name, 20); legacy.set(opaque, 20 + name.length); view.setUint32(20 + name.length + opaque.length, 2, true); legacy.set(new TextEncoder().encode('[]'), legacy.length - 2);
    const f = fixture(new Map([['synthetic.sav', legacy]])), root = f.open(); expect(f.call('IStorage.Commit', [root, 0])).toBe(0);
    expect(f.shim.getMountedFileBytes('synthetic.sav')).toEqual(legacy); expect(f.writes).not.toHaveBeenCalled();
    const clsid = hex('78563412341278569abcdef001234567'); f.data.set(clsid, 0x12500);
    expect(f.call('IStorage.SetClass', [root, 0x12500])).toBe(0); expect(f.call('IStorage.Commit', [root, 0])).toBe(0);
    const upgraded = decodeCompoundStorage(f.shim.getMountedFileBytes('synthetic.sav')!);
    expect(upgraded.children[0]).toMatchObject({ name: 'native', data: opaque }); expect(upgraded.clsid).toEqual(clsid);
    expect(isCompoundStorage(f.shim.getMountedFileBytes('synthetic.sav')!)).toBe(true); expect(f.writes).toHaveBeenCalledTimes(1);
  });
  it('rejects malformed/v4 files, invalid names and oversized streams without callback success', () => {
    const bytes = encodeCompoundStorage({ kind: 'storage', name: 'Root Entry', children: [] }); new DataView(bytes.buffer).setUint16(26, 4, true);
    const f = fixture(new Map([['synthetic.sav', bytes]]));
    expect(f.call('StgOpenStorage', [f.wide(0x10000, 'synthetic.sav'), 0, 0x12, 0, 0, 0x20000])).toBe(0x800300fb);
    const root = f.create(); expect(f.call('IStorage.CreateStream', [root, f.wide(0x11000, 'Bad/Name'), 0x12, 0, 0, 0x20004])).toBe(0x800300fc);
    const stream = f.stream(root, 'Data'); expect(f.call('IStream.SetSize', [stream, 0xffffffff, 0])).toBe(0x80030070); expect(f.writes).not.toHaveBeenCalled();
  });
});
