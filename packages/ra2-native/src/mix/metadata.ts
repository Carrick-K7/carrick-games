// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Carrick contributors. GPL v3 or later, WITHOUT ANY WARRANTY.
// Independent bounded data readers ported from inspect-original-mix.mjs rules.
// CSF reference: https://modenc2.markjfox.net/index.php?title=CSF_File_Format&oldid=3973
import { requireRange } from './reader.js';
import { filenameId } from './filename-id.js';
function check(ok: boolean, message: string): asserts ok { if (!ok) throw new Error(message); }
function ascii(bytes: Uint8Array, offset: number, length: number): string {
  requireRange(bytes.length, offset, length);
  let out = '';
  for (let i = offset; i < offset + length; i++) out += String.fromCharCode(bytes[i]!);
  return out;
}
export interface CsfLabel { readonly label: string; readonly value: string | undefined }
export interface CsfMetadata {
  readonly version: number; readonly labelCount: number; readonly stringCount: number;
  readonly languageField: number; readonly labels: readonly CsfLabel[];
}
/** Values are inert strings, not HTML. Last duplicate label and first pair win. */
export function readCsf(bytes: Uint8Array): CsfMetadata {
  check(bytes.length <= 8 * 1024 ** 2, 'CSF size limit'); requireRange(bytes.length, 0, 24);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  check(ascii(bytes, 0, 4) === ' FSC', 'CSF signature');
  const version = view.getUint32(4, true), count = view.getUint32(8, true), strings = view.getUint32(12, true);
  check(version === 3 && count <= 65535 && strings <= 65535, 'CSF version/count limit');
  const labels = new Map<string, CsfLabel>(); let p = 24, observed = 0;
  for (let i = 0; i < count; i++) {
    requireRange(bytes.length, p, 12); check(ascii(bytes, p, 4) === ' LBL', 'CSF label signature');
    const pairs = view.getUint32(p + 4, true), length = view.getUint32(p + 8, true); p += 12;
    check(pairs <= 32 && length > 0 && length <= 1024 && pairs <= strings - observed, 'CSF label limit');
    const label = ascii(bytes, p, length); p += length; check(/^[\x20-\x7e]+$/.test(label), 'CSF ASCII label');
    let value: string | undefined;
    for (let j = 0; j < pairs; j++) {
      requireRange(bytes.length, p, 8); const tag = ascii(bytes, p, 4), chars = view.getUint32(p + 4, true); p += 8;
      check((tag === ' RTS' || tag === 'WRTS') && chars <= 65536, 'CSF string limit'); requireRange(bytes.length, p, chars * 2);
      if (j === 0) {
        let text = '';
        for (let k = 0; k < chars; k++) text += String.fromCharCode(view.getUint16(p + k * 2, true) ^ 65535);
        value = text;
      }
      p += chars * 2;
      if (tag === 'WRTS') { requireRange(bytes.length, p, 4); const extra = view.getUint32(p, true); p += 4; requireRange(bytes.length, p, extra); p += extra; }
      observed++;
    }
    labels.set(label.toLowerCase(), Object.freeze({ label, value }));
  }
  check(p === bytes.length && observed === strings, 'CSF exact length/count mismatch');
  return Object.freeze({ version, labelCount: count, stringCount: strings, languageField: view.getUint32(20, true), labels: Object.freeze([...labels.values()]) });
}
export interface PktMap {
  readonly section: string; readonly description: string; readonly minPlayers?: number; readonly maxPlayers?: number;
  readonly candidates: readonly { readonly name: string; readonly id: number }[];
}
/** Classic [MultiMaps] listing; no file resolution or UI side effects. */
export function readPkt(bytes: Uint8Array): readonly PktMap[] {
  check(bytes.length <= 8 * 1024 ** 2 && !bytes.includes(0), 'PKT size/text limit');
  const text = ascii(bytes, 0, bytes.length), sections = new Map<string, Map<string, string>>();
  let current: Map<string, string> | undefined, lineCount = 0, entryCount = 0;
  for (const raw of text.split('\n')) {
    check(++lineCount <= 300000 && raw.length <= 65536, 'PKT line limit');
    const line = raw.trim(), section = /^\[([^\]\r\n]+)\]\s*(?:;.*)?$/.exec(line);
    if (section) {
      check(sections.size < 20000, 'PKT section limit');
      const name = section[1]!.toLowerCase(); current = sections.get(name) ?? new Map(); sections.set(name, current);
    } else if (current && line && !line.startsWith(';')) {
      const split = line.indexOf('=');
      if (split > 0) {
        check(++entryCount <= 100000, 'PKT entry limit');
        current.set(line.slice(0, split).trim().toLowerCase(), line.slice(split + 1).split(';')[0]!.trim());
      }
    }
  }
  const maps: PktMap[] = [];
  for (const section of sections.get('multimaps')?.values() ?? []) {
    check(maps.length < 4096, 'PKT map count limit');
    const fields = sections.get(section.toLowerCase());
    check(fields !== undefined, 'Missing PKT map section');
    const filenames = /\.(map|mpr)$/i.test(section) ? [section] : [`${section}.map`, `${section}.mpr`];
    const player = (key: string): number | undefined => {
      const value = fields.get(key); if (value === undefined) return undefined;
      check(/^[0-9]+$/.test(value) && Number(value) >= 1 && Number(value) <= 8, 'PKT player count'); return Number(value);
    };
    const minPlayers = player('minplayers'), maxPlayers = player('maxplayers');
    check(minPlayers === undefined || maxPlayers === undefined || minPlayers <= maxPlayers, 'PKT player range');
    maps.push(Object.freeze({ section, description: fields.get('description') ?? '', minPlayers, maxPlayers,
      candidates: Object.freeze(filenames.map(name => Object.freeze({ name, id: filenameId(name) }))) }));
  }
  return Object.freeze(maps);
}
