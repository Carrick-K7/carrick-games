import { expect, it, vi } from 'vitest';
import { TetrisGame } from '../src/tetris';

it('clears consecutive and separated rows, scores at the old level and leaves the bag randomness alone', () => {
  const game = new TetrisGame({
    canvas: { dataset: {}, style: {}, getContext: () => ({ setTransform() {} }) } as unknown as HTMLCanvasElement,
    logicalWidth: 420, logicalHeight: 600,
    isDarkTheme: () => false, isZhLang: () => false, isPixelMode: () => false,
    getRecord: () => null, reportScore() {}, requestShellRender() {},
  });
  game.init();
  const board = game['board'];
  const random = vi.spyOn(Math, 'random');
  try {
    // The third clear crosses ten lines. Only subsequent clears use level two.
    for (const [rows, score] of [
      [[19, 18, 17, 16], 800], [[19, 17, 16], 1300], [[19, 18, 16], 1800],
      [[19, 18], 2400], [[19], 2600], [[], 2600],
    ] as const) {
      for (const row of rows) board[row].fill('filled');
      board[15][0] = 'kept';
      game['clearLines']();
      expect(game.getShellSnapshot().score).toBe(score);
      expect(board).toHaveLength(20);
      expect(board[15 + rows.length][0]).toBe('kept');
      expect(board.flat()).not.toContain('filled');
      expect(board.slice(0, rows.length).flat().every(cell => cell === null)).toBe(true);
    }
    expect(random).not.toHaveBeenCalled();
  } finally {
    random.mockRestore();
  }
});
