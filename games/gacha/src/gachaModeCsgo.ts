// Animated vault reel. The chosen gem is fixed before the animation starts.
import { clamp, drawGlow, makeSprite, shade, withAlpha } from '@carrick/game-sdk/fx';
import { drawTierFrame, frameMetrics, framePath } from './fortuneFrame.js';
import { drawTierLight } from './fortuneLight.js';
import { drawGem } from './fortuneGem.js';
import { usd } from './fortuneLedger.js';
import { GACHA_POOL, GACHA_TIERS, rollGachaItem, type GachaRoll } from './gachaData.js';
import type { GachaOpenContext, GachaOpenMode, GachaOpenModeFactory } from './gachaModes.js';

const TIME_TOTAL = 4.6;
const LAND_FLASH = .5;
const PADDING = 18;
const START_INDEX = 4;
const WIN_INDEX = 26;
const STRIP_CARDS = 34;
const legend = GACHA_TIERS.map(tier => ({
  tier,
  minimum: usd(Math.min(...GACHA_POOL[tier.id].map(item => item.reward))),
}));

function layout(width: number, height: number) {
  // Five whole cards on desktop. On narrow screens keep prices readable
  // and leave a visible neighbour on each side of the marker.
  const minWidth = Math.min(166, width * .23 + 54);
  const cardW = Math.round(clamp(Math.min(Math.max(width * .177, minWidth), height * .44), 124, 238));
  const cardH = Math.round(clamp(Math.min(cardW * 1.18, height * .48), 112, 246));
  const pitch = cardW + Math.round(clamp(cardW * .066, 8, 16));
  const captionH = clamp(cardH * .33, 46, 78);
  const headerH = clamp(cardH * .14, 19, 34);
  return { width, height, cardW, cardH, pitch, centerY: Math.round(height * .45),
    captionH, headerH, gemH: cardH - captionH - headerH };
}

export class CsgoStripMode implements GachaOpenMode {
  readonly id = 'csgo-roulette';
  private readonly cards: GachaRoll[] = [];
  private readonly cardSprites = new Map<string, HTMLCanvasElement>();
  private readonly frames = new Map<string, HTMLCanvasElement>();
  private geometry: ReturnType<typeof layout>;
  private elapsed = 0;
  private position = START_INDEX;
  private lastTick = START_INDEX;
  private landed = false;
  private landFlash = 0;
  private markerPulse = 0;

  constructor(private readonly ctx: GachaOpenContext) {
    this.geometry = layout(ctx.width, ctx.height);
  }

  resize(width: number, height: number) {
    if (width === this.geometry.width && height === this.geometry.height) return;
    this.geometry = layout(width, height);
    this.cardSprites.clear();
    this.frames.clear();
  }

  start() {
    if (this.cards.length) return;
    for (let i = 0; i < STRIP_CARDS; i++) {
      this.cards.push(i === WIN_INDEX ? this.ctx.roll : rollGachaItem());
    }
    this.ctx.sfx.caseOpen();
    this.ctx.sfx.spinStart();
  }

  update(dt: number): boolean {
    this.start();
    this.elapsed += dt;
    const speed = Math.max(0, 1 - this.elapsed / TIME_TOTAL);
    // Integrate constant deceleration in card units. A resize can neither
    // change the selected card nor restart the sequence of sound cues.
    this.position = WIN_INDEX - (WIN_INDEX - START_INDEX) * speed * speed;
    const { sfx, roll } = this.ctx;
    if (!this.landed && this.elapsed >= TIME_TOTAL) {
      this.landed = true;
      this.markerPulse = 1;
      sfx.land();
      sfx.reveal(GACHA_TIERS.findIndex(t => t.id === roll.tier.id));
    }
    if (this.landed) this.landFlash = Math.max(0, LAND_FLASH - (this.elapsed - TIME_TOTAL));
    this.markerPulse = Math.max(0, this.markerPulse - dt * 3);
    sfx.spinSet(speed);
    const center = Math.round(this.position);
    if (center > this.lastTick) {
      sfx.tick(speed);
      this.markerPulse = .7;
      this.lastTick = center;
    }
    return this.landed && this.landFlash <= 0;
  }

