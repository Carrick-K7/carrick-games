// SPDX-License-Identifier: GPL-3.0-or-later
// Synthetic inputs only. No EA bytes, network, EXE execution or game imports.
// node --openssl-legacy-provider --test packages/ra2-native/tools/inspect-original-mix.test.mjs
// Optional filesystem checks write ONLY below an explicitly supplied RA2_MIX_TEST_DIR.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCipheriv, createHash } from 'node:crypto';
import { mkdtemp, mkdir, writeFile, readFile, symlink } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { filenameId, decodeMixKey, parseMix, inspectIni, inspectCsf, inspectOriginalMix } from './inspect-original-mix.mjs';

function fixture(parts, flags = null) {
  const body = Buffer.concat(parts.map(p => p.bytes));
  const h = Buffer.alloc(6 + parts.length * 12);
  h.writeUInt16LE(parts.length); h.writeUInt32LE(body.length, 2);
  let offset = 0;
  parts.forEach((p, i) => {
    h.writeUInt32LE(p.id, 6 + i * 12); h.writeUInt32LE(offset, 10 + i * 12);
    h.writeUInt32LE(p.bytes.length, 14 + i * 12); offset += p.bytes.length;
  });
  const prefix = Buffer.alloc(4); prefix.writeUInt32LE(flags ?? 0);
  if (flags & 0x20000) {
    const padded = Buffer.alloc(Math.ceil(h.length / 8) * 8); h.copy(padded);
    const enc = createCipheriv('bf-ecb', Buffer.alloc(56), null); enc.setAutoPadding(false);
    return Buffer.concat([prefix, Buffer.alloc(80), enc.update(padded), enc.final(), body, ...(flags & 0x10000 ? [Buffer.alloc(20)] : [])]);
  }
  return Buffer.concat([...(flags === null ? [] : [prefix]), h, body, ...(flags & 0x10000 ? [Buffer.alloc(20)] : [])]);
}
const data = Buffer.from('[General]\r\nSynthetic=yes\r\n');
const entry = { id: filenameId('rules.ini'), bytes: data };

test('known filename identifiers and traversal rejection', () => {
  assert.equal(filenameId('rules.ini'), 0xf025a96c);
  assert.equal(filenameId('ART.INI'), 0xf91b2c8b);
  assert.equal(filenameId('local.mix'), 0xa8548fd9);
  assert.equal(filenameId('mp02t2.map'), 0xca3f74ac);
  assert.equal(filenameId('ABCD', 'classic'), 0x44434241);
  for (const unsafe of ['../rules.ini', 'a\\b', '/tmp/x', 'C:x', '..', '.', '', 'a\0b', 'foo.', 'foo ']) assert.throws(() => filenameId(unsafe));
});
test('RSA format public transform known zero/one blocks and exact length', () => {
  assert.deepEqual(decodeMixKey(Buffer.alloc(80)), Buffer.alloc(56));
  const input = Buffer.alloc(80); input[0] = input[40] = 1;
  const expected = Buffer.alloc(56); expected[0] = expected[39] = 1;
  assert.deepEqual(decodeMixKey(input), expected);
  assert.throws(() => decodeMixKey(Buffer.alloc(79)));
});
for (const flags of [null, 0, 0x10000, 0x20000, 0x30000]) {
  test(`parse synthetic archive ${flags} and preserve original byte range`, () => {
    const bytes = fixture([entry], flags), before = Buffer.from(bytes), parsed = parseMix(bytes);
    assert.equal(parsed.count, 1); assert.equal(parsed.entries[0].id, entry.id);
    assert.deepEqual(bytes.subarray(parsed.entries[0].offset, parsed.entries[0].offset + data.length), data);
    assert.deepEqual(bytes, before);
    assert.equal(parsed.encrypted, Boolean(flags & 0x20000));
    assert.equal(parsed.checksum.status, flags & 0x10000 ? 'present-unverified' : 'absent');
    assert.throws(() => parseMix(bytes.subarray(0, -1)));
    assert.throws(() => parseMix(Buffer.concat([bytes, Buffer.from([0])])));
  });
}
test('reject malformed counts, flags, offsets, duplicate IDs, partial overlap', () => {
  const a = fixture([entry]);
  const count = Buffer.from(a); count.writeUInt16LE(65535); assert.throws(() => parseMix(count));
  const offset = Buffer.from(a); offset.writeUInt32LE(0xffffffff, 10); assert.throws(() => parseMix(offset));
  const size = Buffer.from(a); size.writeUInt32LE(0xffffffff, 14); assert.throws(() => parseMix(size));
  assert.throws(() => parseMix(fixture([entry], 0x40000)));
  assert.throws(() => parseMix(fixture([entry, entry])));
  const overlap = fixture([entry, { ...entry, id: 123 }]); overlap.writeUInt32LE(1, 22);
  assert.throws(() => parseMix(overlap));
  for (const n of [0, 1, 2, 3, 4, 5]) assert.throws(() => parseMix(Buffer.alloc(n)));
  assert.equal(parseMix(Buffer.alloc(6)).count, 0);
});
test('nested archive parsed from actual data, not name', () => {
  const nested = fixture([entry], 0x20000);
  const outer = fixture([{ id: 42, bytes: nested }]);
  const index = parseMix(outer).entries[0];
  assert.equal(parseMix(outer.subarray(index.offset, index.offset + index.bytes)).entries[0].id, entry.id);
});
test('INI byte offsets, CRLF, duplicate sections and commented keys', () => {
  const bytes = Buffer.from(';header\r\n[Map]\r\nSize=1,2,3,4 ;note\r\n[Map]\r\n;Fake=no\r\nOther=yes\r\n', 'latin1');
  const ini = inspectIni(bytes); assert.equal(ini.get('map').length, 2);
  assert.deepEqual(ini.get('Map').map(s => s.entries.length), [1, 1]);
  for (const s of ini.summary) {
    assert.equal(createHash('sha256').update(bytes.subarray(s.byteOffset, s.byteOffset + s.bytes)).digest('hex'), s.sha256);
  }
  assert.equal(ini.get('Map')[0].entries[0].value, '1,2,3,4');
  assert.throws(() => inspectIni(Buffer.from('a\0b')));
});
function csfFixture() {
  const label = Buffer.from('DESC:TEST'), value = Buffer.from('Test (2)', 'utf16le').map(v => v ^ 255);
  const h = Buffer.alloc(24); h.write(' FSC'); h.writeUInt32LE(3, 4); h.writeUInt32LE(1, 8); h.writeUInt32LE(1, 12);
  const l = Buffer.alloc(12); l.write(' LBL'); l.writeUInt32LE(1, 4); l.writeUInt32LE(label.length, 8);
  const s = Buffer.alloc(8); s.write(' RTS'); s.writeUInt32LE(value.length / 2, 4);
  return Buffer.concat([h, l, label, s, value]);
}
test('CSF exact label/value parsing and malformed length rejection', () => {
  const bytes = csfFixture(); assert.equal(inspectCsf(bytes).labels.get('desc:test').value, 'Test (2)');
  assert.throws(() => inspectCsf(bytes.subarray(0, -1)));
  const count = Buffer.from(bytes); count.writeUInt32LE(0xffffffff, 8); assert.throws(() => inspectCsf(count));
  assert.throws(() => inspectCsf(Buffer.concat([bytes, Buffer.from([0])])));
});

