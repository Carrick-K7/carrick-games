#!/usr/bin/env node
// Firmware-only build tool. No dependency installation, runtime execution or in-tree writes.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import {
  accessSync, constants, lstatSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync,
} from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptPath = realpathSync(fileURLToPath(import.meta.url));
const repositoryRoot = realpathSync(resolve(dirname(scriptPath), '../../..'));
const sourcePath = join(repositoryRoot, 'packages/ra2-native/src/upstream/vm86/boot.asm');
const referencePath = join(repositoryRoot, 'packages/ra2-native/src/upstream/vm86/boot.bin');
const environment = { LANG: 'C', LC_ALL: 'C', TZ: 'UTC' };
const usage = `Usage: node packages/ra2-native/tools/build-firmware.mjs \\
  --nasm /absolute/path/to/nasm --outdir /absolute/new/external/directory

Both options are required; no PATH lookup, downloads or dependency installation.
The outdir must not exist, its parent must exist, and it must be outside this repository.
Assembles a byte-exact snapshot of the current single-file boot.asm using -f bin.
Retains source, output, logs and build.json; never updates the reference boot.bin.
Exit 0 requires a 65536-byte output exactly matching the current reference and stable inputs.
Mismatch or assembler failure exits nonzero and preserves the artifacts and differences.
Changed firmware is still assembled, but a stale reference produces a deliberate nonzero exit.
`;

