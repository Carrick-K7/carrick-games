import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gameIds, ROOT } from '../../scripts/workspaces.mjs';
import { GAME_GROUP_MAP, GAME_GROUPS, GAME_LIST_ORDER, GAMES } from '../support/catalog';
import { ALL_GAME_IDS } from '../support/profiles';

// Repository-wide checks belong here, never in the per-game source contract.
const ids = GAMES.map(game => game.id);

describe('source workspace inventory', () => {
  it('matches the game directories, documented inventory and browser input profiles, not the live selection', async () => {
    expect(process.env.CG_TEST_CATALOG).toBeFalsy();
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual(await gameIds());
    expect([...ALL_GAME_IDS].sort()).toEqual([...ids].sort());
    expect(new Set(GAMES.map(game => game.order)).size).toBe(ids.length);
    expect(GAMES.every(game => game.group && game.icon)).toBe(true);
    expect(GAMES.every(game => !('loader' in game))).toBe(true);

    const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
    const documented = /The repository contains these (\d+) playable games\./.exec(readme);
    expect(documented, 'README must declare the source workspace inventory').not.toBeNull();
    expect(Number(documented![1])).toBeGreaterThan(0);
    expect(ids).toHaveLength(Number(documented![1]));
    const rows = readme.match(/^\| [^|\n]+ \| [^|\n]+ \| (?:Casual|Action|Puzzle|Board & Card) \|$/gm) ?? [];
    const expected = GAMES.map(game => {
      const group = GAME_GROUPS.find(item => item.id === game.group);
      return `| ${game.name} | ${game.nameZh} | ${group?.name} |`;
    });
    expect(rows.sort()).toEqual(expected.sort());
  });

  it('catalog uses four App Store-style primary groups', () => {
    expect(GAME_GROUPS.filter(group => group.id !== 'other')).toEqual([
      { id: 'casual', name: 'Casual', nameZh: '休闲' },
      { id: 'action', name: 'Action', nameZh: '动作' },
      { id: 'puzzle', name: 'Puzzle', nameZh: '益智' },
      { id: 'tabletop', name: 'Board & Card', nameZh: '棋牌' },
    ]);
    expect(GAME_GROUPS.find(group => group.id === 'other')).toEqual({ id: 'other', name: 'Other', nameZh: '其他' });
    expect(new Set(Object.keys(GAME_GROUP_MAP))).toEqual(new Set(ids));
    expect(GAME_LIST_ORDER).toEqual(ids);
    for (const id of ids) expect(GAME_GROUPS.some(group => group.id === GAME_GROUP_MAP[id])).toBe(true);
  });

  it('shell source owns only its module bootstrap', () => {
    const index = readFileSync(join(ROOT, 'apps/shell/index.html'), 'utf8');
    expect(index).not.toContain('modulepreload');
    expect(index).toContain('<script type="module" src="/src/main.ts"></script>');
  });
});
