// Synthetic real Win32Shim calls, not a game/CPU playtest. Shared by Vitest and Chromium.
import { Win32Shim } from '../../src/upstream/games/win32Shim';
import type { GuestMemory, Win32Call } from '../../src/upstream/vm86/win32';
import { WINDOWS_ENCODING_LIMIT, decodeWindowsBytes, encodeWindowsText } from '../../src/windowsEncoding';

export function equal(actual: unknown, expected: unknown): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw Error(`Expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}`);
}
export function fixture() {
  const bytes = new Uint8Array(32 * 1024 * 1024);
  let limit = bytes.length;
  const writes: [number, number][] = [];
  const memory: GuestMemory = {
    read_memory(address, size) {
      if (address < 0 || size < 0 || address + size > limit) throw RangeError('Guest read out of range');
      return bytes.subarray(address, address + size);
    },
    write_memory(data, address) {
      if (address < 0 || address + data.length > limit) throw RangeError('Guest write out of range');
      writes.push([address, data.length]); bytes.set(data, address);
    },
  };
  const shim = new Win32Shim(memory);
  function call(name: string, args: number[] = []): number {
    const key = `KERNEL32.DLL!${name}`;
    const request: Win32Call = { imported: { id: 1, dll: 'KERNEL32.DLL', name, key, slot: 0, stub: 0, argBytes: args.length * 4 }, stack: 0x80000, args };
    const result = shim.dispatch(request);
    if (!result) throw Error(`API missing: ${name}`);
    return result.eax;
  }
  const wide = (text: string, ptr = 0x90000) => {
    for (let i = 0; i < text.length; i++) { const unit = text.charCodeAt(i); bytes[ptr + i * 2] = unit & 255; bytes[ptr + i * 2 + 1] = unit >>> 8; }
  };
  return { bytes, memory, writes, call, wide, setLimit: (value: number) => { limit = value; },
    error: () => call('GetLastError'), mb: (...args: number[]) => call('MultiByteToWideChar', args), wc: (...args: number[]) => call('WideCharToMultiByte', args) };
}
const S = 0x90000, D = 0xa0000, U = 0xb0000;
export const shimCases: Record<string, () => void> = {
  'ACP/OEM and -1 NUL query and exact conversion'() {
    const f = fixture(); equal(f.call('GetACP'), 950); equal(f.call('GetOEMCP'), 950);
    f.bytes.set([0xa4, 0xa4, 0xa4, 0xe5, 0, 88], S); f.bytes.fill(0xa5, D - 1, D + 9);
    f.call('SetLastError', [444]); equal(f.mb(0, 0, S, -1, 0, 0), 3); equal(f.error(), 444);
    equal(f.mb(950, 8, S, 0xffffffff, D, 3), 3);
    equal([...f.bytes.slice(D - 1, D + 8)], [165, 0x2d, 0x4e, 0x87, 0x65, 0, 0, 165, 165]);
    equal(f.mb(1, 0, S, 4, 0xfffffff0, 0), 2); // query ignores destination buffer
  },
  'explicit length keeps embedded NUL and never appends terminator'() {
    const f = fixture(); f.bytes.set([65, 0, 66], S); f.bytes.fill(0xcc, D, D + 8);
    equal(f.mb(1252, 1, S, 3, D, 4), 3); equal([...f.bytes.slice(D, D + 8)], [65, 0, 0, 0, 66, 0, 204, 204]);
    f.bytes.fill(0xcc, D, D + 8); f.wide('中\0文'); equal(f.wc(950, 0, S, 3, D, 6, 0, U), 5);
    equal([...f.bytes.slice(D, D + 6)], [0xa4, 0xa4, 0, 0xa4, 0xe5, 204]); equal([...f.bytes.slice(U, U + 4)], [0, 0, 0, 0]);
  },
  'UTF8 BOM and surrogate pairs use UTF16 units versus bytes'() {
    const f = fixture(); f.bytes.set([0xef, 0xbb, 0xbf, 0xf0, 0x9f, 0x98, 0x80, 0], S);
    equal(f.mb(65001, 8, S, -1, D, 4), 4);
    equal([...f.bytes.slice(D, D + 8)], [255, 254, 61, 216, 0, 222, 0, 0]);
    equal(f.wc(65001, 0x80, D, 4, S, 8, 0, 0), 8);
    equal([...f.bytes.slice(S, S + 8)], [0xef, 0xbb, 0xbf, 0xf0, 0x9f, 0x98, 0x80, 0]);
  },
  'CP936 and western CP1252 are not byte-lifting or UTF8'() {
    const f = fixture(); f.bytes.set([0xd6, 0xd0, 0xce, 0xc4, 0], S);
    equal(f.mb(936, 8, S, -1, D, 3), 3); equal([...f.bytes.slice(D, D + 6)], [45, 78, 135, 101, 0, 0]);
    f.wide('café €–\0'); equal(f.wc(1252, 0x400, S, -1, D, 8, 0, U), 8);
    equal([...f.bytes.slice(D, D + 8)], [99, 97, 102, 233, 32, 128, 150, 0]); equal(f.bytes[U], 0);
  },
  'short buffers fail with 122 and never overwrite their guards'() {
    const f = fixture(); f.bytes.set([0xa4, 0xa4, 0xa4, 0xe5, 0], S); f.bytes.fill(0xaa, D - 1, D + 8);
    equal(f.mb(950, 0, S, -1, D, 2), 0); equal(f.error(), 122); equal([...f.bytes.slice(D - 1, D + 8)], Array(9).fill(170));
    f.wide('中文\0'); equal(f.wc(950, 0, S, -1, D, 3, 0, 0), 0); equal(f.error(), 122);
    equal([...f.bytes.slice(D - 1, D + 5)], [170, 0xa4, 0xa4, 170, 170, 170]);
    f.wide('ABC'); equal(f.wc(1252, 0, S, 3, D, 2), 0); equal([...f.bytes.slice(D, D + 3)], [65, 66, 170]);
  },
  'invalid lengths pointers codepages and flags fail explicitly'() {
    const f = fixture(); f.bytes[S] = 65;
    for (const wide of [false, true]) {
      const invoke = wide ? f.wc : f.mb;
      for (const [source, length, target, capacity, code] of [[0, 1, D, 4, 87], [S, 0, D, 4, 87], [S, -2, D, 4, 87], [S, 1, D, -1, 87], [S, 1, S, 2, 87], [S, 1, 0, 4, 122]]) {
        equal(invoke(950, 0, source!, length!, target!, capacity!), 0); equal(f.error(), code);
      }
      for (const page of [2, 3, 42, 437, 932, 1200, 54936, 65000, 99999]) { equal(invoke(page, 0, S, 1, D, 4), 0); equal(f.error(), 87); }
      for (const flag of [2, 4, 0x10, 0x200, 0x80000000]) { equal(invoke(950, flag, S, 1, D, 4), 0); equal(f.error(), 1004); }
    }
    equal(f.mb(65001, 1, S, 1, D, 4), 0); equal(f.error(), 1004);
    equal(f.wc(950, 0x80, S, 1, D, 4), 0); equal(f.error(), 1004);
    equal(f.wc(65001, 0, S, 1, D, 4, U, 0), 0); equal(f.error(), 87);
    equal(f.wc(65001, 0, S, 1, D, 4, 0, U), 0); equal(f.error(), 87);
  },
  'strict malformed DBCS UTF8 and UTF16 are rejected without output'() {
    const f = fixture(); f.bytes.fill(0xcc, D, D + 16);
    for (const [page, data] of [[950, [0xa4]], [950, [0xa4, 0x7f]], [950, [0xa3, 0xc0]], [936, [0x81, 0x30]], [65001, [0xc0, 0xaf]], [65001, [0xed, 0xa0, 0x80]], [65001, [0xf4, 0x90, 0x80, 0x80]]] as const) {
      f.bytes.set(data, S); equal(f.mb(page, 8, S, data.length, D, 8), 0); equal(f.error(), 1113);
    }
    for (const value of ['\ud800', '\udc00', '\ud800A']) { f.wide(value); equal(f.wc(65001, 0x80, S, value.length, D, 12), 0); equal(f.error(), 1113); }
    equal([...f.bytes.slice(D, D + 16)], Array(16).fill(204));
    f.wide('\ud800A'); equal(f.wc(65001, 0, S, 2, D, 12), 4); equal([...f.bytes.slice(D, D + 4)], [239, 191, 189, 65]);
    f.bytes.set([0xc0, 0xaf, 65], S); equal(f.mb(65001, 0, S, 3, D, 8), 3); equal([...f.bytes.slice(D, D + 6)], [253, 255, 253, 255, 65, 0]);
  },
  'bestfit versus default and four-byte BOOL includes query mode'() {
    const f = fixture(); f.wide('Ａ∞中?'); f.bytes[U + 8] = 33; f.bytes.fill(0xa5, U - 1, U + 5);
    equal(f.wc(1252, 0, S, 4, D, 8, 0, U), 4); equal([...f.bytes.slice(D, D + 4)], [65, 56, 63, 63]);
    equal([...f.bytes.slice(U - 1, U + 5)], [165, 1, 0, 0, 0, 165]);
    equal(f.wc(1252, 0x400, S, 4, D, 8, U + 8, U), 4); equal([...f.bytes.slice(D, D + 4)], [33, 33, 33, 63]);
    f.wide('Ａ∞'); equal(f.wc(1252, 0, S, 2, 0, 0, 0, U), 2); equal([...f.bytes.slice(U, U + 4)], [0, 0, 0, 0]);
    equal(f.wc(1252, 0x400, S, 2, 0, 0, 0, U), 2); equal(f.bytes[U], 1);
    f.wide('☃'); f.bytes.set([0xa4, 0xa4], U + 8);
    equal(f.wc(950, 0x400, S, 1, D, 2, U + 8, U), 2); equal([...f.bytes.slice(D, D + 2)], [0xa4, 0xa4]); equal(f.bytes[U], 1);
  },
  'Windows duplicate canonical and EUDC mappings, not WHATWG HKSCS'() {
    equal(decodeWindowsBytes(new Uint8Array([0xa2, 0xcc, 0xa4, 0x51]), 950), '十十');
    equal([...encodeWindowsText('十', 950, 0x400).bytes], [0xa4, 0x51]);
    equal(decodeWindowsBytes(new Uint8Array([0x81, 0x40, 0xff]), 950), '\ueeb8\uf8f8');
    equal([...encodeWindowsText('\ueeb8\uf8f8', 950, 0x400).bytes], [0x81, 0x40, 0xff]);
    equal(decodeWindowsBytes(new Uint8Array([0x80, 0xff]), 936), '€\uf8f5');
    equal(decodeWindowsBytes(new Uint8Array([0x81, 0x8d, 0x8f, 0x90, 0x9d]), 1252), '\u0081\u008d\u008f\u0090\u009d');
  },
  'guest boundary NUL scans and output probes stay in bounds'() {
    const f = fixture(); const end = 0xc0000; f.setLimit(end);
    f.bytes[end - 1] = 0; equal(f.mb(950, 0, end - 1, -1, D, 1), 1);
    f.bytes[end - 2] = 0; equal(f.wc(950, 0, end - 2, -1, D, 1), 1);
    f.bytes[end - 1] = 65; equal(f.mb(950, 0, end - 1, -1, D, 4), 0); equal(f.error(), 998);
    equal(f.mb(950, 0, end - 1, 2, D, 4), 0); equal(f.error(), 998);
    f.bytes.set([65, 66], S); equal(f.mb(950, 0, S, 2, end - 2, 2), 0); equal(f.error(), 998);
    equal(f.mb(950, 0, 0xffffffff, 2, D, 4), 0); equal(f.error(), 87);
    equal(f.wc(950, 0, S, 1, D, 4, 0, end - 3), 0); equal(f.error(), 998);
  },
  'bounded scans reject over-budget input instead of silent truncation'() {
    const f = fixture(); f.bytes.fill(65, S, S + WINDOWS_ENCODING_LIMIT + 1);
    equal(f.mb(950, 0, S, WINDOWS_ENCODING_LIMIT + 1, 0, 0), 0); equal(f.error(), 8);
    equal(f.wc(950, 0, S, WINDOWS_ENCODING_LIMIT + 1, 0, 0), 0); equal(f.error(), 8);
    equal(f.mb(950, 0, S, -1, 0, 0), 0); equal(f.error(), 8);
  },
};
export function runShimCases(): string[] {
  return Object.entries(shimCases).map(([name, run]) => { run(); return name; });
}

