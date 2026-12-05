// SPDX-License-Identifier: GPL-3.0-or-later
// Preparation-only primitives. No downloads, builds, process execution or runtime imports.
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, open, opendir, realpath, mkdir, chmod, utimes } from 'node:fs/promises';
import { dirname, isAbsolute, join, resolve } from 'node:path';

export const POLICY = 'red-homestead-native-prepared-v2';
export const LIMITS = Object.freeze({ files: 4096, directories: 1024, fileBytes: 32 * 1024 * 1024, totalBytes: 192 * 1024 * 1024, archiveBytes: 208 * 1024 * 1024, depth: 32 });
export const hash = bytes => createHash('sha256').update(bytes).digest('hex');
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
  const result = JSON.stringify(value);
  if (result === undefined || (typeof value === 'number' && !Number.isFinite(value))) throw new Error('Non-canonical JSON value');
  return result;
}
export const jsonBytes = value => Buffer.from(`${canonical(value)}\n`);
export const equal = (a, b) => canonical(a) === canonical(b);
export function fail(message) { throw new Error(message); }
export function pathName(value) {
  if (typeof value !== 'string' || value.length > 240 || !/^[A-Za-z0-9_./@+ -]+$/.test(value)
      || value.split('/').some(part => !part || part === '.' || part === '..' || part.endsWith(' ') || part.endsWith('.')))
    fail(`Unsafe relative path: ${value}`);
  return value;
}
const forbiddenParts = new Set(['.git', 'node_modules', 'dist', 'artifacts', 'public', 'screenshots', 'saves', 'derivedmap']);
const forbiddenExtension = /\.(?:exe|dll|mix|theme|map|mpr|yrm|sav|cgrsav|png|jpe?g|webp|gif|bmp|ico|wav|mp3|ogg|flac|mp4|zip|gz|xz|tgz|tar|7z|iso|img|qcow2|vhd)$/i;
export function sourcePath(value) {
  pathName(value);
  if (value.toLowerCase().split('/').some(part => forbiddenParts.has(part)) || forbiddenExtension.test(value)) fail(`Forbidden source asset/output: ${value}`);
  return value;
}
export function textOnly(bytes, path) {
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    // Reject control-filled binaries even when their bytes happen to be valid UTF-8.
    if (bytes.some(byte => byte < 32 && ![9, 10, 12, 13].includes(byte))) throw new Error('control byte');
  } catch { fail(`Undeclared binary source: ${path}`); }
  if (/\.(?:bin|wasm|o|a|so|jar|class|deb)$/i.test(path)) fail(`Undeclared binary source: ${path}`);
}
export function budgets(overrides = {}) {
  for (const [name, value] of Object.entries(overrides)) if (!(name in LIMITS) || !Number.isSafeInteger(value) || value < 1 || value > LIMITS[name]) fail(`Invalid budget: ${name}`);
  return { ...LIMITS, ...overrides };
}
// Every ancestor is checked, not just the leaf. No realpath-based symlink acceptance.
export async function guardedPath(absolute, missingLeaf = false) {
  if (!isAbsolute(absolute) || resolve(absolute) !== absolute) fail(`Expected canonical absolute path: ${absolute}`);
  let current = '/';
  for (const [index, part] of absolute.slice(1).split('/').entries()) {
    current = join(current, part);
    let stat;
    try { stat = await lstat(current); }
    catch (error) { if (missingLeaf && current === absolute && error.code === 'ENOENT') return null; throw error; }
    if (stat.isSymbolicLink()) fail(`Symlink refused: ${current}`);
    if (current !== absolute && !stat.isDirectory()) fail(`Non-directory ancestor: ${current}`);
    if (index > 100) fail('Absolute path depth exceeded');
  }
  if (await realpath(absolute) !== absolute) fail(`Redirected path refused: ${absolute}`);
  return lstat(absolute);
}
export async function readBounded(root, path, limit = LIMITS.fileBytes) {
  pathName(path);
  const absolute = join(root, path), stat = await guardedPath(absolute);
  if (!stat.isFile() || stat.nlink !== 1 || stat.size > limit) fail(`Not a bounded regular single-link file: ${path}`);
  const handle = await open(absolute, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const before = await handle.stat();
    if (before.ino !== stat.ino || before.dev !== stat.dev || before.size !== stat.size) fail(`Input changed: ${path}`);
    // Allocate no more than the preflight limit; detect concurrent growth as well.
    const bytes = Buffer.alloc(stat.size + 1);
    let used = 0;
    while (used < bytes.length) { const result = await handle.read(bytes, used, bytes.length - used, used); if (!result.bytesRead) break; used += result.bytesRead; }
    const after = await handle.stat();
    if (used !== stat.size || after.size !== before.size || after.mtimeMs !== before.mtimeMs || after.ctimeMs !== before.ctimeMs) fail(`Input changed while reading: ${path}`);
    return bytes.subarray(0, used);
  } finally { await handle.close(); }
}
export async function treeFiles(root, path, limits = LIMITS, { source = true, allowedDirectories } = {}) {
  if (path) (source ? sourcePath : pathName)(path);
  const result = []; let directories = 0, entries = 0;
  const visit = async (local, depth) => {
    if (allowedDirectories && !allowedDirectories.has(local)) fail(`Unexpected output directory: ${local}`);
    if (depth > limits.depth || ++directories > limits.directories) fail('Directory budget exceeded');
    const absolute = join(root, local);
    if (!(await guardedPath(absolute)).isDirectory()) fail(`Not a source directory: ${local}`);
    const directory = [];
    for await (const entry of await opendir(absolute)) {
      if (++entries > limits.files + limits.directories) fail('Directory-entry budget exceeded');
      directory.push(entry);
    }
    for (const entry of directory.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
      const child = local ? `${local}/${entry.name}` : entry.name;
      (source ? sourcePath : pathName)(child);
      if (entry.isSymbolicLink()) fail(`Symlink refused: ${child}`);
      if (entry.isDirectory()) await visit(child, depth + 1);
      else if (entry.isFile()) { result.push(child); if (result.length > limits.files) fail('File-count budget exceeded'); }
      else fail(`Special file refused: ${child}`);
    }
  };
  await visit(path, 0); return result.sort();
}

