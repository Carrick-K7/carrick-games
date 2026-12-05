import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { decodeWindowsBytes, encodeWindowsText, WindowsEncodingError, WINDOWS_ENCODING_LIMIT } from '../src/windowsEncoding';
import { shimCases } from './browser-encoding/cases';

const vectors: [number, string, string][] = [
  [950, '中文', 'a4a4a4e5'], [950, '測試名稱', 'b4fab8d5a657bad9'],
  [950, '繁體中文', 'c163c5e9a4a4a4e5'], [936, '中文', 'd6d0cec4'],
  [936, '测试名称', 'b2e2cad4c3fbb3c6'], [936, '简体中文', 'bcf2cce5d6d0cec4'],
  [1252, 'café €–', '636166e9208096'], [1252, 'ŒœŸ“”', '8c9c9f9394'],
  [65001, '中文😀', 'e4b8ade69687f09f9880'], [65001, '\ufeffA\0é', 'efbbbf4100c3a9'],
];
describe('Windows code pages against independent Python stdlib codec vectors', () => {
  it('checks golden bytes with CPython before exercising either implementation direction', () => {
    const result = spawnSync('python3', ['-c', `import json,sys
for page,text,expected in json.loads(sys.stdin.read()):
 codec='utf-8' if page==65001 else 'cp'+str(page)
 assert text.encode(codec).hex()==expected,(page,text,text.encode(codec).hex(),expected)
 assert bytes.fromhex(expected).decode(codec)==text
print('verified')`], { input: JSON.stringify(vectors), encoding: 'utf8' });
    expect(result.error).toBeUndefined(); expect(result.status, result.stderr).toBe(0);
    for (const [page, text, hex] of vectors) {
      expect(decodeWindowsBytes(new Uint8Array(Buffer.from(hex, 'hex')), page)).toBe(text);
      expect(Buffer.from(encodeWindowsText(text, page, page === 65001 ? 0x80 : 0x400).bytes).toString('hex')).toBe(hex);
    }
  });
  it('does not normalize, swallow BOM/NUL, guess pages, or conceal invalid defaults', () => {
    expect(encodeWindowsText('e\u0301', 1252, 0x400)).toEqual({ bytes: new Uint8Array([101, 63]), usedDefaultChar: true });
    expect(() => encodeWindowsText('x', 950, 0, new Uint8Array([0x81]))).toThrow(WindowsEncodingError);
    expect(() => encodeWindowsText('x', 950, 0, new Uint8Array([0x81, 0x7f]))).toThrow(WindowsEncodingError);
    expect(() => encodeWindowsText('x', 1252, 0, new Uint8Array())).toThrow(WindowsEncodingError);
    expect(() => decodeWindowsBytes(new Uint8Array(), 1200)).toThrow(WindowsEncodingError);
    expect(() => encodeWindowsText('a'.repeat(WINDOWS_ENCODING_LIMIT + 1), 1252)).toThrow(WindowsEncodingError);
    expect(decodeWindowsBytes(new Uint8Array([0xa4, 0]), 950, 0)).toBe('\ufffd\0');
    expect(encodeWindowsText('', 1252)).toEqual({ bytes: new Uint8Array(), usedDefaultChar: false });
  });
});

describe('real Win32Shim encoding dispatch and bounded guest memory', () => {
  for (const [name, run] of Object.entries(shimCases)) it(name, run);
});
