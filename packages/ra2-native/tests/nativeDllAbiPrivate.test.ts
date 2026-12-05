// Modified 2026-11-01: import-table-only inspection; private DLL input is optional and never executed.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RA2_ABI, ra2Win32ArgBytes } from '../src/upstream/games/ra2/abi';
import evidence from './nativeDllAbiEvidence.json';

const sha256 = (value: string | Uint8Array) => createHash('sha256').update(value).digest('hex');

// Test-owned, bounded PE32 import-directory reader. It does not map/relocate a guest
// image, generate stubs, modify bytes or invoke any EXE/DLL entry point.
function staticImports(bytes: Uint8Array): string[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const fits = (offset: number, length: number) => offset >= 0 && length >= 0 && offset + length <= bytes.length;
  const u16 = (offset: number) => view.getUint16(offset, true);
  const u32 = (offset: number) => view.getUint32(offset, true);
  if (!fits(0, 0x40) || u16(0) !== 0x5a4d) throw new Error('Expected MZ header');
  const pe = u32(0x3c);
  if (!fits(pe, 24) || u32(pe) !== 0x4550 || u16(pe + 4) !== 0x14c || !(u16(pe + 22) & 0x2000)) {
    throw new Error('Expected i386 PE DLL');
  }
  const optional = pe + 24, optionalBytes = u16(pe + 20), count = u16(pe + 6);
  if (optionalBytes < 112 || !fits(optional, optionalBytes) || u16(optional) !== 0x10b || u32(optional + 92) < 2) {
    throw new Error('Expected PE32 import directory');
  }
  const sectionTable = optional + optionalBytes;
  if (!count || count > 96 || !fits(sectionTable, count * 40)) throw new Error('Invalid section table');
  const sections = Array.from({ length: count }, (_, i) => {
    const section = sectionTable + i * 40;
    const rva = u32(section + 12), length = u32(section + 16), raw = u32(section + 20);
    if (!fits(raw, length)) throw new Error('Truncated section');
    return { rva, length, raw };
  });
  const offset = (rva: number, length: number) => {
    if (rva < u32(optional + 60) && rva + length <= u32(optional + 60) && fits(rva, length)) return rva;
    const matches = sections.filter(section => rva >= section.rva && rva + length <= section.rva + section.length);
    if (matches.length !== 1) throw new Error('Unmapped or ambiguous RVA');
    return matches[0].raw + rva - matches[0].rva;
  };
  const string = (rva: number) => {
    let value = '';
    for (let i = 0; i < 4096; i++) {
      const byte = bytes[offset(rva + i, 1)];
      if (!byte) return value;
      if (byte > 0x7f) throw new Error('Non-ASCII import name');
      value += String.fromCharCode(byte);
    }
    throw new Error('Unterminated import name');
  };
  const directory = u32(optional + 104), directoryBytes = u32(optional + 108);
  if (!directory && !directoryBytes) return [];
  if (!directory || directoryBytes < 20 || directoryBytes > 0x100000) throw new Error('Invalid import directory size');
  const imports: string[] = [];
  for (let i = 0; i + 20 <= directoryBytes; i += 20) {
    const descriptor = offset(directory + i, 20);
    const fields = Array.from({ length: 5 }, (_, index) => u32(descriptor + index * 4));
    if (fields.every(field => field === 0)) return imports;
    const [originalThunk, , , nameRva, firstThunk] = fields;
    if (!nameRva || !firstThunk) throw new Error('Invalid import descriptor');
    const dll = string(nameRva).toUpperCase();
    const table = originalThunk || firstThunk;
    let terminated = false;
    for (let j = 0; j < 4096; j++) {
      const thunk = u32(offset(table + j * 4, 4));
      if (!thunk) { terminated = true; break; }
      const name = (thunk & 0x80000000) ? `ord${thunk & 0xffff}` : string(thunk + 2);
      imports.push(`${dll}!${name}`);
    }
    if (!terminated) throw new Error('Unterminated import thunk table');
  }
  throw new Error('Unterminated import directory');
}

