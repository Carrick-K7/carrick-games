import { clamp, shade, withAlpha } from '@carrick/game-sdk/fx';
import { GACHA_TIER_ORDER, type GachaTier } from './gachaData.js';

// Shared silhouette for the moving cards, the selected card and the full reveal.
export function framePath(c: CanvasRenderingContext2D, width: number, height: number, cut: number, inset = 0) {
  const farX = width - inset;
  const farY = height - inset;
  const d = Math.max(2, cut - .6 * inset);
  c.beginPath();
  c.moveTo(inset + d, inset);
  c.lineTo(farX - d, inset);
  c.lineTo(farX, inset + d);
  c.lineTo(farX, farY - d);
  c.lineTo(farX - d, farY);
  c.lineTo(inset + d, farY);
  c.lineTo(inset, farY - d);
  c.lineTo(inset, inset + d);
  c.closePath();
}

function diamond(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.beginPath();
  c.moveTo(x, y - r);
  c.lineTo(x + r * .82, y);
  c.lineTo(x, y + r);
  c.lineTo(x - r * .82, y);
  c.closePath();
  c.fill();
}

export function frameMetrics(tier: GachaTier, width: number, height: number) {
  const level = GACHA_TIER_ORDER.indexOf(tier.id) + 1;
  const unit = clamp(Math.min(width, height) / 182, .8, 1.6);
  return { level, unit, cut: (5 + level * 2.1) * unit };
}

/** Rank is legible by shape and diamond count as well as by hue. */
export function drawTierFrame(
  c: CanvasRenderingContext2D, tier: GachaTier, width: number, height: number,
  state: 'moving' | 'landed' | 'result',
) {
  const { level, unit, cut } = frameMetrics(tier, width, height);
  const { color } = tier;
  const rim = (1.1 + level * .83 + (state === 'moving' ? 0 : .75)) * unit;
  const rail = (3.6 + level * 1.2) * unit;
  const light = shade(color, .62);
  c.save();
  framePath(c, width, height, cut);
  // Cache the spill on the same padded sprite as the bezel during the spin.
  if (level > 1 || state !== 'moving') {
    c.save();
    c.shadowBlur = (level * 4 + (state === 'moving' ? 0 : 8)) * unit;
    c.shadowColor = color;
    c.fillStyle = withAlpha(color, .5 + level * .09);
    c.fill();
    c.restore();
  }
  c.clip();

  // A continuous strip at the foot remains solid even when the reel moves fast.
  const edge = c.createLinearGradient(0, 0, width * .28, height);
  edge.addColorStop(0, light);
  edge.addColorStop(.12, color);
  edge.addColorStop(.42, shade(color, -.26));
  edge.addColorStop(.68, shade(color, .28));
  edge.addColorStop(.8, color);
  c.fillStyle = edge;
  c.fillRect(0, 0, width, height);

  const interior = c.createLinearGradient(0, 0, 0, height);
  interior.addColorStop(0, '#0b101b');
  interior.addColorStop(.46, shade(color, state === 'landed' ? -.54 : -.75));
  interior.addColorStop(.63, shade(color, -.85));
  interior.addColorStop(.75, '#0c121c');
  interior.addColorStop(1, '#080c11');
  framePath(c, width, height - rail + rim, cut, rim);
  c.fillStyle = interior;
  c.fill();
  c.strokeStyle = '#05080e';
  c.lineWidth = 1;
  c.stroke();

  // Light caught in the grooves inside both vertical rails.
  if (level > 1) {
    const inset = rim + 16 * unit;
    for (const side of [0, width]) {
      const band = c.createLinearGradient(side, 0, side ? width - inset : inset, 0);
      band.addColorStop(0, withAlpha(color, .92));
      band.addColorStop(1, withAlpha(color, 0));
      c.fillStyle = band;
      c.fillRect(side ? width - inset : 0, rim, inset, height - rail - rim);
    }
  }

  // Inset bevel from pink up. The two highest grades have cut metal corners.
  if (level >= 3) {
    framePath(c, width, height - rail + rim, cut, rim + 3 * unit);
    c.strokeStyle = withAlpha(color, level === 3 ? .53 : .78);
    c.lineWidth = unit;
    c.stroke();
  }
  if (level >= 4) {
    for (const sx of [1, -1]) for (const sy of [1, -1]) {
      c.save();
      c.translate(sx === 1 ? 0 : width, sy === 1 ? 0 : height - rail + rim);
      c.scale(sx * unit, sy * unit);
      c.beginPath();
      c.moveTo(2, 30);
      c.lineTo(2, 2);
      c.lineTo(30, 2);
      c.lineTo(17, 6);
      c.lineTo(6, 17);
      c.closePath();
      c.fillStyle = edge;
      c.fill();
      c.strokeStyle = light;
      c.stroke();
      if (level === 5) {
        c.fillStyle = '#fff4cf';
        diamond(c, 13, 13, 4);
      }
      c.restore();
    }
  }

  // A fixed row of one to five brilliant-cut marks also works without color.
  const markY = 15 * unit;
  const spacing = 11 * unit;
  c.fillStyle = shade(color, .32);
  for (let i = 0; i < level; i++) {
    diamond(c, width / 2 + (i - (level - 1) / 2) * spacing, markY, 4.6 * unit);
  }
  if (level === 5) {
    c.fillStyle = light;
    for (const side of [rim + 4 * unit, width - rim - 4 * unit]) {
      diamond(c, side, height * .47, 6 * unit);
    }
  }
  c.restore();
  return cut;
}
