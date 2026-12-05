// SPDX-License-Identifier: GPL-3.0-or-later
// Read-only source closure verification; never imports/executes inspected code.
import ts from 'typescript';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { dirname, join, posix } from 'node:path';
import { assertLockManifest, equal, fail, guardedPath, hash, readBounded, sourcePath, treeFiles, validateLock, workspaceLink } from './nativePreparedSupport.mjs';

export const OWNER = 'games/red-homestead';
export const NATIVE = 'packages/ra2-native';
export const REQUIRED_LIBRARIES = ['@carrick/game-sdk', '@carrick/lifecycle', '@carrick/ra2-native'];
export const V86_REVISION = '847e34d5499b17b90d2783d5342ddd243c753497';
export const V86_TREE = '454ccc72fc85fe4766c7e1b28cb127a35023ecb8';
export const GENERATED_V86 = ['Cargo.lock', ...['analyzer', 'analyzer0f', 'interpreter', 'interpreter0f', 'jit', 'jit0f'].map(name => `src/rust/gen/${name}.rs`)];
export const REQUIRED_BUILD = [
  'package.json', 'tsconfig.json', 'scripts/build.mjs', 'scripts/check.mjs', 'scripts/workspaces.mjs',
  `${OWNER}/tools/prepareNativeAssets.mjs`, `${OWNER}/tools/nativePreparedSupport.mjs`, `${OWNER}/tools/nativePreparedSources.mjs`,
  `${NATIVE}/browser-build/generate.mjs`, `${NATIVE}/browser-build/serve-original.mjs`,
  ...['build-cpu.mjs', 'bootstrap-cpu-toolchain.mjs', 'cpu-toolchain.lock.json', 'build-firmware.mjs', 'README.md'].map(name => `${NATIVE}/tools/${name}`),
];
export const REQUIRED_NATIVE_SOURCE = [
  'src/artifacts.ts', 'src/upstream/vm86/boot.asm', 'src/upstream/adapter/pcmStreamWorklet.js',
  'src/vendor/v86-browser.mjs', 'src/vendor/v86-browser.d.mts',
  ...['LICENSE', 'NOTICE.md', 'MODIFICATIONS.md', 'SOURCE_MANIFEST.json', 'CONTRIBUTORS.md', 'relay-LICENSE'].map(name => `third-party/ra2vm/${name}`),
  ...['source-lock.json', 'build-evidence.json', 'v86-single-step.patch', 'GPL-3.0.txt', 'LICENSE.BSD-2-Clause', 'LICENSE.MIT', 'SoftFloat.LICENSE.txt', 'Zstandard.LICENSE.txt'].map(name => `third-party/v86/${name}`),
  ...['libv86.original.mjs', 'v86.original.d.ts', 'LICENSE', 'provenance.json', 'MODIFICATIONS.md'].map(name => `third-party/v86-js/${name}`),
  ...['thread-tls-build-evidence.json', 'BUILD.md', 'LICENSE.md', 'NASM-COPYRIGHT.txt'].map(name => `third-party/firmware/${name}`),
  ...['manifest.json', 'NOTICE.md', 'COPYING', 'generate-constants.mjs', 'sources/Blowfish.cs', 'sources/BlowfishKeyProvider.cs', 'sources/PackageEntry.cs', 'sources/MixFile.cs'].map(name => `third-party/mix-reader/${name}`),
].map(path => `${NATIVE}/${path}`);
export const jsonFile = async (root, path, limit) => JSON.parse((await readBounded(root, path, limit)).toString('utf8'));

