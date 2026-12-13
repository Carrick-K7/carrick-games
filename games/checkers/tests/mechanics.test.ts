import { describe, expect, it, vi } from 'vitest';
import type { GameHost } from '@carrick/game-sdk/game';
import { CheckersGame } from '../src/checkers';

function board() {
  const reportScore = vi.fn();
  const canvas = { dataset: {}, style: {}, getContext: () => ({ setTransform() {} }) } as unknown as HTMLCanvasElement;
  const host: GameHost = {
    canvas, logicalWidth: 500, logicalHeight: 540, reportScore,
    isDarkTheme: () => false, isZhLang: () => false, isPixelMode: () => false,
    getRecord: () => null, requestShellRender() {},
  };
  const game = new CheckersGame(host);
  game.init();
  for (const column of game['board']) column.fill(0);
  return { game, pieces: game['board'], reportScore };
}

describe('Checkers moves and scoring', () => {
  it('requires captures across all pieces and keeps the same player for the forced jump', () => {
    const { game, pieces, reportScore } = board();
    pieces[1][5] = 1;
    pieces[2][4] = 2;
    pieces[4][2] = 2;
    pieces[7][7] = 1; // Has an ordinary move, but no capture.
    const moves = game['getAllMoves'](1);
    expect(moves).toEqual([{ fromC: 1, fromR: 5, toC: 3, toR: 3, captures: [{ c: 2, r: 4 }] }]);
    game['executeMove'](moves[0]);
    expect(pieces[2][4]).toBe(0);
    expect(game['currentPlayer']).toBe(1);
    expect(game['selected']).toEqual({ c: 3, r: 3 });
    expect(game['forcedCapture']).toEqual(game['selected']);
    expect(game['validMoves']).toEqual([{ fromC: 3, fromR: 3, toC: 5, toR: 1, captures: [{ c: 4, r: 2 }] }]);
    expect(reportScore).not.toHaveBeenCalled();
    game['executeMove'](game['validMoves'][0]);
    expect(pieces[4][2]).toBe(0);
    expect(pieces[5][1]).toBe(1);
    expect(game['gameOver']).toBe(true);
    expect(game['winner']).toBe(1);
    game.update(0.05);
    expect(reportScore.mock.calls).toEqual([[100]]);
  });

  it('ends the turn on promotion even when a new king could jump backwards', () => {
    const { game, pieces, reportScore } = board();
    pieces[1][2] = 1;
    pieces[2][1] = 2;
    pieces[4][1] = 2;
    game['executeMove'](game['getAllMoves'](1)[0]);
    expect(pieces[3][0]).toBe(3);
    expect(game['currentPlayer']).toBe(2);
    expect(game['forcedCapture']).toBeNull();
    expect(game['validMoves']).toEqual([]);
    expect(reportScore).not.toHaveBeenCalled();
  });

  it('reports a loss once per game, then re-arms scoring on reset', () => {
    const { game, reportScore } = board();
    for (let round = 0; round < 2; round++) {
      for (const column of game['board']) column.fill(0);
      game['board'][1][2] = 2;
      game['board'][2][3] = 1;
      game['currentPlayer'] = 2;
      game.update(0.05);
      game.update(0.05);
      expect(game['gameOver']).toBe(true);
      expect(game['winner']).toBe(2);
      expect(reportScore).toHaveBeenCalledTimes(round + 1);
      game.init();
      expect(game['gameOver']).toBe(false);
      expect(game['currentPlayer']).toBe(1);
      expect(game['winner']).toBeNull();
    }
    expect(reportScore.mock.calls).toEqual([[0], [0]]);
  });
});
