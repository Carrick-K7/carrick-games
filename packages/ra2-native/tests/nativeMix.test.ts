// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Carrick contributors. Original 22 prototype cases, graduated.
// Synthetic data only. Node/OpenSSL exist ONLY in test oracles, never runtime.
import { it as test } from 'vitest';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash, randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { filenameId as nodeId, decodeMixKey as nodeKey } from '../tools/inspect-original-mix.mjs';
import { Blowfish } from '../src/mix/blowfish.js';
import { decodeMixKey } from '../src/mix/mix-key.js';
import { filenameId } from '../src/mix/filename-id.js';
import { MixSession } from '../src/mix/mix.js';
import { blobSource, requireRange, type AbortLike } from '../src/mix/reader.js';
import { readCsf, readPkt } from '../src/mix/metadata.js';

interface OracleCase { key: string; data: string; decrypt: boolean }
function opensslBatch(cases: OracleCase[]): string[] {
  // Child-local legacy provider: the standard package Vitest invocation needs no
  // special NODE_OPTIONS and no npm/global/OpenSSL executable installation.
  const script = `const {readFileSync}=require('node:fs');
const {createCipheriv,createDecipheriv}=require('node:crypto');
const cases=JSON.parse(readFileSync(0,'utf8'));
process.stdout.write(JSON.stringify(cases.map(x=>{
 const c=(x.decrypt?createDecipheriv:createCipheriv)('bf-ecb',Buffer.from(x.key,'hex'),null);
 c.setAutoPadding(false);return Buffer.concat([c.update(Buffer.from(x.data,'hex')),c.final()]).toString('hex');
})));`;
  const result = spawnSync(process.execPath, ['--openssl-legacy-provider', '-e', script], {
    input: JSON.stringify(cases), encoding: 'utf8', maxBuffer: 4 * 1024 ** 2, timeout: 10000,
  });
  assert.ifError(result.error); assert.equal(result.status, 0, result.stderr);
  const output: unknown = JSON.parse(result.stdout);
  assert.ok(Array.isArray(output) && output.length === cases.length && output.every(s => typeof s === 'string' && /^[0-9a-f]*$/.test(s)));
  return output as string[];
}
const hex = (b: Uint8Array): string => Buffer.from(b).toString('hex').toUpperCase();
function openssl(key: Uint8Array, data: Uint8Array, decrypt = false): Buffer {
  return Buffer.from(opensslBatch([{ key: Buffer.from(key).toString('hex'), data: Buffer.from(data).toString('hex'), decrypt }])[0]!, 'hex');
}
function fixture(parts: readonly { id: number; bytes: Uint8Array }[], flags: number | null = null, source = Buffer.alloc(80)): Buffer {
  const body = Buffer.concat(parts.map(p => p.bytes)), h = Buffer.alloc(6 + parts.length * 12);
  h.writeUInt16LE(parts.length); h.writeUInt32LE(body.length, 2);
  let offset = 0;
  parts.forEach((p, i) => {
    h.writeUInt32LE(p.id, 6 + i * 12); h.writeUInt32LE(offset, 10 + i * 12);
    h.writeUInt32LE(p.bytes.length, 14 + i * 12); offset += p.bytes.length;
  });
  const prefix = Buffer.alloc(4); prefix.writeUInt32LE(flags ?? 0);
  if ((flags ?? 0) & 0x20000) {
    const padded = Buffer.alloc(Math.ceil(h.length / 8) * 8); h.copy(padded);
    return Buffer.concat([prefix, source, openssl(nodeKey(source), padded), body, ...((flags ?? 0) & 0x10000 ? [Buffer.alloc(20)] : [])]);
  }
  return Buffer.concat([...(flags === null ? [] : [prefix]), h, body, ...((flags ?? 0) & 0x10000 ? [Buffer.alloc(20)] : [])]);
}
function memory(bytes: Uint8Array) {
  const calls: { offset: number; length: number }[] = [];
  return { calls, size: bytes.length, async readRange(offset: number, length: number) {
    calls.push({ offset, length }); requireRange(bytes.length, offset, length);
    assert.ok(length <= 1024 ** 2); return bytes.subarray(offset, offset + length);
  } };
}
const data = Buffer.from('[General]\r\nSynthetic=yes\r\n'), id = filenameId('rules.ini'), entry = { id, bytes: data };

