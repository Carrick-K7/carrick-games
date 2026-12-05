import { describe, expect, it } from 'vitest';
import { Win32Shim } from '../src/upstream/games/win32Shim';
import { NativeFileProvider } from '../src/files';
import { NativeWriteError } from '../src/nativeWriteError';
import { encodeCompoundStorage, decodeCompoundStorage } from '../src/compoundStorage';
import { encodePropertySetStream } from '../src/propertyStorage';
import type { Win32Call, Win32Result, GuestFileWriteOutcome, GuestFileWriteReceipt } from '../src/upstream/vm86/win32';

const summary = Uint8Array.from('e0859ff2f94f6810ab9108002b27b3d9'.match(/../g)!, x => parseInt(x, 16));
const propertyIid = Uint8Array.from('3a01000000000000c000000000000046'.match(/../g)!, x => parseInt(x, 16));
const ok: GuestFileWriteOutcome = { ok: true };
const errors = [ ['quota', 0x80030070, 112], ['stale', 0x80030101, 33], ['io', 0x8003001d, 29], ['readonly', 0x80030005, 5] ] as const;
function fixture(initial?: Uint8Array) {
  const ram = new Uint8Array(32 * 1024 ** 2), view = new DataView(ram.buffer);
  const writes: { path: string; bytes: Uint8Array; generation: number; receipt: GuestFileWriteReceipt; settle(outcome: GuestFileWriteOutcome): void }[] = [];
  const shim = new Win32Shim({ read_memory: (p, n) => ram.subarray(p, p + n), write_memory: (b, p) => ram.set(b, p) }, {
    files: initial ? new Map([['receipt.sav', initial]]) : undefined,
    onFileWrite(path, bytes, generation) {
      let settle!: (outcome: GuestFileWriteOutcome) => void;
      const receipt = { token: {}, settled: new Promise<GuestFileWriteOutcome>(yes => { settle = yes; }) };
      writes.push({ path, bytes, generation, receipt, settle }); return receipt;
    },
  });
  const u32 = (p: number) => view.getUint32(p, true);
  const wide = (p: number, value: string) => { for (let i = 0; i <= value.length; i++) view.setUint16(p + i * 2, value.charCodeAt(i) || 0, true); return p; };
  const call = (dll: string, name: string, args: number[] = []): Win32Result => shim.dispatch({ imported: { id: 1, dll, name, key: `${dll}!${name}`, slot: 0, stub: 0, argBytes: args.length * 4 }, stack: 0x80000, args } as Win32Call)!;
  const api = (name: string, args: number[] = []) => call('KERNEL32.DLL', name, args);
  const ole = (name: string, args: number[]) => call('OLE32.DLL', name, args);
  const create = () => { expect(ole('StgCreateDocfile', [wide(0x10000, 'receipt.sav'), 0x1012, 0, 0x20000]).eax).toBe(0); return u32(0x20000); };
  const open = (mode = 0x12) => { expect(ole('StgOpenStorage', [wide(0x10000, 'receipt.sav'), 0, mode, 0, 0, 0x20000]).eax).toBe(0); return u32(0x20000); };
  const stream = (root: number, create = true, mode = 0x12) => {
    expect(ole(`IStorage.${create ? 'CreateStream' : 'OpenStream'}`, [root, wide(0x11000, 'Data'), create ? mode | 0x1000 : 0, create ? 0 : mode, 0, 0x20004]).eax).toBe(0);
    return u32(0x20004);
  };
  const property = (root: number, create = true, mode = 0x12) => {
    ram.set(propertyIid, 0x12000); ram.set(summary, 0x12100);
    expect(ole('IStorage.QueryInterface', [root, 0x12000, 0x20008]).eax).toBe(0);
    const set = u32(0x20008);
    expect(ole(`IPropertySetStorage.${create ? 'Create' : 'Open'}`, create ? [set, 0x12100, 0, 0, mode, 0x2000c] : [set, 0x12100, mode, 0x2000c]).eax).toBe(0);
    return { set, value: u32(0x2000c) };
  };
  const file = () => { ram.set(new TextEncoder().encode('receipt.sav\0'), 0x10000); return api('CreateFileA', [0x10000, 0xc0000000, 3, 0, 2, 0, 0]).eax; };
  const write = (handle: number, value = 7) => { ram[0x30000] = value; return api('WriteFile', [handle, 0x30000, 1, 0x20010, 0]); };
  const streamWrite = (handle: number, value = 7) => { ram[0x30000] = value; return ole('IStream.Write', [handle, 0x30000, 1, 0x20010]); };
  return { ram, view, shim, writes, api, ole, create, open, stream, property, file, write, streamWrite, wide, u32 };
}
async function complete(result: Win32Result, outcome: GuestFileWriteOutcome = ok): Promise<Win32Result> {
  if (!result.writeReceipt) return result;
  // Resolution and guest completion are intentionally separate operations.
  return result.writeReceipt.complete(outcome);
}
async function settle(f: ReturnType<typeof fixture>, result: Win32Result, outcome: GuestFileWriteOutcome = ok) {
  expect(result.writeReceipt).toBeDefined();
  const write = f.writes.find(write => write.receipt === result.writeReceipt!.receipt)!;
  write.settle(outcome); await write.receipt.settled;
  return complete(result, outcome);
}
function initialDocument() {
  return encodeCompoundStorage({ kind: 'storage', name: 'Root Entry', children: [
    { kind: 'stream', name: 'Data', data: Uint8Array.of(2) },
    { kind: 'stream', name: '\u0005SummaryInformation', data: encodePropertySetStream([{ fmtid: summary, names: new Map([[2, 'old']]), values: new Map([['id:1', { type: 2, data: [0xb0, 4, 0, 0, 0, 0, 0, 0] }], ['id:2', { type: 3, data: [5, 0, 0, 0, 0, 0, 0, 0] }]]) }]) },
    { kind: 'storage', name: 'Nested', children: [] },
  ] });
}