export async function declaredClosure(root, limits) {
  // Fail before looking at any external cache or asking for a preparation plan.
  const owner = await jsonFile(root, `${OWNER}/package.json`, limits.fileBytes);
  for (const name of REQUIRED_LIBRARIES) if (!owner.dependencies?.[name]) fail(`Owner does not declare required native consumer: ${name}`);
  const rootPackage = await jsonFile(root, 'package.json', limits.fileBytes);
  const lock = await jsonFile(root, 'package-lock.json', limits.fileBytes); validateLock(lock);
  const result = [], visiting = new Set(), visited = new Set(), names = new Set();
  const visit = async (dir, expectedName) => {
    if (visiting.has(dir)) fail(`Workspace dependency cycle: ${dir}`);
    if (visited.has(dir)) return;
    if (result.length + visiting.size >= 64) fail('Workspace closure budget exceeded');
    visiting.add(dir);
    const pkg = dir === OWNER ? owner : await jsonFile(root, `${dir}/package.json`, limits.fileBytes);
    if (pkg.name !== expectedName || names.has(pkg.name) || !/^\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$/.test(pkg.version ?? '')) fail(`Invalid workspace identity: ${dir}`);
    names.add(pkg.name);
    if (Object.keys(pkg.optionalDependencies ?? {}).length || Object.keys(pkg.peerDependencies ?? {}).length) fail(`Runtime optional/peer workspace edges require review: ${dir}`);
    assertLockManifest(pkg, lock.packages[dir], dir);
    for (const [name, spec] of Object.entries(pkg.dependencies ?? {}).sort(([a], [b]) => a < b ? -1 : 1)) {
      const target = workspaceLink(lock, name);
      const dependency = await jsonFile(root, `${target}/package.json`, limits.fileBytes);
      if (spec !== '*' && spec !== dependency.version) fail(`Unsupported workspace dependency range: ${dir}:${name}`);
      await visit(target, name);
    }
    visiting.delete(dir); visited.add(dir); result.push({ dir, pkg });
  };
  await visit(OWNER, '@carrick/game-red-homestead');
  const rootWorkspaces = rootPackage.workspaces;
  if (!Array.isArray(rootWorkspaces) || rootWorkspaces.some(value => typeof value !== 'string')) fail('Unsupported root workspace declaration');
  for (const { dir } of result) if (!rootWorkspaces.some(pattern => pattern === dir || (/^(apps|games|packages)\/\*$/.test(pattern) && dir.startsWith(pattern.slice(0, -1))))) fail(`Workspace not declared by root: ${dir}`);
  return { rootPackage, lock, workspaces: result.sort((a, b) => a.dir < b.dir ? -1 : 1) };
}

export async function workspaceInventory(root, workspaces, limits) {
  const files = new Set([...REQUIRED_BUILD, ...REQUIRED_NATIVE_SOURCE]);
  for (const { dir } of workspaces) {
    files.add(`${dir}/package.json`);
    for (const path of await treeFiles(root, `${dir}/src`, limits)) {
      // The sole known binary is separately hash-verified as an artifact. It is
      // NOT source; boot.asm and its evidence/build recipe remain mandatory.
      if (path === `${NATIVE}/src/upstream/vm86/boot.bin`) continue;
      files.add(path);
    }
  }
  for (const path of await treeFiles(root, `${NATIVE}/third-party`, limits)) files.add(path);
  if (files.size > limits.files) fail('Source file-count budget exceeded');
  return [...files].sort();
}
function parse(path, text) {
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  if (source.parseDiagnostics.length) fail(`Unparseable source: ${path}`);
  return source;
}
export function literalExport(text, variable, path) {
  const source = parse(path, text); let expression;
  for (const statement of source.statements) if (ts.isVariableStatement(statement)) for (const decl of statement.declarationList.declarations) if (decl.name.getText(source) === variable) {
    if (expression) fail(`Duplicate pin declaration: ${path}`); expression = decl.initializer;
  }
  if (expression && ts.isCallExpression(expression) && expression.expression.getText(source) === 'Object.freeze' && expression.arguments.length === 1) expression = expression.arguments[0];
  const literal = node => {
    if (!node) fail(`Missing literal pins: ${path}`);
    if (ts.isStringLiteral(node)) return node.text;
    if (ts.isNumericLiteral(node)) return Number(node.text);
    if (!ts.isObjectLiteralExpression(node)) fail(`Nonliteral pins: ${path}`);
    const result = {};
    for (const property of node.properties) {
      if (!ts.isPropertyAssignment(property) || !(ts.isIdentifier(property.name) || ts.isStringLiteral(property.name))) fail(`Nonliteral pin property: ${path}`);
      const key = property.name.text;
      if (Object.hasOwn(result, key) || ['__proto__', 'constructor', 'prototype'].includes(key)) fail(`Duplicate/unsafe pin: ${key}`);
      result[key] = literal(property.initializer);
    }
    return result;
  };
  return literal(expression);
}

