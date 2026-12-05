// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { PROPERTY_LIMITS, PropertyStorageError, decodePropertySetStream, encodePropertySetStream, encodePropertySets, propertySetStreamName, resolvePropertyKey, type PropertySetData, type PropertyValue } from '../src/propertyStorage';
const hex = (value: string) => Uint8Array.from(value.match(/../g)!, byte => parseInt(byte, 16));
const fmtid = hex('e0859ff2f94f6810ab9108002b27b3d9');
const set = (values: Array<[string, PropertyValue]> = []): PropertySetData => ({ fmtid, values: new Map(values) });
const scalar = (type: number, n: number): PropertyValue => { const bytes = new Uint8Array(8); new DataView(bytes.buffer).setUint32(0, n, true); return { type, data: [...bytes] }; };
const wide = (type: number, s: string): PropertyValue => ({ type, data: [...s + '\0'].flatMap(c => { const units = []; for (let i = 0; i < c.length; i++) units.push(c.charCodeAt(i) & 255, c.charCodeAt(i) >>> 8); return units; }) });
const bytes = (value: Uint8Array) => new DataView(value.buffer, value.byteOffset, value.byteLength);
function patch(input: Uint8Array, offset: number, n: number) { const out = input.slice(); bytes(out).setUint32(offset, n, true); return out; }

