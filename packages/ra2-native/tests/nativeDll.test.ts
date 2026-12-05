// Parser-only tests. CPU/initialization claims belong to the real browser DLL suite.
import { describe, expect, it } from 'vitest';
import { guestDllDependencies, isHostShimModule } from '../src/upstream/vm86/shim/stateGuestDll';
import { buildDllFixture } from './browser-dll/fixture';

describe('native DLL static graph preflight', () => {
  it('recognizes explicit host identities, never an ABI-like native name or prefix', () => {
    expect(isHostShimModule('kernel32.dll')).toBe(true);
    expect(isHostShimModule('COMCTL32.DLL')).toBe(true);
    for (const name of ['XWIS.DLL', 'BINKW32.DLL', 'KERNEL32-EVIL.DLL', 'directory/KERNEL32.DLL'])
      expect(isHostShimModule(name)).toBe(false);
  });
  it('walks only actual DLL import descriptors', () => {
    const { a, b } = buildDllFixture('graph');
    expect(guestDllDependencies(a.exe, 'a.dll')).toEqual(['B.DLL']);
    expect(guestDllDependencies(b.exe, 'b.dll')).toEqual([]);
  });
  it('retains an import descriptor even when its thunk list is empty', () => {
    const { a } = buildDllFixture('graph'), view = new DataView(a.exe.buffer);
    // Fixture has .idata RVA 0x4000 at the final section's raw offset.
    const idata = view.getUint32(0x178 + 3 * 40 + 20, true);
    const originalThunk = view.getUint32(idata, true);
    view.setUint32(idata + originalThunk - 0x4000, 0, true);
    expect(guestDllDependencies(a.exe, 'a.dll')).toEqual(['B.DLL']);
  });
  it('does not mutate provider-owned bytes while parsing', () => {
    const { a } = buildDllFixture('graph'), original = a.exe.slice();
    guestDllDependencies(a.exe, 'a.dll');
    expect(a.exe).toEqual(original);
  });
  it.each([
    ['bad MZ', 0, 0, 2, /MZ signature/],
    ['bad machine', 0x84, 0x8664, 2, /i386 PE DLL/],
    ['EXE instead of DLL', 0x96, 0x102, 2, /i386 PE DLL/],
    ['PE32+', 0x98, 0x20b, 2, /PE32 DLL/],
    ['absurd image size', 0x98 + 56, 0xffffffff, 4, /image size/],
    ['truncated optional header', 0x94, 32, 2, /PE32 DLL/],
    ['bad directory count', 0x98 + 92, 17, 4, /directory table/],
    ['entry in data', 0x98 + 16, 0x2000, 4, /entry point/],
    ['out of bounds section', 0x178 + 12, 0xffff0000, 4, /section mapping/],
    ['overlapping section', 0x178 + 40 + 12, 0x1000, 4, /Overlapping DLL sections/],
  ] as const)('rejects %s before guest entry', (_label, offset, value, width, error) => {
    const { a } = buildDllFixture('graph');
    const view = new DataView(a.exe.buffer);
    if (width === 2) view.setUint16(offset, value, true); else view.setUint32(offset, value, true);
    expect(() => guestDllDependencies(a.exe, 'a.dll')).toThrow(error);
  });
  it('rejects truncated file sections rather than quietly mapping zero bytes', () => {
    const { a } = buildDllFixture('graph');
    expect(() => guestDllDependencies(a.exe.slice(0, -1), 'a.dll')).toThrow(/section bytes/);
  });
});
