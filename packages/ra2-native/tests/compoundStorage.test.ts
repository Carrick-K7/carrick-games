// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { CFB_LIMITS, CompoundStorageError, compareCompoundNames, decodeCompoundStorage, encodeCompoundStorage, isCompoundStorage, type CompoundEntry, type CompoundStorage } from '../src/compoundStorage';

const root = (children: CompoundEntry[] = []): CompoundStorage => ({ kind: 'storage', name: 'Root Entry', children });
const stream = (name: string, size: number): CompoundEntry => ({ kind: 'stream', name,
  data: Uint8Array.from({ length: size }, (_, i) => (i * 17 + size) % 251) });
const getView = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
function directoryOffset(bytes: Uint8Array, id = 0): number { return (getView(bytes).getUint32(48, true) + 1) * 512 + id * 128; }
function mutate(bytes: Uint8Array, offset: number, value: number): Uint8Array {
  const result = bytes.slice(); getView(result).setUint32(offset, value, true); return result;
}
function fatOffset(bytes: Uint8Array, id: number): number {
  const view = getView(bytes), slot = Math.floor(id / 128);
  let fat: number;
  if (slot < 109) fat = view.getUint32(76 + slot * 4, true);
  else {
    let dif = view.getUint32(68, true), remaining = slot - 109;
    while (remaining >= 127) { dif = view.getUint32((dif + 1) * 512 + 508, true); remaining -= 127; }
    fat = view.getUint32((dif + 1) * 512 + remaining * 4, true);
  }
  return (fat + 1) * 512 + (id % 128) * 4;
}
function normalized(entry: CompoundEntry): unknown {
  return entry.kind === 'stream' ? { ...entry, stateBits: entry.stateBits ?? 0 } : {
    ...entry, clsid: entry.clsid ?? new Uint8Array(16), stateBits: entry.stateBits ?? 0,
    created: entry.created ?? 0n, modified: entry.modified ?? 0n,
    children: [...entry.children].sort((a, b) => compareCompoundNames(a.name, b.name)).map(normalized),
  };
}

