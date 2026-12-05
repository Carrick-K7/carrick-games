// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Bounded, dependency-free MS-CFB v3 container codec. Stream bytes are opaque:
 * this is not a game serializer, MS-OLEPS implementation, or RA2 SAV validation.
 * Layout/allocator/name rules checked against MS-CFB sections 2.2–2.6.4:
 * https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-cfb/05060311-bfce-4b12-874d-71fd4ce63aea
 * https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-cfb/0afa4e43-b18f-432a-9917-4f276eca7a73
 * https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-cfb/60fe8611-66c3-496b-b70d-a504c94c9ace
 * https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-cfb/d30e462c-5f8a-435b-9c4c-cc0b9ea89956
 * Strict bounded v3 profile: no orphan allocated sectors/entries or oversized input.
 * Per MS-CFB 2.6.1 reader guidance, ignore legacy uninitialized high size DWORDs;
 * all allocation/budget checks use the low DWORD. Writers still emit zero high words.
 */
export const CFB_LIMITS = Object.freeze({
  fileBytes: 96 * 1024 * 1024,
  streamBytes: 64 * 1024 * 1024,
  totalStreamBytes: 64 * 1024 * 1024,
  entries: 4096,
  depth: 32,
});

export interface CompoundStream {
  kind: 'stream';
  name: string;
  data: Uint8Array;
  stateBits?: number;
}
export interface CompoundStorage {
  kind: 'storage';
  name: string;
  /** GUID in Windows in-memory byte order, not a text UUID. */
  clsid?: Uint8Array;
  stateBits?: number;
  created?: bigint;
  modified?: bigint;
  children: CompoundEntry[];
}
export type CompoundEntry = CompoundStorage | CompoundStream;

export class CompoundStorageError extends Error {
  constructor(message: string) {
    super(`CFB: ${message}`);
    this.name = 'CompoundStorageError';
  }
}
const FREE = 0xffff_ffff, END = 0xffff_fffe, FAT = 0xffff_fffd, DIF = 0xffff_fffc;
const SECTOR = 512, MINI = 64, CUTOFF = 4096;
const SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const fail = (message: string): never => { throw new CompoundStorageError(message); };
function check(ok: unknown, message: string): asserts ok { if (!ok) fail(message); }
function uint32(value: number): boolean { return Number.isInteger(value) && value >= 0 && value <= FREE; }
function filetime(value: bigint): boolean { return typeof value === 'bigint' && value >= 0n && value <= 0xffff_ffff_ffff_ffffn; }
export function isCompoundStorage(bytes: Uint8Array): boolean {
  return bytes.length >= 8 && SIGNATURE.every((byte, index) => bytes[index] === byte);
}
/** CFB compares individual UTF-16 units, not locale collation or full case fold.
 * The Greek simple-uppercase exceptions to JS's expanding full uppercase are
 * UnicodeData.txt field 12 (Unicode 16.0.0). Other expanding mappings stay as-is.
 * https://www.unicode.org/Public/16.0.0/ucd/UnicodeData.txt
 */
function upperUnit(code: number): number {
  if ((code >= 0x1f80 && code <= 0x1f87) || (code >= 0x1f90 && code <= 0x1f97) ||
      (code >= 0x1fa0 && code <= 0x1fa7)) return code + 8;
  if (code === 0x1fb3) return 0x1fbc;
  if (code === 0x1fc3) return 0x1fcc;
  if (code === 0x1ff3) return 0x1ffc;
  const upper = String.fromCharCode(code).toUpperCase();
  return upper.length === 1 ? upper.charCodeAt(0) : code;
}
export function compareCompoundNames(a: string, b: string): number {
  if (a.length !== b.length) return a.length - b.length;
  for (let i = 0; i < a.length; i++) {
    const difference = upperUnit(a.charCodeAt(i)) - upperUnit(b.charCodeAt(i));
    if (difference) return difference;
  }
  return 0;
}
export function validCompoundName(name: string): boolean {
  // Preserve UTF-16 units (including surrogate pairs), not UTF-8 or normalization.
  return typeof name === 'string' && name.length > 0 && name.length <= 31 && !/[\0/\\:!]/.test(name);
}

interface DirectoryEntry {
  name: string; type: number; color: number; left: number; right: number; child: number;
  clsid: Uint8Array; stateBits: number; created: bigint; modified: bigint; start: number; size: number;
}