/** Conservatively package each declared workspace's complete src tree, and
 * additionally prove imports stay within that declared closure. The owning
 * public entry must actually reach native/lifecycle, not just declare them or
 * leave an unreferenced adapter next to the old entry. No TS/Vite aliases guessed.
 */
export function verifyImports(workspaces, bytesByPath) {
  const byName = new Map(workspaces.map(w => [w.pkg.name, w])), graph = new Map();
  const resolveFile = candidate => {
    const variants = [candidate, candidate.replace(/\.js$/, '.ts'), candidate.replace(/\.mjs$/, '.mts'), candidate.replace(/\.js$/, '.tsx'), `${candidate}.ts`, `${candidate}/index.ts`];
    const found = [...new Set(variants)].filter(value => bytesByPath.has(value));
    if (found.length !== 1) fail(`Missing/ambiguous source import: ${candidate}`);
    return found[0];
  };
  const exported = (workspace, specifier) => {
    const subpath = specifier === workspace.pkg.name ? '.' : `.${specifier.slice(workspace.pkg.name.length)}`;
    const exports = workspace.pkg.exports; let target;
    if (typeof exports === 'string' && subpath === '.') target = exports;
    else if (exports && typeof exports === 'object') {
      target = exports[subpath];
      if (!target) for (const [key, value] of Object.entries(exports)) if (key.endsWith('*') && subpath.startsWith(key.slice(0, -1)) && typeof value === 'string' && value.includes('*')) target = value.replace('*', subpath.slice(key.length - 1));
    }
    if (typeof target !== 'string' || !target.startsWith('./src/') || target.includes('..')) fail(`Unsupported/missing workspace export: ${specifier}`);
    return resolveFile(`${workspace.dir}/${target.slice(2)}`);
  };
  for (const [path, bytes] of bytesByPath) {
    const owner = workspaces.find(w => path.startsWith(`${w.dir}/src/`));
    if (!owner || !/\.[cm]?[jt]sx?$/.test(path)) continue;
    const source = parse(path, bytes.toString('utf8')), imports = [];
    const add = (specifier, runtime) => {
      if (!ts.isStringLiteral(specifier)) fail(`Nonliteral module import: ${path}`);
      const name = specifier.text; let target;
      if (name.startsWith('.')) {
        const local = posix.normalize(posix.join(posix.dirname(path), name));
        if (!local.startsWith(`${owner.dir}/`) || (local !== `${owner.dir}/package.json` && !local.startsWith(`${owner.dir}/src/`))) fail(`Import escapes workspace source: ${path}:${name}`);
        target = resolveFile(local);
      } else {
        const packageName = name.startsWith('@') ? name.split('/').slice(0, 2).join('/') : name.split('/')[0];
        if (!owner.pkg.dependencies?.[packageName] || !byName.has(packageName)) fail(`Undeclared runtime import: ${path}:${name}`);
        target = exported(byName.get(packageName), name);
      }
      imports.push({ target, runtime });
    };
    const walk = node => {
      if (ts.isImportDeclaration(node)) {
        const clause = node.importClause, bindings = clause?.namedBindings;
        const allNamedTypes = bindings && ts.isNamedImports(bindings) && bindings.elements.length > 0 && bindings.elements.every(item => item.isTypeOnly);
        add(node.moduleSpecifier, !clause?.isTypeOnly && !(allNamedTypes && !clause?.name));
      } else if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
        const allNamedTypes = node.exportClause && ts.isNamedExports(node.exportClause) && node.exportClause.elements.length > 0 && node.exportClause.elements.every(item => item.isTypeOnly);
        add(node.moduleSpecifier, !node.isTypeOnly && !allNamedTypes);
      }
      else if (ts.isImportTypeNode(node)) { if (!ts.isLiteralTypeNode(node.argument)) fail(`Unsupported import type: ${path}`); add(node.argument.literal, false); }
      else if (ts.isImportEqualsDeclaration(node)) fail(`Unsupported import equals: ${path}`);
      else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) { if (node.arguments.length !== 1) fail(`Unsupported dynamic import: ${path}`); add(node.arguments[0], true); }
      else if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'require') fail(`Runtime require refused: ${path}`);
      ts.forEachChild(node, walk);
    };
    walk(source); graph.set(path, imports);
  }
  const reachable = new Set(), pending = [exported(byName.get('@carrick/game-red-homestead'), '@carrick/game-red-homestead')];
  while (pending.length) {
    const path = pending.pop(); if (reachable.has(path)) continue; reachable.add(path);
    for (const edge of graph.get(path) ?? []) if (edge.runtime) pending.push(edge.target);
  }
  for (const name of ['@carrick/lifecycle', '@carrick/ra2-native']) if (![...reachable].some(path => path.startsWith(`${byName.get(name).dir}/src/`))) fail(`Owner entry does not consume ${name}; legacy/unused adapter is not prepared`);
}

