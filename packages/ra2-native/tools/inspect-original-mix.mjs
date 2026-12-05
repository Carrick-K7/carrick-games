#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Carrick contributors.
// Format references: Olaf van der Spek, http://xhp.xwis.net/documents/MIX_Format.html
// (GPL-2.0-or-later), and The OpenRA Developers and Contributors (GPL-3.0-or-later).
// The RSA public-format transform, MIX layout, filename hashes and local database
// layout follow those references. This is a small independent Node implementation,
// not a game-to-game/runtime import. No proprietary game bytes are embedded here.
// Usage: node --openssl-legacy-provider packages/ra2-native/tools/inspect-original-mix.mjs
//   --source-dir /private/extracted --inventory /private/installation-inventory.json
//   --out /private/NEW-output-directory [--map-title 'Isle of War (2)']
// Outputs original INI/MAP bytes: keep the entire output PRIVATE, outside the repo.
// Only static data is read; no original executable/DLL, service or installer runs.

import { constants } from 'node:fs';
import { open, realpath, lstat, readdir, mkdir, writeFile } from 'node:fs/promises';
import { createHash, createDecipheriv, getCiphers } from 'node:crypto';
import { basename, dirname, resolve, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const FORMAT_PROVENANCE = Object.freeze({
  revision: '9636b63eaee62fcb60ef2e896e7985bdf2f1ee68',
  base: 'https://raw.githubusercontent.com/OpenRA/OpenRA/9636b63eaee62fcb60ef2e896e7985bdf2f1ee68/',
  license: 'GPL-3.0-or-later',
  files: {
    'OpenRA.Mods.Cnc/FileSystem/MixFile.cs': '661705808fcad525ef940ee315cd1de0652a7051ddc272ba6bac62db72a87ddb',
    'OpenRA.Mods.Cnc/FileSystem/PackageEntry.cs': 'e3ec4e716b4c6bf3feaef0bbbf1385d6f6521f65cb53fff1501bd02480107fd2',
    'OpenRA.Mods.Cnc/FileFormats/BlowfishKeyProvider.cs': '2505dbea6d11933d9bf73f809b31123c13c122195ae2d892cb2a25859f0eda07',
    'OpenRA.Mods.Cnc/FileFormats/Blowfish.cs': '1dd9a45e8875398e17bb9cb6078b7b962c0f73fe2f95c22d8270969da7ffa4cc',
    'OpenRA.Mods.Cnc/FileFormats/XccLocalDatabase.cs': 'e068aaeab6b1c2d2e3f92ed65fe884684eae1fdf5ad29f520a125c5ece586596',
  },
  changes: 'BigInt modular exponentiation replaces C multiword arithmetic; builtin OpenSSL implements Blowfish; strict bounds, no-follow reads, exclusive private output and byte-level provenance added.',
});
const LIMITS = Object.freeze({ archiveBytes: 512 * 1024 * 1024, textBytes: 8 * 1024 * 1024,
  entries: 65535, archives: 256, totalEntries: 300000, depth: 8, scannedBytes: 2 * 1024 ** 3,
  outputBytes: 64 * 1024 * 1024, sections: 20000, lines: 300000, lineBytes: 65536 });
const TARGET_INIS = ['rules.ini', 'art.ini', 'battle.ini', 'mapsel.ini', 'missions.pkt', 'mpmodes.ini', 'mpbattle.ini', 'mpfreeforall.ini'];
const KNOWN_NAMES = [...TARGET_INIS, 'ra2.csf', 'local.mix', 'generic.mix', 'cache.mix',
  'conquer.mix', 'localmd.mix', 'local mix database.dat', 'temperat.mix', 'snow.mix', 'urban.mix',
  'isotemp.mix', 'isosnow.mix', 'isourb.mix', 'tem.mix', 'sno.mix', 'urb.mix', 'cameo.mix'];
const DETAIL_SECTIONS = new Set(['basic', 'map', 'houses', 'countries', 'units', 'structures',
  'triggers', 'tags', 'victory', 'multiplayer', 'waypoints', 'infantry', 'aircraft', 'events',
  'actions', 'teamtypes', 'taskforces', 'scripts', 'digest', 'header', 'specialflags', 'multiplayerdialogsettings']);
const sha = (b) => createHash('sha256').update(b).digest('hex');
const hexId = (id) => id.toString(16).padStart(8, '0');
function check(ok, message) { if (!ok) throw new Error(message); }
function range(b, offset, length) {
  check(Number.isSafeInteger(offset) && Number.isSafeInteger(length) && offset >= 0 && length >= 0
    && offset <= b.length && length <= b.length - offset, `Out of bounds: ${offset}+${length}/${b.length}`);
}
function safeName(s) {
  check(typeof s === 'string' && s.length > 0 && s.length <= 255 && /^[\x20-\x7e]+$/.test(s), 'Invalid ASCII filename');
  check(!/[\\/:]/.test(s) && s !== '.' && s !== '..' && !/[. ]$/.test(s), `Unsafe filename: ${s}`);
  return s;
}
export function filenameId(name, type = 'crc32') {
  safeName(name);
  const s = Buffer.from(name.toUpperCase(), 'ascii');
  const padded = Buffer.alloc(Math.ceil(s.length / 4) * 4);
  s.copy(padded);
  if (type === 'classic') {
    let id = 0;
    for (let i = 0; i < padded.length; i += 4) id = ((((id << 1) | (id >>> 31)) >>> 0) + padded.readUInt32LE(i)) >>> 0;
    return id;
  }
  check(type === 'crc32', 'Unknown filename hash algorithm');
  const rem = s.length % 4;
  if (rem) { padded[s.length] = rem; padded.fill(s[s.length - rem], s.length + 1); }
  let crc = 0xffffffff;
  for (const byte of padded) {
    crc ^= byte;
    for (let n = 0; n < 8; n++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function modPow(base, exponent, modulus) {
  let out = 1n;
  for (base %= modulus; exponent; exponent >>= 1n, base = base * base % modulus) {
    if (exponent & 1n) out = out * base % modulus;
  }
  return out;
}
export function decodeMixKey(keySource) {
  check(keySource.length === 80, 'MIX key source must be 80 bytes');
  // Public archive-format constant, NOT a game entitlement/license key.
  const der = Buffer.from('AihRvNoIbTn85FZRYNZRcT+i6KpU+maCsEqr3Q5q+LDB5tH7Tz2qQ38V', 'base64');
  check(der[0] === 2 && der[1] === 40 && der.length === 42, 'Invalid format modulus');
  const modulus = BigInt(`0x${der.subarray(2).toString('hex')}`);
  const plainBlockBytes = Math.floor((modulus.toString(2).length - 2) / 8);
  check(plainBlockBytes === 39, 'Unexpected RSA format block size');
  const result = Buffer.alloc(78);
  for (let block = 0; block < 2; block++) {
    const input = keySource.subarray(block * 40, (block + 1) * 40);
    const value = BigInt(`0x${Buffer.from(input).reverse().toString('hex')}`);
    let plain = modPow(value, 65537n, modulus);
    for (let i = 0; i < 39; i++, plain >>= 8n) result[block * 39 + i] = Number(plain & 255n);
  }
  return result.subarray(0, 56);
}
function decryptHeader(bytes, key) {
  check(getCiphers().includes('bf-ecb'), 'Encrypted MIX requires node --openssl-legacy-provider (no external package)');
  check(bytes.length % 8 === 0, 'Blowfish block alignment');
  const cipher = createDecipheriv('bf-ecb', key, null);
  cipher.setAutoPadding(false);
  return Buffer.concat([cipher.update(bytes), cipher.final()]);
}
export function parseMix(bytes) {
  check(Buffer.isBuffer(bytes) && bytes.length <= LIMITS.archiveBytes, 'Archive size/type limit');
  range(bytes, 0, 6);
  let flags = 0, header = bytes, headerOffset = 0, dataOffset;
  const emptyClassic = bytes.length === 6 && bytes.readUInt16LE(0) === 0 && bytes.readUInt32LE(2) === 0;
  if (bytes.readUInt16LE(0) === 0 && !emptyClassic) {
    flags = bytes.readUInt32LE(0);
    check((flags & ~0x30000) === 0, 'Unknown MIX flags');
    headerOffset = 4;
  }
  if (flags & 0x20000) {
    range(bytes, 4, 88);
    const key = decodeMixKey(bytes.subarray(4, 84));
    const count = decryptHeader(bytes.subarray(84, 92), key).readUInt16LE(0);
    check(count <= LIMITS.entries, 'Entry count limit');
    const encryptedBytes = Math.ceil((6 + count * 12) / 8) * 8;
    range(bytes, 84, encryptedBytes);
    header = decryptHeader(bytes.subarray(84, 84 + encryptedBytes), key);
    headerOffset = 0;
    dataOffset = 84 + encryptedBytes;
  }
  range(header, headerOffset, 6);
  const count = header.readUInt16LE(headerOffset), dataBytes = header.readUInt32LE(headerOffset + 2);
  check(count <= LIMITS.entries, 'Entry count limit');
  range(header, headerOffset + 6, count * 12);
  dataOffset ??= headerOffset + 6 + count * 12;
  range(bytes, dataOffset, dataBytes);
  const checksumBytes = flags & 0x10000 ? 20 : 0;
  check(dataOffset + dataBytes + checksumBytes === bytes.length, 'MIX exact declared body/trailer length mismatch');
  const entries = [], ids = new Set();
  for (let i = 0; i < count; i++) {
    const p = headerOffset + 6 + i * 12;
    const id = header.readUInt32LE(p), offset = header.readUInt32LE(p + 4), size = header.readUInt32LE(p + 8);
    check(offset <= dataBytes && size <= dataBytes - offset, 'Entry exceeds MIX body');
    check(!ids.has(id), `Duplicate MIX ID ${hexId(id)}`); ids.add(id);
    entries.push({ id, idHex: hexId(id), relativeOffset: offset, offset: dataOffset + offset, bytes: size });
  }
  const sorted = entries.filter(e => e.bytes).toSorted((a, b) => a.offset - b.offset || a.bytes - b.bytes);
  for (let i = 1; i < sorted.length; i++) {
    const a = sorted[i - 1], b = sorted[i];
    check(b.offset >= a.offset + a.bytes || (b.offset === a.offset && b.bytes === a.bytes), 'Partially overlapping entries');
  }
  return { flags, encrypted: Boolean(flags & 0x20000), count, dataOffset, dataBytes,
    checksum: checksumBytes ? { status: 'present-unverified', bytes: 20, hex: bytes.subarray(-20).toString('hex') } : { status: 'absent' }, entries };
}
function localDatabase(bytes) {
  range(bytes, 0, 52);
  check(bytes.subarray(0, 24).toString('ascii') === 'XCC by Olaf van der Spek', 'Invalid local database signature');
  check(bytes.readUInt32LE(32) === bytes.length, 'Local database length mismatch');
  const count = bytes.readUInt32LE(48);
  check(count <= LIMITS.entries, 'Local database count limit');
  let p = 52; const names = [];
  for (let i = 0; i < count; i++) {
    const end = bytes.indexOf(0, p);
    check(end >= p && end - p <= 255, 'Unterminated/oversized database filename');
    names.push(safeName(bytes.subarray(p, end).toString('latin1'))); p = end + 1;
  }
  check(p === bytes.length, 'Local database trailing data');
  return names;
}
export function inspectIni(bytes) {
  check(bytes.length <= LIMITS.textBytes && !bytes.includes(0), 'Not bounded INI text');
  const text = bytes.toString('latin1'); // 1:1 byte positions; this is NOT a language/version assertion.
  const sections = []; let current, position = 0, line = 0;
  for (const raw of text.split(/(?<=\n)/)) {
    check(++line <= LIMITS.lines && raw.length <= LIMITS.lineBytes, 'INI line limit');
    const s = raw.trim();
    const match = /^\[([^\]\r\n]+)\]\s*(?:;.*)?$/.exec(s);
    if (match) {
      check(sections.length < LIMITS.sections, 'INI section limit');
      if (current) current.end = position;
      current = { name: match[1], start: position, line, end: bytes.length, entries: [] };
      sections.push(current);
    } else if (current && s && !s.startsWith(';')) {
      const i = s.indexOf('=');
      if (i > 0) current.entries.push({ key: s.slice(0, i).trim(), value: s.slice(i + 1).split(';')[0].trim(), line });
    }
    position += raw.length;
  }
  const get = (name) => sections.filter(s => s.name.toLowerCase() === name.toLowerCase());
  return { sections, get, summary: sections.map(s => ({ name: s.name, line: s.line, byteOffset: s.start,
    bytes: s.end - s.start, sha256: sha(bytes.subarray(s.start, s.end)), entryCount: s.entries.length,
    ...(DETAIL_SECTIONS.has(s.name.toLowerCase()) ? { entries: s.entries } : {}) })) };
}
// CSF protocol reference (no external code imported):
// https://modenc2.markjfox.net/index.php?title=CSF_File_Format&oldid=3973
export function inspectCsf(bytes) {
  check(bytes.length <= LIMITS.textBytes, 'CSF size limit'); range(bytes, 0, 24);
  check(bytes.subarray(0, 4).toString('ascii') === ' FSC', 'CSF signature');
  const version = bytes.readUInt32LE(4), count = bytes.readUInt32LE(8), strings = bytes.readUInt32LE(12);
  check(version === 3 && count <= LIMITS.entries && strings <= LIMITS.entries, 'CSF format/count limit');
  const labels = new Map(); let p = 24, observedStrings = 0;
  for (let i = 0; i < count; i++) {
    range(bytes, p, 12); check(bytes.subarray(p, p + 4).toString('ascii') === ' LBL', 'CSF label signature');
    const pairs = bytes.readUInt32LE(p + 4), length = bytes.readUInt32LE(p + 8); p += 12;
    check(pairs <= 32 && length <= 1024, 'CSF label limit'); range(bytes, p, length);
    const label = bytes.subarray(p, p + length).toString('latin1'); p += length;
    check(/^[\x20-\x7e]+$/.test(label), 'CSF non-ASCII label');
    let value;
    for (let j = 0; j < pairs; j++) {
      range(bytes, p, 8); const tag = bytes.subarray(p, p + 4).toString('ascii'), chars = bytes.readUInt32LE(p + 4); p += 8;
      check((tag === ' RTS' || tag === 'WRTS') && chars <= LIMITS.lineBytes, 'CSF string format/limit'); range(bytes, p, chars * 2);
      if (j === 0) value = Buffer.from(bytes.subarray(p, p + chars * 2)).map(v => v ^ 255).toString('utf16le');
      p += chars * 2;
      if (tag === 'WRTS') { range(bytes, p, 4); const extra = bytes.readUInt32LE(p); p += 4; range(bytes, p, extra); p += extra; }
      observedStrings++;
    }
    labels.set(label.toLowerCase(), { label, value }); // Last label wins, first value pair used by the format.
  }
  check(p === bytes.length && observedStrings === strings, 'CSF exact length/string count mismatch');
  return { version, labelCount: count, stringCount: strings, languageField: bytes.readUInt32LE(20), labels };
}
function getValues(ini, name) { return Object.fromEntries(ini.get(name).flatMap(s => s.entries.map(e => [e.key, e.value]))); }
function normalizeTitle(s) { return s.toLowerCase().replace(/\s*\(\d+(?:-\d+)?\)\s*$/, '').trim(); }
function inside(root, path) { const r = relative(root, path); return r === '' || (!r.startsWith(`..${sep}`) && r !== '..' && !r.startsWith(sep)); }
async function checkedRead(path, maxBytes = LIMITS.archiveBytes) {
  const s = await lstat(path);
  check(s.isFile() && !s.isSymbolicLink() && s.size <= maxBytes, `Not a bounded regular file: ${path}`);
  const f = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = await f.stat();
    check(stat.isFile() && stat.size <= maxBytes && stat.ino === s.ino && stat.dev === s.dev, 'Source changed before open');
    const bytes = Buffer.alloc(stat.size);
    let offset = 0;
    while (offset < bytes.length) {
      const { bytesRead } = await f.read(bytes, offset, bytes.length - offset, offset);
      check(bytesRead > 0, 'Unexpected source EOF'); offset += bytesRead;
    }
    const after = await f.stat();
    check(after.size === stat.size && after.mtimeMs === stat.mtimeMs && after.ctimeMs === stat.ctimeMs, 'Source changed during read');
    return { bytes, identity: { bytes: bytes.length, sha256: sha(bytes), inode: stat.ino, device: stat.dev, mtimeMs: stat.mtimeMs, ctimeMs: stat.ctimeMs } };
  } finally { await f.close(); }
}
export async function inspectOriginalMix({ sourceDir, inventoryPath, outputDir, mapTitle = 'Isle of War (2)' }) {
  const source = await realpath(sourceDir), repository = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
  const output = resolve(outputDir), parent = await realpath(dirname(output));
  check(parent === dirname(output), 'Output parent must be canonical and contain no symlink');
  check(!inside(repository, output) && !inside(source, output) && !inside(output, source), 'Output must be outside repository and source tree');
  const inv = await checkedRead(inventoryPath, LIMITS.textBytes);
  const inventory = JSON.parse(inv.bytes.toString('utf8'));
  check(Array.isArray(inventory.files), 'Expected installation inventory files');
  const entries = await readdir(source, { withFileTypes: true });
  const roots = entries.filter(e => /\.mix$/i.test(e.name) || e.name === 'xwis.cache' || e.name === 'game.exe')
    .map(e => safeName(e.name)).sort();
  check(roots.length > 0 && roots.length <= 128, 'Source count limit');
  for (const name of roots) {
    const records = inventory.files.filter(e => e.path === name);
    check(records.length === 1 && /^[a-f0-9]{64}$/.test(records[0].sha256), `Missing/ambiguous inventory: ${name}`);
  }
  await mkdir(output, { mode: 0o700 }); // Exclusive: EEXIST is an error, even for an empty directory.
  const report = { schemaVersion: 1, createdAt: new Date().toISOString(), status: 'in-progress',
    scope: 'Static original data inspection only; private extracted bytes; no source modification, executable run, peaceful rules or gameplay claim.',
    source, output, inventory: { path: resolve(inventoryPath), ...inv.identity }, tool: { path: fileURLToPath(import.meta.url),
      sha256: sha((await checkedRead(fileURLToPath(import.meta.url), LIMITS.textBytes)).bytes), node: process.version, openssl: process.versions.openssl },
    formatProvenance: FORMAT_PROVENANCE, limits: LIMITS, mapTitle, sources: [], archives: [], maps: [],
    catalogs: [], localizationSources: [], extracted: [], warnings: [] };
  const localizations = [], deferredMaps = [];
  let totalEntries = 0, scannedBytes = 0, outputBytes = 0;
  const mkdirs = new Set([output]);
  async function emit(pathParts, bytes) {
    pathParts.forEach(safeName);
    const path = resolve(output, ...pathParts);
    check(inside(output, path) && path !== output, 'Unsafe output traversal');
    outputBytes += bytes.length;
    check(outputBytes <= LIMITS.outputBytes, 'Output byte limit');
    let dir = output;
    for (const part of pathParts.slice(0, -1)) {
      dir = resolve(dir, part);
      if (!mkdirs.has(dir)) { await mkdir(dir, { mode: 0o700 }); mkdirs.add(dir); }
    }
    await writeFile(path, bytes, { flag: 'wx', mode: 0o600 });
    const verified = await checkedRead(path, LIMITS.outputBytes);
    check(verified.identity.sha256 === sha(bytes), 'Written bytes hash mismatch');
    return relative(output, path);
  }
  const names = new Set(KNOWN_NAMES);
  async function walk(bytes, archivePath, rootPath, rootOffset, depth, ancestry = []) {
    check(depth <= LIMITS.depth && report.archives.length < LIMITS.archives, 'Archive recursion/count limit');
    const mix = parseMix(bytes);
    totalEntries += mix.count; scannedBytes += bytes.length;
    check(totalEntries <= LIMITS.totalEntries && scannedBytes <= LIMITS.scannedBytes, 'Traversal budget exceeded');
    const db = mix.entries.find(e => ['classic', 'crc32'].some(t => e.id === filenameId('local mix database.dat', t)));
    if (db) for (const name of localDatabase(bytes.subarray(db.offset, db.offset + db.bytes))) names.add(name);
    const byId = new Map();
    for (const name of names) for (const algorithm of ['crc32', 'classic']) {
      const id = filenameId(name, algorithm);
      if (!byId.has(id)) byId.set(id, []);
      const matches = byId.get(id);
      if (!matches.some(m => m.name.toLowerCase() === name.toLowerCase() && m.algorithm === algorithm)) matches.push({ name, algorithm });
    }
    const record = { archivePath, rootPath, rootOffset, bytes: bytes.length, sha256: sha(bytes), ancestry,
      ...mix, localDatabasePresent: Boolean(db), unrecognizedEntryCount: 0 };
    report.archives.push(record);
    for (const entry of record.entries) {
      const data = bytes.subarray(entry.offset, entry.offset + entry.bytes);
      entry.sha256 = sha(data); entry.names = byId.get(entry.id) ?? [];
      if (!entry.names.length) record.unrecognizedEntryCount++;
      const distinct = [...new Set(entry.names.map(n => n.name.toLowerCase()))];
      const name = distinct.length === 1 ? distinct[0] : null;
      const component = `${entry.idHex}--${name ?? 'unnamed'}`;
      const chain = [...ancestry, { archivePath, archiveSha256: record.sha256, idHex: entry.idHex,
        entryOffset: entry.offset, relativeOffset: entry.relativeOffset, bytes: entry.bytes, sha256: entry.sha256, names: entry.names }];
      let child;
      // Every entry is probed by its actual bounded header/index, not by its name.
      // Failed probes are not claims about missing files or archive completeness.
      try { child = parseMix(data); } catch (error) {
        if (distinct.some(n => n.endsWith('.mix'))) report.warnings.push({ archivePath, idHex: entry.idHex, name, issue: `Named MIX cannot parse: ${error.message}` });
      }
      if (child) {
        entry.nestedArchive = true;
        await walk(data, [...archivePath, component], rootPath, rootOffset + entry.offset, depth + 1, chain);
        continue;
      }
      if (distinct.includes('ra2.csf')) {
        const csf = inspectCsf(data);
        const info = { archivePath, idHex: entry.idHex, sha256: entry.sha256, bytes: data.length,
          version: csf.version, labelCount: csf.labelCount, stringCount: csf.stringCount, languageField: csf.languageField,
          note: 'Language field and decoded labels do not authenticate game version or entitlement; no CSF file emitted.' };
        report.localizationSources.push(info); localizations.push({ ...info, labels: csf.labels });
      }
      const iniWanted = distinct.some(n => TARGET_INIS.includes(n));
      const maybeMap = data.length <= LIMITS.textBytes && !data.includes(0)
        && data.includes(Buffer.from('[Map]')) && data.includes(Buffer.from('[Basic]'));
      if (!iniWanted && !maybeMap) continue;
      const ini = inspectIni(data), basic = getValues(ini, 'Basic');
      if (distinct.some(n => n.endsWith('.pkt'))) {
        report.catalogs.push({ archivePath, idHex: entry.idHex, sha256: entry.sha256,
          sections: ini.sections.map(s => ({ name: s.name, entries: s.entries })) });
      }
      if (maybeMap) {
        const mapRecord = { archivePath, idHex: entry.idHex, names: entry.names, bytes: data.length, sha256: entry.sha256,
          basic, map: getValues(ini, 'Map'), waypoints: getValues(ini, 'Waypoints'), selected: false };
        report.maps.push(mapRecord);
        deferredMaps.push({ record: mapRecord, data, ini, chain, rootPath, rootOffset: rootOffset + entry.offset, name });
      }
      if (!iniWanted) continue;
      const extension = iniWanted ? '.ini' : '.map';
      const leaf = name ?? `${entry.idHex}${extension}`;
      const outputPath = await emit(['original', ...archivePath, `${entry.idHex}--${leaf}`], data);
      const metadataPath = await emit(['metadata', ...archivePath, `${entry.idHex}--${leaf}.json`], Buffer.from(JSON.stringify({
        originalFile: outputPath, bytes: data.length, sha256: entry.sha256, rootPath, rootOffset: rootOffset + entry.offset,
        ancestry: chain, textView: 'latin1 byte-preserving scan; original file is unmodified; no codepage/version inference',
        sections: ini.summary, absentRequestedSections: [...DETAIL_SECTIONS].filter(n => ini.get(n).length === 0),
        spawnPoints: ini.get('Waypoints').flatMap(s => s.entries).map(e => ({ key: e.key, encoded: e.value,
          ...( /^\d+$/.test(e.value) ? { x: Number(e.value) % 1000, y: Math.floor(Number(e.value) / 1000) } : {}) })),
      }, null, 2) + '\n'));
      report.extracted.push({ kind: iniWanted ? 'ini' : 'selected-map', name: leaf, outputPath, metadataPath,
        bytes: data.length, sha256: entry.sha256, archivePath, idHex: entry.idHex, rootOffset: rootOffset + entry.offset });
    }
  }
  let failure;
  try {
    for (const name of roots) {
      const path = resolve(source, name), { bytes, identity } = await checkedRead(path);
      const expected = inventory.files.find(e => e.path === name);
      const sourceRecord = { path, expected: { bytes: expected.bytes, sha256: expected.sha256 }, before: identity };
      report.sources.push(sourceRecord);
      check(expected.bytes === identity.bytes && expected.sha256 === identity.sha256, `Inventory mismatch: ${name}`);
      if (!name.endsWith('.mix')) sourceRecord.inspection = 'hash-only; not parsed as MIX, no execution';
      else if (bytes.length === 0) sourceRecord.inspection = 'zero-byte original placeholder, not a valid archive';
      else { await walk(bytes, [name], path, 0, 0); sourceRecord.inspection = 'full bounded index with nested probes'; }
    }
    // Official MAP files need not carry Basic.Name. Resolve UI title through the
    // real PKT -> CSF label -> map index chain, never infer it from a guessed name.
    report.mapCatalog = [];
    for (const catalog of report.catalogs) {
      const listing = catalog.sections.filter(s => s.name.toLowerCase() === 'multimaps').flatMap(s => s.entries);
      for (const item of listing) {
        const section = catalog.sections.find(s => s.name.toLowerCase() === item.value.toLowerCase());
        const fields = Object.fromEntries((section?.entries ?? []).map(e => [e.key, e.value]));
        const label = fields.Description ?? '';
        const localized = localizations.flatMap(c => {
          const match = c.labels.get(label.toLowerCase());
          return match?.value === undefined ? [] : [{ ...match, sourceArchive: c.archivePath, sourceId: c.idHex, sourceSha256: c.sha256 }];
        });
        const titles = localized.length ? [...new Set(localized.map(e => e.value))] : label ? [label] : [];
        const filenameCandidates = /\.(map|mpr)$/i.test(item.value) ? [item.value] : [`${item.value}.map`, `${item.value}.mpr`];
        const matches = report.maps.filter(m => filenameCandidates.some(n => filenameId(n) === Number.parseInt(m.idHex, 16)));
        const resolved = { catalogArchive: catalog.archivePath, catalogId: catalog.idHex, catalogSha256: catalog.sha256,
          order: item.key, section: item.value, fields, titles, localization: localized,
          maps: matches.map(m => ({ archivePath: m.archivePath, idHex: m.idHex, sha256: m.sha256, names: m.names })) };
        report.mapCatalog.push(resolved);
        if (titles.length === 1 && normalizeTitle(titles[0]) === normalizeTitle(mapTitle)) {
          for (const map of matches) { map.selected = true; map.titleResolution = resolved; }
        }
      }
    }
    for (const candidate of deferredMaps) {
      const { record, data, ini, chain, rootPath, rootOffset, name } = candidate;
      if (normalizeTitle(record.basic.Name ?? '') === normalizeTitle(mapTitle)) record.selected = true;
      if (!record.selected) continue;
      const leaf = name ?? `${record.idHex}.map`, archivePath = record.archivePath;
      const outputPath = await emit(['original', ...archivePath, `${record.idHex}--${leaf}`], data);
      const houseNames = [...ini.get('Houses'), ...ini.get('Countries')].flatMap(s => s.entries.map(e => e.value.toLowerCase()));
      const metadataPath = await emit(['metadata', ...archivePath, `${record.idHex}--${leaf}.json`], Buffer.from(JSON.stringify({
        originalFile: outputPath, bytes: data.length, sha256: record.sha256, rootPath, rootOffset, ancestry: chain,
        titleResolution: record.titleResolution, textView: 'latin1 byte-preserving scan; original bytes unchanged; not version certification',
        sections: ini.summary.map(s => houseNames.includes(s.name.toLowerCase()) ? { ...s, entries: ini.get(s.name).flatMap(t => t.entries) } : s),
        absentRequestedSections: [...DETAIL_SECTIONS].filter(n => ini.get(n).length === 0),
        spawnPoints: ini.get('Waypoints').flatMap(s => s.entries).map(e => ({ key: e.key, encoded: e.value,
          role: /^\d+$/.test(e.key) && Number(e.key) < 8 ? 'multiplayer-start-candidate' : 'scenario-waypoint',
          ...( /^\d+$/.test(e.value) ? { x: Number(e.value) % 1000, y: Math.floor(Number(e.value) / 1000) } : {}) })),
        preservation: 'Whole map copied byte-for-byte, including Terrain, OverlayPack, OverlayDataPack, IsoMapPack5 and Waypoints; no unpack/repack or scenario edits.',
      }, null, 2) + '\n'));
      report.extracted.push({ kind: 'selected-map', name: leaf, outputPath, metadataPath, bytes: data.length,
        sha256: record.sha256, archivePath, idHex: record.idHex, rootOffset });
    }
    report.missingRequestedIniNames = TARGET_INIS.filter(n => !report.extracted.some(e => e.name.toLowerCase() === n));
    report.selectedMaps = report.extracted.filter(e => e.kind === 'selected-map').length;
    if (report.selectedMaps !== 1) report.warnings.push(`Expected one title-matching map; observed ${report.selectedMaps}; no synthetic replacement emitted.`);
    report.status = 'complete';
  } catch (error) { failure = error; report.status = 'failed'; report.error = error.message; }
  finally {
    for (const item of report.sources) {
      try {
        item.after = (await checkedRead(item.path)).identity;
        item.unchanged = JSON.stringify(item.before) === JSON.stringify(item.after);
        if (!item.unchanged) { report.status = 'failed'; failure ??= new Error(`Source changed: ${item.path}`); }
      } catch (error) { report.status = 'failed'; item.afterError = error.message; failure ??= error; }
    }
    report.totals = { archives: report.archives.length, indexedEntries: totalEntries, scannedBytes, outputBytes, discoveredMaps: report.maps.length };
    await emit(['inspection.json'], Buffer.from(JSON.stringify(report, null, 2) + '\n'));
  }
  if (failure) throw failure;
  return report;
}
async function main() {
  const args = process.argv.slice(2), options = {};
  const flags = { '--source-dir': 'sourceDir', '--inventory': 'inventoryPath', '--out': 'outputDir', '--map-title': 'mapTitle' };
  if (args.length === 1 && args[0] === '--help') {
    console.log('node --openssl-legacy-provider inspect-original-mix.mjs --source-dir DIR --inventory FILE --out NEW-PRIVATE-DIR [--map-title TITLE]'); return;
  }
  for (let i = 0; i < args.length; i += 2) {
    check(flags[args[i]] && args[i + 1] && !options[flags[args[i]]], `Invalid/duplicate argument ${args[i]}`);
    options[flags[args[i]]] = args[i + 1];
  }
  check(options.sourceDir && options.inventoryPath && options.outputDir, 'Required: --source-dir --inventory --out (see --help)');
  const result = await inspectOriginalMix(options);
  console.log(JSON.stringify({ status: result.status, output: result.output, totals: result.totals, extracted: result.extracted,
    missingRequestedIniNames: result.missingRequestedIniNames, selectedMaps: result.selectedMaps, warnings: result.warnings,
    allSourcesUnchanged: result.sources.every(s => s.unchanged) }, null, 2));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error.stack); process.exitCode = 1; });
}
