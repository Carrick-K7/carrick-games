import { describe, expect, it } from 'vitest';
import { analyzeDraws, describeLiveHand, type PokerCard } from '../src/texasholdRules';
import { decomposeChips } from '../src/texasholdRender';
import { createPokerPalette, feltStyleLabel, nextFeltStyle } from '../src/texasholdTheme';

function cards(text: string): PokerCard[] {
  return text.trim() ? text.split(/\s+/).map((token) => ({
    rank: '23456789TJQKA'.indexOf(token[0]) + 2,
    suit: 'hdcs'.indexOf(token[1]),
  })) : [];
}

describe('Texas Hold’em draw analysis, live hand hints, chips and palettes', () => {
  it('detects flush draws, OESD, gutshots, and combo draws accurately', () => {
    const flush = analyzeDraws(cards('Ah 9h'), cards('Kh 6h 2c'));
    expect(flush.flushDraw).toBe(true);
    expect(flush.outs).toBeGreaterThanOrEqual(9);

    // 4 hearts on board with no heart in hole is NOT a player flush draw.
    const boardOnlyFlush = analyzeDraws(cards('As Kd'), cards('Qh 9h 6h 2h'));
    expect(boardOnlyFlush.flushDraw).toBe(false);

    const oesd = analyzeDraws(cards('9s 8d'), cards('7c 6h 2s'));
    expect(oesd.openEndedStraight).toBe(true);
    expect(oesd.gutshotStraight).toBe(false);

    const gutshot = analyzeDraws(cards('9s 7d'), cards('6c 5h 2s'));
    expect(gutshot.gutshotStraight).toBe(true);
    expect(gutshot.openEndedStraight).toBe(false);

    const combo = analyzeDraws(cards('9h 8h'), cards('7h 6h 2c'));
    expect(combo.comboDraw).toBe(true);
    expect(combo.outs).toBeGreaterThanOrEqual(12);

    // River (5 community cards) has zero remaining draws.
    expect(analyzeDraws(cards('9h 8h'), cards('7h 6h 2c Kd 3s')).outs).toBe(0);
  });

  it('produces concise bilingual live hand descriptions', () => {
    expect(describeLiveHand(cards('Ah As'), [], false)).toBe('Pocket As');
    expect(describeLiveHand(cards('Ah As'), [], true)).toBe('口袋对子 AA');
    expect(describeLiveHand(cards('Ah Ks'), cards('Ad 7c 2s'), false)).toBe('Top Pair · A');
    expect(describeLiveHand(cards('Ah Ks'), cards('Ad 7c 2s'), true)).toBe('顶对 A');
    expect(describeLiveHand(cards('8h 8d'), cards('8c 5s 2h'), true)).toBe('暗三条 8');
    expect(describeLiveHand(cards('As Ks'), cards('Qs Js Ts'), false)).toBe('Royal Flush');
    expect(describeLiveHand(cards('As Ks'), cards('Qs Js Ts'), true)).toBe('皇家同花顺');
    expect(describeLiveHand(cards('Ah 9h'), cards('Kh 6h 2c'), true)).toContain('听同花');
  });

  it('decomposes positive chip totals into bounded denomination stacks', () => {
    expect(decomposeChips(0)).toEqual([]);
    expect(decomposeChips(-20)).toEqual([]);
    const pot30 = decomposeChips(30);
    expect(pot30.length).toBeGreaterThan(0);
    expect(pot30.length).toBeLessThanOrEqual(3);
    const bigPot = decomposeChips(800);
    expect(bigPot[0].spec.value).toBe(500);
    expect(bigPot.every(entry => entry.count >= 1 && entry.count <= 5)).toBe(true);
  });

  it('cycles all three felt styles and distinguishes 2-color vs 4-color decks', () => {
    expect(nextFeltStyle('emerald')).toBe('midnight');
    expect(nextFeltStyle('midnight')).toBe('burgundy');
    expect(nextFeltStyle('burgundy')).toBe('emerald');
    expect(feltStyleLabel('midnight', true)).toBe('皇家蓝');
    expect(feltStyleLabel('burgundy', false)).toBe('Burgundy');

    const twoColor = createPokerPalette(true, 'emerald', false);
    const fourColor = createPokerPalette(true, 'emerald', true);
    // Diamonds & clubs change color in 4-color deck mode while hearts & spades stay distinct.
    expect(twoColor.suits[0]).toBe(twoColor.suits[1]);
    expect(twoColor.suits[2]).toBe(twoColor.suits[3]);
    expect(new Set(fourColor.suits).size).toBe(4);
  });
});
