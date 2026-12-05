// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Carrick contributors.
// OpenRA/XCC provenance: ../../third-party/mix-reader/NOTICE.md.
// Modified 2026-11-01 from inspect-original-mix rules to bounded async byte ranges.
// GPL v3 or later, WITHOUT ANY WARRANTY. No game assets, paths, DOM, Node or network.
import { Blowfish } from './blowfish.js';
import { decodeMixKey } from './mix-key.js';
import { abortable, checkAbort, requireRange } from './reader.js';
import type { AbortLike, RangeSource } from './reader.js';

export interface MixLimits {
  readonly archiveBytes: number; readonly entryBytes: number; readonly entries: number;
  readonly archives: number; readonly totalEntries: number; readonly depth: number;
  readonly readBytes: number; readonly readCalls: number; readonly rangeBytes: number;
}
export function defaultLimits(): Readonly<MixLimits> {
  return Object.freeze({ archiveBytes: 512 * 1024 ** 2, entryBytes: 8 * 1024 ** 2,
    entries: 65535, archives: 256, totalEntries: 300000, depth: 8,
    readBytes: 64 * 1024 ** 2, readCalls: 4096, rangeBytes: 1024 ** 2 });
}
export interface MixEntry { readonly id: number; readonly offset: number; readonly bytes: number }
export interface MixArchive {
  readonly flags: number; readonly encrypted: boolean; readonly bytes: number; readonly depth: number;
  readonly dataOffset: number; readonly dataBytes: number; readonly entries: readonly MixEntry[];
  /** Presence/length only. NOT verified, NOT a digital signature/ownership check. */
  readonly checksum: 'absent' | 'present-unverified';
  readEntry(id: number, signal?: AbortLike): Promise<Uint8Array>;
  openNested(id: number, signal?: AbortLike): Promise<MixArchive>;
}
interface Window { readonly source: RangeSource; readonly base: number; readonly size: number; readonly depth: number }
function check(ok: boolean, message: string): asserts ok { if (!ok) throw new Error(message); }
function view(bytes: Uint8Array): DataView { return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); }

/** One local-file import lifetime. No global cache. Failed/aborted attempts consume
 * budgets; immutable metadata, owned Uint8Array results. Dispose drops all source
 * references and aborts pending reads, including calls through old archive handles. */
