import { ease, makeSprite, shade, withAlpha } from '@carrick/game-sdk/fx';
import type { PokerLayout, PokerPoint } from './texasholdLayout.js';
import type { PokerCard } from './texasholdRules.js';
import type { PokerPalette } from './texasholdTheme.js';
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

function drawCourtEmblem(ctx: CanvasRenderingContext2D, rank: number, suit: number, cx: number, cy: number, w: number, h: number, color: string, gold: string): void {
  const bw = w * 0.56;
  const bh = h * 0.56;
  ctx.save();
  // Subtle cream/champagne inner court frame.
  roundRectPath(ctx, cx - bw / 2, cy - bh / 2, bw, bh, 3);
  ctx.fillStyle = withAlpha(gold, 0.12);
  ctx.fill();
  ctx.strokeStyle = withAlpha(gold, 0.58);
  ctx.lineWidth = 0.9;
  ctx.stroke();

  // Royal crown / crest motif scaled to card size.
  const cw = bw * 0.54;
  const ch = bh * 0.24;
  const topY = cy - bh * 0.18;
  ctx.fillStyle = gold;
  ctx.strokeStyle = withAlpha(color, 0.65);
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  if (rank === 13) {
    // King: 3-point imperial crown
    ctx.moveTo(cx - cw / 2, topY + ch);
    ctx.lineTo(cx - cw * 0.55, topY);
    ctx.lineTo(cx - cw * 0.18, topY + ch * 0.45);
    ctx.lineTo(cx, topY - ch * 0.2);
    ctx.lineTo(cx + cw * 0.18, topY + ch * 0.45);
    ctx.lineTo(cx + cw * 0.55, topY);
    ctx.lineTo(cx + cw / 2, topY + ch);
  } else if (rank === 12) {
    // Queen: graceful coronet with pearls
    ctx.moveTo(cx - cw * 0.48, topY + ch);
    ctx.quadraticCurveTo(cx - cw * 0.45, topY + ch * 0.1, cx - cw * 0.24, topY + ch * 0.35);
    ctx.lineTo(cx, topY - ch * 0.18);
    ctx.lineTo(cx + cw * 0.24, topY + ch * 0.35);
    ctx.quadraticCurveTo(cx + cw * 0.45, topY + ch * 0.1, cx + cw * 0.48, topY + ch);
  } else {
    // Jack: heraldic chevron shield crest
    ctx.moveTo(cx - cw * 0.42, topY);
    ctx.lineTo(cx + cw * 0.42, topY);
    ctx.lineTo(cx + cw * 0.36, topY + ch * 0.72);
    ctx.lineTo(cx, topY + ch * 1.15);
    ctx.lineTo(cx - cw * 0.36, topY + ch * 0.72);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Central suit medallion below crest.
  drawSuitGlyph(ctx, suit, cx, cy + bh * 0.16, Math.min(bw, bh) * 0.56, color);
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

  dispose(): void {
    this.tableCache = null;
    this.tableKey = '';
    this.weavePattern = null;
    this.chipSprites.clear();
    this.cardBackCache.clear();
    this.dealerSprite = null;
  }

  drawBackdropAndTable(ctx: CanvasRenderingContext2D, w: number, h: number, dpr: number, theme: PokerPalette, l: PokerLayout): void {
    const scale = Math.min(2, Math.max(1, dpr || 1));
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
    tile.width = 24;
    tile.height = 24;
    const tctx = tile.getContext('2d');
    if (!tctx) return null;
    // Fine diagonal woven baize texture (deterministic pseudo-random).
    let seed = 0x51a7c3;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 0x100000000;
    };
    for (let y = 0; y < 24; y += 2) {
      for (let x = 0; x < 24; x += 2) {
        const v = rand();
        if (v > 0.62) {
          tctx.fillStyle = `rgba(255,255,255,${(v - 0.62) * 0.08})`;
          tctx.fillRect(x, y, 2, 1);
        } else if (v < 0.34) {
          tctx.fillStyle = `rgba(0,0,0,${(0.34 - v) * 0.14})`;
          tctx.fillRect(x, y, 1, 2);
        }
      }
    }
    this.weavePattern = ctx.createPattern(tile, 'repeat');
    return this.weavePattern;
  }

  private renderTableOffscreen(w: number, h: number, scale: number, theme: PokerPalette, l: PokerLayout): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;
    ctx.scale(scale, scale);

    // 1. Studio room ambient backdrop + soft top overhead lamp falloff.
    const cx = l.table.x + l.table.w / 2;
    const cy = l.table.y + l.table.h * 0.46;
    const bgGrad = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.12, cx, cy, Math.max(w, h) * 0.82);
    bgGrad.addColorStop(0, theme.bgInner);
    bgGrad.addColorStop(1, theme.bg);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle dark-mode overhead pendant room haze.
    if (theme.dark) {
      const glow = ctx.createRadialGradient(cx, l.table.y, 10, cx, l.table.y + l.table.h * 0.45, l.table.w * 0.68);
      glow.addColorStop(0, withAlpha(theme.gold, 0.055));
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
    }

    // 2. Physical table geometry.
    const { x, y, w: tw, h: th } = l.table;
    const outerRadius = l.wide ? th / 2 : Math.min(th * 0.38, tw * 0.19, 64);
    const woodThickness = l.wide ? 9 : l.compact ? 5 : 6;
    const railThickness = l.wide ? 15 : l.compact ? 8 : 10;

    // Grounded contact shadow beneath the table.
    ctx.save();
    roundRectPath(ctx, x + 2, y + (l.wide ? 12 : 7), tw - 4, th, outerRadius);
    ctx.fillStyle = theme.dark ? 'rgba(0, 0, 0, 0.52)' : 'rgba(18, 34, 28, 0.22)';
    ctx.filter = `blur(${l.wide ? 16 : 9}px)`;
    ctx.fill();
    ctx.restore();

    // 3. Outer burnished hardwood rim.
    roundRectPath(ctx, x, y, tw, th, outerRadius);
    const woodGrad = ctx.createLinearGradient(x, y, x, y + th);
    woodGrad.addColorStop(0, theme.woodHighlight);
    woodGrad.addColorStop(0.28, theme.woodMid);
    woodGrad.addColorStop(0.76, theme.woodOuter);
    woodGrad.addColorStop(1, shade(theme.woodOuter, -0.22));
    ctx.fillStyle = woodGrad;
    ctx.fill();
    ctx.strokeStyle = withAlpha('#ffffff', theme.dark ? 0.14 : 0.28);
    ctx.lineWidth = 1;
    ctx.stroke();

    // 4. Padded stitched leather armrest rail.
    const rx = x + woodThickness;
    const ry = y + woodThickness;
    const rw = tw - woodThickness * 2;
    const rh = th - woodThickness * 2;
    const railRadius = Math.max(12, outerRadius - woodThickness);
    roundRectPath(ctx, rx, ry, rw, rh, railRadius);
    const railGrad = ctx.createLinearGradient(rx, ry, rx, ry + rh);
    railGrad.addColorStop(0, theme.railHighlight);
    railGrad.addColorStop(0.22, theme.railMid);
    railGrad.addColorStop(0.82, theme.railOuter);
    railGrad.addColorStop(1, shade(theme.railOuter, -0.25));
    ctx.fillStyle = railGrad;
    ctx.fill();

    // Delicate saddle-stitch seam around the crest of the leather bolster.
    ctx.save();
    const stitchInset = railThickness * 0.45;
    roundRectPath(ctx, rx + stitchInset, ry + stitchInset, rw - stitchInset * 2, rh - stitchInset * 2, Math.max(8, railRadius - stitchInset));
    ctx.strokeStyle = theme.railStitch;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.restore();

    // 5. Recessed woven baize felt well.
    const fx = rx + railThickness;
    const fy = ry + railThickness;
    const fw = Math.max(40, rw - railThickness * 2);
    const fh = Math.max(40, rh - railThickness * 2);
    const feltRadius = Math.max(8, railRadius - railThickness);

    ctx.save();
    roundRectPath(ctx, fx, fy, fw, fh, feltRadius);
    ctx.clip();

    // Overhead spotlight gradient across the baize.
    const fcx = fx + fw / 2;
    const fcy = fy + fh * 0.44;
    const feltGrad = ctx.createRadialGradient(fcx, fcy, Math.min(fw, fh) * 0.08, fcx, fcy, Math.max(fw, fh) * 0.72);
    feltGrad.addColorStop(0, theme.feltCenter);
    feltGrad.addColorStop(0.56, theme.felt);
    feltGrad.addColorStop(1, theme.feltEdge);
    ctx.fillStyle = feltGrad;
    ctx.fillRect(fx, fy, fw, fh);

    // Subtle procedural woven cloth texture.
    const weave = this.ensureWeavePattern(ctx);
    if (weave) {
      ctx.fillStyle = weave;
      ctx.fillRect(fx, fy, fw, fh);
    }

    // Inner rail lip shadow cast onto the felt perimeter.
    ctx.save();
    roundRectPath(ctx, fx - 4, fy - 4, fw + 8, fh + 8, feltRadius + 4);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.46)';
    ctx.lineWidth = l.wide ? 18 : 11;
    ctx.filter = `blur(${l.wide ? 8 : 5}px)`;
    ctx.stroke();
    ctx.restore();

    // 6. Inlaid champagne-brass betting track oval & quiet salon emblem watermark.
    const trackInsetX = l.wide ? 30 : l.compact ? 14 : 18;
    const trackInsetY = l.wide ? 24 : l.compact ? 12 : 16;
    if (fw > trackInsetX * 2 + 40 && fh > trackInsetY * 2 + 40) {
      const tx = fx + trackInsetX;
      const ty = fy + trackInsetY;
      const ttw = fw - trackInsetX * 2;
      const tth = fh - trackInsetY * 2;
      const tr = Math.max(8, feltRadius - Math.min(trackInsetX, trackInsetY));

      roundRectPath(ctx, tx, ty, ttw, tth, tr);
      ctx.strokeStyle = theme.inlayLine;
      ctx.lineWidth = 1.25;
      ctx.stroke();

      roundRectPath(ctx, tx + 3.5, ty + 3.5, ttw - 7, tth - 7, Math.max(6, tr - 3.5));
      ctx.strokeStyle = withAlpha(theme.gold, theme.dark ? 0.11 : 0.14);
      ctx.lineWidth = 0.75;
      ctx.stroke();
    }

    // Subtle center felt embossed crest (spade watermark behind community lane).
    if (!l.compact) {
      drawSuitGlyph(ctx, 3, fcx, l.board.y + l.board.h * 0.52, Math.min(fw, fh) * 0.24, theme.watermark);
    }

    ctx.restore();

    // Crisp rim highlight separating leather bolster from felt well.
    roundRectPath(ctx, fx, fy, fw, fh, feltRadius);
    ctx.strokeStyle = withAlpha(theme.gold, theme.dark ? 0.22 : 0.28);
    ctx.lineWidth = 1;
    ctx.stroke();

    // 7. Discreet physical card shoe / deck stack on wide tables (positioned beside the pot, clear of seats & bets).
    if (l.wide) {
      this.drawDeckShoe(ctx, l.deckAnchor.x, l.deckAnchor.y, 26, 36, theme);
    }

    return canvas;
  }

  private drawDeckShoe(ctx: CanvasRenderingContext2D, cx: number, cy: number, cw: number, ch: number, theme: PokerPalette): void {
    const back = this.getCardBackSprite(theme);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.08);
    // Stack depth edge.
    for (let layer = 4; layer >= 1; layer -= 1) {
      roundRectPath(ctx, -cw / 2 + layer * 0.5, -ch / 2 + layer * 1.1, cw, ch, 4);
      ctx.fillStyle = layer === 4 ? 'rgba(0,0,0,0.34)' : '#ebe6db';
      ctx.fill();
    }
    ctx.drawImage(back, -cw / 2, -ch / 2, cw, ch);
    ctx.restore();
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

  /** Renders a live seat street bet on the felt (chip stack + crisp pill value). */
  drawStreetBet(ctx: CanvasRenderingContext2D, anchor: PokerPoint, amount: number, theme: PokerPalette, compact: boolean): void {
    if (amount <= 0) return;
    const scale = compact ? 0.66 : 0.78;
    const chipOffset = compact ? -14 : -18;
    this.drawChipStack(ctx, anchor.x + chipOffset, anchor.y + 1, amount, scale, 2);

    const text = String(amount);
    ctx.save();
    ctx.font = `600 ${compact ? 10 : 11}px system-ui, -apple-system, sans-serif`;
    const tw = ctx.measureText(text).width;
    const pw = Math.max(26, tw + 12);
    const ph = compact ? 16 : 18;
    const px = anchor.x + (compact ? -2 : 0);
    const py = anchor.y - ph / 2;
    roundRectPath(ctx, px, py, pw, ph, ph / 2);
    ctx.fillStyle = 'rgba(8, 16, 13, 0.76)';
    ctx.fill();
    ctx.strokeStyle = withAlpha(theme.gold, 0.45);
    ctx.lineWidth = 0.85;
    ctx.stroke();
    ctx.fillStyle = '#f6efd8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, px + pw / 2, py + ph / 2 + 0.5);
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
      // Bold engraved D
      c.fillStyle = '#182420';
      c.font = '800 11px system-ui, -apple-system, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('D', cx, cy + 0.5);
    }, 2);
    return this.dealerSprite;
  }

  drawDealerButton(ctx: CanvasRenderingContext2D, x: number, y: number, size = 22): void {
    const sprite = this.getDealerSprite();
    ctx.drawImage(sprite, x - size / 2, y - size / 2, size, size);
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
    g.addColorStop(0, isBB ? '#3b82b8' : '#d69e3a');
    g.addColorStop(1, isBB ? '#1d496e' : '#8f6218');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = isBB ? '#b4dbf8' : '#f7e1ad';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.round(size * 0.44)}px system-ui, -apple-system, sans-serif`;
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
      const pad = 4.5;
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
      c.strokeStyle = withAlpha(theme.cardBackAccent, 0.24);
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
      c.strokeStyle = withAlpha(theme.cardBackAccent, 0.65);
      c.lineWidth = 0.9;
      c.stroke();

      // Central rosette medallion
      const cx = sw / 2;
      const cy = sh / 2;
      c.fillStyle = theme.cardBack;
      c.beginPath();
      c.ellipse(cx, cy, 13, 18, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = withAlpha(theme.cardBackAccent, 0.85);
      c.lineWidth = 1.1;
      c.stroke();

      drawSuitGlyph(c, 3, cx, cy, 14, theme.cardBackAccent);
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
    if (dim) ctx.globalAlpha *= 0.42;

    const r = Math.max(4, Math.min(8, w * 0.12));

    // Soft grounded felt contact shadow (cheap offset rounded fill, no shadowBlur storm).
    roundRectPath(ctx, x + 1.5, y + 2.6, w, h, r);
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
    const rankStr = rankLabel(card.rank);
    const small = h <= 52;

    if (small) {
      // Compact opponent / small landscape card: ultra-legible rank + crisp suit vector.
      const fontSize = Math.max(11, Math.round(h * 0.34));
      ctx.fillStyle = color;
      ctx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(rankStr, x + w * 0.5, y + h * 0.44);
      drawSuitGlyph(ctx, suit, x + w * 0.5, y + h * 0.73, Math.min(w, h) * 0.42, color);
    } else {
      // Full casino card with top-left index, bottom-right inverted index (when h >= 68), and bespoke center artwork.
      const rankSize = Math.max(13, Math.min(19, Math.round(h * 0.215)));
      const padX = Math.max(5.5, w * 0.12);
      const padY = Math.max(14, h * 0.22);
      const miniPipSize = Math.max(8, rankSize * 0.58);

      // Top-left corner index
      ctx.fillStyle = color;
      ctx.font = `700 ${rankSize}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      const idxX = x + padX + (rankStr === '10' ? 6.5 : 3.5);
      ctx.fillText(rankStr, idxX, y + padY);
      drawSuitGlyph(ctx, suit, idxX, y + padY + miniPipSize * 0.78, miniPipSize, color);

      // Bottom-right inverted corner index on generous cards
      if (h >= 72) {
        ctx.save();
        ctx.translate(x + w - (idxX - x), y + h - padY + 4);
        ctx.rotate(Math.PI);
        ctx.fillStyle = color;
        ctx.font = `700 ${Math.max(11, Math.round(rankSize * 0.84))}px system-ui, -apple-system, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(rankStr, 0, 0);
        drawSuitGlyph(ctx, suit, 0, miniPipSize * 0.72, miniPipSize * 0.82, color);
        ctx.restore();
      }

      // Center artwork
      const centerX = x + w * (h >= 72 ? 0.52 : 0.58);
      const centerY = y + h * (h >= 72 ? 0.52 : 0.62);
      if (card.rank >= 11 && card.rank <= 13 && h >= 64) {
        drawCourtEmblem(ctx, card.rank, suit, x + w * 0.52, y + h * 0.53, w, h, color, theme.gold);
      } else if (card.rank === 14) {
        // Ornate Ace centerpiece with subtle gold inner ring
        const aceSize = Math.min(w * 0.54, h * 0.36);
        if (h >= 72) {
          ctx.strokeStyle = withAlpha(theme.gold, 0.42);
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.arc(centerX, centerY, aceSize * 0.72, 0, Math.PI * 2);
          ctx.stroke();
        }
        drawSuitGlyph(ctx, suit, centerX, centerY, aceSize, color);
      } else {
        // Sculpted centerpiece suit emblem
        const pipSize = Math.min(w * 0.48, h * 0.33);
        drawSuitGlyph(ctx, suit, centerX, centerY, pipSize, color);
      }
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
    ctx.strokeStyle = withAlpha(theme.gold, theme.dark ? 0.24 : 0.3);
    ctx.lineWidth = 1;
    ctx.stroke();

    // Subtle diamond center pip on empty slot
    drawSuitGlyph(ctx, 1, x + w / 2, y + h / 2, Math.min(w, h) * 0.16, withAlpha(theme.gold, 0.22));
    ctx.restore();
  }

  /** Draws a refined persona avatar medallion inside an opponent plaque. */
  drawAvatarMedallion(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
    persona: AiPersona,
    active: boolean,
    dim: boolean,
    theme: PokerPalette,
  ): void {
    ctx.save();
    if (dim) ctx.globalAlpha = 0.45;
    // Outer ring
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    const g = ctx.createRadialGradient(cx - radius * 0.3, cy - radius * 0.3, 1, cx, cy, radius);
    g.addColorStop(0, shade(persona.accent, -0.25));
    g.addColorStop(1, shade(persona.accent, -0.68));
    ctx.fillStyle = g;
    ctx.fill();

    ctx.strokeStyle = active ? theme.primary : withAlpha(persona.accent, 0.85);
    ctx.lineWidth = active ? 2 : 1.25;
    ctx.stroke();

    // Crisp initial monogram
    ctx.fillStyle = '#faf7f0';
    ctx.font = `700 ${Math.round(radius * 0.96)}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(persona.monogram, cx, cy + 0.5);
    ctx.restore();
  }

  /** Draws the sculpted center pot pill + physical clay chip cluster above the community cards. */
  drawPotDisplay(
    ctx: CanvasRenderingContext2D,
    anchor: PokerPoint,
    pot: number,
    sidePotCount: number,
    zh: boolean,
    theme: PokerPalette,
    compact: boolean,
    pulse: number,
  ): void {
    const scale = 1 + pulse * 0.055;
    const potText = `${zh ? '底池' : 'Pot'}  ${pot}`;
    const subText = sidePotCount > 1 ? (zh ? `含 ${sidePotCount - 1} 边池` : `${sidePotCount} pots`) : '';

    ctx.save();
    ctx.translate(anchor.x, anchor.y);
    ctx.scale(scale, scale);

    ctx.font = `700 ${compact ? 12.5 : 16}px system-ui, -apple-system, sans-serif`;
    const labelW = ctx.measureText(potText).width;
    const hasChips = pot > 0;
    const chipSpace = hasChips ? (compact ? 28 : 40) : 0;
    const pw = Math.max(compact ? 88 : 124, labelW + chipSpace + 22);
    const ph = compact ? 22 : 30;

    // Grounded velvet-glass pot pill
    roundRectPath(ctx, -pw / 2, -ph / 2, pw, ph, ph / 2);
    ctx.fillStyle = theme.dark ? 'rgba(8, 17, 14, 0.82)' : 'rgba(11, 30, 23, 0.82)';
    ctx.fill();
    ctx.strokeStyle = withAlpha(theme.gold, 0.52);
    ctx.lineWidth = 1.1;
    ctx.stroke();

    if (hasChips) {
      this.drawChipStack(ctx, -pw / 2 + (compact ? 18 : 24), 2, pot, compact ? 0.58 : 0.72, 2);
    }

    ctx.fillStyle = '#f8f3e3';
    ctx.textAlign = hasChips ? 'left' : 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(potText, hasChips ? -pw / 2 + chipSpace + 4 : 0, 0.5);

    if (subText) {
      ctx.font = '600 10px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = theme.gold;
      ctx.textAlign = 'center';
      ctx.fillText(subText, 0, ph / 2 + 9);
    }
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
    ctx.font = `600 ${size}px system-ui, -apple-system, sans-serif`;
    let tw = ctx.measureText(text).width;
    while (tw > maxWidth - 10 && size > 9) {
      size -= 0.5;
      ctx.font = `600 ${size}px system-ui, -apple-system, sans-serif`;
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
    ctx.fillText(text, cx, cy + size * 0.34);
    ctx.restore();
  }
}
