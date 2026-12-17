export interface PokerPoint { x: number; y: number }
export interface PokerRect extends PokerPoint { w: number; h: number }

/** The anchor is the horizontal centre and top of the seat, including its cards. */
export interface OpponentSeat extends PokerPoint {
  width: number;
  plaque: PokerRect;
  cards: PokerPoint;
  badgeY: number;
}

export interface PokerLayout {
  left: number;
  width: number;
  top: number;
  compact: boolean;
  wide: boolean;
  table: PokerRect;
  opponentCardHeight: number;
  opponents: OpponentSeat[];
  board: PokerRect;
  human: PokerRect;
  splitHand: boolean;
  dock: PokerRect;
  sizing: PokerRect | null;
  status: PokerRect;
  statusY: number;
  columns: number;
  buttonHeight: number;
  betAnchors: PokerPoint[];
  potAnchor: PokerPoint;
  potHeight: number;
  deckAnchor: PokerPoint;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Work inward from the safe edges. The action targets stay put through every turn and confirmation. */
export function pokerLayout(width: number, height: number, safe = { top: 0, right: 0, bottom: 0, left: 0 }): PokerLayout {
  const vw = width - safe.left - safe.right;
  const vh = height - safe.top - safe.bottom;
  const compact = vh < 550 && vw >= 440;
  const wide = vw >= 800 && vh >= 550 && vw >= vh;
  const top = safe.top + 64;
  const cx = safe.left + vw / 2;
  const w = Math.min(vw - 2 * Math.round(clamp(vw * 0.025, 6, 80)), vh * 2.35);
  const left = cx - w / 2;
  const columns = !compact && w < 470 ? 2 : 4;
  const rows = columns === 2 ? 2 : 1;
  const buttonHeight = compact || vh < 610 ? 48 : Math.round(clamp(vh * 0.072, 52, 76));
  const dockH = rows * buttonHeight + (rows - 1) * 8;
  const dockW = wide ? Math.round(w * 0.92) : w;
  const dockY = height - safe.bottom - Math.round(clamp(vh * 0.024, 12, 44)) - dockH;
  const dock = { x: cx - dockW / 2, y: dockY, w: dockW, h: dockH };

  // On desktop, the decision and raise controls share a line. A short table needs
  // that line for both, so the user can replace the status with the slider.
  const inline = wide || vh >= 610;
  const barH = Math.round(clamp(vh * 0.055, 44, 60));
  const barY = dockY - barH - (wide ? 12 : inline ? 8 : 0);
  const barW = wide ? Math.round(dockW * 0.61) : dockW;
  const sizing = inline ? { x: dock.x + dockW - barW, y: barY, w: barW, h: barH } : null;
  const status = wide
    ? { x: dock.x, y: barY, w: dockW - barW - 16, h: barH }
    : inline
      ? { x: dock.x, y: barY - 38, w: dockW, h: 38 }
      : { x: dock.x, y: barY, w: dockW, h: barH };
  const statusY = status.y + status.h / 2;
  const ty = top + (wide ? Math.round(clamp(vh * 0.062, 40, 78)) : compact ? 22 : 30);
  const th = Math.max(100, status.y - ty - (wide ? Math.round(vh * 0.024) : 2));
  const table = { x: left, y: ty, w, h: th };
  const bottom = ty + th;

  // Constrain the cards by both the depth of the felt and the space between seats.
  const shallow = !wide && !compact && th < 290;
  const boardH = Math.floor(Math.min(
    compact ? th * 0.338 : wide ? th * 0.25 : th * (shallow ? 0.203 : 0.225),
    compact ? w * 0.123 : wide ? w * 0.116 : w * 0.229,
  ));
  const boardW = boardH * 3.55 + 4 * boardGap(boardH);
  const boardX = (compact ? left + w * 0.3 : cx) - boardW / 2;
  const boardY = compact ? ty + th * 0.618 : ty + th * (wide ? 0.476 : 0.598) - boardH / 2;
  const board = { x: boardX, y: boardY, w: boardW, h: boardH };
  const potHeight = clamp(th * (compact ? 0.137 : 0.082), compact ? 20 : shallow ? 22 : 26, wide ? 86 : 52);
  const potAnchor = {
    x: compact && th <= 165 ? cx : boardX + boardW / 2,
    y: boardY - potHeight / 2 - clamp(th * (th < 390 ? 0.022 : 0.032), 3, 28),
  };
  const deckAnchor = { x: cx - boardW * 0.53, y: potAnchor.y };

  const splitHand = !compact && w >= 550;
  const humanH = Math.floor(Math.min(
    compact ? th * 0.352 : wide ? th * 0.295 : th * 0.23,
    compact ? w * 0.123 : splitHand ? w * 0.225 : Math.min(w * 0.357, (w - 165) / 1.465),
  ));
  const humanW = compact ? w * 0.407 : splitHand
    ? Math.min(w * 0.75, humanH * 1.46 + Math.max(340, humanH * 2.52))
    : Math.min(w - 50, humanH * 1.46 + 155);
  const human = {
    x: compact ? left + w * 0.578 : cx - humanW / 2 + (splitHand ? 0 : 8),
    y: bottom - humanH - Math.max(4, th * (compact ? 0.042 : 0.023)), w: humanW, h: humanH,
  };

  // Horizontal seats at the far rail leave enough depth for the pot. On the
  // sides the pair sits above the portrait. Phones have three equal columns.
  const ch = Math.floor(Math.min(
    wide ? th * 0.146 : compact ? th * 0.225 : th * (shallow ? 0.107 : 0.126),
    wide ? w * 0.081 : compact ? w * 0.079 : w * 0.17,
  ));
  const opponents = [0, 1, 2].map((i): OpponentSeat => {
    const side = wide && i !== 1;
    const x = side ? left + w * (i === 0 ? 0.132 : 0.868) : left + w * (i + 0.5) / 3;
    const across = compact || (wide && !side);
    const seatW = wide ? Math.min(w * 0.187, Math.max(150, ch * 2.52)) : Math.min(w / 3 - 6, Math.max(108, ch * 3.9));
    const ph = wide ? ch * 0.86 : compact ? ch * 1.1 : Math.min(th * 0.137, seatW * 0.51);
    const pw = compact ? Math.min(seatW - ch * 1.5, ph * 2.85) : seatW;
    const pairW = across ? ch * (wide ? 1.72 : 1.5) : 0;
    const y = side ? boardY + boardH / 2 - ch * 1.18 : ty + (wide || shallow || compact ? 0 : 3);
    const plaque = { x: x - (pw + pairW) / 2, y: y + (side ? ch * 1.06 : 0), w: pw, h: ph };
    const cards = {
      x: across ? plaque.x + pw + pairW * 0.52 : x,
      y: y + (across || side ? 0 : ph + clamp(th * 0.012, 3, 8)),
    };
    const badgeY = Math.max(cards.y + ch, plaque.y + ph) + (wide ? clamp(ch * 0.24, 15, 30) : compact || shallow ? 9 : 12);
    return { x, y, width: pw + pairW, plaque, cards, badgeY };
  });

  // Small tables show action amounts under the seats and omit separate stacks.
  const betAnchors: PokerPoint[] = [];
  if (wide) {
    const sideGap = boardX - (opponents[0].x + opponents[0].width / 2);
    const betX = boardX - Math.max(sideGap / 2, w < 1100 ? 37 : 50);
    const betY = boardY + boardH * 0.22;
    betAnchors.push(
      { x: cx - humanW * 0.37, y: boardY + boardH + th * 0.069 },
      { x: betX, y: betY },
      { x: cx + opponents[1].width * 0.56, y: ty + th * 0.185 },
      { x: 2 * cx - betX, y: betY },
    );
  }
  return {
    left, width: w, top, compact, wide, table, opponentCardHeight: ch, opponents, board, human, splitHand,
    dock, sizing, status, columns, buttonHeight, statusY, betAnchors, potAnchor, potHeight, deckAnchor,
  };
}

export function boardGap(height: number): number {
  return clamp(Math.round(height * 0.075), 4, 18);
}
