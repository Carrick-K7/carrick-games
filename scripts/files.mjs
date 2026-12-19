import { readFile, readdir } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export async function json(path) {
  return JSON.parse(await readFile(path, 'utf8'));
}
export const posix = (value) => value.split(sep).join('/');
export function sourceRevision() {
  const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  if (!/^[a-f0-9]{40}$/.test(revision)) throw new Error('HEAD must be a complete lowercase commit SHA');
  return revision;
}
export async function filesUnder(dir) {
  const paths = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isSymbolicLink()) throw new Error(`Symlinks are not release files: ${path}`);
    if (entry.isDirectory()) paths.push(...(await filesUnder(path)));
    else if (entry.isFile()) paths.push(path);
    else throw new Error(`Unsupported release file: ${path}`);
  }
  return paths.sort();
}
export async function fileDigests(dir, omit = []) {
  const excluded = new Set(omit);
  const files = {};
  for (const path of await filesUnder(dir)) {
    const name = posix(relative(dir, path));
    if (name.split('/').some((part) => part.startsWith('.')))
      throw new Error(`Hidden paths cannot be published or fetched as release files: ${name}`);
    if (!excluded.has(name))
      files[name] = createHash('sha256')
        .update(await readFile(path))
        .digest('hex');
  }
  return files;
}
