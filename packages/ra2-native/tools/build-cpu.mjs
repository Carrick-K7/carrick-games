// SPDX-License-Identifier: GPL-3.0-or-later
// Builds the REAL pinned v86 CPU + RA2 VM TF/#DB patch; never substitutes stock WASM.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const notices = fileURLToPath(new URL('../third-party/v86/', import.meta.url));
const lockPath = join(notices, 'source-lock.json');
const lock = JSON.parse(readFileSync(lockPath));
const toolLockPath = fileURLToPath(new URL('./cpu-toolchain.lock.json', import.meta.url));
const toolLock = JSON.parse(readFileSync(toolLockPath));
const toolRoot = resolve(process.env.RA2_CPU_TOOLCHAIN ?? '/root/projects/red-homestead-native-reference/toolchain');
const cache = resolve(process.env.RA2_CPU_BUILD_CACHE ?? '/root/projects/red-homestead-native-reference/v86-build');
const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const fileHash = (path) => sha256(readFileSync(path));
const owner = { owner: 'ra2-native-cpu', schema: 1 };
function owned(path, create) {
  if (!existsSync(path) && create) {
    mkdirSync(path, { recursive: true });
    writeFileSync(join(path, '.ra2-native-owner.json'), JSON.stringify(owner) + '\n', { flag: 'wx' });
  }
  if (lstatSync(path).isSymbolicLink() || realpathSync(path) !== path ||
      JSON.stringify(JSON.parse(readFileSync(join(path, '.ra2-native-owner.json')))) !== JSON.stringify(owner)) {
    throw new Error(`Refusing unowned/redirected cache: ${path}`);
  }
}
owned(toolRoot, false);
const tools = JSON.parse(readFileSync(join(toolRoot, 'toolchain.json')));
if (tools.lockSha256 !== fileHash(toolLockPath)) throw new Error('Toolchain lock mismatch; bootstrap the exact pinned tools');
for (const value of [tools.rust, tools.clang, tools.bin, tools.env.CARGO_HOME, tools.env.RUSTUP_HOME]) {
  if (!resolve(value).startsWith(`${toolRoot}/`)) throw new Error('Toolchain paths must stay inside the owned toolchain');
}
// Do not inherit RUSTFLAGS, Cargo config overrides, Make flags, or caller linker choices.
const env = {
  PATH: tools.env.PATH, LD_LIBRARY_PATH: tools.env.LD_LIBRARY_PATH,
  CARGO_HOME: tools.env.CARGO_HOME, RUSTUP_HOME: tools.env.RUSTUP_HOME,
  HOME: toolRoot, TMPDIR: toolRoot, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8', TZ: 'UTC',
  CARGO_NET_OFFLINE: 'true', CARGO_INCREMENTAL: '0',
  GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_TERMINAL_PROMPT: '0',
};
function run(command, args, cwd, capture = false) {
  console.log('+', command, ...args);
  const result = spawnSync(command, args, { cwd, env, stdio: capture ? 'pipe' : 'inherit', encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  if (result.error || result.status !== 0) throw new Error(`${command}: ${result.error?.message ?? `exit ${result.status}`}\n${result.stderr ?? ''}`);
  return capture ? result.stdout.trim() : undefined;
}
const versions = {
  rustc: run('rustc', ['--version', '--verbose'], toolRoot, true),
  cargo: run('cargo', ['--version'], toolRoot, true),
  clang: run('clang', ['--version'], toolRoot, true),
  lld: run('lld', ['-flavor', 'wasm', '--version'], toolRoot, true),
  node: process.version,
  make: run('make', ['--version'], toolRoot, true),
  python: run('python3', ['--version'], toolRoot, true),
  git: run('git', ['--version'], toolRoot, true),
};
if (!versions.rustc.startsWith(`rustc ${toolLock.rustVersion} `) ||
    !versions.cargo.startsWith(`cargo ${toolLock.rustVersion} `) ||
    !versions.clang.startsWith(`Ubuntu clang version ${toolLock.clangVersion} (1ubuntu1)`)) {
  throw new Error('Unexpected compiler versions; refusing unpinned build');
}
const toolBinaries = Object.fromEntries([
  join(tools.rust, 'bin/rustc'), join(tools.rust, 'bin/cargo'),
  join(tools.rust, 'lib/rustlib', toolLock.host, 'bin/rust-lld'),
  realpathSync(join(tools.bin, 'clang')),
].map((path) => [path, fileHash(path)]));
const patch = join(notices, lock.patch);
if (fileHash(patch) !== lock.patchSha256) throw new Error('Patch hash mismatch');
owned(cache, true);
// Every invocation gets a new exclusive directory: no reset, clean, overwrite or reuse.
const work = mkdtempSync(join(cache, `cpu-${lock.revision.slice(0, 7)}-`));
writeFileSync(join(work, '.ra2-native-owner.json'), JSON.stringify(owner) + '\n', { flag: 'wx' });
const source = join(work, 'source');
mkdirSync(source);
run('git', ['init', '--quiet', source], work);
run('git', ['remote', 'add', 'origin', lock.repository], source);
run('git', ['-c', 'http.sslVerify=true', 'fetch', '--depth=1', 'origin', lock.revision], source);
run('git', ['checkout', '--detach', lock.revision], source);
run('git', ['fsck', '--full', '--no-reflogs'], source);
if (run('git', ['rev-parse', 'HEAD'], source, true) !== lock.revision ||
    run('git', ['rev-parse', 'HEAD^{tree}'], source, true) !== lock.tree ||
    run('git', ['status', '--porcelain', '--untracked-files=all'], source, true) !== '') {
  throw new Error('Source commit/tree/cleanliness mismatch');
}
const sourceDateEpoch = run('git', ['show', '-s', '--format=%ct', 'HEAD'], source, true);
env.SOURCE_DATE_EPOCH = sourceDateEpoch;
for (const [path, hash] of Object.entries(lock.unpatchedFiles)) {
  if (fileHash(join(source, path)) !== hash) throw new Error(`Unpatched source mismatch: ${path}`);
}
run('git', ['apply', '--check', patch], source);
run('git', ['apply', patch], source);
run('git', ['apply', '--reverse', '--check', patch], source);
const patchedFiles = Object.fromEntries(Object.keys(lock.unpatchedFiles).map((path) => [path, fileHash(join(source, path))]));
function verifyPatchedSource() {
  const changed = run('git', ['diff', '--name-only', 'HEAD'], source, true).split('\n').sort();
  if (JSON.stringify(changed) !== JSON.stringify(Object.keys(patchedFiles).sort())) throw new Error('Unexpected source edits');
  for (const [path, hash] of Object.entries(patchedFiles)) {
    if (fileHash(join(source, path)) !== hash) throw new Error(`Patched source changed: ${path}`);
  }
}
verifyPatchedSource();
run(lock.build[0], lock.build.slice(1), source);
verifyPatchedSource();
const built = join(source, 'build/v86.wasm');
const bytes = readFileSync(built);
const module = new WebAssembly.Module(bytes);
const exports = WebAssembly.Module.exports(module);
if (!exports.some((item) => item.name === lock.requiredExport && item.kind === 'function')) {
  throw new Error('Built CPU lacks the real single-step capability export');
}
const artifact = join(work, 'cpu.wasm');
copyFileSync(built, artifact);
if (fileHash(artifact) !== sha256(bytes)) throw new Error('Output copy hash mismatch');
const manifest = {
  schemaVersion: 1, status: 'built-export-verified', artifact, bytes: bytes.length, sha256: sha256(bytes),
  source, sourceRepository: lock.repository, revision: lock.revision, tree: lock.tree, sourceDateEpoch,
  patchOrigin: lock.patchOrigin, patchSha256: lock.patchSha256, unpatchedFiles: lock.unpatchedFiles, patchedFiles,
  inputs: { sourceLockSha256: fileHash(lockPath), toolchainLockSha256: fileHash(toolLockPath), buildScriptSha256: fileHash(fileURLToPath(import.meta.url)) },
  versions, toolBinaries, build: lock.build, env, exports,
  validation: ['exact source revision/tree', 'git fsck', 'clean source', 'original file hashes', 'patch hash', 'git apply --check', 'reverse patch check', 'only expected source modifications', 'actual make target', 'WASM validation', 'single-step function export', 'output SHA-256'],
  limits: ['CPU build/export verification alone is not TF/#DB behavioral proof; run verify-cpu.mjs', 'No original RA2 installation or gameplay tested', 'External pinned checkout retained; publish complete corresponding-source archive and all notices before distributing binaries'],
};
const manifestPath = join(work, 'build.json');
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify({ artifact, manifest: manifestPath, sha256: manifest.sha256, bytes: bytes.length }));
