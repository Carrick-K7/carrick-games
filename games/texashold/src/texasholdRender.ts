import { ease, makeSprite, shade, withAlpha } from '@carrick/game-sdk/fx';
import type { PokerLayout, PokerPoint, PokerRect } from './texasholdLayout.js';
import type { PokerCard } from './texasholdRules.js';
import { CardIndices } from './texasholdIndices.js';
import { chipText, loadTableFonts, tableFont, type PokerPalette } from './texasholdTheme.js';
import type { AiPersona } from './texasholdAi.js';

export type Suit = 0 | 1 | 2 | 3;

export interface ChipSpec {
  value: number;
  base: string;
  stripe: string;
  inlay: string;
  rim: string;
}

const CHIP_SPECS: readonly ChipSpec[] = [
  { value: 500, base: '#6e2c6b', stripe: '#f4e6c6', inlay: '#faf4e6', rim: '#3f153d' },
  { value: 100, base: '#1e2428', stripe: '#d8b46c', inlay: '#f2ead8', rim: '#0d1012' },
  { value: 25, base: '#156a4b', stripe: '#ebd7a7', inlay: '#f6f2e8', rim: '#0c3e2b' },
  { value: 10, base: '#24588a', stripe: '#f2ece0', inlay: '#f8f5ef', rim: '#143352' },
  { value: 5, base: '#b82a38', stripe: '#f5efe4', inlay: '#fbf7f0', rim: '#6b141d' },
];

export interface ChipStackEntry {
  spec: ChipSpec;
  count: number;
}

/** Decomposes a chip amount into authentic casino denomination stacks (up to maxColumns). */
export function decomposeChips(amount: number, maxColumns = 3, maxPerStack = 6): ChipStackEntry[] {
  if (amount <= 0) return [];
  let rem = Math.round(amount);
  const stacks: ChipStackEntry[] = [];
  for (const spec of CHIP_SPECS) {
    if (rem < spec.value) continue;
    const rawCount = Math.floor(rem / spec.value);
    if (rawCount <= 0) continue;
    stacks.push({ spec, count: Math.min(maxPerStack, rawCount) });
    rem -= rawCount * spec.value;
    if (stacks.length >= maxColumns) break;
  }
  if (stacks.length === 0 && amount > 0) {
    stacks.push({ spec: CHIP_SPECS[CHIP_SPECS.length - 1], count: 1 });
  }
  return stacks;
}

export function rankLabel(rank: number): string {
  if (rank === 14) return 'A';
  if (rank === 13) return 'K';
  if (rank === 12) return 'Q';
  if (rank === 11) return 'J';
  return String(rank);
}

export function suitSymbol(suit: number): string {
  return ['♥', '♦', '♣', '♠'][suit] ?? '♠';
}

