import { drawGlow, shade, TAU, withAlpha } from '@carrick/game-sdk/fx';
import { frameMetrics, framePath } from './fortuneFrame.js';
import type { GachaTier } from './gachaData.js';

type Brush = CanvasRenderingContext2D;
const reduced = typeof window === 'undefined' ? undefined : window.matchMedia?.('(prefers-reduced-motion: reduce)');

function star(c: Brush, x: number, y: number, r: number, color: string) {
  drawGlow(c, x, y, r * 2.3, color, .95);
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8;
    const length = i % 2 ? r * .21 : r;
    c.lineTo(x + length * Math.cos(a), y + length * Math.sin(a) * 1.25);
  }
  c.closePath();
  c.fillStyle = '#fffdf1';
  c.fill();
}

// Two counter-moving light trails cross the violet side rails.
function violet(c: Brush, w: number, h: number, u: number, t: number) {
  for (const direction of [1, -1]) {
    c.save();
    if (direction < 0) {
      c.translate(w, h);
      c.rotate(Math.PI);
    }
    const y = h * (.49 - .33 * Math.cos(t * 3.4));
    const beam = c.createLinearGradient(0, y - h * .44, 0, y);
    beam.addColorStop(0, '#843cff00');
    beam.addColorStop(.82, '#b37bff');
    beam.addColorStop(1, '#faf1ff');
    c.fillStyle = beam;
    const start = Math.max(y - h * .44, 10 * u);
    c.fillRect(u, start, 2.5 * u, y - start);
    drawGlow(c, 3 * u, y, 27 * u, '#ac62ff', 1);
    // A stepped profile also distinguishes purple from blue when still.
    for (let i = 0; i < 3; i++) {
      const center = h * .5 + (i - 1) * 14 * u;
      c.fillStyle = withAlpha('#eadaff', .52 + .42 * Math.sin(t * 4 - i * 1.1));
      c.beginPath();
      c.moveTo(4 * u, center - 12 * u);
      c.lineTo(13 * u, center - 4 * u);
      c.lineTo(13 * u, center + 4 * u);
      c.lineTo(4 * u, center - 4 * u);
      c.fill();
    }
    c.restore();
  }
}

function orbits(c: Brush, w: number, h: number, u: number, t: number) {
  const rx = Math.min(w * .42, h * .96);
  const ry = h * .31;
  for (const direction of [1, -1]) {
    c.save();
    c.rotate(direction * (.38 + .085 * Math.sin(t * 2)));
    const end = t * 1.85 + (direction === 1 ? 0 : Math.PI);
    c.beginPath();
    c.ellipse(0, 0, rx, ry, 0, 0, TAU);
    c.strokeStyle = '#ff90e887';
    c.lineWidth = 1.3 * u;
    c.stroke();
    c.beginPath();
    c.ellipse(0, 0, rx, ry, 0, end - 1.04, end);
    c.strokeStyle = '#ffdcfc';
    c.lineWidth = 2.2 * u;
    c.stroke();
    star(c, rx * Math.cos(end), ry * Math.sin(end), u * 7, '#ff43be');
    c.restore();
  }
}

// An asymmetric taper and alternating velocities keep the flames attached
// to the red rim while the whole reel moves horizontally.
function fire(c: Brush, w: number, h: number, u: number, t: number) {
  for (const direction of [-1, 1]) {
    c.save();
    c.scale(direction, 1);
    c.translate(-w / 2, 0);
    const gradient = c.createLinearGradient(0, -h * .56, 0, .48 * h);
    gradient.addColorStop(0, '#ff382800');
    gradient.addColorStop(.53, '#ff281b87');
    gradient.addColorStop(.74, '#ff7619cc');
    gradient.addColorStop(1, '#ff262000');
    c.fillStyle = gradient;
    for (let i = 0; i < 7; i++) {
      const x = 4 * u + i * w * .026;
      const sway = Math.sin(t * 4.2 + direction + i * 2.5);
      const y = h * (-.62 + i * .084 + sway * .13);
      c.beginPath();
      c.moveTo(x, h * .54);
      c.bezierCurveTo(x + u * 15, h * .14, x - u * 10, y + h * .28, x + u * (8 + 10 * sway), y);
      c.quadraticCurveTo(x + u * 8, y + h * .3, x + u * 19, h * .52);
      c.fill();
    }
    for (let i = 0; i < 14; i++) {
      const phase = (i * .317 + t * (.42 + (i % 3) * .16)) % 1;
      const x = (i * .38197 % 1) * w * .26 + u * (9 + 5 * Math.sin(i + t * 3));
      const y = h * (.49 - phase * 1.12);
      c.strokeStyle = withAlpha(i % 2 ? '#ffdc8b' : '#ff5538', Math.sin(phase * Math.PI));
      c.lineWidth = u * 1.7;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + u * 2, y - u * (3 + i % 7));
      c.stroke();
    }
    c.restore();
  }
}

