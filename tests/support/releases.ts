import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GAMES } from './catalog';

const read = (name: string) => JSON.parse(readFileSync(join(process.cwd(), 'out', name), 'utf8'));

export function appPath(name: string) {
  return '/' + ({ texashold: 'poker', gacha: 'fortune' }[name] ?? name) + '/';
}

// The old fixtures need ESM class exports and CSS, but the page needs no catalog.
function builtGame(id: string) {
  const { base: assetBase, version, revision } = read(appPath(id) + 'current.json');
  const { files } = read(assetBase + 'release.json');
  return { id, assetBase, version, revision, entry: assetBase + 'entry.js',
    styles: Object.keys(files).filter(path => path.endsWith('.css')).map(path => assetBase + path) };
}
export const builtCatalog = () => ({ games: GAMES.map(game => builtGame(game.id)) });
export const gameModuleUrl = (id: string) => builtGame(id).entry;
export const gameAssetUrl = (id: string, path: string) => builtGame(id).assetBase + path;
