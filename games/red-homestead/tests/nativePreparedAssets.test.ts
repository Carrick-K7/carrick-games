import { afterEach, describe, expect, it } from 'vitest';
import { chmod, lstat, mkdir, mkdtemp, readFile, realpath, rm, symlink, utimes, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import ts from 'typescript';
import { EXTERNAL, PINS, WORKSPACE, prepareNativeAssets, prepareSynthetic } from '../tools/prepareNativeAssets.mjs';
import { LIMITS, POLICY, canonical, hash, projectLock, tarArchive, textOnly } from '../tools/nativePreparedSupport.mjs';
import { NATIVE, OWNER, V86_REVISION, V86_TREE, REQUIRED_BUILD, REQUIRED_NATIVE_SOURCE, REQUIRED_LIBRARIES, declaredClosure, preferredV86Inventory, verifyNativeEvidence, verifyGitBlob } from '../tools/nativePreparedSources.mjs';

type Pin = { path: string; bytes: number; sha256: string };
type Source = { root: string; path: string; bytes: number; sha256: string; mode: string };
type Plan = { schemaVersion: number; policy: string; runtimeVersion: string; sources: Source[]; omittedV86: { path: string; reason: string }[] };
type Fixture = { base: string; root: string; sources: Map<string, Buffer>; pins: Record<string, Pin>; lock: any; owner: any; plan: Plan };
const owned = new Set<string>();
async function put(path: string, bytes: string | Buffer) { await mkdir(dirname(path), { recursive: true }); await writeFile(path, bytes); }
function manifest(f: Fixture): Plan {
  return { schemaVersion: 2, policy: POLICY, runtimeVersion: 'prepared-1', omittedV86: [], sources: [...f.sources].map(([name, bytes]) => ({ root: name.split('/')[0], path: name.slice(name.indexOf('/') + 1), bytes: bytes.length, sha256: hash(bytes), mode: name.endsWith('tools/build.sh') ? '0755' : '0644' })) };
}
async function source(f: Fixture, root: string, path: string, value: string | Buffer) {
  const bytes = Buffer.isBuffer(value) ? value : Buffer.from(value);
  f.sources.set(`${root}/${path}`, bytes); await put(join(f.base, root, path), bytes);
}
async function repin(f: Fixture) { f.plan = manifest(f); }
async function removeOwned(f: Fixture, path: string) {
  const absolute = resolve(path);
  if (!owned.has(f.base) || absolute !== path || !absolute.startsWith(`${f.base}/`) || await realpath(f.base) !== f.base) throw new Error('Unsafe fixture deletion');
  // Parent fixture is exclusively created and recorded; rm does not follow links.
  await rm(absolute, { recursive: true, force: true });
}
afterEach(async () => {
  for (const path of owned) {
    if (dirname(path) !== EXTERNAL || !/^synthetic-[A-Za-z0-9-]+$/.test(path.slice(EXTERNAL.length + 1)) || await realpath(path) !== path) throw new Error('Unsafe fixture cleanup');
    await rm(path, { recursive: true, force: true }); owned.delete(path);
  }
});
async function fixture(): Promise<Fixture> {
  await mkdir(EXTERNAL, { recursive: true });
  expect(await realpath(EXTERNAL)).toBe(EXTERNAL);
  const base = await mkdtemp(join(EXTERNAL, 'synthetic-')); owned.add(base);
  const f = { base, root: join(base, 'workspace'), sources: new Map(), pins: {}, lock: {}, owner: {}, plan: {} } as Fixture;
  await put(join(base, 'synthetic-fixture.json'), JSON.stringify({ schemaVersion: 1, purpose: 'synthetic-fixture-only' }));
  for (const path of [...REQUIRED_BUILD, ...REQUIRED_NATIVE_SOURCE]) await source(f, 'workspace', path, path.endsWith('.json') ? '{}' : '// SYNTHETIC fixture source, not third-party implementation or license\n');
  const root = { name: 'synthetic-root', private: true, type: 'module', engines: { node: '>=22.18.0' }, workspaces: ['games/*', 'packages/*'], devDependencies: { 'fake-compiler': '^1.0.0', typescript: ts.version } };
  await source(f, 'workspace', 'package.json', JSON.stringify(root));
  const packages: any = {
    [OWNER]: { name: '@carrick/game-red-homestead', version: '0.2.0', private: true, type: 'module', exports: './src/index.ts', dependencies: { '@carrick/game-sdk': '*', '@carrick/lifecycle': '*', '@carrick/ra2-native': '*' } },
    'packages/game-sdk': { name: '@carrick/game-sdk', version: '1.0.0', exports: './src/index.ts' },
    'packages/lifecycle': { name: '@carrick/lifecycle', version: '0.1.0', exports: './src/index.ts', dependencies: { '@carrick/game-sdk': '*' } },
    [NATIVE]: { name: '@carrick/ra2-native', version: '0.0.0', exports: './src/index.ts', dependencies: {} },
  };
  f.owner = packages[OWNER];
  const records: any = { '': { name: root.name, engines: root.engines, workspaces: root.workspaces, devDependencies: root.devDependencies } };
  for (const [dir, pkg] of Object.entries<any>(packages)) {
    await source(f, 'workspace', `${dir}/package.json`, JSON.stringify(pkg));
    records[dir] = { name: pkg.name, version: pkg.version, ...(pkg.dependencies ? { dependencies: pkg.dependencies } : {}) };
    records[`node_modules/${pkg.name}`] = { resolved: dir, link: true };
  }
  await source(f, 'workspace', `${OWNER}/src/index.ts`, "import { native } from '@carrick/ra2-native'; import { lifecycle } from '@carrick/lifecycle'; export const owner = [native, lifecycle];\n");
  await source(f, 'workspace', `${NATIVE}/src/index.ts`, 'export const native = 1;\n');
  await source(f, 'workspace', 'packages/game-sdk/src/index.ts', 'export const sdk = 1;\n');
  await source(f, 'workspace', 'packages/lifecycle/src/index.ts', "import { sdk } from '@carrick/game-sdk'; export const lifecycle = sdk;\n");
  records['node_modules/typescript'] = { version: ts.version, resolved: 'https://example.invalid/typescript.tgz', integrity: 'sha512-c3ludGhldGlj' };
  records['node_modules/fake-compiler'] = { version: '1.0.1', resolved: 'https://example.invalid/compiler.tgz', integrity: 'sha512-c3ludGhldGlj', dependencies: { 'fake-parser': '^2.0.0' }, optionalDependencies: { 'fake-platform': '1.0.0' } };
  records['node_modules/fake-parser'] = { version: '2.0.1', resolved: 'https://example.invalid/parser.tgz', integrity: 'sha512-cGFyc2Vy' };
  records['node_modules/fake-platform'] = { version: '1.0.0', resolved: 'https://example.invalid/platform.tgz', integrity: 'sha512-cGxhdGZvcm0=', os: ['other'] };
  records['games/unrelated'] = { name: '@carrick/game-unrelated', version: '1.0.0', dependencies: { unrelated: '1.0.0' } };
  records['node_modules/unrelated'] = { version: '1.0.0' };
  f.lock = { name: root.name, lockfileVersion: 3, requires: true, packages: records };
  await put(join(f.root, 'package-lock.json'), JSON.stringify(f.lock));
  const artifactBytes = { cpu: Buffer.from('SYNTHETIC WASM, never executed'), firmware: Buffer.from('SYNTHETIC firmware, never executed'), worklet: Buffer.from('// SYNTHETIC worklet\n') };
  for (const [key, bytes] of Object.entries(artifactBytes)) f.pins[key] = { path: PINS[key].path, bytes: bytes.length, sha256: hash(bytes) };
  await put(join(base, 'inputs/cpu.wasm'), artifactBytes.cpu);
  await put(join(f.root, NATIVE, 'src/upstream/vm86/boot.bin'), artifactBytes.firmware);
  await source(f, 'workspace', `${NATIVE}/src/upstream/adapter/pcmStreamWorklet.js`, artifactBytes.worklet);
  await source(f, 'workspace', `${NATIVE}/src/artifacts.ts`, `export const NATIVE_ARTIFACTS = Object.freeze(${JSON.stringify(f.pins)});\n`);
  await source(f, 'workspace', `${NATIVE}/browser-build/serve-original.mjs`, `export const PINNED_ARTIFACTS = Object.freeze(${JSON.stringify(f.pins)});\n`);
  await source(f, 'v86', 'src/cpu.rs', '// Synthetic preferred CPU source\n');
  await source(f, 'v86', 'Makefile', '# Synthetic build recipe\n');
  await source(f, 'v86', 'tools/build.sh', '#!/bin/sh\n# Synthetic source only; never executed\n');
  await source(f, 'materials', 'NOTICE.txt', 'SYNTHETIC ONLY. No actual third-party code or licenses. No EA or user data.\n');
  await source(f, 'materials', 'REBUILD.md', 'Synthetic preparation fixture only; not a rebuild claim.\n');
  await source(f, 'materials', 'toolchain.json', JSON.stringify({ schemaVersion: 2, producer: { node: process.version, typescript: ts.version } }));
  await repin(f); return f;
}
const prepare = (f: Fixture, options = {}) => prepareSynthetic({ fixture: f.base, plan: f.plan, pins: f.pins, ...options });
function unpack(archive: Buffer) {
  const files = new Map<string, { bytes: Buffer; mode: number; uid: number; gid: number; mtime: number }>();
  const text = (bytes: Buffer) => bytes.toString('ascii').replace(/\0.*$/, '');
  for (let offset = 0; offset < archive.length - 1024;) {
    const header = archive.subarray(offset, offset + 512), size = parseInt(text(header.subarray(124, 136)), 8);
    const checksum = parseInt(text(header.subarray(148, 156)), 8), copy = Buffer.from(header); copy.fill(32, 148, 156);
    expect(copy.reduce((a, b) => a + b, 0)).toBe(checksum);
    expect(header[156]).toBe(48); expect(text(header.subarray(257, 263))).toBe('ustar');
    const prefix = text(header.subarray(345, 500)), name = `${prefix ? `${prefix}/` : ''}${text(header.subarray(0, 100))}`;
    expect(files.has(name)).toBe(false);
    files.set(name, { bytes: archive.subarray(offset + 512, offset + 512 + size), mode: parseInt(text(header.subarray(100, 108)), 8), uid: parseInt(text(header.subarray(108, 116)), 8), gid: parseInt(text(header.subarray(116, 124)), 8), mtime: parseInt(text(header.subarray(136, 148)), 8) });
    offset += 512 + Math.ceil(size / 512) * 512;
  }
  expect(archive.subarray(-1024).every(byte => byte === 0)).toBe(true); return files;
}

describe('game-owned native prepared inputs (synthetic source mechanism only)', () => {
  it('real CLI and API fail closed without reviewed inputs, before external source/public IO', async () => {
    // Do not fossilize the legacy game manifest: after the parent adopts native,
    // absence of an explicit reviewed plan must still fail without cache IO.
    const pkg = JSON.parse(await readFile(join(WORKSPACE, OWNER, 'package.json'), 'utf8'));
    const missingConsumer = REQUIRED_LIBRARIES.some(name => !pkg.dependencies?.[name]);
    await expect(prepareNativeAssets()).rejects.toThrow(missingConsumer ? 'Owner does not declare required native consumer' : 'Missing reviewed source manifest');
    const result = spawnSync(process.execPath, [join(WORKSPACE, OWNER, 'tools/prepareNativeAssets.mjs')], { encoding: 'utf8', timeout: 15000 });
    expect(result.error).toBeUndefined(); expect(result.status).toBe(1);
    expect(result.stderr).toContain(missingConsumer ? 'Owner does not declare required native consumer' : 'Provide an explicitly reviewed --plan');
  });
  it('defaults to dry-run; emits a bounded nonrecursive archive and self-consistent hash DAG', async () => {
    const f = await fixture(), out = join(f.base, 'output'), result = await prepare(f, { out });
    await expect(lstat(out)).rejects.toMatchObject({ code: 'ENOENT' });
    const identity = JSON.parse(result.files.get('identity.json')!.toString());
    expect(hash(Buffer.from(`${canonical(identity.inputs)}\n`))).toBe(result.R);
    expect(identity.inputs).not.toHaveProperty('runtimeSha256'); expect(identity.inputs).not.toHaveProperty('revision');
    expect(result.manifest.status).toBe('synthetic-only'); expect(identity.runtime.id).toBe('red-homestead-native-synthetic');
    const archive = result.files.get(result.manifest.sourceArchive.path)!;
    expect(hash(archive)).toBe(result.manifest.sourceArchive.sha256);
    const entries = unpack(archive), paths = [...entries.keys()]; expect(paths).toEqual([...paths].sort());
    expect(paths).toContain(`workspace/${NATIVE}/src/upstream/vm86/boot.asm`);
    expect(paths).toContain('v86/src/cpu.rs'); expect(paths).toContain('lock-projection/package-lock.json');
    expect(paths).not.toContain('workspace/package-lock.json');
    expect(paths.some(path => /\.(exe|dll|mix|theme|map|sav|cgrsav|png|bin|wasm|tar)$|\/(public|node_modules|\.git|dist|artifacts)\//i.test(path))).toBe(false);
    for (const entry of entries.values()) { expect(entry.uid).toBe(0); expect(entry.gid).toBe(0); expect(entry.mtime).toBe(0); expect([0o644, 0o755]).toContain(entry.mode); }
    expect(entries.get('v86/tools/build.sh')!.mode).toBe(0o755);
    for (const entry of result.manifest.files) expect(hash(result.files.get(entry.path))).toBe(entry.sha256);
  });
  it('is byte-reproducible despite source order, file mtimes and caller filesystem modes', async () => {
    const f = await fixture(), first = await prepare(f);
    f.plan.sources.reverse();
    await utimes(join(f.base, 'v86/src/cpu.rs'), 123456, 123456); await chmod(join(f.base, 'v86/src/cpu.rs'), 0o600);
    const second = await prepare(f);
    expect(second.R).toBe(first.R); expect(second.files).toEqual(first.files);
  });
  it('projects relevant root tools/transitive/optional dependencies, ignoring unrelated games and lock records', async () => {
    const f = await fixture(), first = await prepare(f);
    f.lock.packages['games/unrelated'].version = '99.0.0'; f.lock.packages['node_modules/unrelated'] = { nonsense: 'unrelated malformed record' };
    await put(join(f.root, 'package-lock.json'), JSON.stringify(f.lock, null, 4));
    await put(join(f.root, 'games/unrelated/package.json'), '{BROKEN');
    const second = await prepare(f); expect(second.R).toBe(first.R); expect(second.files).toEqual(first.files);
    const closure = await declaredClosure(f.root, LIMITS), projection = projectLock(closure.rootPackage, closure.lock, closure.workspaces);
    expect(projection.lock.packages).toHaveProperty('node_modules/fake-parser'); expect(projection.lock.packages).toHaveProperty('node_modules/fake-platform');
    expect(projection.lock.packages).not.toHaveProperty('games/unrelated'); expect(projection.lock.packages).not.toHaveProperty('node_modules/unrelated');
    expect(projectLock(projection.root, projection.lock, closure.workspaces)).toEqual(projection);
  });
  it.each(['source', 'preferred source', 'artifact', 'related package version', 'toolchain lock', 'build material'])('invalidates R and old prepared output after reviewed %s changes', async kind => {
    const f = await fixture(), out = join(f.base, 'prepared'), first = await prepare(f, { mode: 'write', out });
    if (kind === 'source') await source(f, 'workspace', `${OWNER}/src/index.ts`, f.sources.get(`workspace/${OWNER}/src/index.ts`)!.toString() + '// changed owner adapter\n');
    if (kind === 'preferred source') await source(f, 'v86', 'src/cpu.rs', '// changed synthetic CPU\n');
    if (kind === 'build material') await source(f, 'materials', 'REBUILD.md', 'Reviewed changed synthetic build instructions\n');
    if (kind === 'artifact') {
      const bytes = Buffer.from('changed synthetic CPU'); await put(join(f.base, 'inputs/cpu.wasm'), bytes); f.pins.cpu = { ...f.pins.cpu, bytes: bytes.length, sha256: hash(bytes) };
      await source(f, 'workspace', `${NATIVE}/src/artifacts.ts`, `export const NATIVE_ARTIFACTS = Object.freeze(${JSON.stringify(f.pins)});`);
      await source(f, 'workspace', `${NATIVE}/browser-build/serve-original.mjs`, `export const PINNED_ARTIFACTS = Object.freeze(${JSON.stringify(f.pins)});`);
    }
    if (kind === 'related package version') { f.owner.version = '0.3.0'; f.lock.packages[OWNER].version = f.owner.version; await source(f, 'workspace', `${OWNER}/package.json`, JSON.stringify(f.owner)); }
    if (kind === 'toolchain lock') f.lock.packages['node_modules/fake-parser'].version = '2.0.2';
    await put(join(f.root, 'package-lock.json'), JSON.stringify(f.lock)); await repin(f);
    const current = await prepare(f); expect(current.R).not.toBe(first.R);
    await expect(prepare(f, { mode: 'check', out })).rejects.toThrow(/missing\/unexpected|corrupt\/stale/);
  });
  it('does not repair stale source/artifact pins, even in write mode', async () => {
    const f = await fixture(), old = canonical(f.plan);
    await put(join(f.base, 'v86/src/cpu.rs'), '// changed without review');
    await expect(prepare(f, { mode: 'write', out: join(f.base, 'refused') })).rejects.toThrow('Source pin stale/corrupt');
    expect(canonical(f.plan)).toBe(old); await expect(lstat(join(f.base, 'refused'))).rejects.toMatchObject({ code: 'ENOENT' });
    await put(join(f.base, 'v86/src/cpu.rs'), f.sources.get('v86/src/cpu.rs')!);
    await put(join(f.base, 'inputs/cpu.wasm'), 'bad'); await expect(prepare(f)).rejects.toThrow('Artifact stale/corrupt');
  });
  it.each(['missing', 'unexpected', 'corrupt', 'empty-directory', 'mode', 'symlink'])('refuses %s prepared output without modifying it', async kind => {
    const f = await fixture(), out = join(f.base, 'prepared'); await prepare(f, { mode: 'write', out });
    if (kind === 'missing') await removeOwned(f, join(out, 'cpu.wasm'));
    if (kind === 'unexpected') await put(join(out, 'extra.txt'), 'foreign');
    if (kind === 'corrupt') await put(join(out, 'identity.json'), '{}');
    if (kind === 'empty-directory') await mkdir(join(out, 'extra-directory'));
    if (kind === 'mode') await chmod(join(out, 'identity.json'), 0o600);
    if (kind === 'symlink') { await removeOwned(f, join(out, 'cpu.wasm')); await symlink(join(f.base, 'inputs/cpu.wasm'), join(out, 'cpu.wasm')); }
    await expect(prepare(f, { mode: 'check', out })).rejects.toThrow();
    await expect(prepare(f, { mode: 'write', out })).rejects.toThrow('Output collision');
  });
  it('accepts an exact external candidate and refuses existing output or public/outside paths', async () => {
    const f = await fixture(), out = join(f.base, 'candidate');
    await prepare(f, { mode: 'write', out }); await prepare(f, { mode: 'check', out });
    await expect(prepare(f, { mode: 'write', out })).rejects.toThrow('Output collision');
    await expect(prepare(f, { mode: 'write', out: join(f.root, OWNER, 'public/native') })).rejects.toThrow('owned external');
    await expect(prepare(f, { mode: 'write', out: '/tmp/unowned-prepared' })).rejects.toThrow('owned external');
  });
  it('rejects undeclared dependencies, unused adapters and undeclared source imports', async () => {
    const f = await fixture(); delete f.owner.dependencies['@carrick/ra2-native'];
    await source(f, 'workspace', `${OWNER}/package.json`, JSON.stringify(f.owner));
    await expect(prepare(f)).rejects.toThrow('Owner does not declare');
    f.owner.dependencies['@carrick/ra2-native'] = '*'; await source(f, 'workspace', `${OWNER}/package.json`, JSON.stringify(f.owner));
    await source(f, 'workspace', `${OWNER}/src/index.ts`, 'export const legacySimulation = true;'); await repin(f);
    await expect(prepare(f)).rejects.toThrow('Owner entry does not consume');
    await source(f, 'workspace', `${OWNER}/src/index.ts`, "import x from '@carrick/undeclared'; export { x };"); await repin(f);
    await expect(prepare(f)).rejects.toThrow('Undeclared runtime import');
  });
  it('rejects dependency cycles and stale workspace lock declarations', async () => {
    const f = await fixture(); f.lock.packages[OWNER].version = '0.9.0'; await put(join(f.root, 'package-lock.json'), JSON.stringify(f.lock));
    await expect(prepare(f)).rejects.toThrow('Stale workspace lock identity');
    f.lock.packages[OWNER].version = f.owner.version;
    const pkg = { name: '@carrick/game-sdk', version: '1.0.0', exports: './src/index.ts', dependencies: { '@carrick/lifecycle': '*' } };
    await source(f, 'workspace', 'packages/game-sdk/package.json', JSON.stringify(pkg)); f.lock.packages['packages/game-sdk'].dependencies = pkg.dependencies;
    await put(join(f.root, 'package-lock.json'), JSON.stringify(f.lock)); await repin(f);
    await expect(prepare(f)).rejects.toThrow('Workspace dependency cycle');
  });
  it.each(['../escape.ts', '/absolute.ts', 'src/game.EXE', 'src/game.MIX', 'src/data.theme', 'src/derived.MAP', 'src/save.cgrsav', 'src/screenshot.png', 'src/.git/config', 'src/node_modules/a.ts', 'src/dist/a.ts', 'src/artifacts/a.ts', 'public/native/identity.json'])('rejects forbidden source path %s before reading it', async path => {
    const f = await fixture(); f.plan.sources.push({ ...f.plan.sources[0], path });
    await expect(prepare(f)).rejects.toThrow(/Unsafe relative path|Forbidden source asset/);
  });
  it('refuses source collisions, missing preferred files and undeclared binary source', async () => {
    const f = await fixture(); f.plan.sources.push({ ...f.plan.sources[0] });
    await expect(prepare(f)).rejects.toThrow('Source collision'); f.plan.sources.pop();
    f.plan.sources = f.plan.sources.filter(record => !(record.root === 'v86' && record.path === 'src/cpu.rs'));
    await expect(prepare(f)).rejects.toThrow('Source manifest missing/unexpected'); await repin(f);
    await removeOwned(f, join(f.base, 'v86/src/cpu.rs')); await expect(prepare(f)).rejects.toThrow('Source manifest missing/unexpected');
    await source(f, 'v86', 'src/cpu.rs', Buffer.from([0, 1, 2])); await repin(f); await expect(prepare(f)).rejects.toThrow('Undeclared binary source');
  });
  it('refuses preferred-source URLs or a source-only stub without the pinned Git inventory', async () => {
    const f = await fixture(); await expect(preferredV86Inventory(join(f.base, 'v86'), [], LIMITS)).rejects.toThrow();
    f.plan.sources[0].root = 'https://upstream.invalid/source'; await expect(prepare(f)).rejects.toThrow('Undeclared source root');
  });
  it('refuses source file and ancestor symlinks', async () => {
    const f = await fixture(); await removeOwned(f, join(f.base, 'v86/src/cpu.rs'));
    await symlink(join(f.base, 'v86/Makefile'), join(f.base, 'v86/src/cpu.rs')); await expect(prepare(f)).rejects.toThrow('Symlink refused');
    await removeOwned(f, join(f.base, 'v86/src')); await symlink(join(f.base, 'materials'), join(f.base, 'v86/src')); await expect(prepare(f)).rejects.toThrow('Symlink refused');
  });
  it.each([{ files: 1 }, { fileBytes: 8 }, { totalBytes: 1 }, { directories: 1 }, { depth: 1 }, { archiveBytes: 1024 }])('enforces hard bounded budgets %j', async limitOverrides => {
    const f = await fixture(); await expect(prepare(f, { limitOverrides })).rejects.toThrow(/budget|bounded regular/);
  });
  it('rejects inflated budgets, pin disagreement, nonliteral pins and wrong toolchain evidence', async () => {
    const f = await fixture(); await expect(prepare(f, { limitOverrides: { files: LIMITS.files + 1 } })).rejects.toThrow('Invalid budget');
    await source(f, 'workspace', `${NATIVE}/browser-build/serve-original.mjs`, 'export const PINNED_ARTIFACTS = {};'); await repin(f);
    await expect(prepare(f)).rejects.toThrow('Artifact pin disagreement');
    await source(f, 'workspace', `${NATIVE}/browser-build/serve-original.mjs`, 'export const PINNED_ARTIFACTS = evaluateUntrustedCode();'); await repin(f);
    await expect(prepare(f)).rejects.toThrow('Nonliteral pins');
    await source(f, 'workspace', `${NATIVE}/browser-build/serve-original.mjs`, `export const PINNED_ARTIFACTS = ${JSON.stringify(f.pins)};`);
    await source(f, 'materials', 'toolchain.json', JSON.stringify({ schemaVersion: 2, producer: { node: 'wrong', typescript: ts.version } })); await repin(f);
    await expect(prepare(f)).rejects.toThrow('toolchain material');
  });
  it.each(['v22.18.0', 'v22.23.4', 'v24.0.0'])('v2 pure check under simulated Node %s retains producer R/bytes and never writes', async checkerNodeVersion => {
    // This changes only a synthetic observation; it does NOT execute another
    // Node runtime, compile code, or prove an actual Node22 rebuild.
    const f = await fixture(), out = join(f.base, 'candidate'), original = await prepare(f, { mode: 'write', out });
    const snapshot = async () => Promise.all([...original.files.keys()].map(async path => {
      const stat = await lstat(join(out, path));
      return { path, sha256: hash(await readFile(join(out, path))), ino: stat.ino, mtimeMs: stat.mtimeMs, ctimeMs: stat.ctimeMs, mode: stat.mode };
    }));
    const before = await snapshot(), beforePlan = canonical(f.plan), beforeMaterial = await readFile(join(f.base, 'materials/toolchain.json'));
    const checked = await prepare(f, { mode: 'check', out, checkerNodeVersion });
    expect(checked.R).toBe(original.R); expect(checked.files).toEqual(original.files);
    const identity = JSON.parse(checked.files.get('identity.json')!.toString());
    expect(identity.schemaVersion).toBe(2); expect(identity.inputs.algorithm).toBe('red-homestead-native-prepared-v2');
    expect(identity.inputs.producerToolchain).toEqual({ node: process.version, typescript: ts.version });
    expect(identity.inputs.verificationProtocol.node).toBe('stable-22-gte-22.18.0-or-24.x');
    expect(identity.inputs).not.toHaveProperty('checkerNode'); expect(identity.inputs).not.toHaveProperty('preparationToolchain');
    expect(await snapshot()).toEqual(before); expect(canonical(f.plan)).toBe(beforePlan);
    expect(await readFile(join(f.base, 'materials/toolchain.json'))).toEqual(beforeMaterial);
  });
  it.each(['producer', 'material', 'typescript-lock', 'producer-typescript', 'source', 'artifact'])('v2 cross-Node check still refuses changed %s and cannot repair pins/output', async kind => {
    const f = await fixture(), out = join(f.base, 'candidate'), original = await prepare(f, { mode: 'write', out });
    if (kind === 'producer' || kind === 'producer-typescript') await source(f, 'materials', 'toolchain.json', JSON.stringify({ schemaVersion: 2, producer: { node: kind === 'producer' ? (process.version === 'v22.23.4' ? 'v24.22.1' : 'v22.23.4') : process.version, typescript: kind === 'producer-typescript' ? '0.0.1' : ts.version } }));
    if (kind === 'material') await source(f, 'materials', 'REBUILD.md', 'Changed reviewed producer build recipe\n');
    if (kind === 'typescript-lock') { f.lock.packages['node_modules/typescript'].version = '0.0.1'; await put(join(f.root, 'package-lock.json'), JSON.stringify(f.lock)); }
    if (kind === 'source') await source(f, 'v86', 'src/cpu.rs', '// Changed preferred source\n');
    if (kind === 'artifact') await put(join(f.base, 'inputs/cpu.wasm'), 'corrupt artifact');
    await repin(f); const planBefore = canonical(f.plan);
    await expect(prepare(f, { mode: 'check', out, checkerNodeVersion: 'v22.23.4' })).rejects.toThrow(/missing\/unexpected|corrupt\/stale|TypeScript|Artifact stale/);
    expect(canonical(f.plan)).toBe(planBefore);
    for (const [path, bytes] of original.files) expect(await readFile(join(out, path))).toEqual(bytes);
  });
  it('v2 generation still requires exact producer Node/TS and synthetic overrides cannot impersonate producers', async () => {
    const f = await fixture(), out = join(f.base, 'refused');
    const producerNode = process.version === 'v22.23.4' ? 'v24.22.1' : 'v22.23.4';
    await source(f, 'materials', 'toolchain.json', JSON.stringify({ schemaVersion: 2, producer: { node: producerNode, typescript: ts.version } })); await repin(f);
    await expect(prepare(f)).rejects.toThrow('Generation Node does not match');
    await expect(prepare(f, { mode: 'write', out })).rejects.toThrow('Generation Node does not match');
    await expect(prepare(f, { mode: 'write', out, checkerNodeVersion: producerNode })).rejects.toThrow('check-only');
    await expect(lstat(out)).rejects.toMatchObject({ code: 'ENOENT' });
    await source(f, 'materials', 'toolchain.json', JSON.stringify({ schemaVersion: 2, producer: { node: process.version, typescript: '0.0.1' } })); await repin(f);
    await expect(prepare(f)).rejects.toThrow('TypeScript must match');
    await expect(prepareNativeAssets({ checkerNodeVersion: producerNode } as any)).rejects.toThrow('no checker/producer version overrides');
    const cli = spawnSync(process.execPath, [join(WORKSPACE, OWNER, 'tools/prepareNativeAssets.mjs'), '--checker-node', producerNode], { encoding: 'utf8', timeout: 15000 });
    expect(cli.status).toBe(1); expect(cli.stderr).toContain('Unknown option: --checker-node');
  });
  it('v2 rejects unknown/legacy schemas, missing producer fields and unsupported checker Nodes', async () => {
    const f = await fixture(), out = join(f.base, 'candidate'); await prepare(f, { mode: 'write', out });
    for (const checkerNodeVersion of ['v20.19.0', 'v22.17.9', 'v23.1.0', 'v26.0.0', 'v24.0.0-rc.1', 'garbage']) await expect(prepare(f, { mode: 'check', out, checkerNodeVersion })).rejects.toThrow('Unsupported checker Node');
    const originalMaterial = f.sources.get('materials/toolchain.json')!;
    for (const material of [
      { schemaVersion: 1, node: process.version, typescript: ts.version },
      { schemaVersion: 3, producer: { node: process.version, typescript: ts.version } },
      { schemaVersion: 2 }, { schemaVersion: 2, producer: { node: process.version } },
      { schemaVersion: 2, producer: { node: process.version, typescript: ts.version }, ignoreProducer: true },
    ]) {
      await source(f, 'materials', 'toolchain.json', JSON.stringify(material)); await repin(f);
      await expect(prepare(f, { mode: 'check', out, checkerNodeVersion: 'v22.23.4' })).rejects.toThrow(/schema|producer toolchain material/);
    }
    await source(f, 'materials', 'toolchain.json', originalMaterial); await repin(f);
    for (const schemaVersion of [1, 3]) { f.plan.schemaVersion = schemaVersion; await expect(prepare(f, { mode: 'check', out })).rejects.toThrow('Unsupported source plan'); }
    f.plan.schemaVersion = 2; f.plan.policy = 'red-homestead-native-prepared-v1';
    await expect(prepare(f, { mode: 'check', out })).rejects.toThrow('Unsupported source plan');
  });
  it('requires runtime entry reachability, not named type-only native/lifecycle imports', async () => {
    const f = await fixture();
    await source(f, 'workspace', `${OWNER}/src/index.ts`, "import { type native } from '@carrick/ra2-native'; import { type lifecycle } from '@carrick/lifecycle'; export const oldEntry = true;\n");
    await repin(f); await expect(prepare(f)).rejects.toThrow('Owner entry does not consume');
  });
  it('checks synthetic source receipts against assembly, browser generator, MIX and patch bytes', async () => {
    const f = await fixture();
    const digest = (path: string) => hash(f.sources.get(`workspace/${NATIVE}/${path}`)!);
    const json = (path: string, value: unknown) => source(f, 'workspace', `${NATIVE}/${path}`, JSON.stringify(value));
    const upstream = [...f.sources].filter(([path]) => path.startsWith(`workspace/${NATIVE}/src/upstream/`)).map(([path, bytes]) => ({ path: path.slice('workspace/'.length), sha256: hash(bytes) }));
    await json('third-party/ra2vm/SOURCE_MANIFEST.json', { revision: 'fc4dd415628216e21e09e80d233ba228692b12dc', files: [...upstream, { path: `${NATIVE}/src/upstream/vm86/boot.bin`, correspondingSource: `${NATIVE}/src/upstream/vm86/boot.asm`, sha256: f.pins.firmware.sha256 }], notices: [{ path: `${NATIVE}/third-party/ra2vm/LICENSE`, sha256: digest('third-party/ra2vm/LICENSE') }] });
    await json('third-party/firmware/thread-tls-build-evidence.json', { firmwareSha256: f.pins.firmware.sha256, bytes: f.pins.firmware.bytes, sourceSha256: digest('src/upstream/vm86/boot.asm') });
    await json('third-party/v86-js/provenance.json', { sourceRevision: V86_REVISION, sourceSha256: digest('third-party/v86-js/libv86.original.mjs'), licenseSha256: digest('third-party/v86-js/LICENSE'), outputSha256: digest('src/vendor/v86-browser.mjs'), declarationSha256: digest('src/vendor/v86-browser.d.mts'), generatorSha256: digest('browser-build/generate.mjs') });
    await json('third-party/mix-reader/manifest.json', { files: [{ path: 'sources/Blowfish.cs', sha256: digest('third-party/mix-reader/sources/Blowfish.cs') }] });
    const patchOrigin = { revision: 'fc4dd415628216e21e09e80d233ba228692b12dc', path: 'scripts/vm/patches/v86-single-step.patch' };
    await json('third-party/v86/source-lock.json', { revision: V86_REVISION, tree: V86_TREE, patchOrigin, patchSha256: digest('third-party/v86/v86-single-step.patch') });
    await json('third-party/v86/build-evidence.json', { source: { revision: V86_REVISION, tree: V86_TREE, patchOrigin, patchSha256: digest('third-party/v86/v86-single-step.patch') }, output: { sha256: f.pins.cpu.sha256, bytes: f.pins.cpu.bytes }, inputs: { sourceLockSha256: digest('third-party/v86/source-lock.json'), toolchainLockSha256: digest('tools/cpu-toolchain.lock.json'), buildScriptSha256: digest('tools/build-cpu.mjs') } });
    const map = new Map([...f.sources].filter(([path]) => path.startsWith('workspace/')).map(([path, bytes]) => [path.slice('workspace/'.length), bytes]));
    expect(() => verifyNativeEvidence(map, f.pins)).not.toThrow();
    for (const path of ['src/upstream/vm86/boot.asm', 'browser-build/generate.mjs', 'third-party/mix-reader/sources/Blowfish.cs', 'third-party/v86/v86-single-step.patch']) {
      const changed = new Map(map); changed.set(`${NATIVE}/${path}`, Buffer.from('// unreviewed change'));
      expect(() => verifyNativeEvidence(changed, f.pins)).toThrow('Stale corresponding-source evidence');
    }
    const missing = new Map(map); missing.delete(`${NATIVE}/src/upstream/vm86/boot.asm`);
    expect(() => verifyNativeEvidence(missing, f.pins)).toThrow('Missing corresponding source');
    expect(() => verifyGitBlob(Buffer.from('changed'), { path: 'src/cpu.rs', blob: '0'.repeat(40) }, {})).toThrow('Unexpected preferred source modification');
    expect(() => verifyGitBlob(Buffer.from('changed'), { path: 'src/cpu.rs' }, { 'src/cpu.rs': '0'.repeat(64) })).toThrow('Patched preferred source mismatch');
  });
  it('rejects archive collisions/traversal and binary masquerading as UTF-8', () => {
    const bytes = Buffer.from('source');
    for (const paths of [['a', 'a'], ['a', 'A'], ['a', 'a/b'], ['../escape']]) expect(() => tarArchive(paths.map(path => ({ path, bytes })))).toThrow(/collision|Unsafe/);
    expect(() => textOnly(Buffer.from('MZ\0'), 'innocent.ts')).toThrow('Undeclared binary');
  });
});
