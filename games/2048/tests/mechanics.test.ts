import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GameHost } from '@carrick/game-sdk/game';
import { Game2048 } from '../src/game2048';

// Exercise the real rules and score guard; no display, event loop or renderer.
function board(rows: number[][]) {
  const reportScore = vi.fn();
  const canvas = { dataset: {}, style: {}, getContext: () => ({ setTransform() {} }) } as unknown as HTMLCanvasElement;
  const host: GameHost = {
    canvas, logicalWidth: 400, logicalHeight: 400, reportScore,
    isDarkTheme: () => false, isZhLang: () => false, isPixelMode: () => false,
    getRecord: () => null, requestShellRender() {},
  };
  const game = new Game2048(host);
  game.init();
  game['grid'] = Array.from({ length: 4 }, (_, row) => Array.from({ length: 4 }, (_, col) => {
    const value = rows[row]?.[col];
    return value ? { value, row, col, merged: false, isNew: false } : null;
  }));
  return { game, reportScore };
}

afterEach(() => vi.unstubAllGlobals());

describe('2048 moves and scoring', () => {
  it('merges adjacent pairs once, credits both values and spawns just one new tile', () => {
    const { game, reportScore } = board([[2, 2, 4, 4]]);
    game['move']('left');
    expect(game['grid'][0].slice(0, 2).map(tile => tile?.value)).toEqual([4, 8]);
    expect(game['grid'].flat().filter(tile => tile?.isNew)).toHaveLength(1);
    expect(game.getShellSnapshot()).toEqual({ score: 12 });
    expect(reportScore).not.toHaveBeenCalled();
  });

  it('does not spawn or score when a swipe cannot move any tile', () => {
    const { game, reportScore } = board([[2, 4, 8, 16]]);
    const before = structuredClone(game['grid']);
    game['move']('left');
    expect(game['grid']).toEqual(before);
    expect(game.getShellSnapshot()).toEqual({ score: 0 });
    expect(reportScore).not.toHaveBeenCalled();
  });

  it('lets Space continue a real winning merge without resetting the board or reporting a loss', () => {
    const { game, reportScore } = board([[1024], [1024]]);
    game['move']('up');
    expect(game['hasWon']).toBe(true);
    const won = structuredClone(game['grid']);
    vi.stubGlobal('KeyboardEvent', Event);
    vi.stubGlobal('TouchEvent', class extends Event {});
    game.handleInput(Object.assign(new Event('keydown'), { key: ' ', repeat: false }) as KeyboardEvent);
    expect(game['hasWon']).toBe(false);
    expect(game['gameState']).toBe('playing');
    expect(game['grid']).toEqual(won);
    expect(game.getShellSnapshot()).toEqual({ score: 2048 });
    expect(reportScore).not.toHaveBeenCalled();
  });

  it('reports the final merge once when neither possible spawn leaves a move', () => {
    const { game, reportScore } = board([
      [2, 2, 8, 16], [8, 16, 32, 64], [16, 32, 64, 128], [32, 64, 128, 256],
    ]);
    expect(game['canMove']()).toBe(true);
    game['move']('left');
    expect(game['canMove']()).toBe(false);
    expect(game['gameState']).toBe('gameover');
    game['move']('right');
    expect(reportScore.mock.calls).toEqual([[4]]);
    game.init();
    expect(game['gameState']).toBe('playing');
    expect(game.getShellSnapshot()).toEqual({ score: 0 });
    expect(game['grid'].flat().filter(Boolean)).toHaveLength(2);
  });
});