function fingerprint(bytes) {
  return { bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
}
function identify(path) {
  if (!statSync(path).isFile()) throw new Error(`Not a regular file: ${path}`);
  return { path, ...fingerprint(readFileSync(path)) };
}
function exists(path) {
  try { lstatSync(path); return true; } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}
function inside(path, root) {
  const rel = relative(root, path);
  return rel === '' || (!isAbsolute(rel) && rel !== '..' && !rel.startsWith(`..${sep}`));
}
function writeNew(path, data) {
  writeFileSync(path, data, { flag: 'wx' });
}
function compare(actual, expected) {
  let differingBytes = 0;
  let firstDifference = null;
  const samples = [];
  for (let offset = 0; offset < Math.max(actual.length, expected.length); offset++) {
    if (actual[offset] === expected[offset]) continue;
    differingBytes++;
    firstDifference ??= offset;
    if (samples.length < 32) samples.push({
      offset, actual: actual[offset] ?? null, expected: expected[offset] ?? null,
    });
  }
  return { equal: differingBytes === 0, differingBytes, firstDifference, samples };
}
function run(executable, args, cwd) {
  const startedAt = new Date().toISOString();
  const result = spawnSync(executable, args, {
    cwd, env: environment, encoding: 'utf8', timeout: 60_000, maxBuffer: 4 * 1024 * 1024,
  });
  return {
    executable, argv: args, cwd, startedAt, finishedAt: new Date().toISOString(),
    status: result.status, signal: result.signal,
    error: result.error?.message ?? null, stdout: result.stdout ?? '', stderr: result.stderr ?? '',
  };
}

function main() {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--help') { console.log(usage); return; }
  const options = {};
  for (let i = 0; i < args.length; i += 2) {
    const key = args[i];
    if (!['--nasm', '--outdir'].includes(key) || options[key] !== undefined || !args[i + 1]) {
      throw new Error(`Unknown, duplicate or incomplete argument: ${key}\n${usage}`);
    }
    options[key] = args[i + 1];
  }
  for (const key of ['--nasm', '--outdir']) {
    if (!options[key] || !isAbsolute(options[key])) throw new Error(`${key} must be an explicit absolute path`);
  }
  const requestedOutdir = resolve(options['--outdir']);
  if (exists(requestedOutdir)) throw new Error(`Refusing existing outdir: ${requestedOutdir}`);
  const parent = realpathSync(dirname(requestedOutdir));
  if (!statSync(parent).isDirectory()) throw new Error(`Outdir parent is not a directory: ${parent}`);
  const outdir = join(parent, basename(requestedOutdir));
  if (inside(outdir, repositoryRoot)) throw new Error(`Refusing in-repository outdir: ${outdir}`);
  if (exists(outdir)) throw new Error(`Refusing existing resolved outdir: ${outdir}`);

  const nasmPath = realpathSync(options['--nasm']);
  accessSync(nasmPath, constants.X_OK);
  const nasmBefore = identify(nasmPath);
  const source = readFileSync(sourcePath);
  const reference = readFileSync(referencePath);
  // The current firmware is self-contained. Fail closed if a future change adds external inputs;
  // this tool would then need a reviewed, hashed dependency closure instead of a partial snapshot.
  const assembly = source.toString('utf8').replace(/;[^\n]*/g, '');
  if (/^\s*%(?:include|pathsearch|depend)\b|\bincbin\b/im.test(assembly)) {
    throw new Error('External assembly inputs are not supported; retain and hash their complete closure first');
  }
  const sourceBefore = { path: sourcePath, ...fingerprint(source) };
  const referenceBefore = { path: referencePath, ...fingerprint(reference) };
  const tool = identify(scriptPath);
  mkdirSync(outdir); // Exclusive: even an empty existing directory is never reused.
  writeNew(join(outdir, 'boot.asm'), source);
  const evidence = {
    schemaVersion: 1, purpose: 'firmware-assembly-rebuild-only', startedAt: new Date().toISOString(),
    repositoryRoot, requestedOutdir, outdir, nodeVersion: process.version, platform: process.platform,
    architecture: process.arch, tool, environment, source: sourceBefore, reference: referenceBefore,
    sourceSnapshot: identify(join(outdir, 'boot.asm')), nasm: nasmBefore,
    expectedBytes: 65536, gameExecuted: false, originalFirmwareWritten: false,
  };
  try {
    evidence.versionCommand = run(nasmPath, ['-v'], outdir);
    const version = evidence.versionCommand;
    if (version.status !== 0 || version.error || !/^NASM version /m.test(version.stdout)) {
      throw new Error('Explicit executable failed the NASM version check');
    }
    evidence.nasm.version = version.stdout.trim();
    // Reserve our own output exclusively; NASM may only overwrite this file created by this run.
    writeNew(join(outdir, 'boot.bin'), Buffer.alloc(0));
    evidence.assemblyCommand = run(nasmPath, ['-f', 'bin', '-o', 'boot.bin', 'boot.asm'], outdir);
    writeNew(join(outdir, 'nasm.stdout.txt'), evidence.assemblyCommand.stdout);
    writeNew(join(outdir, 'nasm.stderr.txt'), evidence.assemblyCommand.stderr);
    const output = readFileSync(join(outdir, 'boot.bin'));
    evidence.output = { path: join(outdir, 'boot.bin'), ...fingerprint(output) };
    evidence.comparison = compare(output, reference);
    evidence.after = { source: identify(sourcePath), reference: identify(referencePath), nasm: identify(nasmPath) };
    evidence.inputsUnchanged = evidence.after.source.sha256 === sourceBefore.sha256
      && evidence.after.reference.sha256 === referenceBefore.sha256
      && evidence.after.nasm.sha256 === nasmBefore.sha256
      && identify(join(outdir, 'boot.asm')).sha256 === sourceBefore.sha256;
    evidence.success = evidence.assemblyCommand.status === 0 && !evidence.assemblyCommand.error
      && output.length === evidence.expectedBytes && evidence.comparison.equal && evidence.inputsUnchanged;
    if (!evidence.success) {
      evidence.failure = 'Assembler failure, size/reference mismatch or changed input; inspect command and comparison fields. No reference was replaced.';
    }
  } catch (error) {
    evidence.success = false;
    evidence.failure = error.message;
  }
  evidence.finishedAt = new Date().toISOString();
  const evidencePath = join(outdir, 'build.json');
  writeNew(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`);
  console.log(JSON.stringify({ success: evidence.success, evidencePath, output: evidence.output ?? null }, null, 2));
  if (!evidence.success) process.exitCode = 1;
}

try { main(); } catch (error) {
  console.error(`Firmware build refused: ${error.message}`);
  process.exitCode = 1;
}