test('private exclusive filesystem output, inventory and symlink safeguards', { skip: !process.env.RA2_MIX_TEST_DIR }, async () => {
  const base = resolve(process.env.RA2_MIX_TEST_DIR);
  const root = await mkdtemp(join(base, 'synthetic-test-'));
  const sourceDir = join(root, 'source'); await mkdir(sourceDir, { mode: 0o700 });
  const bytes = fixture([entry], 0x20000), sourceFile = join(sourceDir, 'synthetic.mix');
  await writeFile(sourceFile, bytes, { flag: 'wx', mode: 0o600 });
  const inventoryPath = join(root, 'inventory.json');
  await writeFile(inventoryPath, JSON.stringify({ files: [{ path: 'synthetic.mix', bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex') }] }), { flag: 'wx', mode: 0o600 });
  const outputDir = join(root, 'result');
  const options = { sourceDir, inventoryPath, outputDir };
  const result = await inspectOriginalMix(options);
  assert.equal(result.extracted.length, 1); assert.ok(result.sources.every(s => s.unchanged));
  assert.deepEqual(await readFile(join(outputDir, result.extracted[0].outputPath)), data);
  await assert.rejects(inspectOriginalMix(options), /EEXIST/);
  await assert.rejects(inspectOriginalMix({ ...options, outputDir: join(sourceDir, 'inside') }), /outside repository/);
  await assert.rejects(inspectOriginalMix({ ...options, outputDir: resolve('packages/ra2-native/tools/forbidden-test-output') }), /outside repository/);
  const alias = join(root, 'alias'); await symlink(outputDir, alias);
  await assert.rejects(inspectOriginalMix({ ...options, outputDir: join(alias, 'nested') }), /canonical/);
  const linkedSource = join(root, 'linked-source'); await mkdir(linkedSource, { mode: 0o700 });
  await symlink(sourceFile, join(linkedSource, 'synthetic.mix'));
  await assert.rejects(inspectOriginalMix({ ...options, sourceDir: linkedSource, outputDir: join(root, 'linked-result') }), /regular file/);
  const badInventory = join(root, 'bad-inventory.json');
  await writeFile(badInventory, JSON.stringify({ files: [{ path: 'synthetic.mix', bytes: bytes.length, sha256: '0'.repeat(64) }] }), { flag: 'wx', mode: 0o600 });
  await assert.rejects(inspectOriginalMix({ ...options, inventoryPath: badInventory, outputDir: join(root, 'bad-result') }), /Inventory mismatch/);
  assert.deepEqual(await readFile(sourceFile), bytes);
});
