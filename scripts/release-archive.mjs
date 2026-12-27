import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  closeSync, constants, createReadStream, fstatSync, lstatSync, openSync, readFileSync, rmSync, writeFileSync,
} from 'node:fs';
import { join, relative } from 'node:path';
import { context } from './ci-apps.mjs';
import { filesUnder, posix } from './files.mjs';
import { ids } from './targets.mjs';

const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const encode = (row) => JSON.stringify(row, null, 2) + '\n';
const block = 512;
const limit = 512 * 1024 * 1024;

// Emit only regular files in POSIX ustar format. No names, mtimes, modes or
// extended headers from the runner. Linux tar and the host read the same paths.
function header(name, size) {
  assert.ok(name.length <= 255 && name.split('/').every(part => /^[A-Za-z0-9_-][A-Za-z0-9_+.-]*$/.test(part)),
    'Unsafe release path: ' + name);
  const slash = name.length <= 100 ? -1 : name.lastIndexOf('/', 155);
  assert.ok(name.length - slash - 1 <= 100, 'Path cannot fit ustar: ' + name);
  const bytes = Buffer.alloc(block);
  const octal = (offset, value, digits) => bytes.write(value.toString(8).padStart(digits, '0'), offset);
  bytes.write(name.slice(slash + 1), 0);
  if (slash !== -1) bytes.write(name.slice(0, slash), 345);
  octal(100, 0o644, 7);
  octal(108, 0, 7);
  octal(116, 0, 7);
  octal(124, size, 11);
  octal(136, 0, 11);
  bytes.fill(32, 148, 156);
  bytes.write('0', 156);
  bytes.write('ustar\x0000', 257);
  octal(148, bytes.reduce((sum, byte) => sum + byte, 0), 6);
  bytes[154] = 0;
  return bytes;
}

function regularFile(path) {
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd);
    assert.ok(stat.isFile() && stat.nlink === 1 && stat.size <= 100 * 1024 * 1024, 'Invalid release file: ' + path);
    const bytes = readFileSync(fd);
    assert.equal(bytes.length, stat.size);
    return bytes;
  } finally {
    closeSync(fd);
  }
}

// auditApp already established the identity. Derive the only allowed output
// inventory from it, including the two mutable entry files outside releases/.
async function inventory(root, identity) {
  const { digest, ...info } = identity;
  const { id, version, revision, base } = info;
  assert.ok(ids.includes(id) && /^[a-f0-9]{40}$/.test(revision) && /^[0-9][A-Za-z0-9.+-]*$/.test(version));
  const prefix = id === 'portal' ? '' : id + '/';
  assert.equal(base, '/' + prefix + 'releases/' + version + '/' + revision + '/');
  assert.ok(lstatSync(root).isDirectory());
  const names = (await filesUnder(root)).map(path => posix(relative(root, path)));
  const dir = base.slice(1);
  const manifest = dir + 'release.json';
  assert.ok(names.length <= 20000 && names.includes(manifest), 'Missing release manifest or too many files');
  const descriptor = regularFile(join(root, manifest));
  assert.ok(descriptor.length < 4 * 1024 * 1024 && hash(descriptor) === digest, 'Unexpected release manifest');
  const { files } = JSON.parse(descriptor);
  assert.equal(descriptor.toString(), encode({ ...info, files }));
  assert.ok(files && !Object.hasOwn(files, 'release.json'));
  for (const key of ['index.html', 'app.webmanifest', ...(id === 'portal' ? ['brand/logo.svg'] : ['cover.webp', 'icon.svg'])])
    assert.ok(Object.hasOwn(files, key), 'Incomplete release: ' + key);
  const expected = new Map([
    [manifest, digest],
    [prefix + 'current.json', hash(encode(identity))],
    [prefix + 'index.html', files['index.html']],
    ...Object.entries(files).map(([path, sha]) => [dir + path, sha]),
  ]);
  assert.deepEqual(names, [...expected.keys()].sort(), 'Output differs from the verified selection');
  return names.map(name => [name, expected.get(name)]);
}

export async function archiveForRun(env, plan, identity, root, destination) {
  if (env.GITHUB_ACTIONS !== 'true' || !plan.main) return {};
  const run = context(env);
  assert.ok(run.main && plan.mode === 'main' && plan.revision === identity.revision);
  for (const [key, value] of Object.entries(run)) assert.equal(plan[key], value);
  const members = await inventory(root, identity);
  const digest = createHash('sha256');
  let archiveBytes = 0;
  const fd = openSync(destination, 'wx', 0o600);
  const write = (bytes) => {
    archiveBytes += bytes.length;
    assert.ok(archiveBytes <= limit, 'Release archive is too large');
    writeFileSync(fd, bytes);
    digest.update(bytes);
  };
  try {
    try {
      for (const [name, sha] of members) {
        // Hash the very buffer we write. Never let a second process reopen a
        // source path between validation and archiving.
        const bytes = regularFile(join(root, name));
        assert.equal(hash(bytes), sha, 'Changed release member: ' + name);
        write(header(name, bytes.length));
        write(bytes);
        write(Buffer.alloc((block - bytes.length % block) % block));
      }
      write(Buffer.alloc(2 * block));
    } finally {
      closeSync(fd);
    }
    const archiveDigest = digest.digest('hex');
    const stored = createHash('sha256');
    for await (const chunk of createReadStream(destination)) stored.update(chunk);
    assert.equal(stored.digest('hex'), archiveDigest, 'Archive changed on disk');
    return { archiveDigest, archiveBytes };
  } catch (error) {
    rmSync(destination, { force: true });
    throw error;
  }
}