const depFields = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];
function dependencies(record, field) {
  const result = record[field] ?? {};
  if (!result || typeof result !== 'object' || Array.isArray(result) || Object.values(result).some(v => typeof v !== 'string')) fail(`Invalid ${field}`);
  return result;
}
export function workspaceLink(lock, name) {
  if (!/^@carrick\/[a-z0-9-]+$/.test(name)) fail(`Unapproved runtime dependency: ${name}`);
  const link = lock.packages[`node_modules/${name}`];
  if (!link || link.link !== true || typeof link.resolved !== 'string' || !/^packages\/[a-z0-9-]+$/.test(link.resolved)) fail(`Missing declared library lock link: ${name}`);
  return link.resolved;
}
export function validateLock(lock) {
  if (lock?.lockfileVersion !== 3 || !lock.packages || typeof lock.packages !== 'object' || Array.isArray(lock.packages) || !lock.packages['']) fail('Require npm lockfile v3 packages');
}
export function assertLockManifest(pkg, record, path) {
  if (!record || record.version !== pkg.version || (record.name && record.name !== pkg.name)) fail(`Stale workspace lock identity: ${path}`);
  for (const field of depFields) if (!equal(dependencies(pkg, field), dependencies(record, field))) fail(`Stale manifest/lock ${field}: ${path}`);
}
/** Versioned npm v3 projection. No unrelated workspace record or full-lock hash.
 * Includes root shared tools, all declared consumer dev tools and transitively
 * resolved external dependency/optional/peer records (all lock platforms).
 * The emitted root manifest narrows workspaces, allowing a separate install tree.
 * Reprojecting the emitted manifest+lock is required to produce identical bytes.
 */