/** Exact pinned Git tree is an inventory authority, not an upstream URL/stub.
 * Only read-only Git operations are used. .git/build are never traversed for
 * packaging. All preferred source records must be present; only explicit
 * non-runtime binary fixture/media omissions are allowed, never implementation.
 */
export async function preferredV86Inventory(root, omitted, limits) {
  await guardedPath(root); const metadata = await guardedPath(join(root, '.git'));
  if (!metadata.isDirectory()) fail('Missing full preferred v86 Git checkout');
  const git = args => execFileSync('git', ['--no-pager', '-C', root, ...args], {
    encoding: 'utf8', timeout: 15000, maxBuffer: 2 * 1024 * 1024,
    env: { PATH: process.env.PATH, LANG: 'C', LC_ALL: 'C', GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_OPTIONAL_LOCKS: '0', GIT_NO_REPLACE_OBJECTS: '1' },
  });
  if (git(['rev-parse', 'HEAD', 'HEAD^{tree}']).trim() !== `${V86_REVISION}\n${V86_TREE}`) fail('Preferred v86 revision/tree mismatch');
  const records = git(['ls-tree', '-rz', '--full-tree', V86_TREE]).split('\0').filter(Boolean).map(line => {
    const match = /^(100644|100755) blob ([a-f0-9]{40})\t(.+)$/.exec(line);
    if (!match) fail('Preferred source contains symlink/submodule/special entry');
    return { mode: match[1] === '100755' ? '0755' : '0644', blob: match[2], path: match[3] };
  });
  if (records.length > limits.files) fail('Preferred source inventory budget exceeded');
  const omittedSet = new Set();
  for (const entry of omitted) {
    if (!entry || !equal(Object.keys(entry).sort(), ['path', 'reason']) || entry.reason !== 'non-runtime-upstream-binary' || !records.some(record => record.path === entry.path)
      || /^(src|gen|lib|tools|\.cargo)\//.test(entry.path) || !/\.(?:bin|img|iso|png|jpg|gif|ico|wasm|zip|gz|xz)$/i.test(entry.path) || omittedSet.has(entry.path)) fail(`Invalid preferred-source omission: ${entry?.path}`);
    omittedSet.add(entry.path);
  }
  return records.filter(record => !omittedSet.has(record.path)).map(record => ({ ...record, path: sourcePath(record.path) }));
}
/** Receipts are checked against archived bytes; a fresh source-plan hash cannot
 * silently bless changed assembly, a stale browser generator, or missing source
 * behind an unchanged binary pin. This does not execute/rebuild those inputs. */
export function verifyNativeEvidence(bytesByPath, pins) {
  const get = path => {
    sourcePath(path);
    const bytes = bytesByPath.get(path); if (!bytes) fail(`Missing corresponding source/evidence: ${path}`);
    return bytes;
  };
  const json = path => JSON.parse(get(`${NATIVE}/${path}`).toString('utf8'));
  const matches = (path, expected) => {
    if (!/^[a-f0-9]{64}$/.test(expected ?? '') || hash(get(path)) !== expected) fail(`Stale corresponding-source evidence: ${path}`);
  };
  const ra2 = json('third-party/ra2vm/SOURCE_MANIFEST.json');
  if (ra2.revision !== 'fc4dd415628216e21e09e80d233ba228692b12dc' || !Array.isArray(ra2.files) || !ra2.files.length || !Array.isArray(ra2.notices)) fail('Missing pinned RA2 source receipt');
  const recorded = new Set();
  for (const record of [...ra2.files, ...ra2.notices]) {
    if (recorded.has(record.path) || !record.path.startsWith(`${NATIVE}/`)) fail('Invalid duplicate/outside RA2 source receipt');
    recorded.add(record.path);
    if (record.path === `${NATIVE}/src/upstream/vm86/boot.bin`) {
      if (record.sha256 !== pins.firmware.sha256 || record.correspondingSource !== `${NATIVE}/src/upstream/vm86/boot.asm`) fail('Firmware source receipt mismatch');
    } else matches(record.path, record.sha256);
  }
  for (const path of bytesByPath.keys()) if (path.startsWith(`${NATIVE}/src/upstream/`) && !recorded.has(path)) fail(`Unrecorded upstream modification: ${path}`);
  const firmware = json('third-party/firmware/thread-tls-build-evidence.json');
  if (firmware.firmwareSha256 !== pins.firmware.sha256 || firmware.bytes !== pins.firmware.bytes) fail('Firmware artifact/build evidence mismatch');
  matches(`${NATIVE}/src/upstream/vm86/boot.asm`, firmware.sourceSha256);
  const binding = json('third-party/v86-js/provenance.json');
  if (binding.sourceRevision !== V86_REVISION) fail('Browser preferred-source revision mismatch');
  for (const [path, field] of [
    ['third-party/v86-js/libv86.original.mjs', 'sourceSha256'], ['third-party/v86-js/LICENSE', 'licenseSha256'],
    ['src/vendor/v86-browser.mjs', 'outputSha256'], ['src/vendor/v86-browser.d.mts', 'declarationSha256'], ['browser-build/generate.mjs', 'generatorSha256'],
  ]) matches(`${NATIVE}/${path}`, binding[field]);
  const mix = json('third-party/mix-reader/manifest.json');
  if (!Array.isArray(mix.files) || !mix.files.length) fail('Missing MIX preferred-source receipt');
  for (const record of mix.files) matches(`${NATIVE}/third-party/mix-reader/${record.path}`, record.sha256);
  const cpu = json('third-party/v86/build-evidence.json'), lock = json('third-party/v86/source-lock.json');
  if (lock.revision !== V86_REVISION || lock.tree !== V86_TREE || cpu.source.revision !== V86_REVISION || cpu.source.tree !== V86_TREE || cpu.output.sha256 !== pins.cpu.sha256 || cpu.output.bytes !== pins.cpu.bytes || !equal(lock.patchOrigin, cpu.source.patchOrigin)) fail('CPU source/artifact receipt mismatch');
  matches(`${NATIVE}/third-party/v86/v86-single-step.patch`, lock.patchSha256);
  if (lock.patchSha256 !== cpu.source.patchSha256) fail('CPU patch receipt mismatch');
  for (const [path, field] of [['third-party/v86/source-lock.json', 'sourceLockSha256'], ['tools/cpu-toolchain.lock.json', 'toolchainLockSha256'], ['tools/build-cpu.mjs', 'buildScriptSha256']]) matches(`${NATIVE}/${path}`, cpu.inputs[field]);
  for (const [path, expected] of Object.entries(cpu.licenses ?? {})) matches(`${NATIVE}/third-party/v86/${path}`, expected);
}
export function verifyGitBlob(bytes, record, patchedFiles) {
  if (Object.hasOwn(patchedFiles, record.path)) {
    if (hash(bytes) !== patchedFiles[record.path]) fail(`Patched preferred source mismatch: ${record.path}`);
  } else if (createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex') !== record.blob) fail(`Unexpected preferred source modification: ${record.path}`);
}