export function verifyPythonVectors(vectors: [number, string, string][]): void {
  for (const [cp, text, hex] of vectors) {
    const bytes = new Uint8Array(hex.match(/../g)?.map(x => parseInt(x, 16)) ?? []);
    equal(decodeWindowsBytes(bytes, cp), text);
  }
}

export interface ReferencePage { page: number; decode: [number, number][]; encode: [number, number][] }
/** Inputs are independent Microsoft table records, not output from our encoder. */
export function verifyReferencePages(pages: ReferencePage[]) {
  let decoded = 0, encoded = 0, noBestFit = 0;
  for (const { page, decode, encode } of pages) {
    const original = new Map(decode);
    for (const [bytes, unit] of decode) {
      equal(decodeWindowsBytes(new Uint8Array(bytes > 255 ? [bytes >>> 8, bytes & 255] : [bytes]), page), String.fromCharCode(unit)); decoded++;
    }
    for (const [unit, bytes] of encode) {
      const expected = bytes > 255 ? [bytes >>> 8, bytes & 255] : [bytes];
      const result = encodeWindowsText(String.fromCharCode(unit), page);
      equal([...result.bytes], expected); equal(result.usedDefaultChar, false); encoded++;
      const strict = encodeWindowsText(String.fromCharCode(unit), page, 0x400);
      const exact = original.get(bytes) === unit;
      equal([...strict.bytes], exact ? expected : [63]); equal(strict.usedDefaultChar, !exact); noBestFit++;
    }
  }
  return { decoded, encoded, noBestFit };
}