test('published Eric Young/Schneier ECB and key-schedule known-answer vectors', async () => {
  const raw = await readFile(new URL('../third-party/mix-reader/sources/vectors-2.txt', import.meta.url));
  assert.equal(createHash('sha256').update(raw).digest('hex'), 'd61b2748f239e1366cb3ad32e572788900eae157897b52a52bfd00a99a9da9f1');
  const text = raw.toString();
  const vectors = [...text.matchAll(/^([A-F0-9]{16})\s+([A-F0-9]{16})\s+([A-F0-9]{16})\r?$/gm)].map(m => [m[1], m[2], m[3]]);
  for (const m of text.matchAll(/^c=([A-F0-9]{16}) k\[\s*\d+\]=([A-F0-9]+)\r?$/gm)) vectors.push([m[2], 'FEDCBA9876543210', m[1]]);
  assert.equal(vectors.length, 58);
  for (const [key, plain, cipher] of vectors) {
    const bf = new Blowfish(Buffer.from(key, 'hex'));
    try {
      assert.equal(hex(bf.encryptEcb(Buffer.from(plain, 'hex'))), cipher);
      assert.equal(hex(bf.decryptEcb(Buffer.from(cipher, 'hex'))), plain);
    } finally { bf.dispose(); }
  }
});
test('224 independent OpenSSL randomized cross-checks, every key length 1..56', () => {
  const samples = Array.from({ length: 224 }, (_, i) => {
    const key = randomBytes(1 + i % 56), plain = randomBytes((1 + i % 97) * 8);
    return { key, plain, ciphertext: randomBytes(plain.length) };
  });
  const answers = opensslBatch(samples.flatMap(s => [
    { key: s.key.toString('hex'), data: s.plain.toString('hex'), decrypt: false },
    { key: s.key.toString('hex'), data: s.ciphertext.toString('hex'), decrypt: true },
  ]));
  samples.forEach(({ key, plain, ciphertext }, i) => {
    const bf = new Blowfish(key);
    try {
      const encrypted = bf.encryptEcb(plain);
      assert.equal(Buffer.from(encrypted).toString('hex'), answers[i * 2]);
      assert.deepEqual(Buffer.from(bf.decryptEcb(encrypted)), plain);
      assert.equal(Buffer.from(bf.decryptEcb(ciphertext)).toString('hex'), answers[i * 2 + 1]);
    } finally { bf.dispose(); }
  });
});
test('cipher key/block limits, owned output and disposal', () => {
  for (const n of [0, 57]) assert.throws(() => new Blowfish(new Uint8Array(n)));
  const key = new Uint8Array(56), input = new Uint8Array(8), bf = new Blowfish(key);
  const a = bf.encryptEcb(input), b = bf.encryptEcb(input); a[0] ^= 255;
  assert.notDeepEqual(a, b); assert.deepEqual(key, new Uint8Array(56)); assert.deepEqual(input, new Uint8Array(8));
  for (const n of [1, 7, 9, 1024 ** 2 + 8]) assert.throws(() => bf.decryptEcb(new Uint8Array(n)));
  bf.dispose(); assert.throws(() => bf.encryptEcb(input), /Disposed/);
});
test('filename IDs agree with proven Node tool for ASCII names and both algorithms', () => {
  for (const [name, expected] of [['rules.ini', 0xf025a96c], ['ART.INI', 0xf91b2c8b], ['local.mix', 0xa8548fd9], ['mp02t2.map', 0xca3f74ac]] as const) assert.equal(filenameId(name), expected);
  for (let i = 1; i <= 255; i++) for (const algorithm of ['crc32', 'classic'] as const) {
    const name = Array.from({ length: i }, (_, j) => String.fromCharCode(65 + (i + j * 7) % 26)).join('');
    assert.equal(filenameId(name, algorithm), nodeId(name, algorithm));
  }
  for (const unsafe of ['../a', 'a\\b', '/tmp/x', 'C:x', '..', '.', '', 'a\0b', 'foo.', 'foo ', '中文']) assert.throws(() => filenameId(unsafe));
  // @ts-expect-error Deliberately exercise the runtime check on an invalid algorithm.
  assert.throws(() => filenameId('a', 'bogus'));
});
test('BigInt key zero/one and 128 randomized comparisons to proven Node decoder', () => {
  assert.deepEqual(decodeMixKey(new Uint8Array(80)), new Uint8Array(56));
  const one = new Uint8Array(80); one[0] = one[40] = 1;
  const expected = new Uint8Array(56); expected[0] = expected[39] = 1;
  assert.deepEqual(decodeMixKey(one), expected);
  for (let i = 0; i < 128; i++) { const bytes = randomBytes(80); assert.deepEqual(Buffer.from(decodeMixKey(bytes)), nodeKey(bytes)); }
  for (const n of [0, 79, 81]) assert.throws(() => decodeMixKey(new Uint8Array(n)));
});
for (const flags of [null, 0, 0x10000, 0x20000, 0x30000]) test(`bounded archive layout ${flags}; checksum presence never authentication`, async () => {
  const bytes = fixture([entry], flags, randomBytes(80)), before = Buffer.from(bytes), source = memory(bytes), session = new MixSession();
  try {
    const archive = await session.open(source);
    assert.equal(archive.entries.length, 1); assert.equal(archive.entries[0].id, id);
    assert.equal(archive.checksum, (flags ?? 0) & 0x10000 ? 'present-unverified' : 'absent');
    assert.equal(archive.encrypted, Boolean((flags ?? 0) & 0x20000));
    assert.ok(source.calls.every(c => c.offset + c.length <= archive.dataOffset));
    const loaded = await archive.readEntry(id); assert.deepEqual(Buffer.from(loaded), data);
    loaded[0] ^= 255; assert.deepEqual(bytes, before); assert.deepEqual(Buffer.from(await archive.readEntry(id)), data);
    const n = source.calls.length; await assert.rejects(archive.readEntry(0x12345), /Missing/); assert.equal(source.calls.length, n);
    assert.ok(Object.isFrozen(archive) && Object.isFrozen(archive.entries) && Object.isFrozen(archive.entries[0]));
    for (const broken of [bytes.subarray(0, -1), Buffer.concat([bytes, Buffer.from([0])])]) await assert.rejects(session.open(memory(broken)));
  } finally { session.dispose(); }
});
test('malformed count/offset/size/flags/duplicates/overlap fail without reading body', async () => {
  const a = fixture([entry]), count = Buffer.from(a), offset = Buffer.from(a), size = Buffer.from(a);
  count.writeUInt16LE(65535); offset.writeUInt32LE(0xffffffff, 10); size.writeUInt32LE(0xffffffff, 14);
  const overlap = fixture([entry, { ...entry, id: 123 }]); overlap.writeUInt32LE(1, 22);
  const bad = [count, offset, size, fixture([entry], 0x40000), fixture([entry, entry]), overlap, ...Array.from({ length: 6 }, (_, i) => Buffer.alloc(i))];
  for (const bytes of bad) {
    const source = memory(bytes), session = new MixSession();
    try { await assert.rejects(session.open(source)); assert.ok(source.calls.every(c => c.offset + c.length <= 30)); }
    finally { session.dispose(); }
  }
  const session = new MixSession(); try { assert.equal((await session.open(memory(Buffer.alloc(6)))).entries.length, 0); } finally { session.dispose(); }
});
test('exact alias entries accepted; zero entries and zero-byte entries retain bounds', async () => {
  const b = fixture([entry, { id: 123, bytes: data }]); b.writeUInt32LE(0, 22);
  const session = new MixSession();
  try {
    const a = await session.open(memory(b)); assert.deepEqual(await a.readEntry(id), await a.readEntry(123));
    for (const flags of [0, 0x10000, 0x20000, 0x30000]) assert.equal((await session.open(memory(fixture([], flags)))).entries.length, 0);
    const empty = await session.open(memory(fixture([{ id: 7, bytes: Buffer.alloc(0) }])));
    assert.equal((await empty.readEntry(7)).length, 0);
  } finally { session.dispose(); }
});
test('nested window traversal; depth/count/size/total-entry budgets before child reads', async () => {
  const inner = fixture([entry], 0x30000, randomBytes(80));
  const outer = fixture([{ id: 42, bytes: inner }], 0x20000, randomBytes(80));
  const source = memory(outer), session = new MixSession({ limits: { depth: 1 } });
  try {
    const root = await session.open(source), child = await root.openNested(42);
    assert.deepEqual(Buffer.from(await child.readEntry(id)), data); assert.equal(child.depth, 1);
    const n = source.calls.length; await assert.rejects(child.openNested(id), /depth/); assert.equal(source.calls.length, n);
  } finally { session.dispose(); }
  for (const limits of [{ archives: 1 }, { totalEntries: 1 }]) {
    const s = new MixSession({ limits }); try { const a = await s.open(memory(outer)); await assert.rejects(a.openNested(42), /count/); } finally { s.dispose(); }
  }
  for (const limits of [{ entries: 0 }, { archiveBytes: 0 }, { readBytes: 5 }, { readCalls: 0 }]) {
    const s = new MixSession({ limits }); try { await assert.rejects(s.open(memory(outer))); } finally { s.dispose(); }
  }
  const small = new MixSession({ limits: { entryBytes: 0 } });
  try { const a = await small.open(memory(outer)); await assert.rejects(a.readEntry(42), /size/); } finally { small.dispose(); }
  for (const limits of [{ depth: 9 }, { archiveBytes: NaN }, { entries: -1 }, { rangeBytes: 7 }, { madeUp: 1 }]) assert.throws(() => new MixSession({ limits }));
});
test('281 MiB declared archive: no allocation/read of body until requested; entry sliced', async () => {
  const bodyBytes = 281 * 1024 ** 2, header = Buffer.alloc(18); header.writeUInt16LE(1); header.writeUInt32LE(bodyBytes, 2);
  header.writeUInt32LE(42, 6); header.writeUInt32LE(bodyBytes - 3, 10); header.writeUInt32LE(3, 14);
  const calls: [number, number][] = [], session = new MixSession({ limits: { rangeBytes: 8 } });
  try {
    const a = await session.open({ size: bodyBytes + 18, async readRange(offset, length) {
      calls.push([offset, length]); return offset < 18 ? header.subarray(offset, offset + length) : new Uint8Array([1, 2, 3]);
    } });
    assert.equal(session.stats.requestedBytes, 18); assert.deepEqual(await a.readEntry(42), new Uint8Array([1, 2, 3]));
    assert.equal(session.stats.requestedBytes, 21); assert.ok(calls.every(c => c[1] <= 8));
  } finally { session.dispose(); }
});
test('large target reads chunked and concurrent requests cannot overreserve budget', async () => {
  const bytes = fixture([{ id, bytes: Buffer.alloc(2 * 1024 ** 2 + 3, 7) }]), source = memory(bytes);
  const session = new MixSession({ limits: { readBytes: bytes.length } });
  try {
    const a = await session.open(source), first = a.readEntry(id), second = a.readEntry(id);
    await assert.rejects(second, /budget/); assert.equal((await first).length, 2 * 1024 ** 2 + 3);
    assert.equal(session.stats.requestedBytes, bytes.length); assert.equal(source.calls.length, 5);
  } finally { session.dispose(); }
});
test('short reads, wrong return type, invalid ranges never yield archives', async () => {
  for (const data of [new Uint8Array(5), new Uint8Array(7), null, 'bytes']) {
    const s = new MixSession(); try { await assert.rejects(s.open({ size: 42, async readRange() { return data as unknown as Uint8Array; } }), /Short/); } finally { s.dispose(); }
  }
  for (const size of [-1, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    const s = new MixSession(); try { await assert.rejects(s.open({ size, async readRange() { assert.fail('invalid source read'); } })); } finally { s.dispose(); }
  }
  const s = new MixSession(); try { await assert.rejects(s.open(blobSource({ size: 42, slice() { return { async arrayBuffer() { return new ArrayBuffer(1); } }; } })), /Short/); } finally { s.dispose(); }
});
test('already aborted performs no read; pending abort cleans listeners and rejects late bytes', async () => {
  const controller = new AbortController(), source = memory(fixture([entry])); controller.abort();
  const s = new MixSession({ signal: controller.signal });
  try { await assert.rejects(s.open(source), { name: 'AbortError' }); assert.equal(source.calls.length, 0); } finally { s.dispose(); }
  let finish!: (bytes: Uint8Array) => void; let reads = 0;
  const c = new AbortController(), listeners = new Set<() => void>();
  const signal: AbortLike = { get aborted() { return c.signal.aborted; },
    addEventListener(t, fn, o) { listeners.add(fn); c.signal.addEventListener(t, fn, o); },
    removeEventListener(t, fn) { listeners.delete(fn); c.signal.removeEventListener(t, fn); } };
  const pending = new MixSession();
  try {
    const promise = pending.open({ size: 42, readRange() { reads++; return new Promise(resolve => { finish = resolve; }); } }, signal);
    c.abort(); await assert.rejects(promise, { name: 'AbortError' }); assert.equal(listeners.size, 0);
    finish(new Uint8Array(6)); await Promise.resolve(); assert.equal(reads, 1);
  } finally { pending.dispose(); }
});
test('disposal cancels outstanding operation and invalidates existing handles', async () => {
  const s = new MixSession(), a = await s.open(memory(fixture([entry]))); s.dispose();
  await assert.rejects(a.readEntry(id), { name: 'AbortError' }); await assert.rejects(a.openNested(id), { name: 'AbortError' });
  let finish!: (bytes: Uint8Array) => void;
  const p = new MixSession(), result = p.open({ size: 42, readRange() { return new Promise(resolve => { finish = resolve; }); } });
  p.dispose(); await assert.rejects(result, { name: 'AbortError' }); finish(new Uint8Array(6));
});
test('mid-entry abort stops later chunks; caller receives no fabricated partial entry', async () => {
  const bytes = fixture([{ id, bytes: Buffer.alloc(48) }]), c = new AbortController(); let reads = 0;
  const s = new MixSession({ limits: { rangeBytes: 8 } });
  try {
    const a = await s.open({ size: bytes.length, async readRange(offset, length) {
      reads++; if (offset >= 18) c.abort(); return bytes.subarray(offset, offset + length);
    } });
    const before = reads; await assert.rejects(a.readEntry(id, c.signal), { name: 'AbortError' }); assert.equal(reads, before + 1);
  } finally { s.dispose(); }
});
function csfFixture(tag = ' RTS') {
  const label = Buffer.from('DESC:SYNTHETIC'), text = Buffer.from('Authored fixture 测试 (2)', 'utf16le').map(v => v ^ 255);
  const h = Buffer.alloc(24); h.write(' FSC'); h.writeUInt32LE(3, 4); h.writeUInt32LE(1, 8); h.writeUInt32LE(1, 12);
  const l = Buffer.alloc(12); l.write(' LBL'); l.writeUInt32LE(1, 4); l.writeUInt32LE(label.length, 8);
  const s = Buffer.alloc(8); s.write(tag); s.writeUInt32LE(text.length / 2, 4);
  return Buffer.concat([h, l, label, s, text, ...(tag === 'WRTS' ? [Buffer.from([3, 0, 0, 0, 1, 2, 3])] : [])]);
}
test('pure CSF inert owned metadata, Unicode and WRTS; malformed lengths/counts rejected', () => {
  for (const tag of [' RTS', 'WRTS']) {
    const bytes = csfFixture(tag), before = Buffer.from(bytes), parsed = readCsf(bytes);
    assert.equal(parsed.labels[0].value, 'Authored fixture 测试 (2)'); assert.deepEqual(bytes, before);
    assert.ok(Object.isFrozen(parsed.labels) && Object.isFrozen(parsed.labels[0]));
    assert.throws(() => readCsf(bytes.subarray(0, -1))); assert.throws(() => readCsf(Buffer.concat([bytes, Buffer.from([0])])));
    for (const offset of [4, 8, 12, 28, 32]) { const bad = Buffer.from(bytes); bad.writeUInt32LE(0xffffffff, offset); assert.throws(() => readCsf(bad)); }
  }
});
test('pure PKT catalog preserves candidate IDs without assets or title fixtures', () => {
  const pkt = Buffer.from('[MultiMaps]\r\n0=synthetic\r\n[synthetic]\r\nDescription=DESC:SYNTHETIC\r\nMinPlayers=2\r\nMaxPlayers=4 ; note\r\n');
  const maps = readPkt(pkt); assert.equal(maps.length, 1); assert.equal(maps[0].maxPlayers, 4);
  assert.deepEqual(maps[0].candidates.map(c => c.id), [filenameId('synthetic.map'), filenameId('synthetic.mpr')]);
  assert.ok(Object.isFrozen(maps[0].candidates[0]));
  for (const text of ['[MultiMaps]\n0=missing', '[MultiMaps]\n0=../bad\n[../bad]\n', '[MultiMaps]\n0=x\n[x]\nMaxPlayers=999', 'a\0b']) assert.throws(() => readPkt(Buffer.from(text)));
});
test('Blob adapter requests bounded slices and never calls root arrayBuffer', async () => {
  const bytes = fixture([entry], 0x20000), calls: [number, number][] = [], blob = new Blob([new Uint8Array(bytes)]);
  const supplied = { size: blob.size, arrayBuffer() { assert.fail('whole-blob read'); },
    slice(start: number, end: number) { calls.push([start, end]); return blob.slice(start, end); } };
  const source = blobSource(supplied);
  const s = new MixSession(); try { const a = await s.open(source); assert.deepEqual(Buffer.from(await a.readEntry(id)), data); assert.ok(calls.length > 1); } finally { s.dispose(); }
  await assert.rejects(source.readRange(0, 1024 ** 2 + 1));
});
