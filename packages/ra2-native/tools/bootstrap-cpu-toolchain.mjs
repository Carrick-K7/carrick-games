// SPDX-License-Identifier: GPL-3.0-or-later
// User-space tools only. No apt install, rustup profiles, ldconfig or host changes.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

const lockPath = new URL('./cpu-toolchain.lock.json', import.meta.url);
const lock = JSON.parse(readFileSync(lockPath));
const root = resolve(process.env.RA2_CPU_TOOLCHAIN ?? '/root/projects/red-homestead-native-reference/toolchain');
const owner = { owner: 'ra2-native-cpu', schema: 1 };
const sha256 = (data) => createHash('sha256').update(data).digest('hex');
function run(command, args, env = process.env) {
  console.log('+', command, ...args);
  const result = spawnSync(command, args, { stdio: 'inherit', env });
  if (result.error || result.status !== 0) throw new Error(`${command}: ${result.error?.message ?? `exit ${result.status}`}`);
}
function ownDirectory(path) {
  if (!existsSync(path)) {
    mkdirSync(path, { recursive: true });
    writeFileSync(join(path, '.ra2-native-owner.json'), JSON.stringify(owner) + '\n', { flag: 'wx' });
  }
  if (lstatSync(path).isSymbolicLink() || realpathSync(path) !== path ||
      JSON.stringify(JSON.parse(readFileSync(join(path, '.ra2-native-owner.json')))) !== JSON.stringify(owner)) {
    throw new Error(`Refusing unowned or redirected toolchain directory: ${path}`);
  }
}
ownDirectory(root);
if (process.platform !== 'linux' || process.arch !== 'x64') throw new Error('Pinned toolchain requires Linux x86_64');
const marker = join(root, 'toolchain.json');
const lockSha256 = sha256(readFileSync(lockPath));
if (existsSync(marker)) {
  const previous = JSON.parse(readFileSync(marker));
  if (previous.lockSha256 !== lockSha256) throw new Error('Toolchain inputs changed; choose a NEW owned toolchain path');
  console.log(`Existing pinned toolchain: ${root}`);
  process.exit(0);
}
const rust = join(root, `rust-${lock.rustVersion}`);
const clang = join(root, `clang-${lock.clangVersion}`);
for (const dir of [rust, clang, join(root, 'bin')]) {
  if (existsSync(dir)) throw new Error(`Refusing to overwrite incomplete/unknown installation: ${dir}`);
}
const staging = mkdtempSync(join(root, 'bootstrap-'));
const archives = join(staging, 'archives');
mkdirSync(archives);
function download(base, entry) {
  const target = join(archives, basename(entry.file));
  const url = new URL(entry.file, base).href;
  if (!url.startsWith('https://')) throw new Error('HTTPS required');
  run('curl', ['--fail', '--show-error', '--location', '--proto', '=https', '--proto-redir', '=https', '--tlsv1.2', '--output', target, url]);
  if (sha256(readFileSync(target)) !== entry.sha256) throw new Error(`SHA-256 mismatch: ${url}`);
  return target;
}
// Verify every download before executing any downloaded program or installer.
const rustArchives = lock.rust.map((entry) => download(lock.rustChecksumSource, entry));
const debs = lock.debs.map((entry) => download(lock.ubuntuBase, entry));
for (let index = 0; index < rustArchives.length; index++) {
  run('tar', ['-xJf', rustArchives[index], '-C', staging]);
  const unpacked = join(staging, lock.rust[index].file.replace(/\.tar\.xz$/, ''));
  run('sh', [join(unpacked, 'install.sh'), `--prefix=${rust}`, '--disable-ldconfig']);
}
mkdirSync(clang);
for (const deb of debs) run('dpkg-deb', ['--extract', deb, clang]);
const bin = join(root, 'bin');
mkdirSync(bin);
symlinkSync(join(clang, 'usr/lib/llvm-18/bin/clang'), join(bin, 'clang'));
// Upstream's wrapper falls back to `lld` without rustup. Use the genuine Rust-shipped linker.
symlinkSync(join(rust, 'lib/rustlib', lock.host, 'bin/rust-lld'), join(bin, 'lld'));
const env = {
  ...process.env,
  PATH: `${bin}:${rust}/bin:/usr/local/bin:/usr/bin:/bin`,
  LD_LIBRARY_PATH: `${clang}/usr/lib/x86_64-linux-gnu`,
  CARGO_HOME: join(root, 'cargo-home'), RUSTUP_HOME: join(root, 'rustup-home'),
};
run('rustc', ['--version', '--verbose'], env);
run('cargo', ['--version'], env);
run('clang', ['--version'], env);
run('lld', ['-flavor', 'wasm', '--version'], env);
writeFileSync(marker, JSON.stringify({ schemaVersion: 1, lockSha256, rust, clang, bin, staging, env: {
  PATH: env.PATH, LD_LIBRARY_PATH: env.LD_LIBRARY_PATH, CARGO_HOME: env.CARGO_HOME, RUSTUP_HOME: env.RUSTUP_HOME,
}, downloads: [...lock.rust, ...lock.debs] }, null, 2) + '\n', { flag: 'wx' });
console.log(`Pinned user-space toolchain ready: ${root}`);