// Authored, non-executable import data, not bytes extracted from any game or SDK.
// One .idata section; ordinals are encoded in high-bit thunks, not imported names.
function importFixture(keys: readonly string[], omitOriginalThunk = false): Uint8Array {
  const bytes = new Uint8Array(0x10000), view = new DataView(bytes.buffer);
  const put16 = (offset: number, value: number) => view.setUint16(offset, value, true);
  const put32 = (offset: number, value: number) => view.setUint32(offset, value, true);
  const groups = new Map<string, string[]>();
  for (const key of keys) {
    const [dll, name] = key.split('!');
    groups.set(dll, [...(groups.get(dll) ?? []), name]);
  }
  put16(0, 0x5a4d); put32(0x3c, 0x80); put32(0x80, 0x4550);
  put16(0x84, 0x14c); put16(0x86, 1); put16(0x94, 0xe0); put16(0x96, 0x2102);
  put16(0x98, 0x10b); put32(0x98 + 60, 0x200); put32(0x98 + 92, 16);
  put32(0x98 + 104, 0x1000); put32(0x98 + 108, (groups.size + 1) * 20);
  put32(0x178 + 12, 0x1000); put32(0x178 + 16, bytes.length - 0x200); put32(0x178 + 20, 0x200);
  const rva = (raw: number) => raw - 0x200 + 0x1000;
  let next = 0x200 + (groups.size + 1) * 20;
  const text = (value: string) => {
    const raw = next, encoded = new TextEncoder().encode(`${value}\0`);
    bytes.set(encoded, next); next += encoded.length;
    return rva(raw);
  };
  let index = 0;
  for (const [dll, names] of groups) {
    const descriptor = 0x200 + index++ * 20;
    put32(descriptor + 12, text(dll));
    next = (next + 3) & ~3;
    const table = next; next += (names.length + 1) * 4;
    if (!omitOriginalThunk) put32(descriptor, rva(table));
    put32(descriptor + 16, rva(table));
    names.forEach((name, i) => {
      if (/^ord\d+$/.test(name)) put32(table + i * 4, 0x80000000 + Number(name.slice(3)));
      else { const hint = next; next += 2; text(name); put32(table + i * 4, rva(hint)); }
    });
  }
  return bytes;
}

describe('read-only native DLL ABI import inventory', () => {
  const reviewedKeys = [...evidence.signatures, ...evidence.inheritedSignatures].map(entry => entry.key);
  it.each([false, true])('reads real name/ordinal thunk encoding without private input (IAT fallback=%s)', (fallback) => {
    const bytes = importFixture(reviewedKeys, fallback), original = bytes.slice();
    const imports = staticImports(bytes);
    expect(imports.sort()).toEqual([...reviewedKeys].sort());
    expect(bytes).toEqual(original);
    for (const key of imports) {
      const [dll, name] = key.split('!');
      expect(ra2Win32ArgBytes(dll, name), key).toBe(RA2_ABI[key]);
    }
  });

  it('does not silently register or ignore a genuinely unknown import', () => {
    const imports = staticImports(importFixture(['WS2_32.DLL!ord65535']));
    expect(imports).toEqual(['WS2_32.DLL!ord65535']);
    expect(() => ra2Win32ArgBytes('WS2_32.DLL', 'ord65535')).toThrow('未登记');
  });

  it('rejects malformed/truncated PE data without executing anything', () => {
    const fixture = importFixture(reviewedKeys);
    expect(() => staticImports(fixture.subarray(0, 32))).toThrow('MZ');
    expect(() => staticImports(fixture.subarray(0, -1))).toThrow('Truncated section');
    const notDll = fixture.slice(); new DataView(notDll.buffer).setUint16(0x96, 0x102, true);
    expect(() => staticImports(notDll)).toThrow('i386 PE DLL');
    const malformedDirectory = fixture.slice(); new DataView(malformedDirectory.buffer).setUint32(0x98 + 104, 0xffff0000, true);
    expect(() => staticImports(malformedDirectory)).toThrow('Unmapped or ambiguous RVA');
  });

  const privateDll = process.env[evidence.privateInput.testEnvironmentVariable];
  it.skipIf(!privateDll)('optionally compares all static imports of the exact private original XWIS DLL', () => {
    if (!privateDll) throw new Error('Private DLL path was not explicitly supplied');
    const bytes = readFileSync(privateDll);
    expect(sha256(bytes)).toBe(evidence.privateInput.sha256);
    const original = Buffer.from(bytes), imports = staticImports(bytes);
    expect(imports).toHaveLength(evidence.privateInput.staticImportCount);
    expect(sha256(JSON.stringify([...imports].sort()))).toBe(evidence.privateInput.staticImportKeysSha256);
    const byDll: Record<string, number> = {};
    for (const key of imports) {
      const [dll, name] = key.split('!');
      byDll[dll] = (byDll[dll] ?? 0) + 1;
      expect(Number.isInteger(ra2Win32ArgBytes(dll, name)), key).toBe(true);
    }
    expect(byDll).toEqual(evidence.privateInput.importsByDll);
    const additions = new Set(evidence.signatures.map(entry => entry.key));
    const previousAbi = Object.fromEntries(Object.entries(RA2_ABI).filter(([key]) => !additions.has(key)));
    const previouslyMissing = imports.filter(key => !Object.prototype.hasOwnProperty.call(previousAbi, key));
    expect(previouslyMissing).toHaveLength(evidence.privateInput.missingBeforeThisChange);
    expect(previouslyMissing.sort()).toEqual([...additions].sort());
    expect(imports).toContain('SHELL32.DLL!ShellExecuteA');
    expect(bytes).toEqual(original);
    expect(sha256(readFileSync(privateDll))).toBe(evidence.privateInput.sha256);
  });
});