export function decodeCompoundStorage(bytes: Uint8Array): CompoundStorage {
  check(bytes instanceof Uint8Array && bytes.length <= CFB_LIMITS.fileBytes, 'file size limit');
  check(bytes.length >= 1536 && bytes.length % SECTOR === 0 && isCompoundStorage(bytes), 'invalid header/length');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (offset: number) => view.getUint16(offset, true);
  const u32 = (offset: number) => view.getUint32(offset, true);
  const u64 = (offset: number) => view.getBigUint64(offset, true);
  check(u16(26) !== 4, 'v4 is unsupported (requires 4096-byte sectors)');
  check(u16(26) === 3 && u16(28) === 0xfffe && u16(30) === 9 && u16(32) === 6, 'unsupported header version/geometry');
  check(bytes.subarray(8, 24).every(x => x === 0) && bytes.subarray(34, 40).every(x => x === 0), 'nonzero reserved header');
  check(u32(40) === 0 && u32(56) === CUTOFF, 'directory count/cutoff');
  const sectors = bytes.length / SECTOR - 1;
  const owned = new Uint8Array(sectors);
  const sectorOffset = (id: number): number => {
    check(id < sectors, 'sector out of bounds');
    return (id + 1) * SECTOR;
  };
  const claim = (id: number, owner: number) => {
    sectorOffset(id);
    check(!owned[id], 'duplicate sector or cycle');
    owned[id] = owner;
  };
  const fatCount = u32(44), difCount = u32(72), miniFatCount = u32(64);
  check(fatCount > 0 && fatCount <= Math.ceil(CFB_LIMITS.fileBytes / SECTOR / 128) && fatCount <= sectors, 'FAT count limit');
  check(difCount <= Math.ceil(fatCount / 127) && miniFatCount <= sectors, 'allocator count limit');
  const fatIds: number[] = [];
  const appendFat = (id: number) => {
    if (id === FREE) return;
    check(fatIds.length < fatCount, 'excess DIFAT entry');
    claim(id, 1); fatIds.push(id);
  };
  for (let i = 0; i < 109; i++) appendFat(u32(76 + i * 4));
  let difId = u32(68);
  const difIds: number[] = [];
  for (let i = 0; i < difCount; i++) {
    claim(difId, 2); difIds.push(difId);
    const offset = sectorOffset(difId);
    for (let j = 0; j < 127; j++) appendFat(u32(offset + j * 4));
    difId = u32(offset + 508);
  }
  check(difId === END && fatIds.length === fatCount, 'DIFAT chain/count mismatch');
  const fat = new Uint32Array(fatCount * 128);
  for (let i = 0; i < fatIds.length; i++) {
    const offset = sectorOffset(fatIds[i]!);
    for (let j = 0; j < 128; j++) fat[i * 128 + j] = u32(offset + j * 4);
  }
  check(fat.length >= sectors, 'FAT does not cover file');
  for (const id of fatIds) check(fat[id] === FAT, 'FAT sector marker');
  for (const id of difIds) check(fat[id] === DIF, 'DIFAT sector marker');
  for (let i = sectors; i < fat.length; i++) check(fat[i] === FREE, 'allocated FAT past EOF');
  function chain(start: number, count: number | undefined, maximum: number): number[] {
    const ids: number[] = [];
    let id = start;
    while (id !== END) {
      check(ids.length < maximum && (count === undefined || ids.length < count), 'sector chain too long');
      claim(id, 3); ids.push(id); id = fat[id]!;
    }
    if (count !== undefined) check(ids.length === count, 'sector chain truncated');
    return ids;
  }
  function readChain(start: number, size: number): Uint8Array {
    check(size <= CFB_LIMITS.totalStreamBytes, 'stream size limit');
    const ids = chain(start, Math.ceil(size / SECTOR), sectors);
    const result = new Uint8Array(size);
    for (let i = 0; i < ids.length; i++) {
      const offset = sectorOffset(ids[i]!);
      result.set(bytes.subarray(offset, offset + Math.min(SECTOR, size - i * SECTOR)), i * SECTOR);
    }
    return result;
  }
  const directoryIds = chain(u32(48), undefined, Math.ceil(CFB_LIMITS.entries / 4));
  check(directoryIds.length > 0, 'missing directory');
  const entries: DirectoryEntry[] = [];
  for (const id of directoryIds) {
    for (let j = 0; j < 4; j++) {
      const offset = sectorOffset(id) + j * 128;
      const type = bytes[offset + 66]!;
      if (!type) { entries.push({ type } as DirectoryEntry); continue; }
      check(type === 1 || type === 2 || (type === 5 && entries.length === 0), 'invalid directory type');
      const nameLength = u16(offset + 64);
      check(nameLength >= 4 && nameLength <= 64 && nameLength % 2 === 0 && u16(offset + nameLength - 2) === 0, 'invalid UTF16 name');
      let name = '';
      for (let k = 0; k < nameLength - 2; k += 2) name += String.fromCharCode(u16(offset + k));
      check(validCompoundName(name), 'invalid directory name');
      const entry: DirectoryEntry = {
        name, type, color: bytes[offset + 67]!, left: u32(offset + 68), right: u32(offset + 72), child: u32(offset + 76),
        clsid: bytes.slice(offset + 80, offset + 96), stateBits: u32(offset + 96),
        created: u64(offset + 100), modified: u64(offset + 108), start: u32(offset + 116), size: u32(offset + 120),
      };
      // Legacy Windows v3 producers sometimes left +124 uninitialized. It is not
      // part of the effective size in this v3 reader; never allocate from it.
      check(entry.color <= 1, 'directory color');
      check(entry.size <= CFB_LIMITS.streamBytes, 'stream size limit');
      if (type === 1) check(entry.start === 0 && entry.size === 0, 'storage has stream allocation');
      if (type === 2) check(entry.child === FREE && entry.clsid.every(x => x === 0) && entry.created === 0n && entry.modified === 0n, 'invalid stream metadata');
      entries.push(entry);
    }
  }
  const root = entries[0]!;
  check(root.type === 5 && root.left === FREE && root.right === FREE && root.created === 0n, 'invalid root entry');
  check(root.size % MINI === 0, 'unaligned mini stream');
  const miniStream = readChain(root.start, root.size);
  const miniFatIds = chain(u32(60), miniFatCount, sectors);
  // No MiniFAT allocation proportional to an untrusted header count beyond the claimed chain.
  check(miniFatIds.length * 128 <= CFB_LIMITS.totalStreamBytes / MINI + 128, 'MiniFAT size limit');
  const miniFat = new Uint32Array(miniFatIds.length * 128);
  miniFatIds.forEach((id, i) => {
    const offset = sectorOffset(id);
    for (let j = 0; j < 128; j++) miniFat[i * 128 + j] = u32(offset + j * 4);
  });
  const miniOwned = new Uint8Array(root.size / MINI);
  const visited = new Set<number>([0]);
  let total = 0;
  function readData(entry: DirectoryEntry): Uint8Array {
    total += entry.size;
    check(total <= CFB_LIMITS.totalStreamBytes, 'aggregate stream limit');
    if (!entry.size || entry.size >= CUTOFF) return readChain(entry.start, entry.size);
    const data = new Uint8Array(entry.size);
    const count = Math.ceil(entry.size / MINI);
    let id = entry.start;
    for (let i = 0; i < count; i++) {
      check(id < miniOwned.length && id < miniFat.length, 'mini sector out of bounds');
      check(!miniOwned[id], 'duplicate mini sector or cycle');
      miniOwned[id] = 1;
      data.set(miniStream.subarray(id * MINI, id * MINI + Math.min(MINI, entry.size - i * MINI)), i * MINI);
      id = miniFat[id]!;
    }
    check(id === END, 'mini chain length mismatch');
    return data;
  }
  function storage(entry: DirectoryEntry, depth: number): CompoundStorage {
    check(depth <= CFB_LIMITS.depth, 'storage depth limit');
    const children: CompoundEntry[] = [];
    // Iterative sibling traversal bounds call-stack use even for a very skewed tree.
    const pending: Array<{ id: number; low?: string; high?: string; red: boolean }> = [{ id: entry.child, red: false }];
    while (pending.length) {
      const item = pending.pop()!;
      if (item.id === FREE) continue;
      check(item.id > 0 && item.id < entries.length && !visited.has(item.id), 'directory cycle/duplicate/out of bounds');
      visited.add(item.id);
      const child = entries[item.id]!;
      check(child.type === 1 || child.type === 2, 'unallocated directory reference');
      check(!(item.red && child.color === 0), 'consecutive red directory nodes');
      check((item.low === undefined || compareCompoundNames(child.name, item.low) > 0) &&
        (item.high === undefined || compareCompoundNames(child.name, item.high) < 0), 'directory order/duplicate name');
      pending.push({ id: child.right, low: child.name, high: item.high, red: child.color === 0 });
      pending.push({ id: child.left, low: item.low, high: child.name, red: child.color === 0 });
      children.push(child.type === 1 ? storage(child, depth + 1) :
        { kind: 'stream', name: child.name, data: readData(child), stateBits: child.stateBits });
    }
    children.sort((a, b) => compareCompoundNames(a.name, b.name));
    return { kind: 'storage', name: entry.name, clsid: entry.clsid, stateBits: entry.stateBits,
      created: entry.created, modified: entry.modified, children };
  }
  const result = storage(root, 0);
  entries.forEach((entry, i) => check(!entry.type || visited.has(i), 'orphan directory entry'));
  for (let i = 0; i < miniFat.length; i++) check(miniOwned[i] || miniFat[i] === FREE, 'orphan mini allocation');
  for (let i = 0; i < sectors; i++) check(owned[i] || fat[i] === FREE, 'orphan sector allocation');
  return result;
}