export function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawSuitGlyph(ctx: CanvasRenderingContext2D, suit: number, cx: number, cy: number, size: number, color: string): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  const s = size * 0.5;
  ctx.beginPath();
  if (suit === 0) {
    // Heart
    ctx.moveTo(0, s * 0.92);
    ctx.bezierCurveTo(-s * 1.15, s * 0.15, -s * 1.05, -s * 0.95, 0, -s * 0.32);
    ctx.bezierCurveTo(s * 1.05, -s * 0.95, s * 1.15, s * 0.15, 0, s * 0.92);
  } else if (suit === 1) {
    // Faceted Diamond
    ctx.moveTo(0, -s);
    ctx.quadraticCurveTo(s * 0.28, -s * 0.28, s * 0.82, 0);
    ctx.quadraticCurveTo(s * 0.28, s * 0.28, 0, s);
    ctx.quadraticCurveTo(-s * 0.28, s * 0.28, -s * 0.82, 0);
    ctx.quadraticCurveTo(-s * 0.28, -s * 0.28, 0, -s);
  } else if (suit === 2) {
    // Club (three balanced lobes + tapered stem)
    const r = s * 0.42;
    ctx.arc(0, -s * 0.42, r, 0, Math.PI * 2);
    ctx.moveTo(-s * 0.42 + r, s * 0.1);
    ctx.arc(-s * 0.42, s * 0.1, r, 0, Math.PI * 2);
    ctx.moveTo(s * 0.42 + r, s * 0.1);
    ctx.arc(s * 0.42, s * 0.1, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-s * 0.12, s * 0.1);
    ctx.quadraticCurveTo(-s * 0.14, s * 0.68, -s * 0.36, s * 0.92);
    ctx.lineTo(s * 0.36, s * 0.92);
    ctx.quadraticCurveTo(s * 0.14, s * 0.68, s * 0.12, s * 0.1);
  } else {
    // Spade (sculpted peak + tapered stem)
    ctx.moveTo(0, -s * 0.98);
    ctx.bezierCurveTo(s * 1.05, -s * 0.08, s * 0.98, s * 0.68, s * 0.14, s * 0.42);
    ctx.quadraticCurveTo(s * 0.16, s * 0.72, s * 0.36, s * 0.94);
    ctx.lineTo(-s * 0.36, s * 0.94);
    ctx.quadraticCurveTo(-s * 0.16, s * 0.72, -s * 0.14, s * 0.42);
    ctx.bezierCurveTo(-s * 0.98, s * 0.68, -s * 1.05, -s * 0.08, 0, -s * 0.98);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Pip rows run from the top of the card to the bottom. Pips below the centre face away. */
function drawPips(ctx: CanvasRenderingContext2D, rank: number, suit: Suit, x: number, y: number, w: number, h: number, ink: string) {
  const size = w * (rank < 4 ? 0.265 : rank < 8 ? 0.184 : 0.163);
  const pip = (dx: number, dy: number) => {
    ctx.save();
    ctx.translate(x + dx * w, y + dy * h);
    if (dy > 0.5) ctx.rotate(Math.PI);
    drawSuitGlyph(ctx, suit, 0, 0, size, ink);
    ctx.restore();
  };
  const rows = rank < 6 ? [0.205, 0.795] : rank < 9 ? [0.175, 0.5, 0.825] : [0.155, 0.385, 0.615, 0.845];
  for (const dy of rows) {
    if (rank < 4) pip(0.5, dy);
    else { pip(0.375, dy); pip(0.625, dy); }
  }
  if (rank === 3 || rank === 5 || rank === 9) pip(0.5, 0.5);
  if (rank === 7 || rank === 8) pip(0.5, 0.337);
  if (rank === 8) pip(0.5, 0.663);
  if (rank === 10) { pip(0.5, 0.27); pip(0.5, 0.73); }
}

function drawCourt(ctx: CanvasRenderingContext2D, image: HTMLImageElement, rank: number, x: number, y: number, w: number, h: number) {
  const cell = image.naturalWidth / 3;
  const side = w * 0.482;
  ctx.save();
  ctx.translate(x + w * 0.5, y + h * 0.5);
  ctx.imageSmoothingQuality = 'high';
  for (let i = 0; i < 2; i++) {
    ctx.drawImage(image, (rank - 11) * cell, 0, cell, image.naturalHeight, -side / 2, -side, side, side + 0.25);
    ctx.rotate(Math.PI);
  }
  ctx.strokeStyle = '#967140';
  ctx.lineWidth = Math.max(0.75, w * 0.009);
  ctx.strokeRect(-side / 2, -side, side, side * 2);
  ctx.restore();
}

export interface BadgeTone {
  bg: string;
  text: string;
}

/**
 * High-craft procedural Canvas 2D renderer with offscreen caching for the felt
 * table, clay casino chips, guilloche card backs, and dealer puck.
 */
export class PokerRenderer {
  private tableCache: HTMLCanvasElement | null = null;
  private tableKey = '';
  private weavePattern: CanvasPattern | null = null;
  private chipSprites = new Map<number, HTMLCanvasElement>();
  private cardBackCache = new Map<string, HTMLCanvasElement>();
  private dealerSprite: HTMLCanvasElement | null = null;
  private readonly fonts: FontFace[];
  private readonly indices = new CardIndices();

  private portraits?: HTMLImageElement;
  private extraPortraits?: HTMLImageElement;
  private court?: HTMLImageElement;

  constructor(assetUrl?: (path: string) => string) {
    this.fonts = assetUrl ? loadTableFonts(assetUrl) : [];
    // Instance-owned images need no load callback. The live canvas picks up decoded
    // artwork on its next frame and keeps rank/suit or initials on a failed load.
    if (!assetUrl) return;
    this.portraits = new Image();
    this.portraits.src = assetUrl('opponents.webp');
    this.extraPortraits = new Image();
    this.extraPortraits.src = assetUrl('players.webp');
    this.court = new Image();
    this.court.src = assetUrl('court.webp');
  }

  dispose(): void {
    for (const face of this.fonts) document.fonts.delete(face);
    this.portraits = undefined;
    this.extraPortraits = undefined;
    this.court = undefined;
    this.tableCache = null;
    this.tableKey = '';
    this.weavePattern = null;
    this.chipSprites.clear();
    this.cardBackCache.clear();
    this.dealerSprite = null;
  }

  drawBackdropAndTable(ctx: CanvasRenderingContext2D, w: number, h: number, dpr: number, theme: PokerPalette, l: PokerLayout): void {
    const scale = Math.min(2, dpr || 1, Math.sqrt(8294400 / (w * h)));
    const key = [
      Math.round(w), Math.round(h), scale.toFixed(2),
      theme.dark ? 'd' : 'l', theme.feltStyle,
      Math.round(l.table.x), Math.round(l.table.y), Math.round(l.table.w), Math.round(l.table.h),
      l.wide ? 1 : 0, l.compact ? 1 : 0,
    ].join(':');

    if (!this.tableCache || this.tableKey !== key) {
      this.tableKey = key;
      this.tableCache = this.renderTableOffscreen(w, h, scale, theme, l);
    }
    ctx.drawImage(this.tableCache, 0, 0, w, h);
  }

  private ensureWeavePattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
    if (this.weavePattern) return this.weavePattern;
    const tile = document.createElement('canvas');
    tile.width = 128;
    tile.height = 128;
    const tctx = tile.getContext('2d');
    if (!tctx) return null;
    // Fine diagonal woven baize texture (deterministic pseudo-random).
    let seed = 0x51a7c3;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 0x100000000;
    };
    for (let y = 0; y < tile.height; y++) {
      for (let x = 0; x < tile.width; x++) {
        const v = rand();
        if (v > 0.62) {
          tctx.fillStyle = `rgba(255,255,255,${(v - 0.62) * 0.085})`;
          tctx.fillRect(x, y, 2, 1);
        } else if (v < 0.34) {
          tctx.fillStyle = `rgba(0,0,0,${(0.34 - v) * 0.22})`;
          tctx.fillRect(x, y, 1, 2);
        }
      }
    }
    this.weavePattern = ctx.createPattern(tile, 'repeat');
    return this.weavePattern;
  }

  private renderTableOffscreen(w: number, h: number, scale: number, theme: PokerPalette, l: PokerLayout): HTMLCanvasElement {
    const { x, y, w: tw, h: th } = l.table;
    const cx = x + tw / 2;
    const cy = y + th / 2;
    const depth = Math.min(tw, th);
    const radius = depth * (l.wide ? 0.5 : l.compact ? 0.31 : 0.21);
    const rim = depth * (l.wide ? 0.056 : 0.045);
    const wood = rim * 0.22;

    return makeSprite(w, h, ctx => {
      const contour = (inset: number) => {
        ctx.beginPath();
        ctx.roundRect(x + inset, y + inset, tw - inset * 2, th - inset * 2, Math.max(0, radius - inset));
      };
      const edge = (inset: number, color: string | CanvasGradient, width: number) => {
        contour(inset);
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.stroke();
      };
      const background = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(tw, th) * 0.62);
      background.addColorStop(0, theme.bgInner);
      background.addColorStop(1, theme.bg);
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, w, h);

      contour(0);
      ctx.save();
      ctx.shadowColor = theme.dark ? '#000b' : '#241d143b';
      ctx.shadowBlur = rim * scale;
      ctx.shadowOffsetY = rim * 0.35 * scale;
      ctx.fillStyle = '#160e0b';
      ctx.fill();
      ctx.restore();

      // Separate highlights along the lacquered wood and the chamfered brass fillet.
      const metal = ctx.createLinearGradient(x, y, x + tw, y + th * 0.12);
      for (const [position, color] of [
        [0, '#8d7856'], [0.12, '#d3bc91'], [0.34, '#645239'], [0.66, '#c1a679'],
        [0.86, '#705d43'], [1, '#cdb587'],
      ] as const) metal.addColorStop(position, color);
      const walnut = ctx.createLinearGradient(0, y, 0, y + th);
      walnut.addColorStop(0, theme.woodHighlight);
      walnut.addColorStop(0.45, theme.woodMid);
      walnut.addColorStop(0.9, theme.woodOuter);
      walnut.addColorStop(1, theme.woodMid);
      ctx.fillStyle = walnut;
      ctx.fill();
      edge(0.5, '#d4ba8359', 1);
      edge(wood * 0.78, metal, Math.max(0.65, wood * 0.12));

      // Successive contours model the curved cross-section of the padded rail.
      contour(wood);
      ctx.fillStyle = theme.railOuter;
      ctx.fill();
      const leather = ctx.createLinearGradient(0, y, 0, y + th);
      leather.addColorStop(0, theme.railHighlight);
      leather.addColorStop(0.46, theme.railMid);
      leather.addColorStop(0.8, theme.railHighlight);
      leather.addColorStop(1, theme.railMid);
      for (let i = 0; i < 18; i++) {
        const t = (i + 0.5) / 18;
        ctx.globalAlpha = Math.sin(Math.PI * t) ** 1.6;
        edge(wood + (rim - wood) * t, leather, (rim - wood) / 18 + 0.8);
      }
      ctx.globalAlpha = 1;
      edge(wood + 1, '#090606bb', 1.6);
      ctx.setLineDash([Math.max(2, rim * 0.13), Math.max(2, rim * 0.09)]);
      edge(rim * 0.76, theme.railStitch, 1);
      ctx.setLineDash([]);
      edge(rim - 1, metal, 1.1);

      ctx.save();
      contour(rim);
      ctx.clip();
      // Project the light pool into the actual felt aspect ratio, including portrait tables.
      ctx.save();
      ctx.translate(cx, cy - th * 0.05);
      ctx.scale(tw * 0.55, th * 0.58);
      const felt = ctx.createRadialGradient(-0.07, -0.08, 0, 0, 0, 1.06);
      felt.addColorStop(0, theme.feltCenter);
      felt.addColorStop(0.60, theme.felt);
      felt.addColorStop(1, theme.feltEdge);
      ctx.fillStyle = felt;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
      const weave = this.ensureWeavePattern(ctx);
      if (weave) {
        ctx.globalAlpha = 0.56;
        ctx.fillStyle = weave;
        ctx.fillRect(x, y, tw, th);
      }
      // Recessed lip and a single fine brass line following the rail.
      for (let i = 0; i < 24; i++) {
        ctx.globalAlpha = 0.055 * (1 - i / 24);
        edge(rim, '#05070a', rim * (i + 1) / 12);
      }
      ctx.globalAlpha = 1;
      const track = rim + depth * (l.wide ? 0.033 : 0.044);
      // The hand readout sits directly on the lower felt. Fade the inlay
      // before it reaches the narrow layouts where the text can wrap.
      const inlay = ctx.createLinearGradient(0, y, 0, y + th);
      inlay.addColorStop(0.65, theme.inlayLine);
      inlay.addColorStop(0.85, l.wide ? theme.inlayLine : 'transparent');
      edge(track, inlay, 1);
      if (l.wide) {
        for (const dx of [-0.22, 0.22]) {
          for (const dy of [-1, 1]) {
            drawSuitGlyph(ctx, 1, cx + dx * tw, cy + dy * (th / 2 - track), rim * 0.24, theme.inlayAccent);
          }
        }
      }
      ctx.restore();
    }, scale);
  }

  private getChipSprite(spec: ChipSpec): HTMLCanvasElement {
    const existing = this.chipSprites.get(spec.value);
    if (existing) return existing;
    const sprite = makeSprite(28, 22, (c) => {
      const cx = 14;
      const cy = 10;
      const rx = 11.5;
      const ry = 7.4;

      // Soft bottom contact shadow.
      c.fillStyle = 'rgba(0,0,0,0.32)';
      c.beginPath();
      c.ellipse(cx, cy + 4.2, rx, ry * 0.9, 0, 0, Math.PI * 2);
      c.fill();

      // Clay cylinder side thickness.
      c.fillStyle = spec.rim;
      c.beginPath();
      c.ellipse(cx, cy + 2.4, rx, ry, 0, 0, Math.PI * 2);
      c.fill();

      // Top clay face with radial directional light.
      const g = c.createRadialGradient(cx - 3, cy - 2.5, 1, cx, cy, rx);
      g.addColorStop(0, shade(spec.base, 0.25));
      g.addColorStop(0.7, spec.base);
      g.addColorStop(1, shade(spec.base, -0.25));
      c.fillStyle = g;
      c.beginPath();
      c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      c.fill();

      // Six authentic casino edge-spot stripes.
      c.save();
      c.beginPath();
      c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      c.clip();
      c.strokeStyle = spec.stripe;
      c.lineWidth = 2.6;
      for (let i = 0; i < 6; i += 1) {
        const a = (i * Math.PI) / 3 + 0.22;
        c.beginPath();
        c.moveTo(cx + Math.cos(a) * rx * 0.68, cy + Math.sin(a) * ry * 0.68);
        c.lineTo(cx + Math.cos(a) * rx * 1.05, cy + Math.sin(a) * ry * 1.05);
        c.stroke();
      }
      c.restore();

      // Recessed inner ivory inlay ring & medallion.
      c.strokeStyle = withAlpha(spec.stripe, 0.72);
      c.lineWidth = 0.85;
      c.beginPath();
      c.ellipse(cx, cy, rx * 0.62, ry * 0.62, 0, 0, Math.PI * 2);
      c.stroke();

      c.fillStyle = spec.inlay;
      c.beginPath();
      c.ellipse(cx, cy, rx * 0.44, ry * 0.44, 0, 0, Math.PI * 2);
      c.fill();

      // Crisp specular highlight arc.
      c.strokeStyle = 'rgba(255,255,255,0.28)';
      c.lineWidth = 0.7;
      c.beginPath();
      c.ellipse(cx, cy, rx - 0.5, ry - 0.4, 0, Math.PI * 1.08, Math.PI * 1.92);
      c.stroke();
    }, 2);
    this.chipSprites.set(spec.value, sprite);
    return sprite;
  }

  /** Renders realistic stacked clay casino chips at an on-felt anchor. */
  drawChipStack(ctx: CanvasRenderingContext2D, x: number, y: number, amount: number, scale = 1, maxColumns = 3): void {
    const stacks = decomposeChips(amount, maxColumns, 5);
    if (stacks.length === 0) return;
    const chipW = 22 * scale;
    const chipH = 17 * scale;
    const stepX = 16 * scale;
    const stepY = 2.6 * scale;
    const startX = x - ((stacks.length - 1) * stepX) / 2;

    for (let col = 0; col < stacks.length; col += 1) {
      const { spec, count } = stacks[col];
      const sprite = this.getChipSprite(spec);
      const sx = startX + col * stepX;
      for (let i = 0; i < count; i += 1) {
        const sy = y - i * stepY;
        ctx.drawImage(sprite, sx - chipW / 2, sy - chipH / 2, chipW, chipH);
      }
    }
  }

  /** Keep the amount beside the actual chips without a second nameplate. */
  drawStreetBet(ctx: CanvasRenderingContext2D, anchor: PokerPoint, amount: number, theme: PokerPalette, compact: boolean): void {
    if (amount <= 0) return;
    const scale = compact ? 0.78 : 1.16;
    const text = chipText(amount);
    ctx.save();
    ctx.font = tableFont(compact ? 12 : 16, 600);
    const width = Math.min(scale * 33, ctx.measureText(text).width);
    const chips = decomposeChips(amount, 2).length > 1 ? 38 : 22;
    this.drawChipStack(ctx, anchor.x - (width + 6) / 2, anchor.y + 1, amount, scale, 2);
    ctx.fillStyle = theme.textOnFelt;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, anchor.x + (chips * scale + 6) / 2, anchor.y + 0.5, width);
    ctx.restore();
  }

  private getDealerSprite(): HTMLCanvasElement {
    if (this.dealerSprite) return this.dealerSprite;
    this.dealerSprite = makeSprite(26, 26, (c) => {
      const cx = 13;
      const cy = 12.5;
      const r = 10.5;
      // Drop shadow
      c.fillStyle = 'rgba(0,0,0,0.36)';
      c.beginPath();
      c.arc(cx, cy + 1.8, r, 0, Math.PI * 2);
      c.fill();
      // Glossy ivory-enamel body
      const g = c.createRadialGradient(cx - 3.5, cy - 3.5, 1, cx, cy, r);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.68, '#f0e7d0');
      g.addColorStop(1, '#c9b78f');
      c.fillStyle = g;
      c.beginPath();
      c.arc(cx, cy, r, 0, Math.PI * 2);
      c.fill();
      // Engraved outer & inner brass rim
      c.strokeStyle = '#73582a';
      c.lineWidth = 1.25;
      c.stroke();
      c.beginPath();
      c.arc(cx, cy, r - 2.6, 0, Math.PI * 2);
      c.strokeStyle = 'rgba(115, 88, 42, 0.35)';
      c.lineWidth = 0.7;
      c.stroke();
    }, 2);
    return this.dealerSprite;
  }

  drawDealerButton(ctx: CanvasRenderingContext2D, x: number, y: number, size = 22): void {
    const sprite = this.getDealerSprite();
    ctx.drawImage(sprite, x - size / 2, y - size / 2, size, size);
    // Keep a fallback letter out of the sprite cache while the face loads.
    ctx.save();
    ctx.fillStyle = '#182420';
    ctx.font = tableFont(size * 0.5, 650);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('D', x, y + size * 0.17);
    ctx.restore();
  }

  drawBlindChip(ctx: CanvasRenderingContext2D, x: number, y: number, label: 'SB' | 'BB', size = 20): void {
    const isBB = label === 'BB';
    const r = size / 2;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.arc(x, y + 1.2, r, 0, Math.PI * 2);
    ctx.fill();

    const g = ctx.createRadialGradient(x - 2, y - 2, 1, x, y, r);
    g.addColorStop(0, isBB ? '#415658' : '#866c46');
    g.addColorStop(1, isBB ? '#1e3135' : '#55462e');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = isBB ? '#b6c7c7' : '#ead2a8';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = tableFont(size * 0.44, 600);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, y + 0.5);
    ctx.restore();
  }

  private getCardBackSprite(theme: PokerPalette): HTMLCanvasElement {
    const key = `${theme.cardBack}:${theme.cardBackMid}:${theme.cardBackAccent}`;
    const existing = this.cardBackCache.get(key);
    if (existing) return existing;
    const sprite = makeSprite(80, 112, (c, sw, sh) => {
      // Crisp ivory outer stock
      roundRectPath(c, 0.5, 0.5, sw - 1, sh - 1, 7);
      c.fillStyle = '#f8f5ec';
      c.fill();
      c.strokeStyle = '#cbc3b4';
      c.lineWidth = 1;
      c.stroke();

      // Rich lacquered back panel
      const pad = 3;
      roundRectPath(c, pad, pad, sw - pad * 2, sh - pad * 2, 4.5);
      const grad = c.createLinearGradient(0, pad, sw, sh - pad);
      grad.addColorStop(0, theme.cardBackMid);
      grad.addColorStop(0.5, theme.cardBack);
      grad.addColorStop(1, shade(theme.cardBack, -0.2));
      c.fillStyle = grad;
      c.fill();

      // Fine diamond guilloche lattice clipped inside panel
      c.save();
      roundRectPath(c, pad + 1, pad + 1, sw - pad * 2 - 2, sh - pad * 2 - 2, 3.8);
      c.clip();
      c.strokeStyle = withAlpha(theme.cardBackAccent, 0.15);
      c.lineWidth = 0.7;
      for (let d = -sh; d < sw + sh; d += 8) {
        c.beginPath();
        c.moveTo(d, 0);
        c.lineTo(d + sh, sh);
        c.moveTo(d, sh);
        c.lineTo(d + sh, 0);
        c.stroke();
      }
      c.restore();

      // Inner champagne filigree frame
      roundRectPath(c, pad + 3.5, pad + 3.5, sw - (pad + 3.5) * 2, sh - (pad + 3.5) * 2, 3);
      c.strokeStyle = withAlpha(theme.cardBackAccent, 0.5);
      c.lineWidth = 0.9;
      c.stroke();

      // Central rosette medallion
      const cx = sw / 2;
      const cy = sh / 2;
      c.fillStyle = theme.cardBack;
      c.beginPath();
      c.ellipse(cx, cy, 14, 19, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = withAlpha(theme.cardBackAccent, 0.85);
      c.lineWidth = 1.1;
      c.stroke();

      drawSuitGlyph(c, 3, cx, cy, 19, theme.cardBackAccent);
    }, 2);
    this.cardBackCache.set(key, sprite);
    return sprite;
  }

  /** Renders a single casino-grade playing card at (x, y, w, h). */
  drawCard(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    card: PokerCard,
    faceUp: boolean,
    theme: PokerPalette,
    dim: boolean,
  ): void {
    ctx.save();

    const r = Math.max(4, Math.min(8, w * 0.12));

    // Soft grounded felt contact shadow (cheap offset rounded fill, no shadowBlur storm).
    roundRectPath(ctx, x + h * 0.016, y + h * 0.045, w, h, r);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    ctx.fill();
    roundRectPath(ctx, x, y + h * 0.024, w, h, r);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.26)';
    ctx.fill();

    if (!faceUp) {
      const back = this.getCardBackSprite(theme);
      ctx.drawImage(back, x, y, w, h);
      ctx.restore();
      return;
    }

    // Ivory linen card stock with subtle vertical sheen.
    roundRectPath(ctx, x, y, w, h, r);
    const faceGrad = ctx.createLinearGradient(x, y, x, y + h);
    faceGrad.addColorStop(0, theme.cardFace);
    faceGrad.addColorStop(1, theme.cardFaceShade);
    ctx.fillStyle = faceGrad;
    ctx.fill();

    // Subtle crisp bevel rim.
    ctx.strokeStyle = theme.cardBorder;
    ctx.lineWidth = 1;
    ctx.stroke();

    // Top specular lip inside card edge.
    ctx.save();
    roundRectPath(ctx, x + 1, y + 1, w - 2, h - 2, Math.max(2, r - 1));
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = 0.75;
    ctx.stroke();
    ctx.restore();

    const suit = card.suit as Suit;
    const color = theme.suits[suit] ?? theme.black;
    // Compact cards use the whole face for the index. Both corners mirror at table scale.
    ctx.fillStyle = color;
    if (h < 78) {
      this.indices.draw(ctx, card.rank, x + w / 2, y + h * 0.28, h * 0.34);
      drawSuitGlyph(ctx, suit, x + w / 2, y + h * 0.704, w * 0.53, color);
    } else {
      const indexed = card.rank !== 14 && (h >= 96 || card.rank >= 11);
      const indexX = w * (indexed ? 0.146 : 0.189);
      const indexH = h * (indexed ? 0.147 : 0.17);
      const drawIndex = () => {
        this.indices.draw(ctx, card.rank, indexX, h * 0.056 + indexH / 2, indexH);
        drawSuitGlyph(ctx, suit, indexX, h * (indexed ? 0.282 : 0.315), h * (indexed ? 0.11 : 0.125), color);
      };
      ctx.save();
      ctx.translate(x, y);
      drawIndex();
      ctx.translate(w, h);
      ctx.rotate(Math.PI);
      drawIndex();
      ctx.restore();
      const centerX = x + w / 2;
      const centerY = y + h / 2;
      if (indexed && card.rank <= 10) {
        drawPips(ctx, card.rank, suit, x, y, w, h, color);
      } else if (indexed && this.court?.complete && this.court.naturalWidth) {
        drawCourt(ctx, this.court, card.rank, x, y, w, h);
      } else {
        if (card.rank === 14) {
          ctx.strokeStyle = '#bf934b99';
          ctx.lineWidth = Math.max(1, h * 0.008);
          ctx.beginPath();
          ctx.ellipse(centerX, centerY, w * 0.253, h * 0.217, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        drawSuitGlyph(ctx, suit, centerX, centerY, w * 0.44, color);
      }
    }

    // Shade the stock itself. Alpha on the whole card would show the rail through the paper.
    if (dim) {
      roundRectPath(ctx, x, y, w, h, r);
      ctx.fillStyle = '#07162257';
      ctx.fill();
    }
    ctx.restore();
  }

  /** Renders subtle gilded highlight treatment around a winning best-five card. */
  drawWinnerCardHalo(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, theme: PokerPalette, progress: number): void {
    const p = ease('outCubic', progress);
    const r = Math.max(4, Math.min(8, w * 0.12));
    ctx.save();
    // Warm golden outer sheen
    ctx.globalAlpha = 0.32 * p;
    roundRectPath(ctx, x - 2.5, y - 2.5, w + 5, h + 5, r + 2);
    ctx.strokeStyle = theme.gold;
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Crisp inner gold rim
    ctx.globalAlpha = p;
    roundRectPath(ctx, x + 0.75, y + 0.75, w - 1.5, h - 1.5, Math.max(3, r - 0.5));
    ctx.strokeStyle = theme.gold;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Small bottom gold bar cue (non-color-only indicator)
    ctx.fillStyle = theme.gold;
    ctx.fillRect(x + 5, y + h - 4, Math.max(4, w - 10), 2);
    ctx.restore();
  }

  /** Draws an empty board card slot with recessed velvet inlay border. */
  drawEmptyBoardSlot(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, theme: PokerPalette): void {
    const r = Math.max(4, Math.min(8, w * 0.12));
    ctx.save();
    roundRectPath(ctx, x, y, w, h, r);
    ctx.fillStyle = theme.surfaceMuted;
    ctx.fill();
    ctx.strokeStyle = 'rgba(241, 229, 200, 0.19)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Subtle diamond center pip on empty slot
    drawSuitGlyph(ctx, 1, x + w / 2, y + h / 2, Math.min(w, h) * 0.117, 'rgba(245, 232, 203, 0.22)');
    ctx.restore();
  }

  fitText(ctx: CanvasRenderingContext2D, text: string, x: number, baseline: number, size: number,
    color: string, width: number, weight: number | 'display' = 500, align: CanvasTextAlign = 'center'): void {
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = color;
    const fit = (px: number) => tableFont(px, weight === 'display' && px < 18 ? 540 : weight);
    ctx.font = fit(size);
    const measured = ctx.measureText(text).width;
    if (measured > width) ctx.font = fit(Math.max(10, Math.floor(size * width / measured)));
    ctx.fillText(text, x, baseline, width);
  }

  drawSeat(ctx: CanvasRenderingContext2D, box: PokerRect, persona: AiPersona, label: string, stack: number,
    active: boolean, selected: boolean, dim: boolean, emphasis: number, inlineStatus = '') {
    const { x, y, w, h } = box;
    const cy = y + h / 2;
    ctx.save();
    // Keep the portrait and its two lines of type on one optical centre.
    // A compact settlement can use the whole plaque for a long net result.
    ctx.font = tableFont(11);
    const space = w - ctx.measureText(label).width - 6;
    const diameter = !inlineStatus && w >= 70 && h >= 30 && space >= 13
      ? Math.min(w * 0.4, h, Math.max(27, space)) : 0;
    const pad = w < 100 ? 3 : Math.min(14, w * 0.071);
    const indent = diameter + pad;
    const room = w - indent - pad;
    const start = x + indent;
    const align = w >= 118 && diameter > 0 ? 'left' : 'center';
    const tx = align === 'left' ? start : start + room / 2;
    if (dim) ctx.globalAlpha = 0.77;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, [diameter ? h / 2 : h * 0.22, h * 0.22, h * 0.22, diameter ? h / 2 : h * 0.22]);
    ctx.fillStyle = active || selected ? '#25332f' : '#101a1b';
    ctx.fill();
    ctx.strokeStyle = selected ? '#f3d39a' : active ? '#edd6ae' : '#e7edda26';
    ctx.lineWidth = active || selected ? 1.5 : 1;
    ctx.stroke();
    if (diameter) {
      this.drawAvatarMedallion(ctx, x + diameter / 2, cy, diameter / 2 - 1, persona, active, dim);
    }
    const nameSize = Math.max(11, Math.min(22, h * 0.256));
    // Reserve five digits plus the separator on the tightest plaques, so
    // posting a blind does not change the type size from 10,000 to 9,980.
    const amountSize = w < 100 ? Math.min(13, room / 3.2) : Math.max(14, Math.min(37, h * 0.36));
    this.fitText(ctx, label, tx, y + h * 0.394, nameSize, selected ? '#ffe2ae' : '#d6ddda', room, 445, align);
    if (inlineStatus) {
      this.fitText(ctx, `${chipText(stack)} · ${inlineStatus}`, tx, y + h * 0.83, Math.min(13, h * 0.41), '#fff9ee', w - 4);
    } else {
      this.fitText(ctx, chipText(stack), tx, y + h * 0.825, amountSize, '#fff9ee', room, 610, align);
    }
    if (active) {
      const length = room * (0.5 + 0.5 * (1 - emphasis));
      ctx.fillStyle = '#efd6a7';
      ctx.fillRect(start + (room - length) / 2, y + h - 1, length, 2);
    }
    ctx.restore();
  }

  /** Draws a refined persona avatar medallion inside an opponent plaque. */
  private drawAvatarMedallion(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
    persona: AiPersona,
    active: boolean,
    dim: boolean,
  ): void {
    ctx.save();
    if (dim) ctx.globalAlpha = 0.70;
    // Outer ring
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    const g = ctx.createRadialGradient(cx - radius * 0.3, cy - radius * 0.3, 1, cx, cy, radius);
    g.addColorStop(0, shade(persona.accent, -0.25));
    g.addColorStop(1, shade(persona.accent, -0.68));
    ctx.fillStyle = g;
    ctx.fill();

    ctx.strokeStyle = active ? '#f5deae' : '#c9b890aa';
    ctx.lineWidth = Math.max(1.75, radius * (active ? 0.13 : 0.067));
    ctx.stroke();

    const image = persona.seat > 3 ? this.extraPortraits : this.portraits;
    if (image?.complete && image.naturalWidth) {
      const sw = image.naturalWidth / 3;
      const frame = persona.seat > 3 ? persona.seat - 4 : persona.seat - 1;
      ctx.clip();
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, (frame % 3) * sw, Math.floor(frame / 3) * sw, sw, sw,
        cx - radius, cy - radius, radius * 2, radius * 2);
      ctx.restore();
      return;
    }
    // Initials remain usable while artwork decodes or if the asset is unavailable.
    ctx.fillStyle = '#faf7f0';
    ctx.font = tableFont(radius * 0.96, 600);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(persona.monogram, cx, cy + 0.5);
    ctx.restore();
  }

  drawPotDisplay(
    ctx: CanvasRenderingContext2D, anchor: PokerPoint, pot: number,
    count: number, zh: boolean, height: number, pulse: number,
  ): void {
    ctx.save();
    ctx.translate(anchor.x, anchor.y);
    const scale = 1 + pulse * 0.045;
    ctx.scale(scale, scale);
    const label = count > 1 ? (zh ? `${count} 个底池` : `${count} pots`) : (zh ? '底池' : 'Pot');
    const labelFont = tableFont(Math.max(12, height * 0.39), 455);
    const valueFont = tableFont(Math.max(16, height * 0.8), height >= 28 ? 'display' : 575);
    ctx.font = labelFont;
    const labelW = ctx.measureText(label).width;
    ctx.font = valueFont;
    const amount = chipText(pot);
    const valueW = ctx.measureText(amount).width;
    const factor = height / 32;
    const chipW = (decomposeChips(pot, 2).length > 1 ? 38 : 22) * factor;
    const gap = height * 0.28;
    const half = (chipW + labelW + valueW + 2 * gap) / 2;
    this.drawChipStack(ctx, -half + chipW / 2, height * 0.075, pot, factor, 2);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffebc5';
    ctx.fillText(amount, half, 0);
    ctx.font = labelFont;
    ctx.fillStyle = '#f6f3e8';
    ctx.fillText(label, half - valueW - gap, height * 0.035);
    ctx.restore();
  }

  /** Draws a crisp semantic status/action pill (e.g., Check, Call 20, Raise 60, All-in, Won). */
  drawPill(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    text: string,
    tone: BadgeTone,
    fontSize: number,
    maxWidth: number,
    borderColor?: string,
  ): void {
    if (!text) return;
    ctx.save();
    let size = fontSize;
    ctx.font = tableFont(size, 500);
    let tw = ctx.measureText(text).width;
    while (tw > maxWidth - 10 && size > 9) {
      size -= 0.5;
      ctx.font = tableFont(size, 500);
      tw = ctx.measureText(text).width;
    }
    const pw = Math.min(maxWidth, tw + 12);
    const ph = size + 7;
    roundRectPath(ctx, cx - pw / 2, cy - ph / 2, pw, ph, ph / 2);
    ctx.fillStyle = tone.bg;
    ctx.fill();
    if (borderColor) {
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 0.85;
      ctx.stroke();
    }
    ctx.fillStyle = tone.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(text, cx, cy + size * 0.34, Math.max(1, maxWidth - 6));
    ctx.restore();
  }
}