describe('bounded MS-OLEPS simple property-set streams (not game save evidence)', () => {
  it('maps known FMTIDs and general GUID packet bits to standard stream names', () => {
    expect(propertySetStreamName(fmtid)).toBe('\u0005SummaryInformation');
    expect(propertySetStreamName(hex('02d5cdd59c2e1b10939708002b2cf9ae'))).toBe('\u0005DocumentSummaryInformation');
    expect(propertySetStreamName(new Uint8Array(16))).toBe('\u0005' + 'a'.repeat(26));
    expect(propertySetStreamName(Uint8Array.of(1, ...new Uint8Array(15)))).toBe('\u0005b' + 'a'.repeat(25));
    expect(propertySetStreamName(new Uint8Array(16).fill(255))).toBe('\u0005' + '5'.repeat(25) + 'h');
  });
  it('preserves all shim-supported scalar types, exact float/integer bits and CLSID', () => {
    const widths = new Map([[0, 0], [1, 0], [2, 2], [3, 4], [4, 4], [5, 8], [10, 4], [11, 2], [16, 1], [17, 1], [18, 2], [19, 4], [20, 8], [21, 8], [64, 8], [72, 16]]);
    const input = set([...widths].map(([type, width], i) => [`id:${i + 2}`, { type, data: Array.from({ length: type === 72 ? 16 : 8 }, (_, j) => j < width ? type === 11 ? 255 : 33 + j : 0) }]));
    const encoded = encodePropertySetStream([input]);
    expect(bytes(encoded).getUint16(2, true)).toBe(1);
    const out = decodePropertySetStream(encoded)[0]!;
    for (const [key, value] of input.values) expect(out.values.get(key)).toEqual(value);
  });
  it('uses actual CodePageString byte sizes and LPWSTR UTF16-unit counts', () => {
    const input = set([['id:2', wide(8, '存档😀\0保留')], ['id:3', wide(31, '地图😀')], ['id:4', { type: 30, data: [65, 66, 0] }], ['id:1', scalar(2, 1200)]]);
    const out = decodePropertySetStream(encodePropertySetStream([input]))[0]!;
    expect(out.values).toEqual(input.values);
  });
  it('preserves raw declared Big5 LPSTR without guessing its text, and gates lossy conversion', () => {
    const input = set([['id:2', { type: 30, data: [0xa4, 0x40, 0] }]]);
    const out = decodePropertySetStream(encodePropertySetStream([input]))[0]!;
    expect(out.values.get('id:2')).toEqual(input.values.get('id:2'));
    expect(out.values.get('id:1')).toEqual(scalar(2, 950));
    input.values.set('id:3', wide(8, '😀'));
    expect(() => encodePropertySetStream([input])).toThrow('conversion unsupported');
    input.values.set('id:1', scalar(2, 1200));
    expect(decodePropertySetStream(encodePropertySetStream([input]))[0]!.values).toEqual(input.values);
  });
  it('supports lossless CP1252 and UTF8 strings and preserves explicit codepage', () => {
    for (const [cp, text] of [[1252, 'Euro €'], [65001, '档案😀'], [950, '繁體中文'], [936, '简体中文']] as const) {
      const input = set([['id:1', scalar(2, cp)], ['id:2', wide(8, text)]]);
      expect(decodePropertySetStream(encodePropertySetStream([input]))[0]!.values).toEqual(input.values);
    }
  });
  it('maps named properties through a real dictionary while retaining existing numeric IDs', () => {
    const input = set([['id:2', scalar(3, 99)], ['name:场景', wide(31, '海岛')]]);
    const out = decodePropertySetStream(encodePropertySetStream([input]))[0]!;
    expect(out.names).toEqual(new Map([[3, '场景']]));
    expect(out.values.get(resolvePropertyKey(out, 'name:场景')!)).toEqual(wide(31, '海岛'));
    expect(out.values.get('id:2')).toEqual(scalar(3, 99));
    expect(resolvePropertyKey(out, 'name:Fresh', true, 20)).toBe('id:20');
  });
  it('groups document summary/user-defined sets in one stream without losing class/header metadata', () => {
    const doc = { ...set([['id:2', scalar(3, 4)]]), fmtid: hex('02d5cdd59c2e1b10939708002b2cf9ae'), clsid: new Uint8Array(16).fill(9), systemIdentifier: 0x20006 };
    const user = { ...set([['name:Flag', scalar(11, 65535)]]), fmtid: hex('05d5cdd59c2e1b10939708002b2cf9ae'), clsid: doc.clsid, systemIdentifier: doc.systemIdentifier };
    const encoded = encodePropertySets([user, doc]); expect(encoded.size).toBe(1);
    const out = decodePropertySetStream([...encoded.values()][0]!);
    expect(out.map(s => s.fmtid)).toEqual([doc.fmtid, user.fmtid]);
    expect(out[1]!.clsid).toEqual(doc.clsid); expect(out[0]!.systemIdentifier).toBe(doc.systemIdentifier);
    expect(() => encodePropertySets([doc, { ...user, clsid: new Uint8Array(16) }])).toThrow('metadata conflict');
  });
  it('rejects vectors, invalid booleans, reserved IDs, codepages and noncanonical duplicate IDs', () => {
    for (const input of [set([['id:2', { type: 0x1003, data: [1] }]]), set([['id:2', scalar(11, 1)]]),
      set([['id:0', scalar(3, 7)]]), set([['id:02', scalar(3, 7)]]), set([['id:1', scalar(2, 42)]])])
      expect(() => encodePropertySetStream([input])).toThrow(PropertyStorageError);
  });
  it('bounds property bytes/counts, names, set overlap, offsets, duplicate IDs and terminators', () => {
    expect(() => encodePropertySetStream([set([['id:2', { type: 30, data: new Array(PROPERTY_LIMITS.valueBytes + 1).fill(0) }]])])).toThrow('variant bytes');
    expect(() => encodePropertySetStream([set([['name:' + 'a'.repeat(256), scalar(3, 0)]])])).toThrow('name');
    const encoded = encodePropertySetStream([set([['id:2', wide(31, 'Hi')]])]);
    const start = bytes(encoded).getUint32(44, true), second = bytes(encoded).getUint32(start + 20, true) + start;
    const unterminated = encoded.slice(); bytes(unterminated).setUint16(second + 12, 99, true);
    for (const input of [encoded.subarray(0, -1), patch(encoded, 44, 28), patch(encoded, start + 4, 0xffffffff),
      patch(encoded, start + 16, 1), patch(encoded, start + 20, 4), unterminated])
      expect(() => decodePropertySetStream(input)).toThrow(PropertyStorageError);
  });
  it('bounds malformed synthetic mutations without RangeError', () => {
    const encoded = encodePropertySetStream([set([['id:2', wide(31, 'Hello')], ['name:World', scalar(3, 7)]])]);
    for (let i = 0; i < 160; i++) {
      const candidate = encoded.slice(); candidate[(i * 31) % candidate.length]! ^= 1 << (i % 8);
      try { decodePropertySetStream(candidate); } catch (error) { expect(error).toBeInstanceOf(PropertyStorageError); }
    }
  });
});
