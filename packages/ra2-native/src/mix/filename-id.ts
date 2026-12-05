// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Carrick contributors; OpenRA/XCC format references in NOTICE.md.
// Ported from ../../tools/inspect-original-mix.mjs on 2026-11-01. No game imports.
export function filenameId(name: string, type: 'crc32' | 'classic' = 'crc32'): number {
  if (typeof name !== 'string' || !name.length || name.length > 255 || !/^[\x20-\x7e]+$/.test(name)
    || /[\\/:]/.test(name) || name === '.' || name === '..' || /[. ]$/.test(name)) throw new Error('Invalid ASCII filename');
  const s = name.toUpperCase(), padded = new Uint8Array(Math.ceil(s.length / 4) * 4);
  for (let i = 0; i < s.length; i++) padded[i] = s.charCodeAt(i);
  if (type === 'classic') {
    const view = new DataView(padded.buffer); let id = 0;
    for (let i = 0; i < padded.length; i += 4) id = ((((id << 1) | (id >>> 31)) >>> 0) + view.getUint32(i, true)) >>> 0;
    return id;
  }
  if (type !== 'crc32') throw new Error('Unknown filename hash algorithm');
  const rem = s.length % 4;
  if (rem) { padded[s.length] = rem; padded.fill(s.charCodeAt(s.length - rem), s.length + 1); }
  let crc = 0xffffffff;
  for (const byte of padded) {
    crc ^= byte;
    for (let n = 0; n < 8; n++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