describe('bounded standard CFB v3 (synthetic containers, not RA2 SAV)', () => {
  it('writes the standard minimum empty CFB with no MiniFAT', () => {
    const bytes = encodeCompoundStorage(root());
    expect(bytes.length).toBe(1536); expect(isCompoundStorage(bytes)).toBe(true);
    expect(getView(bytes).getUint32(60, true)).toBe(0xfffffffe);
    expect(decodeCompoundStorage(bytes)).toEqual(normalized(root()));
  });
  it('preserves opaque bytes at mini-sector and cutoff boundaries, metadata, nesting and UTF16', () => {
    const input = root([...[0, 1, 63, 64, 65, 4095, 4096, 4097, 8193].map(n => stream(`Data${n}`, n)),
      { ...root([stream('地图😀', 172), { ...root(), name: 'Empty' }]), name: 'Storage',
        clsid: Uint8Array.from({ length: 16 }, (_, i) => i), stateBits: 0x81234567,
        created: 132000000000000000n, modified: 133000000000000001n }]);
    input.clsid = new Uint8Array(16).fill(17); input.stateBits = 5; input.modified = 45n;
    const bytes = encodeCompoundStorage(input);
    expect(decodeCompoundStorage(bytes)).toEqual(normalized(input));
    const offset = new Uint8Array(bytes.length + 13); offset.set(bytes, 7);
    expect(decodeCompoundStorage(offset.subarray(7, -6))).toEqual(normalized(input));
  });
  it('uses the same depth boundary for writing and reading nested storage streams', () => {
    let input = root([stream('Data', 1)]);
    for (let i = 0; i < CFB_LIMITS.depth; i++) input = root([input]);
    expect(decodeCompoundStorage(encodeCompoundStorage(input))).toEqual(normalized(input));
  });
  it('writes and reads multiple DIFAT sectors above the 109 FAT-header slots', () => {
    const input = root([stream('LargeOpaqueStream', 17 * 1024 * 1024)]);
    const bytes = encodeCompoundStorage(input);
    expect(getView(bytes).getUint32(72, true)).toBe(2);
    const decoded = decodeCompoundStorage(bytes).children[0]!;
    expect(decoded.kind).toBe('stream');
    if (decoded.kind === 'stream') expect(Buffer.from(decoded.data).equals(Buffer.from((input.children[0] as {data: Uint8Array}).data))).toBe(true);
  });
  it('uses length-first simple UTF16 uppercase comparison, not locale or expanding case fold', () => {
    expect(compareCompoundNames('z', 'AA')).toBeLessThan(0);
    expect(compareCompoundNames('abc', 'ABC')).toBe(0);
    expect(compareCompoundNames('ß', 'SS')).not.toBe(0);
    expect(compareCompoundNames('\u1f80', '\u1f88')).toBe(0);
    expect(compareCompoundNames('\u1fb3', '\u1fbc')).toBe(0);
    expect(compareCompoundNames('😀', '😁')).toBeLessThan(0);
  });
  it('rejects invalid names, duplicate case names, cycles, large entry counts and deep trees', () => {
    for (const name of ['', 'x'.repeat(32), 'a/b', 'a\\b', 'a:b', 'a!b', 'a\0b'])
      expect(() => encodeCompoundStorage(root([stream(name, 1)]))).toThrow(CompoundStorageError);
    expect(() => encodeCompoundStorage(root([stream('a', 1), stream('A', 1)]))).toThrow('duplicate');
    const cycle = root(); cycle.children.push(cycle);
    expect(() => encodeCompoundStorage(cycle)).toThrow('cyclic');
    let deep = root(); for (let i = 0; i < CFB_LIMITS.depth + 1; i++) deep = root([deep]);
    expect(() => encodeCompoundStorage(deep)).toThrow('depth');
    expect(() => encodeCompoundStorage(root(Array.from({ length: CFB_LIMITS.entries }, (_, i) => stream(`N${i}`, 0))))).toThrow('count');
  });
  it('reads legacy v3 uninitialized high size words without using them for allocations', () => {
    const expected=root([stream('A',1)]),bytes=encodeCompoundStorage(expected);
    const legacy=mutate(mutate(bytes,directoryOffset(bytes)+124,0xdeadbeef),directoryOffset(bytes,1)+124,0xffffffff);
    expect(normalized(decodeCompoundStorage(legacy))).toEqual(normalized(expected));
    const rewritten=encodeCompoundStorage(decodeCompoundStorage(legacy));
    expect(getView(rewritten).getUint32(directoryOffset(rewritten)+124,true)).toBe(0);
    expect(getView(rewritten).getUint32(directoryOffset(rewritten,1)+124,true)).toBe(0);
    expect(()=>decodeCompoundStorage(mutate(legacy,directoryOffset(legacy,1)+120,CFB_LIMITS.streamBytes+1))).toThrow('limit');
  });
  it('rejects v4 explicitly, truncation, reserved values and oversized effective streams', () => {
    const bytes = encodeCompoundStorage(root([stream('A', 1)]));
    const v4 = bytes.slice(); getView(v4).setUint16(26, 4, true);
    expect(() => decodeCompoundStorage(v4)).toThrow('v4 is unsupported');
    for (const data of [bytes.subarray(0, -1), mutate(bytes, 8, 1), mutate(bytes, 56, 512),
      mutate(bytes, directoryOffset(bytes, 1) + 120, CFB_LIMITS.streamBytes + 1),
      mutate(bytes, 64, 0xffffffff), mutate(bytes, 44, 0xffffffff)])
      expect(() => decodeCompoundStorage(data)).toThrow(CompoundStorageError);
  });
  it('rejects FAT loops, too-short chains, out-of-range ids, duplicate ownership and orphan allocations', () => {
    const bytes = encodeCompoundStorage(root([stream('A', 4096), stream('B', 4096)]));
    const start = getView(bytes).getUint32(directoryOffset(bytes, 1) + 116, true);
    for (const data of [mutate(bytes, fatOffset(bytes, start), start), mutate(bytes, fatOffset(bytes, start), 0xfffffffe),
      mutate(bytes, directoryOffset(bytes, 1) + 116, 0x100000),
      mutate(bytes, directoryOffset(bytes, 2) + 116, start),
      mutate(bytes, fatOffset(bytes, bytes.length / 512 - 1), 0xfffffffe)])
      expect(() => decodeCompoundStorage(data)).toThrow(CompoundStorageError);
  });
  it('rejects MiniFAT loops, duplicate small-stream sectors, wrong cutoff allocations and truncated chains', () => {
    const bytes = encodeCompoundStorage(root([stream('A', 65), stream('B', 65)]));
    const miniOffset = (getView(bytes).getUint32(60, true) + 1) * 512;
    for (const data of [mutate(bytes, miniOffset, 0), mutate(bytes, miniOffset, 0xfffffffe),
      mutate(bytes, directoryOffset(bytes, 2) + 116, 0), mutate(bytes, directoryOffset(bytes, 1) + 120, 4096)])
      expect(() => decodeCompoundStorage(data)).toThrow(CompoundStorageError);
  });
  it('rejects directory loops, unreachable entries, bad UTF16 names and sorting collisions', () => {
    const bytes = encodeCompoundStorage(root([stream('A', 1), stream('B', 1)]));
    const first = directoryOffset(bytes, 1), second = directoryOffset(bytes, 2);
    const badName = bytes.slice(); getView(badName).setUint16(first, 0, true);
    const duplicate = bytes.slice(); getView(duplicate).setUint16(second, 65, true);
    for (const data of [mutate(bytes, first + 68, 1), mutate(bytes, directoryOffset(bytes) + 76, 1),
      mutate(bytes, first + 72, 0xffffffff - 1), badName, duplicate])
      expect(() => decodeCompoundStorage(data)).toThrow(CompoundStorageError);
  });
  it('rejects duplicate/cyclic DIFAT/FAT metadata and bad FAT sector markers', () => {
    const bytes = encodeCompoundStorage(root([stream('Large', 8 * 1024 * 1024)]));
    const view = getView(bytes), firstFat = view.getUint32(76, true), dif = view.getUint32(68, true);
    for (const data of [mutate(bytes, 80, firstFat), mutate(bytes, (dif + 1) * 512, firstFat),
      mutate(bytes, (dif + 1) * 512 + 508, dif), mutate(bytes, fatOffset(bytes, firstFat), 0xfffffffe)])
      expect(() => decodeCompoundStorage(data)).toThrow(CompoundStorageError);
  });
  it('fails closed on bounded deterministic mutations without leaking RangeError', () => {
    const seed = encodeCompoundStorage(root([stream('Mini', 76), stream('Full', 5000)]));
    for (let i = 0; i < 160; i++) {
      const bytes = seed.slice(), offset = (i * 137) % bytes.length;
      bytes[offset] = bytes[offset]! ^ (1 << (i % 8));
      try { decodeCompoundStorage(bytes); } catch (error) { expect(error).toBeInstanceOf(CompoundStorageError); }
    }
  });
});
