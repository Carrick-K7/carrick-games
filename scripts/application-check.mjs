import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { strict as assert } from 'node:assert';
import ts from 'typescript';
import { ROOT } from './files.mjs';
import { checkBoundaries, typecheck, checkWorkspaceLock } from './check.mjs';
import { closure, read } from './targets.mjs';
import { compareSemver } from './affected.mjs';

export async function checkApp(app, types = false) {
  const workspaces = closure([app]);
  checkWorkspaceLock(workspaces, read(join(ROOT, 'package-lock.json')));
  assert.equal(app.pkg.name, app.id === 'portal' ? '@carrick/portal' : '@carrick/game-' + app.name);
  assert.equal(app.pkg.private, true);
  assert.equal(compareSemver(app.pkg.version, app.pkg.version), 0);
  if (app.id === 'fps') assert.equal(app.pkg.version, readFileSync(join(app.dir, 'VERSION'), 'utf8').trim());
  if (app.id === 'reality')
    assert.ok(
      readFileSync(join(app.dir, 'dist/index.html'), 'utf8').includes('class="stamp">' + app.pkg.version + '<'),
    );
  if (app.format === 'canvas') {
    const { parseGameMeta } = await import('../packages/game-sdk/src/catalog.ts');
    assert.equal(parseGameMeta(read(join(app.dir, 'game.json'))).id, app.name);
  }
  for (const { pkg } of workspaces) {
    for (const name of Object.keys(pkg.dependencies ?? {})) {
      if (name.startsWith('@carrick/') && !workspaces.slice(1).some((l) => l.pkg.name === name))
        throw Error(`Invalid workspace dependency ${pkg.name} → ${name}`);
    }
  }
  const entry = join(app.dir, app.format === 'static' ? 'dist' : '', 'index.html');
  if (!existsSync(entry)) throw Error(`Missing ${entry}`);
  if (types && app.format !== 'static' && app.id !== 'utopia') return typecheck([app]);
  const { roots } = await checkBoundaries([app]);
  if (!types) return;
  if (app.id === 'utopia') {
    execFileSync(process.execPath, [join(ROOT, 'node_modules/typescript/bin/tsc'), '-p', app.dir], {
      stdio: 'inherit',
    });
  } else {
    // These native modules are JS. Report syntax and import checks separately from static typing.
    const program = ts.createProgram(roots, {
      allowJs: true,
      noEmit: true,
      noResolve: true,
      target: ts.ScriptTarget.ESNext,
    });
    const diagnostics = program.getSyntacticDiagnostics();
    if (diagnostics.length) throw Error(ts.formatDiagnostics(diagnostics, ts.createCompilerHost({})));
    console.log(`${app.id}: JS syntax + boundaries checked (${roots.length} modules)`);
    if (app.id === 'reality')
      execFileSync(process.execPath, [join(ROOT, 'node_modules/assemblyscript/bin/asc.js'), 'engine.ts', '--noEmit'], {
        cwd: app.dir,
        stdio: 'inherit',
      });
  }
}