function sun(c: Brush, w: number, h: number, u: number, t: number) {
  c.save();
  c.scale(Math.min(w * .49, h * 1.08), h * .58);
  c.rotate(t * .32);
  const ray = c.createRadialGradient(0, 0, .12, 0, 0, 1);
  ray.addColorStop(0, '#ffefb8');
  ray.addColorStop(.55, '#ffbf49a6');
  ray.addColorStop(1, '#ff9a0000');
  c.fillStyle = ray;
  for (let i = 0; i < 32; i++) {
    c.rotate(TAU / 32);
    const half = i % 2 ? .024 : .082;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(1, -half);
    c.lineTo(1, half);
    c.fill();
  }
  c.restore();
  for (let i = 0; i < 28; i++) {
    const x = w * (((i * .618) % 1) - .5) * .91;
    const phase = (i * .47 + t * (.15 + i % 3 * .07)) % 1;
    const y = (.54 - phase * 1.1) * h;
    const pulse = Math.sin(phase * Math.PI);
    const size = pulse * u * (1 + i % 3 * .6);
    if (i % 7 === 0) star(c, x, y, size * 3.2, '#ffc333');
    else {
      c.fillStyle = withAlpha('#ffe3a5', pulse);
      c.beginPath();
      c.arc(x, y, size, 0, TAU);
      c.fill();
    }
  }
}

/** Layered between bezel and stone. Only game time drives the lights. */
export function drawTierLight(
  c: Brush, tier: GachaTier, w: number, h: number, gemTop: number, gemH: number,
  seconds: number, impact = 0,
) {
  const { level, unit: u, cut } = frameMetrics(tier, w, h);
  const t = reduced?.matches ? 0 : seconds;
  const pulse = .5 + .5 * Math.sin(t * 2.7);
  const { color } = tier;
  const cy = gemTop + gemH / 2;
  c.save();
  // Leave the value, heavy lower stripe and the central pointer unobstructed.
  c.beginPath();
  c.rect(-16 * u, -24 * u, w + 32 * u, h + 12 * u);
  c.clip();
  c.globalCompositeOperation = 'lighter';
  drawGlow(c, w / 2, cy, Math.min(w, h) * .61, color, .12 * level + .2 * pulse + impact * .35);
  if (level > 1) {
    framePath(c, w, h, cut, 1.5 * u);
    c.strokeStyle = withAlpha(color, .32 + .2 * pulse);
    c.lineWidth = (1 + level * .65) * u;
    c.stroke();
  }

  // The special effects occupy the jewel well only, behind the facets.
  c.save();
  c.beginPath();
  c.rect(0, Math.max(0, gemTop - 3 * u), w, gemH + 4 * u);
  c.clip();
  c.translate(w / 2, cy);
  if (level === 3) orbits(c, w, gemH, u, t);
  if (level === 4) fire(c, w, gemH, u, t);
  if (level === 5) sun(c, w, gemH, u, t);
  c.restore();

  if (level === 2) violet(c, w, h, u, t);
  if (level === 1) {
    const x = cut + (w - 2 * cut) * (.5 + .5 * Math.sin(t * 1.65));
    const light = c.createLinearGradient(x - w * .22, 0, x + w * .22, 0);
    light.addColorStop(0, '#68afff00');
    light.addColorStop(.5, '#bdeaffff');
    light.addColorStop(1, '#68afff00');
    c.fillStyle = light;
    c.fillRect(cut, 0, w - 2 * cut, 2 * u);
    drawGlow(c, x, 2 * u, 16 * u, color, .85);
  } else if (level >= 3) {
    for (const x of [u * 4, w - u * 4]) {
      const beat = .5 + .5 * Math.sin(t * 3.2 + (x > w / 2 ? 2 : 0));
      const y = level === 4 ? h * (.43 + .27 * Math.cos(t * 3.4)) : cy;
      drawGlow(c, x, y, u * (21 + 13 * beat), color, .92);
      if (level !== 4) star(c, x, y, u * (5 + 5 * beat), color);
      if (level === 5) star(c, x < w / 2 ? cut : w - cut, 3 * u, u * (5 + 7 * beat), '#ffe29e');
    }
  }
  if (impact > 0 && !reduced?.matches) {
    // One short wave travels down both edges on landing.
    const y = (1 - impact) * h;
    const flash = c.createLinearGradient(0, y - h * .24, 0, y + h * .07);
    flash.addColorStop(0, withAlpha(color, 0));
    flash.addColorStop(.78, shade(color, .7));
    flash.addColorStop(1, withAlpha(color, 0));
    framePath(c, w, h, cut, 2 * u);
    c.lineWidth = (level + 3) * u;
    c.strokeStyle = flash;
    c.stroke();
  }
  c.restore();
}