describe('per-call native durable receipt: real Win32 shim, synthetic memory', () => {
  for (const boundary of ['FlushFileBuffers', 'CloseHandle', '_lclose']) {
    for (const [kind, _hresult, lastError] of errors) it(`${boundary} returns ${kind}, retains handle and retries the exact snapshot`, async () => {
      const f = fixture(), handle = f.file(); expect(f.write(handle).eax).toBe(1); expect(f.writes).toHaveLength(0);
      const result = f.api(boundary, [handle]); expect(f.writes).toHaveLength(1);
      f.ram[0x30000] = 99; expect([...f.writes[0]!.bytes]).toEqual([7]);
      const failure: GuestFileWriteOutcome = { ok: false, kind, error: new NativeWriteError(kind, 'controlled') };
      expect((await settle(f, result, failure)).eax).toBe(boundary === '_lclose' ? 0xffffffff : 0);
      expect(f.api('GetLastError').eax).toBe(lastError);
      expect(f.api('SetFilePointer', [handle, 0, 0, 0]).eax).toBe(0);
      const retry = f.api(boundary, [handle]); expect(f.writes).toHaveLength(2); expect(f.writes[1]!.bytes).toEqual(f.writes[0]!.bytes);
      expect((await settle(f, retry)).eax).toBe(boundary === '_lclose' ? 0 : 1);
      expect(f.api('GetLastError').eax).toBe(0);
      if (boundary === 'FlushFileBuffers') expect(f.api('CloseHandle', [handle]).eax).toBe(1);
      expect(f.api('CloseHandle', [handle]).eax).toBe(0); expect(f.api('GetLastError').eax).toBe(6);
      f.shim.dispose(); expect(f.writes).toHaveLength(2);
    });
  }
  for (const boundary of ['IStorage.Commit', 'IStream.Commit', 'IPropertyStorage.Commit']) {
    for (const [kind, hresult] of errors) it(`${boundary} waits for ${kind} and retains dirty state for a real retry`, async () => {
      const f = fixture(), root = f.create(), stream = f.stream(root), property = f.property(root).value;
      expect(f.streamWrite(stream).eax).toBe(0); expect(f.writes).toHaveLength(0);
      const object = boundary.startsWith('IStorage') ? root : boundary.startsWith('IStream') ? stream : property;
      const result = f.ole(boundary, [object, 0]); expect(f.writes).toHaveLength(1);
      expect(f.shim.getMountedFileBytes('receipt.sav')).toBeUndefined();
      expect((await settle(f, result, { ok: false, kind, error: new NativeWriteError(kind, 'controlled') })).eax).toBe(hresult);
      expect(f.shim.getMountedFileBytes('receipt.sav')).toBeUndefined();
      const retry = f.ole(boundary, [object, 0]); expect(f.writes).toHaveLength(2);
      expect((await settle(f, retry)).eax).toBe(0); expect(f.shim.getMountedFileBytes('receipt.sav')).toEqual(f.writes[1]!.bytes);
      expect(f.ole('IStorage.Commit', [root, 0]).eax).toBe(0); expect(f.writes).toHaveLength(2); f.shim.dispose();
    });
  }
  it('old file generation cannot clear a new mutation or close its still-dirty handle', async () => {
    const f = fixture(), h = f.file(); f.write(h, 1); const close = f.api('CloseHandle', [h]); f.write(h, 2);
    expect((await settle(f, close)).eax).toBe(0); expect(f.api('GetLastError').eax).toBe(33);
    const retry = f.api('CloseHandle', [h]); expect([...f.writes[1]!.bytes]).toEqual([1, 2]);
    expect((await settle(f, retry)).eax).toBe(1); f.shim.dispose();
  });
  it('old COM epoch cannot overwrite or clean the next mutation', async () => {
    const f = fixture(), root = f.create(), stream = f.stream(root); f.streamWrite(stream, 1);
    const first = f.ole('IStorage.Commit', [root, 0]); f.streamWrite(stream, 2);
    expect((await settle(f, first)).eax).toBe(0); expect(f.shim.hasUncommittedFileWrites()).toBe(true);
    const second = f.ole('IStorage.Commit', [root, 0]); expect((await settle(f, second)).eax).toBe(0);
    const doc = decodeCompoundStorage(f.shim.getMountedFileBytes('receipt.sav')!);
    expect((doc.children[0] as { data: Uint8Array }).data).toEqual(Uint8Array.of(1, 2)); f.shim.dispose();
  });
  it('a late close completion cannot delete a recycled handle belonging to another file state', async () => {
    const f = fixture(), old = f.file(); f.write(old, 1);
    const first = f.api('CloseHandle', [old]), second = f.api('CloseHandle', [old]);
    expect((await settle(f, first)).eax).toBe(1); const replacement = f.file(); expect(replacement).toBe(old);
    expect((await complete(second)).eax).toBe(0); expect(f.api('GetLastError').eax).toBe(33);
    expect(f.write(replacement, 9).eax).toBe(1); expect((await settle(f, f.api('CloseHandle', [replacement]))).eax).toBe(1); f.shim.dispose();
  });
  it('dispose submits a newer dirty generation after an older flush succeeded, without duplicating the old snapshot', async () => {
    const f = fixture(), h = f.file(); f.write(h, 1); const first = f.api('FlushFileBuffers', [h]); f.write(h, 2);
    expect((await settle(f, first)).eax).toBe(1); f.shim.dispose(); const receipts = f.shim.getTeardownWriteReceipts();
    expect(f.writes).toHaveLength(2); expect([...f.writes[1]!.bytes]).toEqual([1, 2]); expect(receipts).toHaveLength(1);
    f.writes[1]!.settle(ok); await receipts[0]!.settled;
  });
  it('dispose does not double-submit a held or failed file receipt', async () => {
    for (const fail of [false, true]) {
      const f = fixture(), h = f.file(); f.write(h); const result = f.api('FlushFileBuffers', [h]);
      if (fail) await settle(f, result, { ok: false, kind: 'io', error: new Error('io') });
      f.shim.dispose(); expect(f.writes).toHaveLength(1); f.writes[0]!.settle(ok);
    }
  });
  it('keeps illegal handles and zero-byte legacy truncation distinct from buffered WriteFile', () => {
    const f = fixture(), h = f.file();
    for (const name of ['CloseHandle', 'FlushFileBuffers', '_lclose']) {
      expect(f.api(name, [0xdead]).eax).toBe(name === '_lclose' ? 0xffffffff : 0); expect(f.api('GetLastError').eax).toBe(6);
    }
    expect(f.api('_lwrite', [h, 0, 0]).eax).toBe(0xffffffff); expect(f.api('GetLastError').eax).toBe(50);
    expect(f.api('WriteFile', [h, 0, 0, 0x20010, 0]).eax).toBe(1); expect(f.u32(0x20010)).toBe(0);
    expect(f.api('WriteFile', [0xdead, 0x30000, 1, 0x20010, 0]).eax).toBe(0); expect(f.u32(0x20010)).toBe(0);
    f.shim.dispose(); f.writes.forEach(write => write.settle(ok));
  });
  it.each([0x10, 0x12])('clean load/read/seek/stat/lazy property decode never rewrites bytes or timestamps (mode=%i)', mode => {
    const initial = initialDocument(), f = fixture(initial), root = f.open(mode), stream = f.stream(root, false, mode), property = f.property(root, false, mode).value;
    f.shim.setFileSearchResults('*.sav', [{ path: 'receipt.sav', size: initial.length, lastWriteTime: 123456789n }]);
    expect(f.ole('IStream.Read', [stream, 0x30000, 1, 0x20010]).eax).toBe(0);
    expect(f.ole('IStream.Seek', [stream, 0, 0, 0, 0]).eax).toBe(0);
    expect(f.ole('IStorage.Stat', [root, 0x31000, 1]).eax).toBe(0);
    expect(f.ole('IPropertyStorage.ReadMultiple', [property, 0, 0, 0]).eax).toBe(0);
    for (const [name, object] of [['IStorage.Commit', root], ['IStream.Commit', stream], ['IPropertyStorage.Commit', property]] as const) expect(f.ole(name, [object, 0]).eax).toBe(0);
    expect(f.writes).toHaveLength(0); expect(f.shim.getMountedFileBytes('receipt.sav')).toEqual(initial);
    f.ram.set(new TextEncoder().encode('*.sav\0'), 0x10000);
    const find = f.api('FindFirstFileA', [0x10000, 0x32000]); expect(find.eax).not.toBe(0xffffffff);
    expect(f.view.getBigUint64(0x32000 + 20, true)).toBe(123456789n); f.api('FindClose', [find.eax]); f.shim.dispose();
  });
  it('read-only wrappers cannot borrow write permission from a shared writable root or QI', async () => {
    const f = fixture(initialDocument()), rw = f.open(), ro = f.open(0x10), rs = f.stream(ro, false, 0x10), rp = f.property(ro, false, 0x10);
    expect(f.ole('IStorage.CreateStream', [ro, f.wide(0x11000, 'Forbidden'), 0x1012, 0, 0, 0x20004]).eax).toBe(0x80030005);
    expect(f.streamWrite(rs).eax).toBe(0x80030005); expect(f.u32(0x20010)).toBe(0);
    expect(f.ole('IStream.SetSize', [rs, 4, 0]).eax).toBe(0x80030005);
    expect(f.ole('IPropertyStorage.WriteMultiple', [rp.value, 0, 0, 0, 2]).eax).toBe(0x80030005);
    expect(f.ole('IPropertySetStorage.Delete', [rp.set, 0x12100]).eax).toBe(0x80030005);
    const stream = f.stream(rw, false); f.streamWrite(stream, 8);
    expect(f.ole('IStorage.Commit', [ro, 0]).eax).toBe(0x80030005); expect(f.writes).toHaveLength(0);
    expect((await settle(f, f.ole('IStorage.Commit', [rw, 0]))).eax).toBe(0); f.shim.dispose();
  });
  it('rejects unimplemented transactional flags and stream revert/locking without claiming success', () => {
    const f = fixture(), root = f.create(), stream = f.stream(root);
    expect(f.ole('StgOpenStorage', [f.wide(0x10000, 'receipt.sav'), 0, 0x10012, 0, 0, 0x20000]).eax).toBe(0x80030001);
    expect(f.ole('IStorage.Commit', [root, 1]).eax).toBe(0x80030001);
    for (const name of ['Revert', 'LockRegion', 'UnlockRegion']) expect(f.ole(`IStream.${name}`, [stream, 0]).eax).toBe(0x80030001);
    expect(f.writes).toHaveLength(0); f.shim.dispose();
  });
  it('no-change Write/SetSize/class/state/property calls remain clean, not merely read operations', () => {
    const f = fixture(initialDocument()), root = f.open(), stream = f.stream(root, false), p = f.property(root, false).value;
    expect(f.streamWrite(stream, 2).eax).toBe(0);
    expect(f.ole('IStream.SetSize', [stream, 1, 0]).eax).toBe(0);
    expect(f.ole('IStorage.SetClass', [root, 0x34000]).eax).toBe(0);
    expect(f.ole('IStorage.SetStateBits', [root, 0, 0xffffffff]).eax).toBe(0);
    expect(f.ole('IPropertyStorage.WriteMultiple', [p, 0, 0, 0, 2]).eax).toBe(0);
    expect(f.ole('IPropertyStorage.DeleteMultiple', [p, 0, 0]).eax).toBe(0);
    expect(f.ole('IStorage.Commit', [root, 0]).eax).toBe(0); expect(f.writes).toHaveLength(0); f.shim.dispose();
  });
  for (const mutation of ['write', 'size', 'create-stream', 'create-storage', 'delete', 'rename', 'class', 'state', 'times',
    'property-value', 'property-delete', 'property-name', 'property-delete-name', 'property-class', 'property-delete-set']) {
    it(`tracks actual ${mutation} mutation exactly once at the durable root boundary`, async () => {
      const f = fixture(initialDocument()), root = f.open(), stream = f.stream(root, false), p = f.property(root, false);
      f.view.setUint32(0x35000, 1, true); f.view.setUint32(0x35004, 2, true); // PROPSPEC id2
      f.view.setUint32(0x36000, 3, true); f.view.setUint32(0x36008, 99, true); // VT_I4
      f.view.setUint32(0x37000, 2, true); f.view.setUint32(0x37004, f.wide(0x38000, 'new-name'), true);
      f.ram[0x34000] = 1; f.view.setBigUint64(0x39000, 123n, true);
      let result: Win32Result;
      switch (mutation) {
        case 'write': result = f.streamWrite(stream, 9); break;
        case 'size': result = f.ole('IStream.SetSize', [stream, 2, 0]); break;
        case 'create-stream': result = f.ole('IStorage.CreateStream', [root, f.wide(0x11000, 'Other'), 0x1012, 0, 0, 0x20004]); break;
        case 'create-storage': result = f.ole('IStorage.CreateStorage', [root, f.wide(0x11000, 'Other'), 0x12, 0, 0, 0x20004]); break;
        case 'delete': result = f.ole('IStorage.DestroyElement', [root, f.wide(0x11000, 'Data')]); break;
        case 'rename': result = f.ole('IStorage.RenameElement', [root, f.wide(0x11000, 'Data'), f.wide(0x11200, 'Renamed')]); break;
        case 'class': result = f.ole('IStorage.SetClass', [root, 0x34000]); break;
        case 'state': result = f.ole('IStorage.SetStateBits', [root, 1, 0xffffffff]); break;
        case 'times': result = f.ole('IStorage.SetElementTimes', [root, f.wide(0x11000, 'Nested'), 0x39000, 0, 0x39000]); break;
        case 'property-value': result = f.ole('IPropertyStorage.WriteMultiple', [p.value, 1, 0x35000, 0x36000, 2]); break;
        case 'property-delete': result = f.ole('IPropertyStorage.DeleteMultiple', [p.value, 1, 0x35000]); break;
        case 'property-name': result = f.ole('IPropertyStorage.WritePropertyNames', [p.value, 1, 0x37000, 0x37004]); break;
        case 'property-delete-name': result = f.ole('IPropertyStorage.DeletePropertyNames', [p.value, 1, 0x37000]); break;
        case 'property-class': result = f.ole('IPropertyStorage.SetClass', [p.value, 0x34000]); break;
        default: result = f.ole('IPropertySetStorage.Delete', [p.set, 0x12100]);
      }
      expect(result.eax).toBe(0); expect(f.writes).toHaveLength(0);
      expect((await settle(f, f.ole('IStorage.Commit', [root, 0]))).eax).toBe(0); expect(f.writes).toHaveLength(1);
      expect(f.ole('IStorage.Commit', [root, 0]).eax).toBe(0); expect(f.writes).toHaveLength(1); f.shim.dispose();
    });
  }
  it('a replaced document wrapper cannot publish its old snapshot over a newer document', async () => {
    const f = fixture(), oldRoot = f.create(), oldStream = f.stream(oldRoot); f.streamWrite(oldStream);
    const pending = f.ole('IStorage.Commit', [oldRoot, 0]); const replacement = f.create();
    expect((await settle(f, pending)).eax).toBe(0x80030101);
    expect(f.ole('IStorage.Commit', [oldRoot, 0]).eax).toBe(0x80030102);
    expect((await settle(f, f.ole('IStorage.Commit', [replacement, 0]))).eax).toBe(0); f.shim.dispose();
  });
  it('provider invalidation clears canonical COM documents and never blesses an old wrapper commit', () => {
    const initial = initialDocument(), f = fixture(initial), old = f.open();
    f.shim.invalidateStorageDocuments(); f.shim.mountFile('receipt.sav', initial); const fresh = f.open();
    expect(f.ole('IStorage.Commit', [old, 0]).eax).toBe(0x80030102); expect(f.ole('IStorage.Commit', [fresh, 0]).eax).toBe(0);
    expect(f.writes).toHaveLength(0); f.shim.dispose();
  });
  it('NativeFileProvider never exposes a rejected snapshot as committed/exportable', async () => {
    let reject!: (error: unknown) => void;
    const files = new NativeFileProvider('persistent controlled', [], { durability: 'persistent', commit: () => new Promise((_yes, no) => { reject = no; }) });
    const pending = files.write('receipt.sav', Uint8Array.of(9)); await Promise.resolve();
    expect(await files.read('receipt.sav')).toBeNull(); expect(files.exportWrites().size).toBe(0);
    reject(new NativeWriteError('quota', 'quota')); await expect(pending).rejects.toThrow('quota');
    expect(await files.read('receipt.sav')).toBeNull(); expect(files.exportWrites().size).toBe(0); await expect(files.flush()).rejects.toThrow();
  });
});
