// SPDX-License-Identifier: GPL-3.0-or-later
/** Bounded MS-OLEPS simple property-set streams for the existing OLE shim types.
 * No JSON, no object/game serialization. Unsupported types/encodings fail closed.
 * Checked against MS-OLEPS 2.1, 2.2, 2.5, 2.7, 2.15–2.21, 2.23:
 * https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-oleps/6e65d6fa-6044-4e23-ae71-d65d1e3b1249
 * https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-oleps/f122b9d7-e5cf-4484-8466-83f6fd94b3cc
 * https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-oleps/e5484a83-3cc1-43a6-afcf-6558059fe36e
 */
import { WINDOWS_ACP, WindowsEncodingError, decodeWindowsBytes, encodeWindowsText } from './windowsEncoding.js';

export const PROPERTY_LIMITS = Object.freeze({ streamBytes: 2 * 1024 * 1024, totalBytes: 8 * 1024 * 1024, sets: 128, valueBytes: 1024 * 1024, properties: 4096, nameUnits: 255 });
export interface PropertyValue { type: number; data: number[] }
export interface PropertySetData {
  fmtid: Uint8Array;
  values: Map<string, PropertyValue>;
  names?: Map<number, string>;
  clsid?: Uint8Array;
  systemIdentifier?: number;
  version?: number;
}
export class PropertyStorageError extends Error {
  constructor(message: string, readonly unsupported = false) { super(`OLEPS: ${message}`); this.name = 'PropertyStorageError'; }
}
const need = (ok: unknown, message: string, unsupported = false): void => { if (!ok) throw new PropertyStorageError(message, unsupported); };
const align = (n: number) => Math.ceil(n / 4) * 4;
const widths = new Map([[0, 0], [1, 0], [2, 2], [3, 4], [4, 4], [5, 8], [10, 4], [11, 2], [16, 1], [17, 1], [18, 2], [19, 4], [20, 8], [21, 8], [64, 8], [72, 16]]);
const pointerTypes = [8, 30, 31, 72];
const alphabet = 'abcdefghijklmnopqrstuvwxyz012345';
export const propertyGuidKey = (guid: Uint8Array): string => [...guid].map(x => x.toString(16).padStart(2, '0')).join('');
const SUMMARY = 'e0859ff2f94f6810ab9108002b27b3d9';
const DOCSUMMARY = '02d5cdd59c2e1b10939708002b2cf9ae';
const USERDEFINED = '05d5cdd59c2e1b10939708002b2cf9ae';
const specialNames = new Map([[SUMMARY, 'SummaryInformation'], [DOCSUMMARY, 'DocumentSummaryInformation'], [USERDEFINED, 'DocumentSummaryInformation'],
  ['006f615654c1ce11855300aa00a1f95b', 'GlobalInfo'], ['0064615654c1ce11855300aa00a1f95b', 'ImageContents'], ['0065615654c1ce11855300aa00a1f95b', 'ImageInfo']]);
