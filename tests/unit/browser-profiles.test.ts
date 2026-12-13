import { describe, expect, it } from 'vitest';
import { ALL_GAME_IDS, CLICK_GAMES, KEYBOARD_GAMES, selectAvailableProfiles } from '../support/profiles';

const profiles = [...KEYBOARD_GAMES, ...CLICK_GAMES];
const pinnedIds = ['aimlab', 'cs', 'cs-kimi', 'gacha', 'minesweeper', 'parking', 'sudoku', 'texashold', 'villa'];

describe('browser exercise ownership follows the pinned catalog', () => {
  it('includes exactly the games in a sample pinned catalog', () => {
    const selected = selectAvailableProfiles(profiles, pinnedIds);
    expect(selected.map(game => game.id).sort()).toEqual([...pinnedIds].sort());
    expect(selected.some(game => game.id === 'snake')).toBe(false);
  });
  it('preserves all source profiles for the full-source gate', () => {
    expect(selectAvailableProfiles(profiles, ALL_GAME_IDS)).toEqual(profiles);
  });
  it('treats a shell cell as all pinned games, and a game cell as its single target', () => {
    expect(selectAvailableProfiles(profiles, pinnedIds, 'shell')).toEqual(selectAvailableProfiles(profiles, pinnedIds));
    expect(selectAvailableProfiles(profiles, pinnedIds, 'sudoku')).toEqual([CLICK_GAMES.find(game => game.id === 'sudoku')]);
    expect(selectAvailableProfiles(KEYBOARD_GAMES, pinnedIds, 'sudoku')).toEqual([]);
  });
  it('fails rather than silently dropping games without a profile or a requested absent target', () => {
    expect(() => selectAvailableProfiles(profiles, [...pinnedIds, 'new-game'])).toThrow('no browser input profile');
    expect(() => selectAvailableProfiles(profiles, pinnedIds, 'new-game')).toThrow('Unknown test GAME_ID');
    expect(() => selectAvailableProfiles(profiles, pinnedIds, 'snake')).toThrow('absent from the pinned catalog');
  });
});
