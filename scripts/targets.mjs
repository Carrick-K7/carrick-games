import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './files.mjs';
import { declaredClosure } from './affected.mjs';

// Public product keys need not rename a game, its tests, or any player data.
export const ids = ['portal', 'fps', 'villa', 'reality', 'utopia', 'snooker', 'poker', 'fortune'];
const names = { poker: 'texashold', fortune: 'gacha' };
export const canonicalId = (id) => typeof id === 'string' && ids.find((key) => key === id || names[key] === id);
export const workspacePath = (id) => (id === 'portal' ? 'apps/portal' : 'games/' + (names[id] ?? id));
export const redirects = {
  texashold: 'poker',
  gacha: 'fortune',
  breakwater: 'fps',
  city: 'reality',
  metropolis: 'utopia',
};
export const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
export function target(key) {
  const id = canonicalId(key);
  if (!id) throw new Error(`Select an app: ${ids.join(', ')}`);
  const name = names[id] ?? id;
  const path = workspacePath(id);
  const dir = join(ROOT, path);
  const pkg = read(join(dir, 'package.json'));
  const title = 'Carrick ' + (id === 'portal' ? 'Games' : id === 'fps' ? 'FPS' : id[0].toUpperCase() + id.slice(1));
  const prefix = id === 'portal' ? '/' : '/' + id + '/';
  const format = ['fps', 'reality'].includes(id)
    ? 'static'
    : pkg.dependencies?.['@carrick/game-page']
      ? 'canvas'
      : 'vite';
  return { id, name, path, dir, title, pkg, prefix, format };
}
export function libraries() {
  return ['game-sdk', 'game-page', 'weapon-art', 'lifecycle'].map((id) => {
    const path = 'packages/' + id,
      dir = join(ROOT, path);
    return { id, path, dir, pkg: read(join(dir, 'package.json')) };
  });
}
export const closure = (targets) => declaredClosure(targets, libraries());
export const output = join(ROOT, 'out');
export function baseFor(app, revision) {
  if (!/^[a-f0-9]{40}$/.test(revision)) throw Error('Invalid commit SHA');
  return app.prefix + 'releases/' + app.pkg.version + '/' + revision + '/';
}