export function propertySetStreamName(fmtid: Uint8Array): string {
  need(fmtid instanceof Uint8Array && fmtid.length === 16, 'invalid FMTID');
  const special = specialNames.get(propertyGuidKey(fmtid));
  if (special) return `\u0005${special}`;
  // MS GUID packet bytes, least-significant bit first, groups of five; final two bits zero.
  let result = '\u0005';
  for (let bit = 0; bit < 130; bit += 5) {
    let value = 0;
    for (let j = 0; j < 5 && bit + j < 128; j++) value |= ((fmtid[(bit + j) >>> 3]! >>> ((bit + j) % 8)) & 1) << j;
    result += alphabet[value];
  }
  return result;
}
function validId(id: number): boolean { return Number.isInteger(id) && ((id >= 1 && id <= 0x80000000) || id === 0x80000003); }
function checkName(name: string): void { need(typeof name === 'string' && name.length > 0 && name.length <= PROPERTY_LIMITS.nameUnits && !name.includes('\0'), 'invalid property name'); }
function utf16(text: string): Uint8Array {
  const bytes = new Uint8Array(text.length * 2), view = new DataView(bytes.buffer);
  for (let i = 0; i < text.length; i++) view.setUint16(i * 2, text.charCodeAt(i), true);
  return bytes;
}
function fromUtf16(bytes: Uint8Array): string {
  need(bytes.length % 2 === 0, 'odd Unicode byte length');
  let text = '';
  for (let i = 0; i < bytes.length; i += 2) text += String.fromCharCode(bytes[i]! | bytes[i + 1]! << 8);
  return text;
}
function codePage(set: PropertySetData): number {
  const prop = set.values.get('id:1');
  if (prop) {
    need(prop.type === 2 && prop.data.length === 8, 'CodePage must be VT_I2');
    const cp = prop.data[0]! | prop.data[1]! << 8;
    need([1200, 1252, 65001, 950, 936].includes(cp), `unsupported CodePage ${cp}`, true);
    return cp;
  }
  // The actual shim reports GetACP=950. Never silently label arbitrary ANSI
  // bytes as UTF-8/1252. Unicode-only sets use Windows' Unicode CodePage.
  return [...set.values.values()].some(v => v.type === 30) ? 950 : 1200;
}
function encodeText(text: string, cp: number): Uint8Array {
  if (cp === 1200) return utf16(text);
  try {
    const result = encodeWindowsText(text, cp, cp === 65001 ? 0x80 : 0x400);
    need(!result.usedDefaultChar, `lossless Unicode-to-CodePage ${cp} conversion unsupported`, true);
    return result.bytes;
  } catch (error) {
    if (error instanceof WindowsEncodingError) throw new PropertyStorageError(`CodePage ${cp} conversion error ${error.code}`, true);
    throw error;
  }
}
function decodeText(bytes: Uint8Array, cp: number): string {
  if (cp === 1200) return fromUtf16(bytes);
  try { return decodeWindowsBytes(bytes, cp, 8); }
  catch (error) {
    if (error instanceof WindowsEncodingError) throw new PropertyStorageError(`CodePage ${cp} conversion error ${error.code}`, true);
    throw error;
  }
}
function terminated(bytes: Uint8Array, width: number): void {
  need(bytes.length >= width && bytes.length % width === 0 && bytes.subarray(-width).every(x => x === 0), 'unterminated property string');
}
function scalar(type: number, value: number): PropertyValue {
  const bytes = new Uint8Array(8); new DataView(bytes.buffer).setUint32(0, value, true); return { type, data: [...bytes] };
}
/** Resolve names through a real numeric property identifier/dictionary, including legacy name keys. */
export function resolvePropertyKey(set: PropertySetData, key: string, create = false, firstId = 2): string | undefined {
  if (/^id:\d+$/.test(key)) return validId(Number(key.slice(3))) ? key : undefined;
  if (!key.startsWith('name:')) return undefined;
  const name = key.slice(5); checkName(name);
  for (const [id, existing] of set.names ?? []) if (existing.toUpperCase() === name.toUpperCase()) return `id:${id}`;
  if (set.values.has(key)) return key; // former private-container model
  if (!create) return undefined;
  need(Number.isInteger(firstId) && firstId >= 2 && firstId <= 0x7fffffff, 'invalid named-property first ID');
  let id = firstId;
  while (set.values.has(`id:${id}`) || set.names?.has(id)) { id++; need(id <= 0x7fffffff, 'property IDs exhausted'); }
  (set.names ??= new Map()).set(id, name);
  return `id:${id}`;
}
function normalizeSet(input: PropertySetData): PropertySetData {
  need(input.values instanceof Map && input.values.size <= PROPERTY_LIMITS.properties, 'property count limit');
  need(!input.names || (input.names instanceof Map && input.names.size <= PROPERTY_LIMITS.properties), 'dictionary count limit');
  const set: PropertySetData = { ...input, values: new Map(input.values), names: new Map(input.names) };
  for (const [key, value] of [...set.values]) {
    if (key.startsWith('name:')) {
      set.values.delete(key);
      const id = resolvePropertyKey(set, key, true)!;
      need(!set.values.has(id), 'duplicate named value'); set.values.set(id, value);
    } else need(/^id:\d+$/.test(key) && validId(Number(key.slice(3))) && key === `id:${Number(key.slice(3))}`, 'invalid property identifier');
  }
  need((set.names?.size ?? 0) <= PROPERTY_LIMITS.properties, 'dictionary count limit');
  const names = new Set<string>();
  for (const [id, name] of set.names ?? []) {
    checkName(name); need(id >= 2 && id <= 0x7fffffff && Number.isInteger(id), 'invalid dictionary identifier');
    need(!names.has(name.toUpperCase()), 'duplicate dictionary name'); names.add(name.toUpperCase());
  }
  const cp = codePage(set);
  if (!set.values.has('id:1')) set.values.set('id:1', scalar(2, cp));
  need(set.values.size <= PROPERTY_LIMITS.properties, 'property count including CodePage limit');
  return set;
}
function encodeValue(value: PropertyValue, cp: number): Uint8Array {
  need(Number.isInteger(value.type) && Array.isArray(value.data) && value.data.length <= PROPERTY_LIMITS.valueBytes &&
    value.data.every(x => Number.isInteger(x) && x >= 0 && x <= 255), 'invalid variant bytes');
  const type = value.type, raw = Uint8Array.from(value.data);
  let payload: Uint8Array;
  if (widths.has(type)) {
    const width = widths.get(type)!;
    need(raw.length === (pointerTypes.includes(type) ? width : 8), 'invalid scalar/CLSID size');
    if (type === 11) need((raw[0] === 0 && raw[1] === 0) || (raw[0] === 255 && raw[1] === 255), 'invalid VARIANT_BOOL');
    payload = new Uint8Array(align(width)); payload.set(raw.subarray(0, width));
  } else if (type === 8 || type === 30 || type === 31) {
    terminated(raw, type === 30 ? 1 : 2);
    let textBytes: Uint8Array = raw;
    if (type === 8) textBytes = encodeText(fromUtf16(raw), cp);
    if (type === 30 && cp === 1200) {
      const text = decodeText(raw, WINDOWS_ACP);
      // A Unicode property set cannot preserve alternative byte encodings of
      // the same character. Reject those rather than silently normalizing bytes.
      const check = encodeText(text, WINDOWS_ACP);
      need(check.length === raw.length && check.every((byte, i) => byte === raw[i]), 'LPSTR ACP conversion would change bytes', true);
      textBytes = utf16(text);
    }
    payload = new Uint8Array(4 + align(textBytes.length));
    new DataView(payload.buffer).setUint32(0, type === 31 ? textBytes.length / 2 : textBytes.length, true);
    payload.set(textBytes, 4);
  } else throw new PropertyStorageError(`unsupported VARTYPE ${type}`, true);
  const result = new Uint8Array(4 + payload.length);
  new DataView(result.buffer).setUint16(0, type, true); result.set(payload, 4); return result;
}
function encodeSection(set: PropertySetData): Uint8Array {
  const cp = codePage(set), packets: Array<[number, Uint8Array]> = [];
  if (set.names?.size) {
    const parts: Uint8Array[] = [];
    let size = 4;
    for (const [id, name] of set.names) {
      const bytes = encodeText(`${name}\0`, cp), part = new Uint8Array(8 + (cp === 1200 ? align(bytes.length) : bytes.length));
      const v = new DataView(part.buffer); v.setUint32(0, id, true); v.setUint32(4, cp === 1200 ? bytes.length / 2 : bytes.length, true);
      part.set(bytes, 8); parts.push(part); size += part.length;
    }
    need(size <= PROPERTY_LIMITS.streamBytes, 'dictionary size limit');
    const dictionary = new Uint8Array(align(size)); new DataView(dictionary.buffer).setUint32(0, parts.length, true);
    let cursor = 4; for (const part of parts) { dictionary.set(part, cursor); cursor += part.length; }
    packets.push([0, dictionary]);
  }
  let payloadBytes = 0;
  for (const [key, value] of set.values) {
    const id = Number(key.slice(3));
    if (id === 0x80000003) need(value.type === 19 && value.data.slice(0, 4).every(x => x === 0), 'case-sensitive Behavior unsupported', true);
    if (id === 0x80000000) need(value.type === 19, 'Locale must be VT_UI4');
    const packet = encodeValue(value, cp); payloadBytes += packet.length;
    need(payloadBytes <= PROPERTY_LIMITS.streamBytes, 'property set size limit'); packets.push([id, packet]);
  }
  packets.sort((a, b) => a[0] - b[0]);
  const size = 8 + packets.length * 8 + packets.reduce((sum, entry) => sum + entry[1].length, 0);
  need(size <= PROPERTY_LIMITS.streamBytes, 'property set size limit');
  const bytes = new Uint8Array(size), view = new DataView(bytes.buffer);
  view.setUint32(0, size, true); view.setUint32(4, packets.length, true);
  let cursor = 8 + packets.length * 8;
  packets.forEach(([id, packet], i) => { view.setUint32(8 + i * 8, id, true); view.setUint32(12 + i * 8, cursor, true); bytes.set(packet, cursor); cursor += packet.length; });
  return bytes;
}
export function encodePropertySetStream(input: PropertySetData[]): Uint8Array {
  need(input.length === 1 || input.length === 2, 'one or two property sets required');
  const sets = input.map(normalizeSet);
  if (sets.length === 2) need(propertyGuidKey(sets[0]!.fmtid) === DOCSUMMARY && propertyGuidKey(sets[1]!.fmtid) === USERDEFINED, 'invalid paired property sets');
  const first = sets[0]!, clsid = first.clsid ?? new Uint8Array(16), system = first.systemIdentifier ?? 0x00020006;
  need(clsid.length === 16 && Number.isInteger(system) && system >= 0 && system <= 0xffffffff, 'invalid header metadata');
  let version = first.version ?? 0;
  for (const set of sets) {
    need(set.fmtid.length === 16, 'invalid FMTID');
    need(propertyGuidKey(set.clsid ?? new Uint8Array(16)) === propertyGuidKey(clsid) && (set.systemIdentifier ?? 0x00020006) === system, 'paired header metadata conflict', true);
    if ([...set.values.values()].some(value => value.type === 16) || set.values.has('id:2147483651') || set.version === 1) version = 1;
  }
  need(version === 0 || version === 1, 'unsupported property version', true);
  const sections = sets.map(encodeSection), headerSize = 28 + 20 * sets.length, size = headerSize + sections.reduce((n, bytes) => n + bytes.length, 0);
  need(size <= PROPERTY_LIMITS.streamBytes, 'property stream size limit');
  const bytes = new Uint8Array(size), view = new DataView(bytes.buffer);
  view.setUint16(0, 0xfffe, true); view.setUint16(2, version, true); view.setUint32(4, system, true); bytes.set(clsid, 8); view.setUint32(24, sets.length, true);
  let offset = headerSize;
  sets.forEach((set, i) => { bytes.set(set.fmtid, 28 + i * 20); view.setUint32(44 + i * 20, offset, true); bytes.set(sections[i]!, offset); offset += sections[i]!.length; });
  return bytes;
}
export function encodePropertySets(sets: Iterable<PropertySetData>): Map<string, Uint8Array> {
  const groups = new Map<string, PropertySetData[]>();
  let count = 0;
  for (const set of sets) {
    need(++count <= PROPERTY_LIMITS.sets, 'property set count limit');
    const name = propertySetStreamName(set.fmtid), group = groups.get(name) ?? [];
    need(!group.some(item => propertyGuidKey(item.fmtid) === propertyGuidKey(set.fmtid)), 'duplicate FMTID');
    group.push(set); groups.set(name, group);
  }
  const result = new Map<string, Uint8Array>();
  let total = 0;
  for (const [name, group] of groups) {
    group.sort((a, b) => propertyGuidKey(a.fmtid).localeCompare(propertyGuidKey(b.fmtid)));
    const bytes = encodePropertySetStream(group); total += bytes.length;
    need(total <= PROPERTY_LIMITS.totalBytes, 'aggregate property byte limit'); result.set(name, bytes);
  }
  return result;
}

