// SPDX-License-Identifier: GPL-3.0-or-later
/** Finite Win32 allocation/protection metadata for the single, halted, flat v86 CPU.
 * This is NOT a page-table implementation: guest loads/stores do not fault according
 * to these permissions. NOACCESS/GUARD/COW/cache/large-page API requests are rejected.
 * Reserve/decommit describe allocation lifetime; they do not make physical RAM vanish.
 * Contracts: https://learn.microsoft.com/windows/win32/api/memoryapi/nf-memoryapi-virtualalloc
 * https://learn.microsoft.com/windows/win32/api/memoryapi/nf-memoryapi-virtualquery
 * https://learn.microsoft.com/windows/win32/api/memoryapi/nf-memoryapi-virtualprotect
 * https://learn.microsoft.com/windows/win32/api/memoryapi/nf-memoryapi-virtualfree
 */
export const VM_PAGE = 0x1000, VM_GRANULARITY = 0x10000;
export const MEM_COMMIT = 0x1000, MEM_RESERVE = 0x2000, MEM_FREE = 0x10000;
export const MEM_PRIVATE = 0x20000, MEM_IMAGE = 0x1000000;
export const PAGE_READONLY = 2, PAGE_READWRITE = 4, PAGE_EXECUTE_READ = 0x20, PAGE_EXECUTE_READWRITE = 0x40;
export interface GuestMemorySpan { base: number; size: number }
export interface GuestImageMemory extends GuestMemorySpan {
  sections: Array<GuestMemorySpan & { protection: number }>;
}
export interface GuestMemoryInformation {
  baseAddress: number; allocationBase: number; allocationProtect: number;
  regionSize: number; state: number; protect: number; type: number;
}
type Owner = 'unavailable' | 'virtual' | 'heap' | 'image' | 'runtime' | 'stack' | 'mirror';
interface Region extends GuestMemoryInformation { owner: Owner }
export class GuestVirtualMemoryError extends Error {
  constructor(readonly code: number, message: string) { super(message); this.name = 'GuestVirtualMemoryError'; }
}
const fail = (code: number, message: string): never => { throw new GuestVirtualMemoryError(code, message); };
const down = (n: number, align = VM_PAGE) => Math.floor(n / align) * align;
const up = (n: number, align = VM_PAGE) => Math.ceil(n / align) * align;
const endOf = (r: Region) => r.baseAddress + r.regionSize;
const uint = (n: number) => Number.isInteger(n) && n >= 0 && n <= 0xffffffff;
const supportedProtection = (p: number) => [2, 4, 0x10, 0x20, 0x40].includes(p);
const equalAttributes = (a: Region, b: Region) => a.owner === b.owner && a.allocationBase === b.allocationBase &&
  a.allocationProtect === b.allocationProtect && a.state === b.state && a.protect === b.protect && a.type === b.type;

/** Read only PE headers (raw OR mapped image), never alter code/IAT/section bytes.
 * The loader supplies the actual base, including DLL relocation, and validated size.
 */
export function describeGuestImage(bytes: Uint8Array, base: number, size: number): GuestImageMemory {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const pe = v.getUint32(0x3c, true), optional = pe + 24;
  if (v.getUint16(0, true) !== 0x5a4d || v.getUint32(pe, true) !== 0x4550 || v.getUint16(optional, true) !== 0x10b)
    throw new Error('VM metadata requires a PE32 image');
  if (base % VM_PAGE || size <= 0 || size % VM_PAGE || v.getUint32(optional + 56, true) !== size)
    throw new Error('VM metadata image bounds mismatch');
  const headerSize = up(v.getUint32(optional + 60, true));
  if (!headerSize || headerSize > size) throw new Error('VM metadata invalid image headers');
  const sections: GuestImageMemory['sections'] = [{ base, size: headerSize, protection: PAGE_READONLY }];
  const table = optional + v.getUint16(pe + 20, true);
  for (let i = 0; i < v.getUint16(pe + 6, true); i++) {
    const at = table + i * 40, rva = v.getUint32(at + 12, true);
    const length = Math.max(v.getUint32(at + 8, true), v.getUint32(at + 16, true));
    if (!length) continue;
    if (rva % VM_PAGE || rva + length > size) throw new Error('VM metadata unsupported section alignment/range');
    const flags = v.getUint32(at + 36, true), x = !!(flags & 0x20000000), r = !!(flags & 0x40000000), w = !!(flags & 0x80000000);
    const protection = x ? (w ? 0x40 : r ? 0x20 : 0x10) : w ? 4 : r ? 2 : 1;
    const section = { base: base + rva, size: up(length), protection };
    if (sections.some((s) => section.base < s.base + s.size && s.base < section.base + section.size))
      throw new Error('VM metadata overlapping PE sections are unsupported');
    sections.push(section);
  }
  return { base, size, sections };
}

