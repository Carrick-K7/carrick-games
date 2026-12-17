export interface PokerRect { x: number; y: number; w: number; h: number }
export interface PokerPoint { x: number; y: number }

export interface PokerLayout {
  left: number;
  width: number;
  top: number;
  compact: boolean;
  wide: boolean;
  opponentCardHeight: number;
  opponents: { x: number; y: number; width: number }[];
  board: PokerRect;
  human: PokerRect;
  dock: PokerRect;
  /** Dedicated inline raise-sizing strip above the dock when vertical room allows, else null (popover mode). */
  sizing: PokerRect | null;
  columns: number;
  statusY: number;
  /** Physical poker table outer bounds (including hardwood rim and padded leather rail). */
  table: PokerRect;
  /** On-felt chip positions for each seat's live street bet (0 = human, 1..3 = opponents). */
  betAnchors: PokerPoint[];
  /** Physical center pot chip stack anchor on the felt. */
  potAnchor: PokerPoint;
  /** Physical deck shoe anchor from which dealt cards fly out. */
  deckAnchor: PokerPoint;
}

/** CSS-pixel UI geometry; resizing never changes the cards or betting state. */
export function pokerLayout(width: number, height: number, safe = { top: 0, right: 0, bottom: 0, left: 0 }): PokerLayout {
  const availableW = width - safe.left - safe.right;
  const availableH = height - safe.top - safe.bottom;
  const wide = availableW >= 800 && availableH >= 560;
  const w = Math.min(wide ? 1040 : 880, availableW - 24);
  const left = safe.left + (availableW - w) / 2;

  const compact = availableH < 500 && w >= 440;
  const ultraShort = compact && availableH <= 350;
  const tight = !compact && availableH < 540;
  const inlineSizing = !compact && !tight && availableH >= 610 && w >= 340;

  const columns = !compact && w < 480 ? 2 : 4;
  const dockH = columns === 2 ? 104 : 48;
  const targetSpan = wide ? 728 : inlineSizing ? 748 : 660;
  const top = Math.max(safe.top + 64, (height - targetSpan) / 2);
  const bottom = wide
    ? Math.min(height - safe.bottom - 14, top + targetSpan - 12)
    : height - safe.bottom - 12;

  const dockY = bottom - dockH;
  const sizing: PokerRect | null = inlineSizing
    ? { x: left, y: dockY - 46, w, h: 38 }
    : null;
  const statusY = (sizing ? sizing.y : dockY) - 13;

  const humanH = compact ? (ultraShort ? 52 : availableH >= 380 ? 64 : 56) : tight ? 58 : wide ? 94 : 78;
  const humanGap = compact ? (ultraShort ? 14 : 18) : tight ? 16 : wide ? 28 : 24;
  const humanY = statusY - humanH - humanGap;

  const opponentY = top + (compact ? (ultraShort ? 26 : 32) : tight ? 32 : wide ? 50 : 44);
  const opponentCardHeight = ultraShort ? 24 : compact || tight ? 28 : wide ? 50 : 38;

  const boardW = compact
    ? Math.min(w * 0.49, 320)
    : Math.min(w - (wide ? 280 : 28), wide ? 424 : 336);
  const cardH = compact
    ? Math.min(60, Math.max(46, humanH - 2))
    : wide
      ? 96
      : Math.max(48, Math.min(78, (humanY - opponentY - 86) * 0.5));

  const minBoardY = opponentY + 28 + opponentCardHeight + 17 + (wide ? 56 : 42);
  const idealBoardY = (opponentY + (wide ? 98 : 88) + humanY - cardH + 4) / 2;
  const boardY = compact
    ? humanY + Math.max(2, (humanH - cardH) / 2)
    : Math.min(humanY - cardH - 12, Math.max(minBoardY, idealBoardY));

  const opponents = [0, 1, 2].map((i) => ({
    x: wide ? left + w * [0.135, 0.5, 0.865][i] : left + w * (i + 0.5) / 3,
    y: wide && i !== 1 ? boardY - 22 : opponentY,
    width: wide ? 176 : w / 3 - 8,
  }));

  const boardX = compact ? left + Math.max(16, w * 0.035) : left + (w - boardW) / 2;
  const humanW = compact ? Math.min(w * 0.39, 250) : wide ? 316 : Math.min(w - 28, 266);
  const humanX = compact
    ? left + w * 0.59
    : left + w / 2 - humanW / 2;

  const tableTop = top + (compact ? 14 : 22);
  const tableBottom = Math.min(statusY - 12, humanY + humanH + (wide ? 24 : compact ? 12 : 18));
  const table: PokerRect = {
    x: left,
    y: tableTop,
    w,
    h: Math.max(120, tableBottom - tableTop),
  };

  const boardCenterX = boardX + boardW / 2;
  const opponentBottomCompact = opponentY + (ultraShort ? 22 : 26) + opponentCardHeight + 22;
  const potY = compact
    ? Math.max(opponentBottomCompact + 12, Math.min(boardY - 16, (opponentBottomCompact + boardY) / 2))
    : boardY - 28;
  const potAnchor: PokerPoint = {
    x: compact ? (ultraShort ? left + w * 0.5 : boardCenterX) : boardCenterX,
    y: potY,
  };

  // Position deck shoe cleanly beside the center pot pill (never colliding with left opponent's bet chips).
  const deckAnchor: PokerPoint = {
    x: wide ? potAnchor.x - 124 : Math.max(table.x + 36, boardX - 18),
    y: wide ? potAnchor.y + 4 : boardY + cardH * 0.45,
  };

  // On-felt street bet chip anchors between each seat and the center pot.
  const betAnchors: PokerPoint[] = [
    // Human (seat 0)
    {
      x: compact ? humanX + 26 : humanX + humanW * 0.22,
      y: compact ? humanY - 15 : Math.max(boardY + cardH + 22, humanY - 22),
    },
    // Left opponent (seat 1)
    wide
      ? { x: opponents[0].x + 104, y: opponents[0].y + 42 }
      : { x: opponents[0].x + 12, y: opponents[0].y + 28 + opponentCardHeight + 42 },
    // Top opponent (seat 2)
    {
      x: opponents[1].x + (wide ? 72 : 28),
      y: opponents[1].y + 28 + opponentCardHeight + (wide ? 32 : 42),
    },
    // Right opponent (seat 3)
    wide
      ? { x: opponents[2].x - 104, y: opponents[2].y + 42 }
      : { x: opponents[2].x - 12, y: opponents[2].y + 28 + opponentCardHeight + 42 },
  ];

  return {
    left,
    width: w,
    top,
    compact,
    wide,
    opponentCardHeight,
    opponents,
    board: { x: boardX, y: boardY, w: boardW, h: cardH },
    human: { x: humanX, y: humanY, w: humanW, h: humanH },
    dock: { x: left, y: dockY, w, h: dockH },
    sizing,
    columns,
    statusY,
    table,
    betAnchors,
    potAnchor,
    deckAnchor,
  };
}