export function decodePropertySetStream(bytes: Uint8Array): PropertySetData[] {
  need(bytes instanceof Uint8Array && bytes.length >= 48 && bytes.length <= PROPERTY_LIMITS.streamBytes, 'property stream size');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const range = (offset: number, size: number, end = bytes.length) => need(Number.isInteger(offset) && offset >= 0 && size >= 0 && offset + size <= end, 'property range out of bounds');
  const u16 = (offset: number) => { range(offset, 2); return view.getUint16(offset, true); };
  const u32 = (offset: number) => { range(offset, 4); return view.getUint32(offset, true); };
  const zero = (start: number, end: number) => need(bytes.subarray(start, end).every(x => x === 0), 'nonzero padding');
  const version = u16(2), count = u32(24);
  need(u16(0) === 0xfffe && version <= 1, 'unsupported property stream header', true);
  need(count === 1 || count === 2, 'property set count'); range(0, 28 + count * 20);
  const sets: PropertySetData[] = [];
  let previousEnd = 28 + count * 20;
  for (let sectionIndex = 0; sectionIndex < count; sectionIndex++) {
    const fmtid = bytes.slice(28 + sectionIndex * 20, 44 + sectionIndex * 20), start = u32(44 + sectionIndex * 20);
    need(start % 4 === 0 && start >= previousEnd, 'overlapping/unaligned property set'); zero(previousEnd, start);
    range(start, 8); const size = u32(start), n = u32(start + 4), end = start + size;
    need(n > 0 && n <= PROPERTY_LIMITS.properties + 1 && size % 4 === 0, 'property count/size limit'); range(start, size); range(start + 8, n * 8, end);
    const table: Array<{ id: number; offset: number; end: number }> = [], identifiers = new Set<number>();
    for (let i = 0; i < n; i++) {
      const id = u32(start + 8 + i * 8), offset = start + u32(start + 12 + i * 8);
      need((id === 0 || validId(id)) && !identifiers.has(id), 'duplicate/invalid property identifier'); identifiers.add(id);
      need(offset % 4 === 0 && offset >= start + 8 + n * 8 && offset < end && (!i || offset > table[i - 1]!.offset), 'invalid property offset/order');
      table.push({ id, offset, end }); if (i) table[i - 1]!.end = offset;
    }
    zero(start + 8 + n * 8, table[0]!.offset);
    const code = table.find(item => item.id === 1); need(code && code.end - code.offset >= 8, 'missing CodePage');
    need(u32(code!.offset) === 2, 'CodePage must be VT_I2'); const cp = u16(code!.offset + 4);
    need([1200, 1252, 65001, 950, 936].includes(cp), `unsupported CodePage ${cp}`, true);
    const set: PropertySetData = { fmtid, values: new Map(), names: new Map(), clsid: bytes.slice(8, 24), systemIdentifier: u32(4), version };
    for (const item of table) {
      const { id, offset, end: limit } = item;
      if (id === 0) {
        range(offset, 4, limit); const names = u32(offset); need(names <= PROPERTY_LIMITS.properties, 'dictionary count limit');
        let cursor = offset + 4; const uniqueNames = new Set<string>();
        for (let i = 0; i < names; i++) {
          range(cursor, 8, limit); const property = u32(cursor), length = u32(cursor + 4), byteLength = length * (cp === 1200 ? 2 : 1); cursor += 8;
          need(property >= 2 && property <= 0x7fffffff && !set.names!.has(property) && length <= PROPERTY_LIMITS.nameUnits * 4 + 1, 'dictionary identifier/length');
          range(cursor, byteLength, limit); const raw = bytes.subarray(cursor, cursor + byteLength); terminated(raw, cp === 1200 ? 2 : 1);
          const name = decodeText(raw, cp).slice(0, -1); checkName(name);
          need(!uniqueNames.has(name.toUpperCase()), 'duplicate dictionary name'); uniqueNames.add(name.toUpperCase()); set.names!.set(property, name);
          cursor += byteLength;
          if (cp === 1200) { range(cursor, align(cursor) - cursor, limit); zero(cursor, align(cursor)); cursor = align(cursor); }
        }
        zero(cursor, limit); continue;
      }
      range(offset, 4, limit); const type = u16(offset); need(u16(offset + 2) === 0, 'nonzero type padding');
      let raw: Uint8Array, consumed: number;
      if (widths.has(type)) {
        const width = widths.get(type)!; range(offset + 4, align(width), limit);
        raw = new Uint8Array(type === 72 ? 16 : 8); raw.set(bytes.subarray(offset + 4, offset + 4 + width)); consumed = 4 + align(width);
        zero(offset + 4 + width, offset + consumed);
        if (type === 11) need((raw[0] === 0 && raw[1] === 0) || (raw[0] === 255 && raw[1] === 255), 'invalid VARIANT_BOOL');
      } else if (type === 8 || type === 30 || type === 31) {
        range(offset + 4, 4, limit); const length = u32(offset + 4), byteLength = length * (type === 31 ? 2 : 1);
        need(byteLength <= PROPERTY_LIMITS.valueBytes, 'value byte limit'); range(offset + 8, align(byteLength), limit);
        const data = bytes.subarray(offset + 8, offset + 8 + byteLength);
        if (byteLength) terminated(data, type === 31 || cp === 1200 ? 2 : 1);
        raw = byteLength ? data.slice() : new Uint8Array(type === 30 ? 1 : 2);
        if (type === 8) raw = byteLength ? utf16(decodeText(data, cp)) : new Uint8Array(2);
        if (type === 30 && cp === 1200 && byteLength) {
          raw = encodeText(fromUtf16(data), WINDOWS_ACP);
        }
        consumed = 8 + align(byteLength); zero(offset + 8 + byteLength, offset + consumed);
      } else throw new PropertyStorageError(`unsupported VARTYPE ${type}`, true);
      need(raw.length <= PROPERTY_LIMITS.valueBytes, 'decoded value byte limit');
      zero(offset + consumed, limit); set.values.set(`id:${id}`, { type, data: [...raw] });
      need(type !== 16 || version === 1, 'VT_I1 requires version 1');
    }
    // Validate special properties and dictionary rules with the same profile,
    // but do not re-encode raw LPSTR bytes or replace unknown information.
    const behavior = set.values.get('id:2147483651');
    if (behavior) need(version === 1 && behavior.type === 19 && behavior.data.slice(0, 4).every(x => x === 0), 'case-sensitive Behavior unsupported', true);
    const locale = set.values.get('id:2147483648'); if (locale) need(locale.type === 19, 'Locale must be VT_UI4');
    sets.push(set); previousEnd = end;
  }
  zero(previousEnd, bytes.length);
  if (sets.length === 2) need(propertyGuidKey(sets[0]!.fmtid) === DOCSUMMARY && propertyGuidKey(sets[1]!.fmtid) === USERDEFINED, 'invalid paired FMTIDs');
  return sets;
}
