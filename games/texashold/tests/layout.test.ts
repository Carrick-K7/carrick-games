import { describe, expect, it } from 'vitest';
import { pokerLayout } from '../src/texasholdLayout';

const views = [[320, 480], [320, 568], [390, 844], [480, 320], [568, 320], [640, 320], [844, 390], [1440, 900], [2560, 1440]];
describe('poker layout', () => {
  for (const [width, height] of views) it(`keeps the hand, board and controls separated at ${width}x${height}`, () => {
    const l = pokerLayout(width, height);
    expect(l.top).toBeGreaterThanOrEqual(64);
    expect(l.dock.y + l.dock.h).toBeLessThanOrEqual(height - 12);
    expect(l.dock.w / l.columns - 8).toBeGreaterThanOrEqual(44);
    expect(l.human.y + l.human.h).toBeLessThan(l.statusY - 8);
    if (l.compact) {
      expect(l.board.x + l.board.w).toBeLessThan(l.human.x - 8);
      expect(l.board.y + l.board.h).toBeLessThan(l.statusY);
    } else {
      expect(l.board.y + l.board.h).toBeLessThanOrEqual(l.human.y - 8);
      const middle = l.opponents[1];
      expect(middle.y + 28 + l.opponentCardHeight + 17).toBeLessThanOrEqual(l.board.y - 40);
    }
  });
  it('uses compact geometry for a notched short landscape', () => {
    const l = pokerLayout(667, 375, { top: 0, left: 44, right: 44, bottom: 21 });
    expect(l.compact).toBe(true);
    expect(l.left).toBeGreaterThanOrEqual(44);
    expect(l.dock.x + l.dock.w).toBeLessThanOrEqual(623);
    expect(l.dock.y + l.dock.h).toBeLessThanOrEqual(342);
  });
});

describe('responsive table proportions', () => {
  it('uses the available table width and increases both card sizes on larger monitors', () => {
    let previous = pokerLayout(1024, 720);
    for (const [width, height] of [[1366, 768], [1440, 900], [1920, 1080], [2560, 1440]]) {
      const l = pokerLayout(width, height);
      expect(l.table.w).toBeGreaterThan(width * 0.9);
      expect(l.human.h).toBeGreaterThan(previous.human.h);
      expect(l.board.h).toBeGreaterThan(previous.board.h);
      expect(l.human.x + l.human.w / 2).toBeCloseTo(width / 2);
      expect(l.board.x + l.board.w / 2).toBeCloseTo(width / 2);
      expect(l.sizing!.x - l.status.x - l.status.w).toBeGreaterThanOrEqual(8);
      previous = l;
    }
  });

  it('separates the centre seat, pot, cards and controls across breakpoints and insets', () => {
    const safe = { top: 8, right: 10, bottom: 21, left: 14 };
    for (const w of [320, 390, 440, 480, 768, 800, 1024, 1400]) {
      for (const h of [320, 375, 480, 540, 549, 550, 609, 610, 667, 900]) {
        if (w < 440 && h < 480) continue;
        const l = pokerLayout(w + safe.left + safe.right, h + safe.top + safe.bottom, safe);
        const middle = l.opponents[1];
        expect(middle.badgeY + 14).toBeLessThan(l.potAnchor.y - l.potHeight / 2);
        expect(l.potAnchor.y + l.potHeight / 2).toBeLessThan(l.board.y);
        expect(l.human.y + l.human.h).toBeLessThan(l.status.y);
        expect(l.board.x).toBeGreaterThan(l.left);
        if (l.compact) expect(l.board.x + l.board.w + 10).toBeLessThan(l.human.x);
        else expect(l.board.y + l.board.h + 8).toBeLessThan(l.human.y);
        if (l.sizing) expect(l.sizing.y + l.sizing.h).toBeLessThan(l.dock.y);
        expect(l.table.y).toBeGreaterThan(safe.top + 64);
        expect(l.dock.y + l.dock.h).toBeLessThan(h + safe.top);
      }
    }
  });
});

describe('table sizes', () => {
  for (let seats = 2; seats <= 10; seats++) it(`separates all ${seats} seats from cards and controls`, () => {
    for (const [width, height] of [...views, [440, 320], [800, 550], [768, 1024], [1024, 768]]) {
      const layout = pokerLayout(width, height, undefined, seats);
      expect(layout.opponents).toHaveLength(seats - 1);
      const ch = layout.opponentCardHeight;
      const zones = layout.opponents.map(s => ({
        x: s.x - s.width / 2, y: s.y, w: s.width,
        h: Math.max(s.plaque.y + s.plaque.h, s.cards.y + ch) - s.y,
      }));
      for (const [index, z] of zones.entries()) {
        expect(z.x).toBeGreaterThanOrEqual(0);
        expect(z.x + z.w).toBeLessThanOrEqual(width);
        expect(z.y).toBeGreaterThanOrEqual(64);
        expect(z.y + z.h).toBeLessThan(layout.status.y);
        for (const other of [...zones.slice(index + 1), layout.board, layout.human]) {
          expect(z.x + z.w <= other.x || other.x + other.w <= z.x ||
            z.y + z.h <= other.y || other.y + other.h <= z.y, `${width}×${height} seat ${index + 1}`).toBe(true);
        }
      }
    }
  });
});
