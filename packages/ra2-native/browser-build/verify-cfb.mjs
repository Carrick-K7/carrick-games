// SPDX-License-Identifier: GPL-3.0-or-later
// Development-only independent CFB interop. No server, game, runtime dependency,
// system install, or user data. All downloaded tools live in a disposable venv.
// Run: node packages/ra2-native/browser-build/verify-cfb.mjs
// Optional --write-fixture writes ONLY a previously absent synthetic fixture.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, realpath, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sha256 = data => createHash('sha256').update(data).digest('hex');
const pins = {
  writer: { name: 'cfb', version: '1.2.2', url: 'https://registry.npmjs.org/cfb/-/cfb-1.2.2.tgz',
    sha256: '1dc1e4ae89d7b400bac9bbaa1963af701842e38afa756c272cb441ab6266d512',
    moduleSha256: '239f7fb9d74b0cb8856e0b1a182bdf310f9fcf5b75a958e84edc158cd387dab2' },
  reader: { name: 'olefile', version: '0.47', url: 'https://files.pythonhosted.org/packages/17/d3/b64c356a907242d719fc668b71befd73324e47ab46c8ebbbede252c154b2/olefile-0.47-py2.py3-none-any.whl',
    sha256: '543c7da2a7adadf21214938bb79c83ea12b473a4b6ee4ad4bf854e7715e13d1f' },
};
const scope = 'SYNTHETIC CFB v3 containers and opaque bytes only; NOT Windows/RA2 SAV validation';
const work = await mkdtemp(join(tmpdir(), 'ra2-cfb-interop-'));
assert.equal(await realpath(work), work);
function run(command, args) {
  const result = spawnSync(command, args, { cwd: work, encoding: 'utf8', timeout: 120000, maxBuffer: 4 * 1024 * 1024 });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, `${command} failed\n${result.stdout}\n${result.stderr}`);
  return result.stdout;
}
async function download(pin, name) {
  const response = await fetch(pin.url, { signal: AbortSignal.timeout(30000) });
  assert(response.ok); const data = new Uint8Array(await response.arrayBuffer());
  assert(data.length < 1024 * 1024); assert.equal(sha256(data), pin.sha256);
  await writeFile(join(work, name), data, { flag: 'wx' });
}
const results = [];
let failure;
try {
  // Sources/metadata were inspected before adoption; no package lifecycle hooks.
  await download(pins.writer, 'cfb.tgz');
  await download(pins.reader, 'olefile-0.47-py2.py3-none-any.whl');
  run('python3', ['-c', `import tarfile,pathlib,zipfile
p=pathlib.Path('.')
with tarfile.open('cfb.tgz') as t:
 for name,target in [('package/dist/cfb.js','cfb.js'),('package/package.json','writer-package.json')]:
  p.joinpath(target).write_bytes(t.extractfile(name).read())
with zipfile.ZipFile('olefile-0.47-py2.py3-none-any.whl') as z:
 p.joinpath('reader-METADATA').write_bytes(z.read('olefile-0.47.dist-info/METADATA'))
`]);
  assert.equal(JSON.parse(await readFile(join(work, 'writer-package.json'), 'utf8')).version, '1.2.2');
  assert.match(await readFile(join(work, 'reader-METADATA'), 'utf8'), /Version: 0\.47\n/);
  await writeFile(join(work, 'requirements.txt'), `olefile==0.47 --hash=sha256:${pins.reader.sha256}\n`, { flag: 'wx' });
  run('python3', ['-m', 'venv', join(work, 'venv')]);
  const python = join(work, 'venv/bin/python');
  run(python, ['-m', 'pip', 'install', '--disable-pip-version-check', '--no-index', '--no-deps', '--require-hashes', '--find-links', work, '-r', join(work, 'requirements.txt')]);
  const source = await readFile(join(root, 'src/compoundStorage.ts'), 'utf8');
  await writeFile(join(work, 'codec.mjs'), ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ES2020 } }).outputText, { flag: 'wx' });
  const codec = await import(pathToFileURL(join(work, 'codec.mjs')).href);
  const propertySource = await readFile(join(root, 'src/propertyStorage.ts'), 'utf8');
  const encodingSource = await readFile(join(root, 'src/windowsEncoding.ts'), 'utf8');
  await writeFile(join(work, 'windowsEncoding.mjs'), ts.transpileModule(encodingSource, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ES2020 } }).outputText, { flag: 'wx' });
  await writeFile(join(work, 'propertyStorage.mjs'), ts.transpileModule(propertySource, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ES2020 } }).outputText.replace('./windowsEncoding.js', './windowsEncoding.mjs'), { flag: 'wx' });
  const properties = await import(pathToFileURL(join(work, 'propertyStorage.mjs')).href);
  const writerSource = await readFile(join(work, 'cfb.js'), 'utf8');
  assert.equal(sha256(writerSource), pins.writer.moduleSha256);
  // Standalone browser build has no imports; deny filesystem/process/network.
  const sandbox = { Uint8Array, Uint16Array, Uint32Array, console: { error(message) { throw Error(message); } } };
  runInNewContext(writerSource, sandbox, { timeout: 1000 });
  const CFB = sandbox.CFB; assert.equal(CFB.version, '1.2.2');
  const data = (size, salt = 0) => Uint8Array.from({ length: size }, (_, i) => (i * 17 + salt) % 251);
  const stream = (name, size) => ({ kind: 'stream', name, data: data(size, size) });
  const storage = children => ({ kind: 'storage', name: 'Root Entry', children });
  function flat(entry, path = []) {
    const metadata = { path, kind: entry.kind, stateBits: entry.stateBits ?? 0 };
    if (entry.kind === 'stream') return [{ ...metadata, size: entry.data.length, sha256: sha256(entry.data) }];
    const c = entry.clsid ?? new Uint8Array(16), h = Buffer.from(c).toString('hex');
    const guid = c.some(x => x) ? `${h.slice(6, 8)}${h.slice(4, 6)}${h.slice(2, 4)}${h.slice(0, 2)}-${h.slice(10, 12)}${h.slice(8, 10)}-${h.slice(14, 16)}${h.slice(12, 14)}-${h.slice(16, 20)}-${h.slice(20)}`.toUpperCase() : '';
    return [{ ...metadata, clsid: guid, created: String(entry.created ?? 0n), modified: String(entry.modified ?? 0n) },
      ...entry.children.flatMap(child => flat(child, [...path, child.name]))];
  }
  const sort = rows => rows.sort((a, b) => JSON.stringify(a.path).localeCompare(JSON.stringify(b.path)));
  const pythonReader = `import json,sys,hashlib,olefile
assert olefile.__version__ == '0.47'
with olefile.OleFileIO(sys.argv[1], raise_defects=olefile.DEFECT_INCORRECT) as o:
 result=[]
 for path in [[]]+o.listdir(streams=True,storages=True):
  e=o.direntries[o._find(path)] if path else o.root
  r={'path':path,'kind':'stream' if e.entry_type==2 else 'storage','stateBits':e.dwUserFlags}
  if e.entry_type==2:
   b=o.openstream(path).read(); r.update(size=len(b),sha256=hashlib.sha256(b).hexdigest())
  else: r.update(clsid=e.clsid,created=str(e.createTime),modified=str(e.modifyTime))
  result.append(r)
 assert not o.parsing_issues,o.parsing_issues
 print(json.dumps(result))
`;
  async function independentRead(name, input) {
    const bytes = codec.encodeCompoundStorage(input), file = join(work, `${name}.cfb`);
    await writeFile(file, bytes, { flag: 'wx' });
    const observed = JSON.parse(run(python, ['-c', pythonReader, file]));
    assert.deepEqual(sort(observed), sort(flat(input)));
    results.push({ name: `codec -> olefile: ${name}`, bytes: bytes.length, sha256: sha256(bytes), passed: true });
  }
  await independentRead('empty', storage([]));
  await independentRead('mini-cutoffs-unicode-metadata', { ...storage([
    ...[0, 1, 63, 64, 65, 4095, 4096, 4097].map(n => stream(`Data${n}`, n)),
    { ...storage([stream('地图😀', 199), { ...storage([]), name: 'Empty' }]), name: 'Nested',
      clsid: data(16, 4), stateBits: 0x81234567, created: 132000000000000001n, modified: 133000000000000005n },
  ]), clsid: data(16, 7), stateBits: 9, modified: 134000000000000009n });
  await independentRead('multiple-difat', storage([stream('Opaque', 17 * 1024 * 1024)]));
  await independentRead('directory-tree', storage(Array.from({ length: 511 }, (_, i) => stream(`N${i}`, i % 87))));

  // Independent reader for common scalar/string properties. olefile 0.47 does
  // not implement R4/R8/I1/I8/UI8, and has known Unicode-string parsing defects;
  // the separate Python struct checks below cover those packet representations.
  const hex = s => Uint8Array.from(s.match(/../g), pair => parseInt(pair, 16));
  const scalar = (type, n) => { const raw = new Uint8Array(8); new DataView(raw.buffer).setUint32(0, n, true); return { type, data: [...raw] }; };
  const wide = (type, text) => ({ type, data: [...Buffer.from(`${text}\0`, 'utf16le')] });
  const summaryId = hex('e0859ff2f94f6810ab9108002b27b3d9');
  const simple = { fmtid: summaryId, values: new Map([
    ['id:1', scalar(2, 1252)], ['id:2', { type: 30, data: [...Buffer.from('Synthetic title\0')] }],
    ['id:3', wide(8, 'Euro €')], ['id:14', scalar(3, 42)], ['id:15', scalar(11, 65535)],
    ['id:16', { type: 72, data: [...hex('78563412341278569abcdef001234567')] }],
  ]) };
  const propertyBytes = properties.encodePropertySetStream([simple]);
  const propertyContainer = storage([{ kind: 'stream', name: properties.propertySetStreamName(summaryId), data: propertyBytes }]);
  await independentRead('oleps-common', propertyContainer);
  const observedProperties = JSON.parse(run(python, ['-c', `import olefile,json,sys
with olefile.OleFileIO(sys.argv[1],raise_defects=olefile.DEFECT_INCORRECT) as o:
 p=o.getproperties('\\x05SummaryInformation')
 assert not o.parsing_issues,o.parsing_issues
 print(json.dumps({str(k):(v.hex() if isinstance(v,bytes) else v) for k,v in p.items()}))
`, join(work, 'oleps-common.cfb')]));
  assert.deepEqual(observedProperties, { 1: 1252, 2: Buffer.from('Synthetic title').toString('hex'), 3: '4575726f2080', 14: 42, 15: true, 16: '12345678-1234-5678-9ABC-DEF001234567' });
  results.push({ name: 'MS-OLEPS -> independent olefile.getproperties', passed: true });

  const widths = new Map([[0, 0], [1, 0], [2, 2], [3, 4], [4, 4], [5, 8], [10, 4], [11, 2], [16, 1], [17, 1], [18, 2], [19, 4], [20, 8], [21, 8], [64, 8], [72, 16]]);
  const all = { fmtid: data(16, 42), values: new Map([...widths].map(([type, width], index) => [`id:${index + 2}`, { type, data: Array.from({ length: type === 72 ? 16 : 8 }, (_, j) => j < width ? type === 11 ? 255 : 33 + j : 0) }])), names: new Map([[2, 'Scalar'], [20, '中文名']]) };
  all.values.set('id:20', wide(31, '中文😀'));
  all.values.set('id:21', wide(8, '内嵌\0BSTR'));
  all.values.set('id:22', { type: 30, data: [0xa4, 0xa4, 0xa4, 0xe5, 0] }); // CP950 中文 -> Unicode property set
  all.values.set('id:1', scalar(2, 1200));
  const allBytes = properties.encodePropertySetStream([all]);
  const allFile = join(work, 'oleps-all.bin'); await writeFile(allFile, allBytes, { flag: 'wx' });
  const expectedFile = join(work, 'oleps-expected.json');
  await writeFile(expectedFile, JSON.stringify([...all.values].map(([key, value]) => ({ id: Number(key.slice(3)), type: value.type, raw: value.data }))));
  run(python, ['-c', `import struct,json,sys
b=open(sys.argv[1],'rb').read(); expected=json.load(open(sys.argv[2]))
u16=lambda p:struct.unpack_from('<H',b,p)[0]
u32=lambda p:struct.unpack_from('<I',b,p)[0]
assert u16(0)==65534 and u16(2)==1 and u32(24)==1
s=u32(44); n=u32(s+4); t={u32(s+8+i*8):s+u32(s+12+i*8) for i in range(n)}
w={0:0,1:0,2:2,3:4,4:4,5:8,10:4,11:2,16:1,17:1,18:2,19:4,20:8,21:8,64:8,72:16}
for e in expected:
 p=t[e['id']]; ty=e['type']; raw=bytes(e['raw']); assert u16(p)==ty and u16(p+2)==0
 if ty in w:
  width=w[ty]; assert b[p+4:p+4+width]==raw[:width]
  assert not any(b[p+4+width:p+4+((width+3)//4)*4])
 else:
  text=raw.decode('cp950') if ty==30 else raw.decode('utf-16-le')
  payload=text.encode('utf-16-le'); assert u32(p+4)==(len(payload)//2 if ty==31 else len(payload))
  assert b[p+8:p+8+len(payload)]==payload
p=t[0]; assert u32(p)==2; p+=4; names={}
for _ in range(2):
 id=u32(p); length=u32(p+4); p+=8; names[id]=b[p:p+length*2].decode('utf-16-le').rstrip('\\0'); p+=(length*2+3)//4*4
assert names=={2:'Scalar',20:'中文名'},names
print('Independent Python struct checked all 19 supported VARTYPEs, dictionary and lengths')
`, allFile, expectedFile]);
  results.push({ name: 'MS-OLEPS all supported scalar/string packets -> independent Python struct checks', passed: true });

  // SheetJS 1.2.2 pads unused FAT/MiniFAT entries with END instead of FREE.
  // Use an EXACTLY full allocator layout to obtain standard independent output;
  // do not patch its bytes or relax our strict parser to hide that writer defect.
  // 128 mini sectors: 4095 + 4031 bytes + SheetJS's own 4-byte marker.
  // 128 physical sectors: FAT 1 + MiniFAT 1 + directory 2 + data 108 + mini stream 16.
  const independent = CFB.utils.cfb_new({ root: 'Root Entry' });
  const expected = new Map([['Mini', data(4095, 4095)], ['Box/地图', data(4031, 4031)], ['Large', data(108 * 512, 99)]]);
  for (const [name, bytes] of expected) CFB.utils.cfb_add(independent, name, bytes);
  const independentBytes = new Uint8Array(CFB.write(independent, { type: 'array', fileType: 'cfb' }));
  assert.equal(independentBytes.length, 129 * 512);
  const decoded = codec.decodeCompoundStorage(independentBytes);
  const decodedMap = new Map(flat(decoded).filter(row => row.kind === 'stream').map(row => [row.path.join('/'), row]));
  for (const [name, bytes] of expected) assert.equal(decodedMap.get(name)?.sha256, sha256(bytes));
  assert.equal(decodedMap.size, expected.size + 1); // tool marker, not game data
  const independentFile = join(work, 'independent-sheetjs.cfb');
  await writeFile(independentFile, independentBytes, { flag: 'wx' });
  assert.deepEqual(sort(JSON.parse(run(python, ['-c', pythonReader, independentFile]))), sort(flat(decoded)));
  results.push({ name: 'unmodified SheetJS writer -> codec AND olefile', bytes: independentBytes.length, sha256: sha256(independentBytes), passed: true });
  if (process.argv.includes('--write-fixture')) {
    await mkdir(join(root, 'tests/fixtures/cfb'), { recursive: true });
    await writeFile(join(root, 'tests/fixtures/cfb/independent-sheetjs-v3.cfb'), independentBytes, { flag: 'wx' });
  }
  assert.equal(sha256(await readFile(join(root, 'src/compoundStorage.ts'))), sha256(source), 'Codec changed during verification');
  assert.equal(sha256(await readFile(join(root, 'src/propertyStorage.ts'))), sha256(propertySource), 'Property codec changed during verification');
  assert.equal(sha256(await readFile(join(root, 'src/windowsEncoding.ts'))), sha256(encodingSource), 'Encoding codec changed during verification');
  console.log(JSON.stringify({ scope, sourceSha256: sha256(source), propertySourceSha256: sha256(propertySource), encodingSourceSha256: sha256(encodingSource), pins, results }, null, 2));
} catch (error) { failure = error; }
finally {
  // Delete only this invocation's real, uniquely allocated temporary directory.
  assert.equal(await realpath(work), work);
  assert.equal(dirname(work), tmpdir());
  assert(work.startsWith(join(tmpdir(), 'ra2-cfb-interop-')));
  await rm(work, { recursive: true });
  console.log('Cleanup: isolated tools/venv and generated temporary containers removed.');
}
if (failure) throw failure;