export function encodeCompoundStorage(root: CompoundStorage): Uint8Array {
  check(root?.kind === 'storage', 'root must be storage');
  interface WriteEntry { value: CompoundEntry; left: number; right: number; child: number; start: number; size: number }
  const entries: WriteEntry[] = [];
  const seen = new Set<CompoundEntry>();
  let total = 0, miniCount = 0, bigCount = 0;
  function add(value: CompoundEntry, depth: number): number {
    check(depth <= CFB_LIMITS.depth && entries.length < CFB_LIMITS.entries, 'entry/depth limit');
    check(value && !seen.has(value), 'duplicate/cyclic input entry'); seen.add(value);
    check(validCompoundName(value.name), 'invalid directory name');
    check(uint32(value.stateBits ?? 0), 'invalid state bits');
    const id = entries.length;
    const entry: WriteEntry = { value, left: FREE, right: FREE, child: FREE, start: END, size: 0 };
    entries.push(entry);
    if (value.kind === 'stream') {
      check(value.data instanceof Uint8Array && value.data.length <= CFB_LIMITS.streamBytes, 'stream size/type limit');
      total += value.data.length;
      check(total <= CFB_LIMITS.totalStreamBytes, 'aggregate stream limit');
      entry.size = value.data.length;
      if (entry.size < CUTOFF) miniCount += Math.ceil(entry.size / MINI);
      else bigCount += Math.ceil(entry.size / SECTOR);
    } else {
      check(value.kind === 'storage' && Array.isArray(value.children), 'invalid entry kind');
      check(!value.clsid || (value.clsid instanceof Uint8Array && value.clsid.length === 16), 'invalid CLSID');
      check(filetime(value.created ?? 0n) && filetime(value.modified ?? 0n), 'invalid FILETIME');
      check(id !== 0 || (value.created ?? 0n) === 0n, 'root creation time belongs to filesystem');
      check(value.children.length < CFB_LIMITS.entries, 'child count limit');
      for (const child of value.children) check(child && validCompoundName(child.name), 'invalid child name');
      const children = [...value.children].sort((a, b) => compareCompoundNames(a.name, b.name));
      for (let i = 0; i < children.length; i++) {
        check(i === 0 || compareCompoundNames(children[i - 1]!.name, children[i]!.name) !== 0, 'duplicate directory name');
      }
      const ids = children.map(child => add(child, depth + (child.kind === 'storage' ? 1 : 0)));
      // MS-CFB 2.6.4 explicitly permits all-black binary trees. Balance them.
      const tree = (lo: number, hi: number): number => {
        if (lo >= hi) return FREE;
        const mid = (lo + hi) >>> 1, childId = ids[mid]!;
        entries[childId]!.left = tree(lo, mid); entries[childId]!.right = tree(mid + 1, hi);
        return childId;
      };
      entry.child = tree(0, ids.length);
    }
    return id;
  }
  add(root, 0);
  const dirCount = Math.ceil(entries.length / 4);
  const miniStreamCount = Math.ceil(miniCount * MINI / SECTOR), miniFatCount = Math.ceil(miniCount / 128);
  const dataCount = dirCount + bigCount + miniStreamCount + miniFatCount;
  let fatCount = 0, difCount = 0;
  for (;;) {
    const nextFat = Math.ceil((dataCount + fatCount + difCount) / 128);
    const nextDif = Math.ceil(Math.max(0, nextFat - 109) / 127);
    if (nextFat === fatCount && nextDif === difCount) break;
    fatCount = nextFat; difCount = nextDif;
  }
  const sectorCount = dataCount + fatCount + difCount;
  check((sectorCount + 1) * SECTOR <= CFB_LIMITS.fileBytes, 'file size limit');
  const bytes = new Uint8Array((sectorCount + 1) * SECTOR);
  const view = new DataView(bytes.buffer);
  const w16 = (offset: number, value: number) => view.setUint16(offset, value, true);
  const w32 = (offset: number, value: number) => view.setUint32(offset, value, true);
  const fat = new Uint32Array(fatCount * 128).fill(FREE);
  let next = 0;
  const allocate = (count: number): number => {
    if (!count) return END;
    const start = next;
    for (let i = 0; i < count; i++) fat[next++] = i === count - 1 ? END : next;
    return start;
  };
  const dirStart = allocate(dirCount);
  for (const entry of entries) {
    if (entry.value.kind === 'stream' && entry.size >= CUTOFF) {
      entry.start = allocate(Math.ceil(entry.size / SECTOR));
      bytes.set(entry.value.data, (entry.start + 1) * SECTOR);
    }
  }
  const miniStart = allocate(miniStreamCount), miniFatStart = allocate(miniFatCount);
  const miniFat = new Uint32Array(miniFatCount * 128).fill(FREE);
  let nextMini = 0;
  for (const entry of entries) {
    if (entry.value.kind !== 'stream' || !entry.size || entry.size >= CUTOFF) continue;
    entry.start = nextMini;
    bytes.set(entry.value.data, (miniStart + 1) * SECTOR + nextMini * MINI);
    const count = Math.ceil(entry.size / MINI);
    for (let i = 0; i < count; i++) miniFat[nextMini++] = i === count - 1 ? END : nextMini;
  }
  for (let i = 0; i < miniFat.length; i++) w32((miniFatStart + 1) * SECTOR + i * 4, miniFat[i]!);
  entries[0]!.start = miniStart; entries[0]!.size = miniCount * MINI;
  for (let i = 0; i < dirCount * 4; i++) {
    const offset = (dirStart + 1) * SECTOR + i * 128;
    const entry = entries[i];
    w32(offset + 68, FREE); w32(offset + 72, FREE); w32(offset + 76, FREE);
    if (!entry) continue;
    const value = entry.value, name = i === 0 ? 'Root Entry' : value.name;
    for (let j = 0; j < name.length; j++) w16(offset + j * 2, name.charCodeAt(j));
    w16(offset + 64, (name.length + 1) * 2);
    bytes[offset + 66] = i === 0 ? 5 : value.kind === 'storage' ? 1 : 2;
    bytes[offset + 67] = 1;
    w32(offset + 68, entry.left); w32(offset + 72, entry.right); w32(offset + 76, entry.child);
    w32(offset + 96, value.stateBits ?? 0);
    if (value.kind === 'storage') {
      if (value.clsid) bytes.set(value.clsid, offset + 80);
      view.setBigUint64(offset + 100, value.created ?? 0n, true);
      view.setBigUint64(offset + 108, value.modified ?? 0n, true);
    }
    w32(offset + 116, i > 0 && value.kind === 'storage' ? 0 : entry.start);
    w32(offset + 120, entry.size);
  }
  const fatStart = next, difStart = next + fatCount;
  for (let i = 0; i < fatCount; i++) fat[next++] = FAT;
  for (let i = 0; i < difCount; i++) fat[next++] = DIF;
  check(next === sectorCount, 'internal allocation mismatch');
  for (let i = 0; i < fat.length; i++) w32((fatStart + 1) * SECTOR + i * 4, fat[i]!);
  bytes.set(SIGNATURE);
  w16(24, 0x3e); w16(26, 3); w16(28, 0xfffe); w16(30, 9); w16(32, 6);
  w32(44, fatCount); w32(48, dirStart); w32(56, CUTOFF);
  w32(60, miniFatStart); w32(64, miniFatCount); w32(68, difCount ? difStart : END); w32(72, difCount);
  for (let i = 0; i < 109; i++) w32(76 + i * 4, i < fatCount ? fatStart + i : FREE);
  for (let i = 0; i < difCount; i++) {
    const offset = (difStart + i + 1) * SECTOR;
    for (let j = 0; j < 127; j++) {
      const fatIndex = 109 + i * 127 + j;
      w32(offset + j * 4, fatIndex < fatCount ? fatStart + fatIndex : FREE);
    }
    w32(offset + 508, i === difCount - 1 ? END : difStart + i + 1);
  }
  return bytes;
}