export class GuestVirtualMemory {
  private regions: Region[];
  constructor(readonly limit: number, readonly arenaBase: number, readonly arenaTop: number) {
    if (!Number.isSafeInteger(limit) || limit <= 0 || limit > 0x100000000 || limit % VM_PAGE ||
        !uint(arenaBase) || !uint(arenaTop) || arenaBase % VM_PAGE || arenaTop % VM_PAGE ||
        arenaBase < VM_GRANULARITY || arenaTop <= arenaBase || arenaTop > limit)
      throw new Error('Invalid finite guest virtual-memory profile');
    // Out-of-arena physical RAM is host-reserved, NOT free Win32 address space.
    this.regions = [this.region(0, limit, 'unavailable', MEM_RESERVE, 0, 1)];
    this.replace(arenaBase, arenaTop, () => this.region(arenaBase, arenaTop - arenaBase, 'virtual', MEM_FREE, 0, 0, 0, 0));
  }
  private region(base: number, size: number, owner: Owner, state: number, protect: number, allocationProtect = protect,
    allocationBase = base, type = MEM_PRIVATE): Region {
    return { baseAddress: base, regionSize: size, owner, state, protect, allocationProtect, allocationBase, type };
  }
  private range(address: number, size: number): [number, number] {
    if (!uint(address) || !uint(size) || !address || !size || address + size > this.limit)
      return fail(487, 'Address range is outside the finite guest profile');
    return [down(address), up(address + size)];
  }
  private parts(base: number, end: number): Region[] { return this.regions.filter((r) => base < endOf(r) && r.baseAddress < end); }
  private replace(base: number, end: number, transform: (part: Region) => Region): void {
    const next: Region[] = [];
    for (const r of this.regions) {
      if (end <= r.baseAddress || endOf(r) <= base) { next.push(r); continue; }
      if (r.baseAddress < base) next.push({ ...r, regionSize: base - r.baseAddress });
      const start = Math.max(base, r.baseAddress), stop = Math.min(end, endOf(r));
      next.push(transform({ ...r, baseAddress: start, regionSize: stop - start }));
      if (end < endOf(r)) next.push({ ...r, baseAddress: end, regionSize: endOf(r) - end });
    }
    this.regions = [];
    for (const r of next) {
      const previous = this.regions[this.regions.length - 1];
      if (previous && endOf(previous) === r.baseAddress && equalAttributes(previous, r)) previous.regionSize += r.regionSize;
      else this.regions.push({ ...r });
    }
  }
  registerOwned(base: number, size: number, owner: 'runtime' | 'stack' | 'mirror', protection: number, committed = true): void {
    const [start, end] = this.range(base, size);
    if (start !== base || end !== base + size || this.parts(start, end).some((r) => r.owner !== 'unavailable' && r.state !== MEM_FREE))
      throw new Error('Overlapping/unaligned VM owner span');
    this.replace(start, end, (r) => this.region(r.baseAddress, r.regionSize, owner, committed ? MEM_COMMIT : MEM_RESERVE,
      committed ? protection : 0, protection, base));
  }
  /** Check loader ownership before any image bytes are written. */
  validateImage(image: GuestImageMemory): void {
    const [start, end] = this.range(image.base, image.size);
    if (start !== image.base || end !== image.base + image.size ||
        this.parts(start, end).some((r) => r.owner !== 'unavailable' && r.state !== MEM_FREE))
      throw new Error('Overlapping/unaligned VM image span');
    for (const s of image.sections) if (s.base < start || s.base + s.size > end || s.base % VM_PAGE || s.size % VM_PAGE)
      throw new Error('Invalid VM image section span');
  }
  registerImage(image: GuestImageMemory): void {
    this.validateImage(image);
    const start = image.base, end = image.base + image.size;
    // Loader-owned private image backing has no copy-on-write implementation.
    // AllocationProtect is the image allocation's RWX ceiling; per-page Protect
    // comes from PE headers/sections, rather than pretending all image pages are RWX.
    this.replace(start, end, (r) => this.region(r.baseAddress, r.regionSize, 'image', MEM_COMMIT, 1, 0x40, start, MEM_IMAGE));
    for (const s of image.sections) this.replace(s.base, s.base + s.size, (r) => ({ ...r, protect: s.protection }));
  }
  /** Heap-free blocks stay committed to the heap. They are not VirtualAlloc free pages.
   * Pages can contain multiple 16-byte heap objects; a common heap allocation identity
   * preserves page-level protection and never releases pages on HeapFree.
   */
  claimHeap(address: number, size: number, heapBase: number): void {
    const [base, end] = this.range(address, size);
    const parts = this.parts(base, end);
    if (parts.some((r) => r.owner !== 'heap' && r.state !== MEM_FREE))
      throw new Error('Heap allocator crossed a VM owner span');
    if (parts.every((r) => r.owner === 'heap')) return;
    this.replace(base, end, (r) => r.owner === 'heap' ? r : this.region(r.baseAddress, r.regionSize, 'heap', MEM_COMMIT, 4, 4, heapBase));
  }
  commitMirror(base: number, usedEnd: number): void {
    if (usedEnd === base) return;
    const [start, end] = this.range(base, usedEnd - base);
    if (this.parts(start, end).some((r) => r.owner !== 'mirror' || r.allocationBase !== base))
      throw new Error('File mirror crossed its VM owner span');
    this.replace(start, end, (r) => ({ ...r, state: MEM_COMMIT, protect: 4 }));
  }
  allocate(address: number, size: number, flags: number, protection: number, searchTop = this.arenaTop): { base: number; zero: GuestMemorySpan[] } {
    if (!uint(address) || !uint(size) || !size) return fail(87, 'Invalid VirtualAlloc address/size');
    if (![0x1000, 0x2000, 0x3000, 0x102000, 0x103000, 0x101000].includes(flags))
      return fail(50, 'VirtualAlloc flags outside supported reserve/commit profile');
    if (!supportedProtection(protection)) return fail(50, 'VirtualAlloc protection requires unsupported paging semantics');
    const reserve = !!(flags & MEM_RESERVE) || !address;
    let base: number, end: number;
    if (!address) {
      const length = up(size);
      // Keep the existing top-down arena policy; this does not promise Windows ASLR.
      const free = [...this.regions].reverse().find((r) => r.state === MEM_FREE &&
        down(Math.min(endOf(r), searchTop) - length, VM_GRANULARITY) >= Math.max(r.baseAddress, this.arenaBase));
      if (!free) return fail(8, 'Finite virtual-memory arena exhausted');
      base = down(Math.min(endOf(free), searchTop) - length, VM_GRANULARITY); end = base + length;
    } else {
      [base, end] = this.range(address, size);
      if (reserve) base = down(address, VM_GRANULARITY);
    }
    if (base < this.arenaBase || end > this.arenaTop) return fail(487, 'VirtualAlloc outside configured arena');
    const parts = this.parts(base, end);
    if (reserve) {
      if (parts.some((r) => r.state !== MEM_FREE)) return fail(487, 'VirtualAlloc reservation overlaps owned pages');
    } else if (parts.some((r) => r.owner !== 'virtual' || r.state === MEM_FREE || r.allocationBase !== parts[0]!.allocationBase))
      return fail(487, 'VirtualAlloc commit requires one existing reservation');
    const zero: GuestMemorySpan[] = [];
    if (flags & MEM_COMMIT) for (const r of parts) if (r.state !== MEM_COMMIT)
      zero.push({ base: Math.max(base, r.baseAddress), size: Math.min(end, endOf(r)) - Math.max(base, r.baseAddress) });
    if (reserve) this.replace(base, end, (r) => this.region(r.baseAddress, r.regionSize, 'virtual',
      flags & MEM_COMMIT ? MEM_COMMIT : MEM_RESERVE, flags & MEM_COMMIT ? protection : 0, protection, base));
    else this.replace(base, end, (r) => r.state === MEM_COMMIT ? r : ({ ...r, state: MEM_COMMIT, protect: protection }));
    return { base, zero };
  }
  free(address: number, size: number, flags: number): GuestMemorySpan {
    if (!uint(address) || !address || !uint(size)) return fail(87, 'Invalid VirtualFree address/size');
    if (flags !== 0x4000 && flags !== 0x8000) return fail(50, 'Unsupported VirtualFree flags');
    const first = this.regions.find((r) => address >= r.baseAddress && address < endOf(r));
    if (!first || first.owner !== 'virtual' || first.state === MEM_FREE) return fail(487, 'Not a virtual reservation');
    const allocation = this.regions.filter((r) => r.owner === 'virtual' && r.state !== MEM_FREE && r.allocationBase === first.allocationBase);
    const allocationEnd = endOf(allocation[allocation.length - 1]!);
    if (flags === 0x8000 && (address !== first.allocationBase || size !== 0)) return fail(87, 'MEM_RELEASE requires allocation base and zero size');
    if (!size && address !== first.allocationBase) return fail(87, 'Zero-size decommit requires allocation base');
    const [base, end] = size ? this.range(address, size) : [first.allocationBase, allocationEnd];
    if (end > allocationEnd) return fail(487, 'VirtualFree crosses reservation boundary');
    this.replace(base, end, (r) => flags === 0x8000 ? this.region(r.baseAddress, r.regionSize, 'virtual', MEM_FREE, 0, 0, 0, 0) :
      ({ ...r, state: MEM_RESERVE, protect: 0 }));
    return { base, size: end - base };
  }
  protect(address: number, size: number, protection: number, apply = true): number {
    if (!supportedProtection(protection)) return fail(50, 'VirtualProtect protection requires unsupported paging semantics');
    const [base, end] = this.range(address, size), parts = this.parts(base, end);
    if (parts.some((r) => r.state !== MEM_COMMIT || r.allocationBase !== parts[0]!.allocationBase ||
        !['virtual', 'image', 'heap', 'stack'].includes(r.owner))) return fail(487, 'VirtualProtect requires committed pages in one supported allocation');
    const old = parts[0]!.protect;
    if (apply) this.replace(base, end, (r) => ({ ...r, protect: protection }));
    return old;
  }
  query(address: number): GuestMemoryInformation {
    if (!uint(address) || address >= this.limit) return fail(87, 'VirtualQuery outside finite guest address space');
    const base = down(address), r = this.regions.find((r) => r.baseAddress <= base && base < endOf(r))!;
    // Win32 reports the forward suffix, not the allocation start, for an interior query.
    return { baseAddress: base, regionSize: endOf(r) - base, allocationBase: r.state === MEM_FREE ? 0 : r.allocationBase,
      allocationProtect: r.state === MEM_FREE ? 0 : r.allocationProtect, state: r.state, protect: r.protect,
      type: r.state === MEM_FREE ? 0 : r.type };
  }
  writable(address: number, size: number): boolean {
    if (!uint(address) || !address || !uint(size) || !size || address + size > this.limit) return false;
    return this.parts(down(address), up(address + size)).every((r) => r.state === MEM_COMMIT && [4, 0x40].includes(r.protect));
  }
  reservationSize(base: number): number {
    return this.regions.filter((r) => r.owner === 'virtual' && r.state !== MEM_FREE && r.allocationBase === base)
      .reduce((n, r) => n + r.regionSize, 0);
  }
}
