import ts from 'typescript';
import { lstat, readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, filesUnder, json, posix } from './files.mjs';
import { ids, target } from './targets.mjs';
import { declaredClosure } from './affected.mjs';

export function compilerConfig(roots) {
  const path = join(ROOT, 'tsconfig.json');
  const config = ts.readConfigFile(path, ts.sys.readFile);
  if (config.error) throw new Error(ts.flattenDiagnosticMessageText(config.error.messageText, '\n'));
  // Boundary checking already discovered the exact files. Avoid expanding the
  // repository-wide include globs again for a single target.
  const settings = roots ? { ...config.config, files: roots, include: [] } : config.config;
  return ts.parseJsonConfigFileContent(settings, ts.sys, ROOT);
}
/** Visit declared libraries only: broken unrelated game source is never read. */
export async function dependencyClosure(targets, root = ROOT) {
  const libraries = [];
  const directory = join(root, 'packages');
  if (existsSync(directory)) for (const entry of await readdir(directory, { withFileTypes: true })) {
    const dir = join(directory, entry.name);
    if (!entry.isDirectory() || !existsSync(join(dir, 'package.json'))) continue;
    const pkg = await json(join(dir, 'package.json'));
    libraries.push({ id: pkg.name, dir, pkg });
  }
  return declaredClosure(targets, libraries);
}
export async function checkBoundaries(targets, root = ROOT) {
  targets ??= ids.map(target);
  const problems = [], roots = [];
  const workspaces = await dependencyClosure(targets, root);
  for (const workspace of workspaces) {
    const sourceDir = join(workspace.dir, workspace.format === 'static' ? 'dist' : 'src');
    if (!existsSync(sourceDir)) throw new Error(`Missing source directory: ${sourceDir}`);
    for (const directory of [sourceDir, join(workspace.dir, 'public')].filter(existsSync)) {
      if ((await lstat(directory)).isSymbolicLink()) throw new Error(`${directory}: workspace source/assets cannot be symlinks`);
      if (directory !== sourceDir) await filesUnder(directory); // Also rejects nested asset symlinks before Vite can dereference them.
    }
    for (const file of await filesUnder(sourceDir)) {
      if (!/\.(?:[cm]?[jt]s|[jt]sx)$/.test(file) || /\.(test|spec)\.[cm]?[jt]sx?$/.test(file)
        || relative(sourceDir, file).split(sep).includes('__tests__')) continue;
      roots.push(file);
      const imports = ts.preProcessFile(await readFile(file, 'utf8'), true, true).importedFiles;
      for (const imported of imports) {
        const specifier = imported.fileName.split('?')[0];
        const location = posix(relative(root, file));
        if (specifier.startsWith('.')) {
          const resolved = resolve(file, '..', specifier);
          const within = relative(workspace.dir, resolved);
          if (within === '..' || within.startsWith(`..${sep}`) || isAbsolute(within)) problems.push(`${location}: source import escapes workspace: ${specifier}`);
        } else if (specifier.startsWith('/') || /^(https?:|node:)/.test(specifier)) {
          problems.push(`${location}: forbidden runtime source import: ${specifier}`);
        } else {
          const name = specifier.startsWith('@') ? specifier.split('/').slice(0, 2).join('/') : specifier.split('/')[0];
          const dependencies = workspace.pkg.dependencies ?? {};
          if (!Object.hasOwn(dependencies, name) || !dependencies[name]) problems.push(`${location}: undeclared dependency: ${name}`);
          if (name.startsWith('@carrick/game-') && !['@carrick/game-page', '@carrick/game-sdk'].includes(name)) problems.push(`${location}: games cannot depend on games: ${name}`);
        }
      }
    }
  }
  if (problems.length) throw new Error(`Workspace boundary violations:\n${problems.join('\n')}`);
  return { roots, workspaces };
}
// npm ci can succeed with a stale workspace version. Verify only the selected
// components and their declared libraries so unrelated games stay isolated.
export function checkWorkspaceLock(workspaces, lock, root = ROOT) {
  for (const { dir, pkg } of workspaces) {
    const path = posix(relative(root, dir));
    const record = lock.packages[path];
    const link = lock.packages[`node_modules/${pkg.name}`];
    if (record?.name !== pkg.name || record.version !== pkg.version || link?.link !== true || link.resolved !== path) {
      throw new Error(`package-lock.json does not match ${path} (${pkg.name}@${pkg.version})`);
    }
  }
}
export async function typecheck(targets) {
  const { roots, workspaces } = await checkBoundaries(targets);
  checkWorkspaceLock(workspaces, await json(join(ROOT, 'package-lock.json')));
  const config = compilerConfig(roots);
  const program = ts.createProgram(config.fileNames, {
    ...config.options, noEmit: true, rootDir: ROOT, noUnusedLocals: true, noUnusedParameters: true,
  });
  const errors = [...config.errors, ...ts.getPreEmitDiagnostics(program)];
  if (errors.length) {
    console.error(ts.formatDiagnosticsWithColorAndContext(errors, {
      getCanonicalFileName: file => file, getCurrentDirectory: () => ROOT, getNewLine: () => '\n',
    }));
    throw new Error(`Typecheck failed (${errors.length} diagnostics)`);
  }
  console.log(`Typecheck passed: ${targets.map(target => target.id).join(', ')}`);
}
async function main() {
  const [mode = 'types', ...args] = process.argv.slice(2);
  const targets = (args.length ? args : ids).map(target);
  if (mode === 'types') {
    await typecheck(targets);
  } else if (mode === 'boundaries') {
    await checkBoundaries(targets);
    console.log(`Boundary checks passed: ${targets.length} workspaces`);
  } else throw new Error(`Unknown check: ${mode}`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}