export function projectLock(rootPackage, lock, workspaces) {
  validateLock(lock);
  const rootLock = lock.packages[''];
  for (const field of depFields) if (!equal(dependencies(rootPackage, field), dependencies(rootLock, field))) fail(`Stale root lock ${field}`);
  if (!equal(rootPackage.engines ?? {}, rootLock.engines ?? {})) fail('Stale root lock engines');
  const dirs = workspaces.map(w => w.dir).sort();
  const root = { ...rootPackage, workspaces: dirs };
  const records = { '': { ...rootLock, workspaces: dirs } }, pending = [];
  for (const workspace of workspaces) {
    assertLockManifest(workspace.pkg, lock.packages[workspace.dir], workspace.dir);
    records[workspace.dir] = lock.packages[workspace.dir];
    const key = `node_modules/${workspace.pkg.name}`, link = lock.packages[key];
    if (!link?.link || link.resolved !== workspace.dir) fail(`Missing workspace link: ${key}`);
    records[key] = link;
  }
  const locate = (issuer, name) => {
    if (!/^(?:@[a-zA-Z0-9_.-]+\/)?[a-zA-Z0-9_.-]+$/.test(name)) fail(`Invalid dependency name: ${name}`);
    let dir = issuer;
    for (;;) {
      const key = `${dir ? `${dir}/` : ''}node_modules/${name}`;
      if (lock.packages[key]) return key;
      if (!dir) return null;
      dir = dirname(dir); if (dir === '.') dir = '';
    }
  };
  const enqueue = (issuer, record, includeDev) => {
    for (const field of depFields.filter(f => includeDev || f !== 'devDependencies')) for (const name of Object.keys(dependencies(record, field)).sort()) {
      const key = locate(issuer, name);
      const optional = field === 'optionalDependencies' || (field === 'peerDependencies' && record.peerDependenciesMeta?.[name]?.optional === true);
      if (!key) { if (optional) continue; fail(`Missing resolved lock dependency: ${issuer}:${name}`); }
      const target = lock.packages[key];
      if (target.link) { if (!Object.hasOwn(records, target.resolved)) fail(`Lock escapes declared closure: ${key}`); records[key] = target; }
      else pending.push(key);
    }
  };
  enqueue('', rootPackage, true);
  for (const w of workspaces) enqueue(w.dir, w.pkg, true);
  while (pending.length) {
    const key = pending.shift(); if (Object.hasOwn(records, key)) continue;
    if (Object.keys(records).length > LIMITS.files) fail('Lock closure budget exceeded');
    const record = lock.packages[key];
    if (!record || record.link || typeof record.version !== 'string' || typeof record.integrity !== 'string' || !record.integrity.startsWith('sha512-') || !/^https:\/\//.test(record.resolved ?? '')) fail(`Unpinned external build dependency: ${key}`);
    records[key] = record; enqueue(key, record, false);
  }
  return { schemaVersion: 1, algorithm: 'npm-v3-declared-closure-v1', root, lock: { name: root.name, ...(root.version ? { version: root.version } : {}), lockfileVersion: 3, requires: true, packages: records } };
}

/** Canonical ustar: sorted regular files only, no directory/link/PAX entries;
 * numeric uid/gid=0, mtime=0, empty owner names, reviewed 0644/0755 modes.
 */
export function tarArchive(files, limit = LIMITS.archiveBytes) {
  const names = new Set(), folded = new Set(), chunks = []; let total = 1024;
  for (const file of [...files].sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0)) {
    pathName(file.path);
    if (names.has(file.path) || folded.has(file.path.toLowerCase())) fail(`Archive collision: ${file.path}`);
    names.add(file.path); folded.add(file.path.toLowerCase());
    const header = Buffer.alloc(512); let name = file.path, prefix = '';
    if (Buffer.byteLength(name) > 100) {
      const slash = name.lastIndexOf('/'); prefix = name.slice(0, slash); name = name.slice(slash + 1);
      if (slash < 0 || Buffer.byteLength(prefix) > 155 || Buffer.byteLength(name) > 100) fail(`USTAR path budget: ${file.path}`);
    }
    const mode = file.mode ?? '0644'; if (!['0644', '0755'].includes(mode)) fail(`Invalid archive mode: ${mode}`);
    const octal = (value, start, length) => { const text = value.toString(8); if (text.length >= length) fail('USTAR numeric overflow'); header.write(text.padStart(length - 1, '0') + '\0', start, length, 'ascii'); };
    header.write(name, 0, 100, 'ascii'); octal(parseInt(mode, 8), 100, 8); octal(0, 108, 8); octal(0, 116, 8);
    octal(file.bytes.length, 124, 12); octal(0, 136, 12); header.fill(32, 148, 156); header[156] = 48;
    header.write('ustar\0', 257, 6, 'ascii'); header.write('00', 263, 2, 'ascii'); header.write(prefix, 345, 155, 'ascii');
    const sum = header.reduce((a, b) => a + b, 0); header.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148, 8, 'ascii');
    const padding = Buffer.alloc((512 - file.bytes.length % 512) % 512);
    total += 512 + file.bytes.length + padding.length; if (total > limit) fail('Archive byte budget exceeded');
    chunks.push(header, file.bytes, padding);
  }
  for (const name of names) {
    let parent = dirname(name);
    while (parent !== '.') { if (folded.has(parent.toLowerCase())) fail(`Archive file/directory collision: ${name}`); parent = dirname(parent); }
  }
  if (total > limit) fail('Archive byte budget exceeded');
  return Buffer.concat([...chunks, Buffer.alloc(1024)], total);
}
function outputDirectories(expected) {
  const directories = new Set(['']), names = new Set();
  for (const name of expected.keys()) {
    pathName(name);
    if (names.has(name.toLowerCase())) fail(`Output collision: ${name}`);
    names.add(name.toLowerCase());
    let dir = dirname(name); while (dir !== '.') { directories.add(dir); dir = dirname(dir); }
  }
  for (const dir of directories) if (names.has(dir.toLowerCase())) fail(`Output file/directory collision: ${dir}`);
  return directories;
}
export async function checkOutput(out, expected, limits = LIMITS) {
  if (!(await guardedPath(out)).isDirectory()) fail('Missing prepared output directory');
  const directories = outputDirectories(expected);
  const actual = await treeFiles(out, '', limits, { source: false, allowedDirectories: directories });
  if (!equal(actual, [...expected.keys()].sort())) fail('Prepared output missing/unexpected files');
  for (const [name, bytes] of expected) {
    if (!bytes.equals(await readBounded(out, name, Math.max(limits.fileBytes, limits.archiveBytes)))) fail(`Prepared output corrupt/stale: ${name}`);
    if (((await lstat(join(out, name))).mode & 0o777) !== 0o644) fail(`Prepared output mode changed: ${name}`);
  }
  for (const dir of directories) if (((await lstat(join(out, dir))).mode & 0o777) !== 0o755) fail(`Prepared directory mode changed: ${dir}`);
}
export async function writeOutput(out, expected) {
  const directories = outputDirectories(expected);
  if (await guardedPath(out, true)) fail(`Output collision; never overwrite or repair: ${out}`);
  await mkdir(out, { mode: 0o755 });
  // Failures leave an incomplete, untrusted directory. No destructive cleanup,
  // overwrite or move: --check must reject it and a new destination is required.
  for (const [name, bytes] of [...expected].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) {
    pathName(name); const absolute = join(out, name);
    await mkdir(dirname(absolute), { recursive: true, mode: 0o755 });
    await guardedPath(dirname(absolute));
    const handle = await open(absolute, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o644);
    try { await handle.writeFile(bytes); } finally { await handle.close(); }
    await chmod(absolute, 0o644); await utimes(absolute, 0, 0);
  }
  for (const dir of [...directories].sort((a, b) => b.length - a.length)) { await chmod(join(out, dir), 0o755); await utimes(join(out, dir), 0, 0); }
}