  draw(c: CanvasRenderingContext2D) {
    this.start();
    const { width, height, cardW, cardH, pitch, centerY, headerH, gemH } = this.geometry;
    const cx = width / 2;
    const top = centerY - cardH / 2;
    const bottom = centerY + cardH / 2;
    const first = Math.max(0, Math.floor(this.position - cx / pitch));
    const last = Math.min(this.cards.length - 1, Math.ceil(this.position + cx / pitch));
    c.save();
    drawGlow(c, cx, centerY, cardW * 1.6, '#719ca4', .18);
    const titleY = top - clamp(height * .105, 28, 66);
    c.font = '600 14px system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#edcf93';
    c.fillText(this.ctx.zh ? '开箱中…' : 'OPENING…', cx, titleY);
    for (const direction of [-1, 1]) {
      const start = cx + direction * (this.ctx.zh ? 44 : 60);
      const length = direction * 56;
      const rule = c.createLinearGradient(start, 0, start + length, 0);
      rule.addColorStop(0, '#e4c089aa');
      rule.addColorStop(1, '#e4c08900');
      c.fillStyle = rule;
      c.fillRect(start, Math.round(titleY), length, 1);
    }

    // Keep a real gap between cards. Stretched copies smear the grade strip
    // across neighbouring cards exactly when its color is most useful.
    for (let i = first; i <= last; i++) {
      const card = this.cards[i];
      const selected = this.landed && i === WIN_INDEX;
      const x = cx + (i - this.position) * pitch - cardW / 2;
      c.save();
      c.translate(x, top);
      c.drawImage(this.frame(card, selected), -PADDING, -PADDING, cardW + 2 * PADDING, cardH + 2 * PADDING);
      drawTierLight(c, card.tier, cardW, cardH, headerH, gemH, this.elapsed + i * .37,
        selected ? this.landFlash / LAND_FLASH : 0);
      c.drawImage(this.sprite(card), 0, 0, cardW, cardH);
      if (this.landed && !selected) {
        // Dim the finished composite so light cannot shine through the gem.
        framePath(c, cardW, cardH, frameMetrics(card.tier, cardW, cardH).cut);
        c.fillStyle = '#02090e86';
        c.fill();
      }
      c.restore();
    }

    for (const edgeX of [0, width]) {
      const fadeW = Math.min(54, width * .07);
      const fade = c.createLinearGradient(edgeX, 0, edgeX ? width - fadeW : fadeW, 0);
      fade.addColorStop(0, '#080f10ca');
      fade.addColorStop(1, '#080f1000');
      c.fillStyle = fade;
      c.fillRect(edgeX ? width - fadeW : 0, top, fadeW, cardH);
    }
    const marker = this.landed ? this.ctx.roll.tier.color : '#ffdb91';
    for (const y of [top, bottom]) {
      c.save();
      c.translate(cx, y);
      c.scale(1, y === top ? 1 : -1);
      drawGlow(c, 0, -11, 24, marker, .42 + this.markerPulse * .6);
      c.fillStyle = marker;
      c.beginPath();
      c.moveTo(-9, -16);
      c.lineTo(9, -16);
      c.lineTo(0, -2);
      c.closePath();
      c.fill();
      c.restore();
    }
    if (height - bottom >= 68) this.drawLegend(c, bottom + clamp(height * .085, 22, 65));
    c.restore();
  }

  private drawLegend(c: CanvasRenderingContext2D, y: number) {
    const { width } = this.geometry;
    const slot = Math.min((width - 8) / legend.length, 112);
    const size = clamp(slot * .18, 10, 13);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    legend.forEach(({ tier, minimum }, index) => {
      const x = width / 2 + (index - (legend.length - 1) / 2) * slot;
      c.fillStyle = tier.color;
      c.fillRect(x - slot * .37, y, slot * .74, 3);
      c.font = `600 ${size + 1}px system-ui, sans-serif`;
      c.fillStyle = shade(tier.color, .27);
      c.fillText(this.ctx.zh ? tier.nameZh : tier.name, x, y + size + 4, slot - 4);
      c.font = `500 ${size}px system-ui, sans-serif`;
      c.fillStyle = '#bec8c6';
      c.fillText(this.ctx.zh ? minimum + ' 起' : minimum + '+', x, y + size * 2 + 10, slot - 4);
    });
  }

  // Separate reusable surfaces let the animated light pass behind the stone.
  private frame(card: GachaRoll, selected: boolean) {
    const key = selected ? 'landed' : card.tier.id;
    let frame = this.frames.get(key);
    if (!frame) {
      const { cardW, cardH } = this.geometry;
      frame = makeSprite(cardW + 2 * PADDING, cardH + 2 * PADDING, c => {
        c.translate(PADDING, PADDING);
        drawTierFrame(c, card.tier, cardW, cardH, selected ? 'landed' : 'moving');
      });
      this.frames.set(key, frame);
    }
    return frame;
  }

  private sprite(card: GachaRoll) {
    let sprite = this.cardSprites.get(card.item.id);
    if (!sprite) {
      const { cardW, cardH } = this.geometry;
      sprite = makeSprite(cardW, cardH, c => this.renderCardFace(c, card));
      this.cardSprites.set(card.item.id, sprite);
    }
    return sprite;
  }

  private renderCardFace(c: CanvasRenderingContext2D, card: GachaRoll) {
    const { cardW: w, cardH: h, headerH, gemH, captionH } = this.geometry;
    const { tier, item } = card;
    drawGem(c, item, w / 2, headerH + gemH / 2, w - 22, gemH);
    c.fillStyle = withAlpha(tier.color, .47);
    c.fillRect(w * .22, h - captionH + 1, w * .56, 1);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `550 ${clamp(h * .076, 11, 16)}px system-ui, sans-serif`;
    c.fillStyle = '#f2f4f7';
    c.fillText(this.ctx.zh ? item.nameZh : item.name, w / 2, h - captionH * .79, w - 20);
    c.font = `700 ${clamp(h * .101, 14, 22)}px system-ui, sans-serif`;
    c.fillStyle = shade(tier.color, .46);
    c.fillText(usd(item.reward), w / 2, h - captionH * .47, w - 28);
  }
}

export const createCsgoStripMode: GachaOpenModeFactory = {
  name: 'Vault reel',
  nameZh: '宝石转轮',
  create: ctx => new CsgoStripMode(ctx),
};