export class MixSession {
  readonly #limits: Readonly<MixLimits>;
  readonly #signal?: AbortLike;
  readonly #windows = new Map<object, Window>();
  readonly #listeners = new Set<() => void>();
  readonly #lifetime: AbortLike;
  #disposed = false;
  #archives = 0; #entries = 0; #bytes = 0; #calls = 0;
  constructor(options: { limits?: Partial<MixLimits>; signal?: AbortLike } = {}) {
    const hard = defaultLimits(), limits = { ...hard, ...options.limits };
    for (const key of Object.keys(limits) as (keyof MixLimits)[]) {
      check(key in hard && Number.isSafeInteger(limits[key]) && limits[key] >= 0 && limits[key] <= hard[key], `Invalid limit: ${key}`);
    }
    check(limits.rangeBytes >= 8, 'Range size must fit a cipher block');
    this.#limits = Object.freeze(limits); this.#signal = options.signal;
    const owner = this;
    this.#lifetime = { get aborted() { return owner.#disposed; },
      addEventListener: (_type, listener) => { owner.#listeners.add(listener); },
      removeEventListener: (_type, listener) => { owner.#listeners.delete(listener); } };
  }
  get stats(): Readonly<{ archives: number; entries: number; requestedBytes: number; readCalls: number }> {
    return Object.freeze({ archives: this.#archives, entries: this.#entries, requestedBytes: this.#bytes, readCalls: this.#calls });
  }
  dispose(): void {
    this.#disposed = true; this.#windows.clear();
    for (const listener of this.#listeners) listener();
    this.#listeners.clear();
  }
  #signals(signal?: AbortLike): readonly (AbortLike | undefined)[] { return [this.#lifetime, this.#signal, signal]; }
  #check(signal?: AbortLike): void { checkAbort(this.#signals(signal)); }
  #reserve(length: number): void {
    const calls = Math.ceil(length / this.#limits.rangeBytes);
    check(length <= this.#limits.readBytes - this.#bytes && calls <= this.#limits.readCalls - this.#calls, 'Read budget exceeded');
    this.#bytes += length; this.#calls += calls;
  }
  async #read(window: Window, offset: number, length: number, signal?: AbortLike): Promise<Uint8Array> {
    this.#check(signal); requireRange(window.size, offset, length);
    // Reserve the entire allocation before any await; concurrent calls cannot
    // allocate more total bytes than the session budget. Zero-length uses no I/O.
    this.#reserve(length);
    const out = new Uint8Array(length);
    for (let i = 0; i < length; i += this.#limits.rangeBytes) {
      this.#check(signal);
      const n = Math.min(this.#limits.rangeBytes, length - i);
      const chunk = await abortable(() => window.source.readRange(window.base + offset + i, n), this.#signals(signal));
      this.#check(signal);
      check(chunk instanceof Uint8Array && chunk.length === n, 'Short/invalid range read');
      out.set(chunk, i); // do not return or retain provider-owned memory
    }
    this.#check(signal); return out;
  }
  async open(source: RangeSource, signal?: AbortLike): Promise<MixArchive> {
    this.#check(signal);
    requireRange(source.size, 0, source.size);
    return this.#open({ source, base: 0, size: source.size, depth: 0 }, signal);
  }
  async #open(window: Window, signal?: AbortLike): Promise<MixArchive> {
    this.#check(signal);
    check(window.depth <= this.#limits.depth, 'Nested depth limit');
    check(window.size <= this.#limits.archiveBytes && window.size >= 6, 'Archive size limit');
    check(this.#archives < this.#limits.archives, 'Archive count limit');
    this.#archives++;
    const first = view(await this.#read(window, 0, 6, signal));
    let flags = 0, headerOffset = 0;
    const emptyClassic = window.size === 6 && first.getUint16(0, true) === 0 && first.getUint32(2, true) === 0;
    if (first.getUint16(0, true) === 0 && !emptyClassic) {
      flags = first.getUint32(0, true); check((flags & ~0x30000) === 0, 'Unknown MIX flags'); headerOffset = 4;
    }
    let count: number, dataBytes: number, dataOffset: number, index: Uint8Array;
    let cipher: Blowfish | undefined;
    try {
      if (flags & 0x20000) {
        const prelude = await this.#read(window, 4, 88, signal), key = decodeMixKey(prelude.subarray(0, 80));
        try { cipher = new Blowfish(key); } finally { key.fill(0); }
        const h = view(cipher.decryptEcb(prelude.subarray(80)));
        count = h.getUint16(0, true); dataBytes = h.getUint32(2, true);
        this.#reserveEntries(count);
        const length = Math.ceil((6 + count * 12) / 8) * 8;
        dataOffset = 84 + length;
        this.#validateBody(window.size, dataOffset, dataBytes, flags);
        const decrypted = cipher.decryptEcb(await this.#read(window, 84, length, signal));
        // Reject a provider that changes its header between bounded reads.
        const again = view(decrypted);
        check(again.getUint16(0, true) === count && again.getUint32(2, true) === dataBytes, 'Header changed during read');
        index = decrypted.subarray(6, 6 + count * 12);
      } else {
        const h = headerOffset ? view(await this.#read(window, 4, 6, signal)) : first;
        count = h.getUint16(0, true); dataBytes = h.getUint32(2, true);
        this.#reserveEntries(count); dataOffset = headerOffset + 6 + count * 12;
        this.#validateBody(window.size, dataOffset, dataBytes, flags);
        index = await this.#read(window, headerOffset + 6, count * 12, signal);
      }
    } finally { cipher?.dispose(); }
    this.#check(signal);
    const entries: MixEntry[] = [], ids = new Map<number, MixEntry>(), table = view(index);
    for (let i = 0; i < count; i++) {
      const p = i * 12, id = table.getUint32(p, true), offset = table.getUint32(p + 4, true), bytes = table.getUint32(p + 8, true);
      requireRange(dataBytes, offset, bytes); check(!ids.has(id), 'Duplicate MIX ID');
      const entry = Object.freeze({ id, offset: dataOffset + offset, bytes }); entries.push(entry); ids.set(id, entry);
    }
    const sorted = entries.filter(e => e.bytes).sort((a, b) => a.offset - b.offset || a.bytes - b.bytes);
    for (let i = 1; i < sorted.length; i++) {
      const a = sorted[i - 1]!, b = sorted[i]!;
      check(b.offset >= a.offset + a.bytes || (b.offset === a.offset && b.bytes === a.bytes), 'Partially overlapping entries');
    }
    const token = {};
    const locate = (id: number, callSignal?: AbortLike): [Window, MixEntry] => {
      this.#check(callSignal);
      check(Number.isInteger(id) && id >= 0 && id <= 0xffffffff, 'Invalid MIX ID');
      const current = this.#windows.get(token), entry = ids.get(id);
      check(current !== undefined, 'Disposed archive'); check(entry !== undefined, 'Missing MIX entry');
      return [current, entry];
    };
    const archive: MixArchive = Object.freeze({ flags, encrypted: Boolean(flags & 0x20000), bytes: window.size,
      depth: window.depth, dataOffset, dataBytes, entries: Object.freeze(entries),
      checksum: flags & 0x10000 ? 'present-unverified' : 'absent',
      readEntry: async (id: number, callSignal?: AbortLike) => {
        const [current, entry] = locate(id, callSignal);
        check(entry.bytes <= this.#limits.entryBytes, 'Entry size limit');
        return this.#read(current, entry.offset, entry.bytes, callSignal);
      },
      openNested: async (id: number, callSignal?: AbortLike) => {
        const [current, entry] = locate(id, callSignal);
        // Window into the selected root File; never copy the enclosing archive.
        return this.#open({ source: current.source, base: current.base + entry.offset, size: entry.bytes, depth: current.depth + 1 }, callSignal);
      },
    });
    this.#check(signal); this.#windows.set(token, window); return archive;
  }
  #reserveEntries(count: number): void {
    check(count <= this.#limits.entries && count <= this.#limits.totalEntries - this.#entries, 'Entry count limit');
    this.#entries += count;
  }
  #validateBody(size: number, offset: number, length: number, flags: number): void {
    requireRange(size, offset, length);
    check(offset + length + (flags & 0x10000 ? 20 : 0) === size, 'MIX exact body/trailer length mismatch');
  }
}
